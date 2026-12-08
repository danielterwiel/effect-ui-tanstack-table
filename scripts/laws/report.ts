import path from "node:path"
import { code, table } from "../shared/markdown.ts"

export const tool = "@tanstack/oracles 0.0.1"

export interface LawProperty {
  readonly id: string
  readonly file: string
  readonly tests: number
  readonly passed: number
  readonly failed: number
}

export interface LawsSummary {
  readonly files: number
  readonly properties: ReadonlyArray<LawProperty>
  readonly tests: number
  readonly passed: number
  readonly failed: number
  readonly failures: ReadonlyArray<string>
}

interface VitestJson {
  readonly testResults?: ReadonlyArray<{
    readonly name?: string
    readonly status?: string
    readonly message?: string
    readonly assertionResults?: ReadonlyArray<{
      readonly ancestorTitles?: ReadonlyArray<string>
      readonly title?: string
      readonly status?: string
    }>
  }>
}

export const relativeFile = (root: string, file: string): string =>
  path.isAbsolute(file) ? path.relative(root, file).split(path.sep).join("/") : file

export const scrub = (text: string, root: string): string => text.split(`${root}${path.sep}`).join("").split(root).join(".")

export const summarizeLaws = (source: string, root: string): LawsSummary => {
  const parsed: VitestJson = JSON.parse(source)
  const properties = new Map<string, { file: string; tests: number; passed: number; failed: number }>()
  const failures: Array<string> = []
  const results = parsed.testResults ?? []
  for (const result of results) {
    const file = relativeFile(root, result.name ?? "")
    const assertions = result.assertionResults ?? []
    if (assertions.length === 0) {
      failures.push(`${file}: no law ran${result.message === undefined || result.message === "" ? "" : `: ${scrub(result.message, root).split("\n")[0]}`}`)
    }
    for (const assertion of assertions) {
      const id = assertion.ancestorTitles?.[0] ?? assertion.title ?? "(no name)"
      const key = `${file}\n${id}`
      const entry = properties.get(key) ?? { file, tests: 0, passed: 0, failed: 0 }
      entry.tests += 1
      if (assertion.status === "passed") {
        entry.passed += 1
      } else {
        entry.failed += 1
        failures.push(`${file}: ${[...(assertion.ancestorTitles ?? []), assertion.title ?? ""].join(" > ")}: ${assertion.status ?? "no status"}`)
      }
      properties.set(key, entry)
    }
  }
  const list = [...properties.entries()].map(([key, entry]) => ({ id: key.split("\n")[1] ?? "", ...entry }))
  return {
    files: results.length,
    properties: list,
    tests: list.reduce((sum, entry) => sum + entry.tests, 0),
    passed: list.reduce((sum, entry) => sum + entry.passed, 0),
    failed: list.reduce((sum, entry) => sum + entry.failed, 0),
    failures
  }
}

export const lawsPass = (summary: LawsSummary): boolean => summary.properties.length > 0 && summary.failures.length === 0

export const renderLawsMarkdown = (summary: LawsSummary, command: string): string => {
  const sections = [
    [
      "# Laws",
      "",
      `Written by ${code(command)} with ${tool}. A law is one oracle property: a statement, an independent model, generated histories and a check. The statements are in the files listed here.`,
      "",
      `Result: **${lawsPass(summary) ? "PASS" : "FAIL"}**`,
      "",
      table(
        ["Measure", "Count"],
        [
          ["Laws (oracle properties)", String(summary.properties.length)],
          ["Models (one for each law)", String(summary.properties.length)],
          ["Files", String(summary.files)],
          ["Tests the laws registered", String(summary.tests)],
          ["Passed", String(summary.passed)],
          ["Failed", String(summary.failed)]
        ]
      )
    ].join("\n")
  ]
  if (summary.failures.length > 0) {
    sections.push(["## Failures", "", ...summary.failures.map((failure) => `- ${failure}`)].join("\n"))
  }
  if (summary.properties.length > 0) {
    sections.push(
      [
        "## Laws",
        "",
        table(
          ["Law", "File", "Tests", "Passed", "Failed"],
          summary.properties.map((entry) => [code(entry.id), code(entry.file), String(entry.tests), String(entry.passed), String(entry.failed)])
        )
      ].join("\n")
    )
  }
  return `${sections.join("\n\n")}\n`
}

export interface GapConfig {
  readonly sources: ReadonlyArray<string>
  readonly seed: number
}

export const parseGapConfig = (source: string): GapConfig => {
  const parsed: { readonly sources?: unknown; readonly seed?: unknown } = JSON.parse(source)
  const sources = parsed.sources
  if (!Array.isArray(sources) || sources.length === 0 || !sources.every((entry): entry is string => typeof entry === "string")) {
    throw new Error('laws/gap.json: "sources" must list at least one file under src/')
  }
  for (const entry of sources) {
    if (!entry.startsWith("src/") || entry.includes("..") || entry.includes(",")) {
      throw new Error(`laws/gap.json: "${entry}" is not a file under src/`)
    }
  }
  if (typeof parsed.seed !== "number" || !Number.isInteger(parsed.seed)) {
    throw new Error('laws/gap.json: "seed" must be a whole number')
  }
  return { sources, seed: parsed.seed }
}

export interface GapMutant {
  readonly id: string
  readonly source: string
  readonly line: number
  readonly function: string
  readonly operator: string
  readonly original: string
  readonly replacement: string
  readonly outcome: string
  readonly detail: string | null
}

