import { chainName } from "../ledger/model.ts"
import type { LedgerEntry } from "../ledger/model.ts"
import { displayName } from "./compare.ts"
import type { FileResult, ParityReport, TestResult } from "./model.ts"

const escapeCell = (value: string): string => value.replace(/\|/g, "\\|").replace(/\r?\n/g, " ")

const code = (value: string): string => `\`${value.replace(/`/g, "'")}\``

const table = (header: ReadonlyArray<string>, rows: ReadonlyArray<ReadonlyArray<string>>): string =>
  [
    `| ${header.join(" | ")} |`,
    `| ${header.map(() => "---").join(" | ")} |`,
    ...rows.map((row) => `| ${row.map(escapeCell).join(" | ")} |`)
  ].join("\n")

export const percent = (part: number, whole: number): string => (whole === 0 ? "n/a" : `${((part / whole) * 100).toFixed(1)}%`)

const number = (value: number): string => value.toLocaleString("en-US")

interface Group {
  readonly file: FileResult
  readonly label: string
  readonly tests: Array<TestResult>
}

const groupBy = (report: ParityReport, pick: (test: TestResult) => string | undefined): Array<Group> => {
  const groups: Array<Group> = []
  for (const file of report.files) {
    const byLabel = new Map<string, Group>()
    for (const test of file.tests) {
      const label = pick(test)
      if (label === undefined) {
        continue
      }
      const existing = byLabel.get(label)
      if (existing === undefined) {
        const created: Group = { file, label, tests: [test] }
        byLabel.set(label, created)
        groups.push(created)
      } else {
        existing.tests.push(test)
      }
    }
  }
  return groups
}

const maxListed = 20

const testsCell = (group: Group): string => {
  if (group.tests.length === group.file.tests.length) {
    return `all ${group.tests.length}`
  }
  const names = group.tests.slice(0, maxListed).map((test) => displayName(test))
  const rest = group.tests.length - names.length
  return `${group.tests.length}: ${names.join("; ")}${rest > 0 ? `; and ${rest} more (see parity.json)` : ""}`
}

const failingLabel = (report: ParityReport): string => `failing (listed in ${report.knownFailingFile})`

export const resultLine = (report: ParityReport): string => {
  const totals = report.totals
  if (totals.problems > 0) {
    return "FAIL"
  }
  if (totals.knownFailingEntries === 0) {
    return "PASS"
  }
  return `PASS, with ${totals.knownFailing} original test(s) failing (${totals.knownFailingEntries} ${
    totals.knownFailingEntries === 1 ? "entry" : "entries"
  } in ${report.knownFailingFile})`
}

const entryRow = (file: string, entry: LedgerEntry): Array<string> => [code(file), chainName(entry), entry.class, entry.reason]

