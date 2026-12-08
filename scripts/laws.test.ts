import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { authoredMutants, lawFiles, noLawsMessage } from "./laws/files.ts"
import {
  gapProblems,
  gateLine,
  lawsPass,
  parseGapConfig,
  renderGapsMarkdown,
  renderLawsMarkdown,
  score,
  scrub,
  summarizeGaps,
  summarizeLaws
} from "./laws/report.ts"

const roots: Array<string> = []

afterAll(() => {
  for (const root of roots) {
    rmSync(root, { recursive: true, force: true })
  }
})

const fixture = (files: Record<string, string>): string => {
  const root = mkdtempSync(path.join(tmpdir(), "laws-fixture-"))
  roots.push(root)
  for (const [name, content] of Object.entries(files)) {
    const target = path.join(root, name)
    mkdirSync(path.dirname(target), { recursive: true })
    writeFileSync(target, content)
  }
  return root
}

const root = path.join(path.sep, "somewhere", "repository")
const inRoot = (file: string): string => path.join(root, file)

const vitestJson = (failing: boolean): string =>
  JSON.stringify({
    testResults: [
      {
        name: inRoot("laws/store.oracle.test.ts"),
        status: failing ? "failed" : "passed",
        assertionResults: [
          { ancestorTitles: ["store.order"], title: "fixed seed 1: generated", status: "passed" },
          { ancestorTitles: ["store.order"], title: "random seed: generated", status: failing ? "failed" : "passed" },
          { ancestorTitles: ["store.limit"], title: "fixed seed 1: generated", status: "passed" }
        ]
      },
      {
        name: inRoot("laws/timers.oracle.test.ts"),
        status: "passed",
        assertionResults: [{ ancestorTitles: ["timers.pause"], title: "fixed history: hover", status: "passed" }]
      }
    ]
  })

const gapResults = (provisional: boolean): string =>
  JSON.stringify({
    run: { id: "abc123", inputs: "1 source files, 1 oracle files" },
    options: { pkg: root, out: inRoot(".cache/gaps") },
    provisional,
    baseline: [{ file: "laws/store.oracle.test.ts", passed: 9, failed: provisional ? 1 : 0, skipped: 0 }],
    results: [
      { id: "store.ts:M1", source: "src/store.ts", line: 4, function: "add", operator: "binary-swap", original: "a + b", replacement: "a - b", outcome: "killed" },
      { id: "store.ts:M2", source: "src/store.ts", line: 9, function: "remove", operator: "delete-call", original: "list.pop()", replacement: "", outcome: "survived" },
      {
        id: "store.ts:M3",
        source: inRoot("src/store.ts"),
        line: 12,
        function: "",
        operator: "field-drop",
        original: "items: []",
        replacement: "",
        outcome: "crashed",
        detail: `TypeError: items is not iterable\n    at ${inRoot("src/store.ts")}:12:3`,
        oracleFiles: [inRoot("laws/store.oracle.test.ts")]
      },
      { id: "store.ts:M4", source: "src/store.ts", line: 20, function: "add", operator: "if-true", original: "full", replacement: "true", outcome: "killed" }
    ]
  })

describe("the laws folder", () => {
  it("lists oracle test files and nothing else", () => {
    const repository = fixture({
      "laws/store.oracle.test.ts": "",
      "laws/deep/timers.oracle.test.tsx": "",
      "laws/support.ts": "",
      "laws/gap.json": "{}",
      "test/store.test.ts": ""
    })
    expect(lawFiles(repository)).toEqual(["laws/deep/timers.oracle.test.tsx", "laws/store.oracle.test.ts"])
  })

  it("is empty for a repository without laws, and the message says where to read", () => {
    expect(lawFiles(fixture({ "src/index.ts": "" }))).toEqual([])
    expect(lawFiles(fixture({ "laws/support.ts": "" }))).toEqual([])
    expect(noLawsMessage("laws")).toContain("laws: no law yet. Write laws/<name>.oracle.test.ts")
    expect(noLawsMessage("gap")).toContain('"Oracles" section of the Effect UI notes')
    expect(noLawsMessage("gap")).toContain("TEMPLATE.md")
  })

  it("passes hand-written mutants only when there are some", () => {
    expect(authoredMutants(fixture({ "laws/mutants/.gitkeep": "" }))).toBe(false)
    expect(authoredMutants(fixture({ "laws/mutants/drop.json": "{}" }))).toBe(true)
    expect(authoredMutants(fixture({ "laws/store.oracle.test.ts": "" }))).toBe(false)
  })
})

