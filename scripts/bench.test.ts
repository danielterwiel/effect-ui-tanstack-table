import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { gzipSync } from "node:zlib"
import { afterAll, describe, expect, it } from "vitest"
import { renderBenchMarkdown, slowerOrLarger } from "./bench/report.ts"
import { measureOf } from "./bench/run.ts"
import { bundleSize } from "./bench/size.ts"
import { invalidPlan, minimumRuns } from "./bench/types.ts"
import type { BenchResult, CaseResult, RunSample } from "./bench/types.ts"

const roots: Array<string> = []

afterAll(() => {
  for (const root of roots) {
    rmSync(root, { recursive: true, force: true })
  }
})

const samples = (times: ReadonlyArray<number>, longTaskMs: ReadonlyArray<number> = []): Array<RunSample> =>
  times.map((ms, index) => ({ ms, longTasks: (longTaskMs[index] ?? 0) > 0 ? 1 : 0, longTaskMs: longTaskMs[index] ?? 0 }))

const ten = (base: number): Array<number> => Array.from({ length: 10 }, (_, index) => base + index)

const caseOf = (name: string, original: ReadonlyArray<RunSample>, port: ReadonlyArray<RunSample>, note: string | null = null): CaseResult => ({
  name,
  note,
  original: measureOf(original),
  port: measureOf(port)
})

const resultOf = (cases: ReadonlyArray<CaseResult>, portGzip = 900, problems: ReadonlyArray<string> = []): BenchResult => ({
  chromium: "156.0.0.0",
  runs: 10,
  bundles: { original: { files: 1, bytes: 4000, gzipBytes: 1000 }, port: { files: 2, bytes: 3000, gzipBytes: portGzip } },
  cases,
  problems
})

describe("the bench plan", () => {
  it("needs at least ten runs", () => {
    expect(minimumRuns).toBe(10)
    expect(invalidPlan({ runs: 10, cases: [{ name: "first mount" }] })).toEqual([])
    expect(invalidPlan({ runs: 9, cases: [{ name: "first mount" }] })).toEqual([
      "bench/cases.ts: runs must be a whole number of at least 10, got 9"
    ])
    expect(invalidPlan({ runs: 10.5, cases: [{ name: "first mount" }] })).toHaveLength(1)
  })

  it("needs first mount as its first case", () => {
    expect(invalidPlan({ runs: 10, cases: [] })).toEqual(["bench/cases.ts declares no case"])
    expect(invalidPlan({ runs: 10, cases: [{ name: "typing" }, { name: "first mount" }] })).toEqual([
      'bench/cases.ts: the first case must be named "first mount"'
    ])
  })

  it("rejects two cases with one name", () => {
    expect(invalidPlan({ runs: 10, cases: [{ name: "first mount" }, { name: "drag" }, { name: "drag" }] })).toEqual([
      'bench/cases.ts: two cases are named "drag"'
    ])
  })
})

describe("the bundle size", () => {
  it("adds up script and style files, raw and gzipped, and leaves other files out", () => {
    const root = mkdtempSync(path.join(tmpdir(), "bench-fixture-"))
    roots.push(root)
    mkdirSync(path.join(root, "assets"), { recursive: true })
    const script = "export const value = 1\n".repeat(40)
    const style = ".a { color: red }\n".repeat(10)
    writeFileSync(path.join(root, "assets/entry.js"), script)
    writeFileSync(path.join(root, "assets/entry.css"), style)
    writeFileSync(path.join(root, "index.html"), "<p>not counted</p>")
    writeFileSync(path.join(root, "assets/entry.js.map"), "{}")
    expect(bundleSize(root)).toEqual({
      files: 2,
      bytes: script.length + style.length,
      gzipBytes: gzipSync(Buffer.from(script), { level: 9 }).byteLength + gzipSync(Buffer.from(style), { level: 9 }).byteLength
    })
  })
})

describe("one side's measurements", () => {
  it("gives the median, the spread and the long tasks", () => {
    const measure = measureOf(samples([5, 1, 3, 2, 4, 9, 7, 8, 6, 10], [0, 0, 60, 0, 0, 0, 0, 75.5, 0, 0]))
    expect(measure.time).toEqual({ runs: 10, median: 5.5, min: 1, max: 10, q1: 3.25, q3: 7.75 })
    expect(measure.longTasks).toBe(2)
    expect(measure.runsWithLongTasks).toBe(2)
    expect(measure.longestTaskMs).toBe(75.5)
  })
})

describe("BENCH.md", () => {
  it("says so plainly where the port is slower", () => {
    const result = resultOf([caseOf("first mount", samples(ten(10)), samples(ten(20)))])
    expect(slowerOrLarger(result)).toEqual(["SLOWER: first mount: port median 24.5 ms against 14.5 ms for the original (1.69x)."])
    expect(renderBenchMarkdown(result, "bun run bench")).toContain(
      "## Where the port is slower or larger\n\n- SLOWER: first mount: port median 24.5 ms against 14.5 ms for the original (1.69x)."
    )
  })

  it("says so plainly where the port is larger", () => {
    const result = resultOf([caseOf("first mount", samples(ten(10)), samples(ten(10)))], 1500)
    expect(slowerOrLarger(result)).toEqual([
      "LARGER: the minimal consumer bundle of the port is 1.5 kB gzip against 1.0 kB for the original (1.50x)."
    ])
  })

  it("says so plainly where the port has more long tasks", () => {
    const result = resultOf([caseOf("first mount", samples(ten(10)), samples(ten(1), [0, 80, 0, 90]))])
    expect(slowerOrLarger(result)).toEqual(["MORE LONG TASKS: first mount: port 2 against 0 for the original, over 10 runs."])
    expect(renderBenchMarkdown(result, "bun run bench")).toContain("2 in 2 of 10 runs, longest 90.0 ms")
  })

  it("says nowhere when the port is at or below the original everywhere", () => {
    const result = resultOf([caseOf("first mount", samples(ten(10)), samples(ten(10))), caseOf("typing", samples(ten(10)), samples(ten(2)))])
    expect(slowerOrLarger(result)).toEqual([])
    expect(renderBenchMarkdown(result, "bun run bench")).toContain("Nowhere: in every case the port's median is at or below the original's")
  })

  it("prints the median and the spread of every case, the bundle sizes and how it was measured", () => {
    const markdown = renderBenchMarkdown(
      resultOf([caseOf("first mount", samples(ten(10)), samples(ten(2)), "100 rows")]),
      "bun run bench"
    )
    expect(markdown).toContain("Written by `bun run bench`. Chromium 156.0.0.0, headless, 10 runs for each side of each case")
    expect(markdown).toContain(
      "| first mount (100 rows) | 14.5 | 10.0 to 19.0, middle half 12.3 to 16.8 | 6.50 | 2.00 to 11.0, middle half 4.25 to 8.75 | 0.45x | 0 | 0 |"
    )
    expect(markdown).toContain("| original | 1 | 4000 (4.0 kB) | 1000 (1.0 kB) |")
    expect(markdown).toContain("| port | 2 | 3000 (3.0 kB) | 900 (0.9 kB) |")
  })

  it("lists problems and says nothing was measured when no case ran", () => {
    const markdown = renderBenchMarkdown(resultOf([], 900, ['typing: the port side has no case named "typing"']), "bun run bench")
    expect(markdown).toContain('## Problems\n\n- typing: the port side has no case named "typing"')
    expect(markdown).toContain("Nothing was measured.")
  })
})