export const renderMarkdown = (report: ParityReport): string => {
  const totals = report.totals
  const sections: Array<string> = []

  sections.push(
    [
      "# Parity with the original tests",
      "",
      `Written by \`bun run parity\` from \`${report.upstreamDir}/\` (originals) and \`${report.portDir}/\` (port). Do not edit by hand: reasons live in \`${report.overridesFile}\` and \`${report.knownFailingFile}\`.`,
      "",
      `Result: **${resultLine(report)}**`
    ].join("\n")
  )

  sections.push(
    [
      "## Totals",
      "",
      table(
        ["Measure", "Count"],
        [
          ["Original test files", number(totals.upstreamFiles)],
          ["Original tests", number(totals.upstreamTests)],
          ["ported (nothing but imports changed)", number(totals.ported)],
          ["adapted (reason recorded)", number(totals.adapted)],
          ["not-applicable (reason recorded)", number(totals.notApplicable)],
          ["not-exposed (API named)", number(totals.notExposed)],
          ["missing", number(totals.missing)],
          [failingLabel(report), number(totals.knownFailing)],
          [`Entries in ${report.knownFailingFile}`, number(totals.knownFailingEntries)],
          [`Entries in ${report.knownFailingFile} that match no original test`, number(totals.knownFailingOutsideOriginals)],
          ["Of the ported and adapted: skipped or todo in the original too", number(totals.skippedUpstream)],
          ["Fewer expect calls than the original, reason recorded", number(totals.fewerExpectsWithReason)],
          ["Tests only in the port", number(totals.extraPortTests)],
          [
            "Original lines unchanged, files with a counterpart",
            `${percent(totals.pairedUnchangedLines, totals.pairedUpstreamLines)} (${number(totals.pairedUnchangedLines)} of ${number(totals.pairedUpstreamLines)})`
          ],
          ["Problems", number(totals.problems)]
        ]
      )
    ].join("\n")
  )

  if (report.problems.length > 0) {
    sections.push(
      [
        "## Problems",
        "",
        table(
          ["Kind", "File", "Test", "Detail"],
          report.problems.map((problem) => [problem.kind, code(problem.file), problem.test, problem.detail])
        )
      ].join("\n")
    )
  }

  sections.push(
    [
      "## Files",
      "",
      report.files.length === 0
        ? "No original test file found."
        : table(
            [
              "Original file",
              "Tests",
              "ported",
              "adapted",
              "not-applicable",
              "not-exposed",
              "missing",
              "failing (listed)",
              "Only in the port",
              "Lines unchanged",
              "Code outside the tests"
            ],
            report.files.map((file) => [
              code(file.file),
              String(file.tests.length),
              String(file.counts.ported),
              String(file.counts.adapted),
              String(file.counts["not-applicable"]),
              String(file.counts["not-exposed"]),
              String(file.counts.missing),
              String(file.knownFailing),
              String(file.extraPortTests),
              file.unchangedLines === null
                ? "no counterpart"
                : `${percent(file.unchangedLines, file.upstreamLines)} (${file.unchangedLines} of ${file.upstreamLines})`,
              file.outsideChanged === null ? "no counterpart" : file.outsideChanged ? "changed" : "same"
            ])
          )
    ].join("\n")
  )

  const failing = report.files.flatMap((file) => file.tests.flatMap((test) => test.knownFailing.map((entry) => entryRow(file.file, entry))))
  if (failing.length > 0) {
    sections.push(
      [
        `## ${failingLabel(report)}`,
        "",
        "These original tests fail in the port. They run on every `bun run test` and stay red; each entry is a debt, not a pass.",
        "",
        table(["Original file", "Test", "Class", "Reason"], failing)
      ].join("\n")
    )
  }

  if (report.knownFailingOutsideOriginals.length > 0) {
    sections.push(
      [
        `## Entries in ${report.knownFailingFile} that match no original test`,
        "",
        "Failing tests that only the port has, or that this report could not pair with an original by file and titles.",
        "",
        table(
          ["Test file", "Test", "Class", "Reason"],
          report.knownFailingOutsideOriginals.map((entry) => entryRow(entry.file, entry))
        )
      ].join("\n")
    )
  }

  const adapted = groupBy(report, (test) => (test.status === "adapted" ? (test.reason ?? "NO REASON RECORDED") : undefined))
  if (adapted.length > 0) {
    sections.push(
      [
        "## adapted",
        "",
        "The test was rewritten to run on Effect UI; its premise must be the same as the original's.",
        "",
        table(
          ["Original file", "Tests", "Reason"],
          adapted.map((group) => [code(group.file.file), testsCell(group), group.label])
        )
      ].join("\n")
    )
  }

  const notApplicable = groupBy(report, (test) =>
    test.status === "not-applicable" ? `${test.concept ?? ""}\u0000${test.reason ?? ""}` : undefined
  )
  if (notApplicable.length > 0) {
    sections.push(
      [
        "## not-applicable",
        "",
        "Allowed only for a concept that cannot exist outside React. Hard to port is not a reason.",
        "",
        table(
          ["Original file", "Tests", "Concept", "Reason"],
          notApplicable.map((group) => {
            const [concept = "", reason = ""] = group.label.split("\u0000")
            return [code(group.file.file), testsCell(group), concept, reason]
          })
        )
      ].join("\n")
    )
  }

  const notExposed = groupBy(report, (test) => (test.status === "not-exposed" ? (test.api ?? "") : undefined))
  if (notExposed.length > 0) {
    sections.push(
      [
        "## not-exposed",
        "",
        "Tests of an API this adapter does not expose.",
        "",
        table(
          ["Original file", "Tests", "API"],
          notExposed.map((group) => [code(group.file.file), testsCell(group), code(group.label)])
        )
      ].join("\n")
    )
  }

  const fewer = report.files.flatMap((file) =>
    file.tests.filter((test) => test.fewerExpectsReason !== null).map((test) => ({ file, test }))
  )
  if (fewer.length > 0) {
    sections.push(
      [
        "## Fewer expect calls than the original",
        "",
        table(
          ["Original file", "Test", "Original", "Port", "Reason"],
          fewer.map(({ file, test }) => [
            code(file.file),
            displayName(test),
            String(test.upstreamExpects),
            String(test.portExpects ?? 0),
            test.fewerExpectsReason ?? ""
          ])
        )
      ].join("\n")
    )
  }

  const skipped = groupBy(report, (test) => (test.skippedUpstream && test.portLine !== null ? "skipped" : undefined))
  if (skipped.length > 0) {
    sections.push(
      [
        "## Skipped or todo in the original too",
        "",
        "These do not run on either side, so they prove nothing.",
        "",
        table(
          ["Original file", "Tests"],
          skipped.map((group) => [code(group.file.file), testsCell(group)])
        )
      ].join("\n")
    )
  }

  if (report.supportFiles.length > 0) {
    sections.push(
      [
        "## Support files",
        "",
        "Original files without tests that have a counterpart in the port.",
        "",
        table(
          ["Original file", "Lines unchanged"],
          report.supportFiles.map((file) => [
            code(file.file),
            `${percent(file.unchangedLines, file.upstreamLines)} (${file.unchangedLines} of ${file.upstreamLines})`
          ])
        )
      ].join("\n")
    )
  }

  if (report.portOnlyFiles.length > 0) {
    sections.push(
      [
        "## Test files only in the port",
        "",
        table(
          ["File", "Tests"],
          report.portOnlyFiles.map((file) => [code(file.file), String(file.tests)])
        )
      ].join("\n")
    )
  }

  return `${sections.join("\n\n")}\n`
}

export const renderJson = (report: ParityReport): string => `${JSON.stringify(report, null, 2)}\n`
