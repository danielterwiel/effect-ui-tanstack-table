import { diffArrays } from "diff"
import { chainName, problemPlace } from "../ledger/model.ts"
import type { LedgerEntry, LedgerProblem } from "../ledger/model.ts"
import { assignEntries } from "./known-failing.ts"
import type {
  FileResult,
  Override,
  ParityReport,
  ParsedFile,
  PortOnlyFile,
  Problem,
  Status,
  SupportFileResult,
  TestCase,
  TestResult
} from "./model.ts"
import { matches, mostSpecific } from "./overrides.ts"

export interface TreeFile {
  readonly text: string
  readonly parsed: ParsedFile
}

export interface Pair {
  readonly upstreamDir: string
  readonly portDir: string
  readonly upstream: ReadonlyMap<string, TreeFile>
  readonly port: ReadonlyMap<string, TreeFile>
}

export interface CompareInput {
  readonly pairs: ReadonlyArray<Pair>
  readonly overrides: ReadonlyArray<Override>
  readonly overrideProblems: ReadonlyArray<Problem>
  readonly overridesFile: string
  readonly knownFailing: ReadonlyArray<LedgerEntry>
  readonly knownFailingProblems: ReadonlyArray<LedgerProblem>
  readonly knownFailingFile: string
}

const scriptExtension = /\.(tsx?|jsx?|mts|cts|mjs|cjs)$/

const stem = (file: string): string => file.replace(scriptExtension, "")

const linesOf = (text: string): Array<string> => {
  const lines = text.replace(/\r\n/g, "\n").split("\n")
  if (lines.at(-1) === "") {
    lines.pop()
  }
  return lines
}

export const unchangedLineCount = (upstream: string, port: string): { upstreamLines: number; unchangedLines: number } => {
  const upstreamLines = linesOf(upstream)
  const unchangedLines = diffArrays(upstreamLines, linesOf(port)).reduce(
    (sum, part) => (part.added || part.removed ? sum : sum + part.value.length),
    0
  )
  return { upstreamLines: upstreamLines.length, unchangedLines }
}

const keyOf = (test: Pick<TestCase, "describes" | "title">): string => JSON.stringify([...test.describes, test.title])

export const displayName = (test: Pick<TestCase, "describes" | "title">): string => [...test.describes, test.title].join(" › ")

const occurrences = (tests: ReadonlyArray<TestCase>): Map<string, Array<TestCase>> => {
  const grouped = new Map<string, Array<TestCase>>()
  for (const test of tests) {
    const key = keyOf(test)
    const group = grouped.get(key)
    if (group === undefined) {
      grouped.set(key, [test])
    } else {
      group.push(test)
    }
  }
  return grouped
}

const effectiveExpects = (test: TestCase, comparable: boolean): number => (comparable ? test.expects * test.cases : test.expects)

const extraSkips = (upstream: TestCase, port: TestCase): Array<string> => {
  const remaining = [...upstream.skips]
  const extra: Array<string> = []
  for (const label of port.skips) {
    const index = remaining.indexOf(label)
    if (index === -1) {
      extra.push(label)
    } else {
      remaining.splice(index, 1)
    }
  }
  return extra
}

const findCounterpart = (file: string, port: ReadonlyMap<string, TreeFile>): string | undefined => {
  if (port.has(file)) {
    return file
  }
  const wanted = stem(file)
  return [...port.keys()].sort().find((candidate) => stem(candidate) === wanted)
}

const emptyCounts = (): Record<Status, number> => ({
  ported: 0,
  adapted: 0,
  "not-applicable": 0,
  "not-exposed": 0,
  missing: 0
})