describe("LAWS.md", () => {
  it("counts one law and one model for each oracle property, with paths relative to the repository", () => {
    const summary = summarizeLaws(vitestJson(false), root)
    expect(summary.properties).toEqual([
      { id: "store.order", file: "laws/store.oracle.test.ts", tests: 2, passed: 2, failed: 0 },
      { id: "store.limit", file: "laws/store.oracle.test.ts", tests: 1, passed: 1, failed: 0 },
      { id: "timers.pause", file: "laws/timers.oracle.test.ts", tests: 1, passed: 1, failed: 0 }
    ])
    expect(summary).toMatchObject({ files: 2, tests: 4, passed: 4, failed: 0, failures: [] })
    expect(lawsPass(summary)).toBe(true)
    const markdown = renderLawsMarkdown(summary, "bun run laws")
    expect(markdown).toContain("Result: **PASS**")
    expect(markdown).toContain("| Laws (oracle properties) | 3 |")
    expect(markdown).toContain("| Models (one for each law) | 3 |")
    expect(markdown).toContain("| `store.order` | `laws/store.oracle.test.ts` | 2 | 2 | 0 |")
    expect(markdown).not.toContain(root)
  })

  it("fails and names the failing law", () => {
    const summary = summarizeLaws(vitestJson(true), root)
    expect(lawsPass(summary)).toBe(false)
    expect(summary.failures).toEqual(["laws/store.oracle.test.ts: store.order > random seed: generated: failed"])
    expect(renderLawsMarkdown(summary, "bun run laws")).toContain("Result: **FAIL**")
  })

  it("fails for a file in which no law ran", () => {
    const summary = summarizeLaws(
      JSON.stringify({ testResults: [{ name: inRoot("laws/broken.oracle.test.ts"), status: "failed", message: `SyntaxError in ${inRoot("src/x.ts")}\nmore`, assertionResults: [] }] }),
      root
    )
    expect(summary.failures).toEqual(["laws/broken.oracle.test.ts: no law ran: SyntaxError in src/x.ts"])
    expect(lawsPass(summary)).toBe(false)
  })

  it("fails when nothing ran at all", () => {
    expect(lawsPass(summarizeLaws(JSON.stringify({ testResults: [] }), root))).toBe(false)
  })
})

describe("laws/gap.json", () => {
  it("reads the sources and the seed", () => {
    expect(parseGapConfig('{ "sources": ["src/store.ts", "src/timers.ts"], "seed": 7 }')).toEqual({
      sources: ["src/store.ts", "src/timers.ts"],
      seed: 7
    })
  })

  it.each([
    ["no sources", '{ "sources": [], "seed": 1 }', "at least one file"],
    ["a source outside src", '{ "sources": ["test/x.ts"], "seed": 1 }', "is not a file under src/"],
    ["a source that climbs out", '{ "sources": ["src/../x.ts"], "seed": 1 }', "is not a file under src/"],
    ["two sources in one string", '{ "sources": ["src/a.ts,src/b.ts"], "seed": 1 }', "is not a file under src/"],
    ["no seed", '{ "sources": ["src/x.ts"] }', "whole number"],
    ["a fractional seed", '{ "sources": ["src/x.ts"], "seed": 1.5 }', "whole number"]
  ])("rejects %s", (_label, source, message) => {
    expect(() => parseGapConfig(source)).toThrow(message)
  })
})

describe("GAPS.md", () => {
  const config = { sources: ["src/store.ts"], seed: 3 }

  it("gives killed over total as the score and lists every mutant no law killed", () => {
    const summary = summarizeGaps(gapResults(false), root, config)
    expect(summary).toMatchObject({ total: 4, killed: 2, outcomes: { killed: 2, survived: 1, crashed: 1 }, provisional: false, seed: 3 })
    expect(summary.gaps.map((gap) => [gap.id, gap.outcome])).toEqual([
      ["store.ts:M2", "survived"],
      ["store.ts:M3", "crashed"]
    ])
    expect(score(summary)).toBe("50.0%")
    expect(gapProblems(summary)).toEqual([])
    expect(gateLine(5, summary, "bun run gap")).toBe(
      "GATE 3: laws 5, models 5, mutants 2/4 = 50.0%; @tanstack/oracles 0.0.1; bun run gap"
    )
    const markdown = renderGapsMarkdown(summary, 5, "bun run gap")
    expect(markdown).toContain("| Score | 50.0% |")
    expect(markdown).toContain("| Gaps: crashed | 1 |")
    expect(markdown).toContain("| `store.ts:M2` | `src/store.ts:9` in `remove` | survived | `list.pop()` to `(nothing)` (delete-call) |  |")
    expect(markdown).toContain("| `store.ts:M3` | `src/store.ts:12` | crashed | `items: []` to `(nothing)` (field-drop) | TypeError: items is not iterable |")
  })

  it("holds no absolute path", () => {
    const summary = summarizeGaps(gapResults(false), root, config)
    expect(JSON.stringify(summary)).not.toContain(root)
    expect(renderGapsMarkdown(summary, 5, "bun run gap")).not.toContain(root)
    expect(scrub(`at ${inRoot("src/a.ts")} in ${root}`, root)).toBe("at src/a.ts in .")
  })

  it("is a problem when a law fails before any mutant runs", () => {
    const summary = summarizeGaps(gapResults(true), root, config)
    expect(gapProblems(summary)).toEqual(["a law fails with no mutant active, so the score is provisional"])
    expect(renderGapsMarkdown(summary, null, "bun run gap")).toContain("## Problems")
    expect(gateLine(null, summary, "bun run gap")).toContain("laws ?, models ?")
  })

  it("is a problem when no mutant was made", () => {
    const summary = summarizeGaps(JSON.stringify({ run: { id: "x" }, baseline: [], results: [] }), root, config)
    expect(score(summary)).toBe("n/a")
    expect(gapProblems(summary)).toEqual([
      "no mutant was made, so the laws were not tested against anything",
      "no oracle file ran in the baseline"
    ])
  })
})