export interface GapSummary {
  readonly run: string
  readonly inputs: string
  readonly seed: number
  readonly sources: ReadonlyArray<string>
  readonly provisional: boolean
  readonly baseline: ReadonlyArray<{ readonly file: string; readonly passed: number; readonly failed: number; readonly skipped: number }>
  readonly total: number
  readonly killed: number
  readonly outcomes: Readonly<Record<string, number>>
  readonly gaps: ReadonlyArray<GapMutant>
}

interface GapResultsJson {
  readonly run?: { readonly id?: string; readonly inputs?: string }
  readonly provisional?: boolean
  readonly baseline?: ReadonlyArray<{ readonly file?: string; readonly passed?: number; readonly failed?: number; readonly skipped?: number }>
  readonly results?: ReadonlyArray<{
    readonly id?: string
    readonly source?: string
    readonly line?: number
    readonly function?: string
    readonly operator?: string
    readonly original?: string
    readonly replacement?: string
    readonly outcome?: string
    readonly detail?: string
  }>
}

export const summarizeGaps = (source: string, root: string, config: GapConfig): GapSummary => {
  const parsed: GapResultsJson = JSON.parse(source)
  const mutants = (parsed.results ?? []).map(
    (result): GapMutant => ({
      id: result.id ?? "",
      source: relativeFile(root, result.source ?? ""),
      line: result.line ?? 0,
      function: result.function ?? "",
      operator: result.operator ?? "",
      original: scrub(result.original ?? "", root),
      replacement: scrub(result.replacement ?? "", root),
      outcome: result.outcome ?? "unknown",
      detail: result.detail === undefined ? null : (scrub(result.detail, root).split("\n")[0] ?? "")
    })
  )
  const outcomes: Record<string, number> = {}
  for (const mutant of mutants) {
    outcomes[mutant.outcome] = (outcomes[mutant.outcome] ?? 0) + 1
  }
  return {
    run: parsed.run?.id ?? "",
    inputs: parsed.run?.inputs ?? "",
    seed: config.seed,
    sources: config.sources,
    provisional: parsed.provisional === true,
    baseline: (parsed.baseline ?? []).map((entry) => ({
      file: relativeFile(root, entry.file ?? ""),
      passed: entry.passed ?? 0,
      failed: entry.failed ?? 0,
      skipped: entry.skipped ?? 0
    })),
    total: mutants.length,
    killed: outcomes["killed"] ?? 0,
    outcomes,
    gaps: mutants.filter((mutant) => mutant.outcome !== "killed")
  }
}

export const score = (summary: GapSummary): string =>
  summary.total === 0 ? "n/a" : `${((summary.killed / summary.total) * 100).toFixed(1)}%`

export const gapProblems = (summary: GapSummary): Array<string> => {
  const problems: Array<string> = []
  if (summary.total === 0) {
    problems.push("no mutant was made, so the laws were not tested against anything")
  }
  if (summary.provisional) {
    problems.push("a law fails with no mutant active, so the score is provisional")
  }
  if (summary.baseline.length === 0) {
    problems.push("no oracle file ran in the baseline")
  }
  return problems
}

export const gateLine = (laws: number | null, summary: GapSummary, command: string): string =>
  `GATE 3: laws ${laws ?? "?"}, models ${laws ?? "?"}, mutants ${summary.killed}/${summary.total} = ${score(summary)}; ${tool}; ${command}`

const shorten = (value: string): string => {
  const flat = value.replace(/\s+/g, " ").trim()
  return flat.length > 80 ? `${flat.slice(0, 77)}...` : flat
}

export const renderGapsMarkdown = (summary: GapSummary, laws: number | null, command: string): string => {
  const problems = gapProblems(summary)
  const sections = [
    [
      "# Gap check: mutants against the laws",
      "",
      `Written by ${code(command)} with ${tool} (${code("oracle-gaps")}), seed ${summary.seed}. A mutant is one small change to an owned source file; it is killed when a law rejects it and is a gap when no law does.`,
      "",
      gateLine(laws, summary, command),
      "",
      table(
        ["Measure", "Value"],
        [
          ["Source files mutated", summary.sources.map(code).join(", ")],
          ["Mutants", String(summary.total)],
          ["Killed by a law", String(summary.killed)],
          ["Gaps", String(summary.gaps.length)],
          ["Score", score(summary)],
          ...Object.entries(summary.outcomes)
            .filter(([outcome]) => outcome !== "killed")
            .sort(([left], [right]) => (left < right ? -1 : 1))
            .map(([outcome, count]) => [`Gaps: ${outcome}`, String(count)])
        ]
      )
    ].join("\n")
  ]
  if (problems.length > 0) {
    sections.push(["## Problems", "", ...problems.map((problem) => `- ${problem}`)].join("\n"))
  }
  sections.push(
    [
      "## Baseline",
      "",
      summary.baseline.length === 0
        ? "No oracle file ran."
        : table(
            ["Oracle file", "Passed", "Failed", "Skipped"],
            summary.baseline.map((entry) => [code(entry.file), String(entry.passed), String(entry.failed), String(entry.skipped)])
          )
    ].join("\n")
  )
  if (summary.gaps.length > 0) {
    sections.push(
      [
        "## Gaps",
        "",
        table(
          ["Mutant", "Where", "Class", "Change", "Detail"],
          summary.gaps.map((gap) => [
            code(gap.id),
            `${code(`${gap.source}:${gap.line}`)}${gap.function === "" ? "" : ` in ${code(gap.function)}`}`,
            gap.outcome,
            `${code(shorten(gap.original))} to ${code(shorten(gap.replacement) === "" ? "(nothing)" : shorten(gap.replacement))} (${gap.operator})`,
            gap.detail ?? ""
          ])
        )
      ].join("\n")
    )
  }
  return `${sections.join("\n\n")}\n`
}