export const compareTrees = (input: CompareInput): ParityReport => {
  const problems: Array<Problem> = [
    ...input.overrideProblems,
    ...input.knownFailingProblems.map(
      (problem): Problem => ({
        kind: "invalid-known-failing",
        file: input.knownFailingFile,
        test: problemPlace(problem),
        detail: problem.detail
      })
    )
  ]
  const used = new Set<number>()
  const matchedEntries = new Set<number>()
  const files: Array<FileResult> = []
  const supportFiles: Array<SupportFileResult> = []
  const portOnlyFiles: Array<PortOnlyFile> = []

  for (const pair of input.pairs) {
    const pairedPortFiles = new Set<string>()

    const reportSyntaxErrors = (dir: string, tree: ReadonlyMap<string, TreeFile>): void => {
      for (const [relative, file] of tree) {
        if (file.parsed.syntaxErrors > 0) {
          problems.push({
            kind: "syntax-error",
            file: `${dir}/${relative}`,
            test: "",
            detail: `${file.parsed.syntaxErrors} syntax error(s); the file cannot be compared reliably`
          })
        }
      }
    }
    reportSyntaxErrors(pair.upstreamDir, pair.upstream)
    reportSyntaxErrors(pair.portDir, pair.port)

    for (const relative of [...pair.upstream.keys()].sort()) {
      const upstreamFile = pair.upstream.get(relative)
      if (upstreamFile === undefined) {
        continue
      }
      const file = `${pair.upstreamDir}/${relative}`
      const counterpart = findCounterpart(relative, pair.port)
      const portFile = counterpart === undefined ? undefined : pair.port.get(counterpart)
      if (counterpart !== undefined) {
        pairedPortFiles.add(counterpart)
      }
      const lines =
        portFile === undefined
          ? { upstreamLines: linesOf(upstreamFile.text).length, unchangedLines: undefined }
          : unchangedLineCount(upstreamFile.text, portFile.text)

      if (upstreamFile.parsed.tests.length === 0) {
        if (lines.unchangedLines !== undefined) {
          supportFiles.push({ file, upstreamLines: lines.upstreamLines, unchangedLines: lines.unchangedLines })
        }
        continue
      }

      const outsideChanged = portFile === undefined ? null : upstreamFile.parsed.outside !== portFile.parsed.outside
      const portGroups = occurrences(portFile?.parsed.tests ?? [])
      const seen = new Map<string, number>()
      const counts = emptyCounts()
      const results: Array<TestResult> = []
      let pairedPortTests = 0

      for (const upstream of upstreamFile.parsed.tests) {
        const key = keyOf(upstream)
        const occurrence = seen.get(key) ?? 0
        seen.set(key, occurrence + 1)
        const port = portGroups.get(key)?.[occurrence]
        if (port !== undefined) {
          pairedPortTests += 1
        }
        const name = occurrence === 0 ? displayName(upstream) : `${displayName(upstream)} (#${occurrence + 1})`
        const problem = (kind: Problem["kind"], detail: string): void => {
          problems.push({ kind, file, test: name, detail })
        }

        const candidates = input.overrides.filter((override) => matches(override, file, upstream))
        for (const candidate of candidates) {
          used.add(candidate.index)
        }
        const statusOverride = mostSpecific(
          candidates.filter((candidate) => candidate.kind !== "fewer-expects"),
          file
        )
        const fewerOverride = mostSpecific(
          candidates.filter((candidate) => candidate.kind === "fewer-expects"),
          file
        )
        const skippedUpstream = upstream.skips.includes("skip") || upstream.skips.includes("todo")
        const base = {
          describes: upstream.describes,
          title: upstream.title,
          occurrence,
          upstreamLine: upstream.line,
          portLine: port?.line ?? null,
          skippedUpstream,
          knownFailing: []
        }

        if (statusOverride !== undefined && statusOverride.kind !== "adapted") {
          const status: Status = statusOverride.kind === "not-applicable" ? "not-applicable" : "not-exposed"
          if (port !== undefined) {
            problem(
              "contradicted-override",
              `${input.overridesFile} overrides[${statusOverride.index}] says ${status}, but ${pair.portDir}/${counterpart} has this test at line ${port.line}`
            )
          }
          counts[status] += 1
          results.push({
            ...base,
            status,
            reason: statusOverride.reason ?? null,
            concept: statusOverride.concept ?? null,
            api: statusOverride.api ?? null,
            bodyChanged: null,
            upstreamExpects: upstream.expects,
            portExpects: null,
            fewerExpectsReason: null
          })
          continue
        }

        if (port === undefined) {
          problem(
            "missing",
            counterpart === undefined
              ? `no file at ${pair.portDir}/${relative}`
              : `no test with the same describe and test titles in ${pair.portDir}/${counterpart}`
          )
          counts.missing += 1
          results.push({
            ...base,
            status: "missing",
            reason: null,
            concept: null,
            api: null,
            bodyChanged: null,
            upstreamExpects: upstream.expects,
            portExpects: null,
            fewerExpectsReason: null
          })
          continue
        }

        const bodyChanged = upstream.body !== port.body
        const changed = bodyChanged || outsideChanged === true
        const status: Status = statusOverride !== undefined || changed ? "adapted" : "ported"
        const reason = statusOverride?.reason ?? null
        if (status === "adapted" && reason === null) {
          problem(
            "adapted-without-reason",
            bodyChanged
              ? "the test differs from upstream and no adapted reason is recorded"
              : "code outside the tests differs from upstream in this file and no adapted reason is recorded"
          )
        }
        const extra = extraSkips(upstream, port)
        if (extra.length > 0) {
          problem("skipped", `the ported test is ${extra.join(", ")} and the original is not`)
        }
        if (port.runtimeSkips > upstream.runtimeSkips) {
          problem(
            "skipped",
            `the ported test can skip itself while running in ${port.runtimeSkips} place(s), the original in ${upstream.runtimeSkips}`
          )
        }
        if (port.only && !upstream.only) {
          problem("only", "the ported test is marked only, which stops every other test from running")
        }
        const comparable = !upstream.dynamicCases && !port.dynamicCases
        const upstreamExpects = effectiveExpects(upstream, comparable)
        const portExpects = effectiveExpects(port, comparable)
        const fewer = portExpects < upstreamExpects
        if (fewer && fewerOverride === undefined) {
          problem(
            "fewer-expects",
            `${portExpects} expect call(s) against ${upstreamExpects} upstream${
              comparable && (upstream.cases !== 1 || port.cases !== 1) ? " (expect calls times each-table rows)" : ""
            } and no fewer-expects reason is recorded`
          )
        }
        counts[status] += 1
        results.push({
          ...base,
          status,
          reason,
          concept: null,
          api: null,
          bodyChanged,
          upstreamExpects,
          portExpects,
          fewerExpectsReason: fewer ? (fewerOverride?.reason ?? null) : null
        })
      }

      const portPath = `${pair.portDir}/${counterpart ?? relative}`
      const assignment = assignEntries(
        input.knownFailing.filter((entry) =>
          counterpart === undefined ? stem(entry.file) === stem(portPath) : entry.file === portPath
        ),
        upstreamFile.parsed.tests
      )
      const listed = results.map((result, index): TestResult => {
        const entries = assignment.byTest.get(index) ?? []
        for (const entry of entries) {
          matchedEntries.add(entry.index)
          if (result.status === "not-applicable" || result.status === "not-exposed") {
            problems.push({
              kind: "known-failing-conflict",
              file,
              test: chainName(entry),
              detail: `${input.knownFailingFile} tests[${entry.index}] lists this test as failing and ${input.overridesFile} marks it ${result.status}; a test is either left out for a recorded reason or kept and failing, not both`
            })
          }
        }
        return entries.length === 0 ? result : { ...result, knownFailing: entries }
      })

      files.push({
        file,
        portFile: counterpart === undefined ? null : `${pair.portDir}/${counterpart}`,
        tests: listed,
        counts,
        knownFailing: listed.filter((result) => result.knownFailing.length > 0).length,
        extraPortTests: (portFile?.parsed.tests.length ?? 0) - pairedPortTests,
        upstreamLines: lines.upstreamLines,
        unchangedLines: lines.unchangedLines ?? null,
        outsideChanged
      })
    }

    for (const relative of [...pair.port.keys()].sort()) {
      const tests = pair.port.get(relative)?.parsed.tests.length ?? 0
      if (!pairedPortFiles.has(relative) && tests > 0) {
        portOnlyFiles.push({ file: `${pair.portDir}/${relative}`, tests })
      }
    }
  }

  for (const override of input.overrides) {
    if (!used.has(override.index)) {
      problems.push({
        kind: "stale-override",
        file: input.overridesFile,
        test: `overrides[${override.index}]`,
        detail: `${override.kind} for ${override.file}${
          override.describe === undefined ? "" : ` › ${override.describe.join(" › ")}`
        }${override.test === undefined ? "" : ` › ${override.test}`} matches no upstream test`
      })
    }
  }

  const allTests = files.flatMap((file) => file.tests)
  if (allTests.length === 0) {
    problems.push({
      kind: "no-originals",
      file: input.pairs.map((pair) => pair.upstreamDir).join(", "),
      test: "",
      detail: "no original test was found, so there is nothing to hold the port to"
    })
  }
  const count = (status: Status): number => allTests.filter((test) => test.status === status).length
  const paired = files.filter((file) => file.unchangedLines !== null)
  const outsideOriginals = input.knownFailing.filter((entry) => !matchedEntries.has(entry.index))

  return {
    upstreamDir: input.pairs.map((pair) => pair.upstreamDir).join(", "),
    portDir: input.pairs.map((pair) => pair.portDir).join(", "),
    overridesFile: input.overridesFile,
    knownFailingFile: input.knownFailingFile,
    totals: {
      upstreamFiles: files.length,
      upstreamTests: allTests.length,
      ported: count("ported"),
      adapted: count("adapted"),
      notApplicable: count("not-applicable"),
      notExposed: count("not-exposed"),
      missing: count("missing"),
      knownFailing: allTests.filter((test) => test.knownFailing.length > 0).length,
      knownFailingEntries: input.knownFailing.length,
      knownFailingOutsideOriginals: outsideOriginals.length,
      skippedUpstream: allTests.filter((test) => test.skippedUpstream && test.portLine !== null).length,
      fewerExpectsWithReason: allTests.filter((test) => test.fewerExpectsReason !== null).length,
      extraPortTests:
        files.reduce((sum, file) => sum + file.extraPortTests, 0) + portOnlyFiles.reduce((sum, file) => sum + file.tests, 0),
      pairedUpstreamLines: paired.reduce((sum, file) => sum + file.upstreamLines, 0),
      pairedUnchangedLines: paired.reduce((sum, file) => sum + (file.unchangedLines ?? 0), 0),
      problems: problems.length
    },
    problems,
    files,
    supportFiles,
    portOnlyFiles,
    knownFailingOutsideOriginals: outsideOriginals
  }
}
