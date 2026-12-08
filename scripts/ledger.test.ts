import { spawnSync } from "node:child_process"
import type { SpawnSyncReturns } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll, describe, expect, it } from "vitest"
import { compareRun, ranTests, verdictPasses } from "./ledger/compare.ts"
import { loadLedger, reasonProblem } from "./ledger/load.ts"
import { knownFailingClasses } from "./ledger/model.ts"
import type { LedgerEntry, RecordedModule, RecordedTest, RunRecord, TestState } from "./ledger/model.ts"
import { readmeHeading, readmeProblem, renderReadmeBody, withReadmeSection } from "./ledger/readme.ts"
import { entryToPaste, renderLedger, renderVerdict } from "./ledger/report.ts"
import { runLedgeredTests, vitestArguments } from "./ledger/run.ts"

const template = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

const sentence = "The port updates the count a microtask later than the original does."

const written = (extra: object = {}): object => ({
  file: "test/counter.test.ts",
  titles: ["Counter", "counts"],
  class: "timing-differs",
  reason: sentence,
  ...extra
})

const entriesOf = (...tests: ReadonlyArray<object>): ReadonlyArray<LedgerEntry> => {
  const ledger = loadLedger(JSON.stringify({ tests }))
  expect(ledger.problems).toEqual([])
  return ledger.entries
}

const ran = (titles: ReadonlyArray<string>, state: TestState, extra: Partial<RecordedTest> = {}): RecordedTest => ({
  titles,
  state,
  message: state === "failed" ? "expected 1 to be 2" : null,
  hookFailure: null,
  ...extra
})

const moduleOf = (file: string, tests: ReadonlyArray<RecordedTest>, errors: ReadonlyArray<string> = []): RecordedModule => ({
  file,
  project: "port",
  errors,
  tests
})

const record = (modules: ReadonlyArray<RecordedModule>, extra: Partial<RunRecord> = {}): RunRecord => ({
  reason: modules.some((module) => module.tests.some((test) => test.state === "failed")) ? "failed" : "passed",
  unhandledErrors: [],
  modules,
  ...extra
})

const counter = (state: TestState, extra: Partial<RecordedTest> = {}): RunRecord =>
  record([moduleOf("test/counter.test.ts", [ran(["Counter", "renders"], "passed"), ran(["Counter", "counts"], state, extra)])])

describe("known-failing.json", () => {
  it("is valid in this repository", () => {
    expect(loadLedger(readFileSync(path.join(template, "known-failing.json"), "utf8")).problems).toEqual([])
  })

  it("is valid without an entry", () => {
    expect(loadLedger('{ "tests": [] }')).toEqual({ entries: [], problems: [] })
  })

  it("reads the file, the title chain, the class and the reason of an entry", () => {
    expect(entriesOf(written(), written({ titles: ["Counter", "resets"], occurrence: 2, class: "other" }))).toEqual([
      { index: 0, file: "test/counter.test.ts", titles: ["Counter", "counts"], occurrence: 1, class: "timing-differs", reason: sentence },
      { index: 1, file: "test/counter.test.ts", titles: ["Counter", "resets"], occurrence: 2, class: "other", reason: sentence }
    ])
  })

  it.each(knownFailingClasses.map((name) => [name]))("accepts the class %s", (name) => {
    expect(loadLedger(JSON.stringify({ tests: [written({ class: name })] })).problems).toEqual([])
  })

  it.each([
    ["a missing file", undefined, "the file is missing"],
    ["text that is not JSON", "{ tests: [", "not valid JSON"],
    ["a bare list", "[]", "expected"],
    ["another field next to tests", JSON.stringify({ tests: [], note: "x" }), "no other field"]
  ])("rejects %s", (_name, source, detail) => {
    const ledger = loadLedger(source)
    expect(ledger.entries).toEqual([])
    expect(ledger.problems).toHaveLength(1)
    expect(ledger.problems[0]?.entry).toBeNull()
    expect(ledger.problems[0]?.detail).toContain(detail)
  })

  it.each([
    ["an entry that is not an object", "skip me", "an entry is an object"],
    ["an unknown field", written({ occurence: 2 }), 'unknown field "occurence"'],
    ["a missing file", written({ file: undefined }), "file must be the path"],
    ["an absolute file path", written({ file: "/work/test/counter.test.ts" }), "not an absolute path"],
    ["a file path with a drive letter", written({ file: "C:/test/counter.test.ts" }), "not an absolute path"],
    ["a file path that leaves the repository", written({ file: "../test/counter.test.ts" }), "plain path"],
    ["a file path with backslashes", written({ file: "test\\counter.test.ts" }), "forward slashes"],
    ["titles that are one string", written({ titles: "Counter counts" }), "full title chain"],
    ["an empty title chain", written({ titles: [] }), "full title chain"],
    ["an empty title", written({ titles: ["Counter", ""] }), "full title chain"],
    ["an occurrence of 0", written({ occurrence: 0 }), "whole number from 1"],
    ["a class outside the four", written({ class: "flaky" }), "class must be one of not-yet-ported, no-equivalent-in-effect-ui, timing-differs, other"],
    ["a missing class", written({ class: undefined }), "class must be one of"],
    ["a missing reason", written({ reason: undefined }), "reason must say"],
    ["a reason of two words", written({ reason: "Timing differs." }), "at least one full sentence"],
    ["a reason that is not a sentence: no capital", written({ reason: "the port updates the count later." }), "capital letter"],
    ["a reason that is not a sentence: no full stop", written({ reason: "The port updates the count later" }), "full stop"]
  ])("rejects %s and names the entry", (_name, entry, detail) => {
    const ledger = loadLedger(JSON.stringify({ tests: [written({ titles: ["Counter", "first"] }), entry] }))
    expect(ledger.entries).toHaveLength(1)
    expect(ledger.problems.map((problem) => problem.entry)).toEqual([1])
    expect(ledger.problems[0]?.detail).toContain(detail)
  })

  it("rejects an entry that lists the same test twice", () => {
    const ledger = loadLedger(JSON.stringify({ tests: [written(), written({ class: "other" }), written({ occurrence: 2 })] }))
    expect(ledger.entries.map((entry) => entry.index)).toEqual([0, 2])
    expect(ledger.problems).toEqual([{ entry: 1, detail: "lists the same test as tests[0]" }])
  })

  it("accepts a reason that starts with code and ends inside a bracket", () => {
    expect(reasonProblem("`useId` has no counterpart in Effect UI.")).toBeUndefined()
    expect(reasonProblem("Effect UI renders this later (after one microtask).")).toBeUndefined()
    expect(reasonProblem("Not ported yet.")).toContain("3 word(s)")
  })
})

describe("the failing tests of a run against the ledger", () => {
  it("passes when no test fails and the ledger is empty", () => {
    const verdict = compareRun(counter("passed"), [])
    expect(verdictPasses(verdict)).toBe(true)
    expect(verdict.counts).toEqual({ tests: 2, passed: 2, failing: 0, skipped: 0 })
  })

  it("passes when the failing tests are exactly the listed ones", () => {
    const entries = entriesOf(written())
    const verdict = compareRun(counter("failed"), entries)
    expect(verdictPasses(verdict)).toBe(true)
    expect(verdict.listedAndFailing).toEqual(entries)
    expect(verdict.counts).toEqual({ tests: 2, passed: 1, failing: 1, skipped: 0 })
  })

  it("fails for a failing test that is not listed, and names it", () => {
    const verdict = compareRun(counter("failed"), [])
    expect(verdictPasses(verdict)).toBe(false)
    expect(verdict.unlisted.map((test) => [test.file, test.titles])).toEqual([["test/counter.test.ts", ["Counter", "counts"]]])
    expect(renderVerdict(verdict, [], undefined)).toContain(
      "  failing and not listed in known-failing.json (1):\n    test/counter.test.ts › Counter › counts: expected 1 to be 2"
    )
  })

  it("fails for a failing test next to a listed one, so a ledger never covers more than it names", () => {
    const entries = entriesOf(written())
    const verdict = compareRun(
      record([moduleOf("test/counter.test.ts", [ran(["Counter", "renders"], "failed"), ran(["Counter", "counts"], "failed")])]),
      entries
    )
    expect(verdictPasses(verdict)).toBe(false)
    expect(verdict.unlisted.map((test) => test.titles)).toEqual([["Counter", "renders"]])
    expect(verdict.listedAndFailing).toEqual(entries)
  })

  it("fails for a listed test that passes, and names the stale entry", () => {
    const entries = entriesOf(written())
    const verdict = compareRun(counter("passed"), entries)
    expect(verdictPasses(verdict)).toBe(false)
    expect(verdict.stale).toEqual([{ entry: entries[0], state: "passed" }])
    expect(renderVerdict(verdict, entries, undefined)).toContain(
      "  listed in known-failing.json but not failing: a stale entry, remove it (1):\n    tests[0] test/counter.test.ts › Counter › counts: the test passed"
    )
  })

  it("fails for a listed test that is skipped, because a listed test must run and fail", () => {
    const entries = entriesOf(written())
    const verdict = compareRun(counter("skipped"), entries)
    expect(verdictPasses(verdict)).toBe(false)
    expect(verdict.stale).toEqual([{ entry: entries[0], state: "skipped" }])
    expect(renderVerdict(verdict, entries, undefined)).toContain("the test was skipped")
  })

  it.each([
    ["its title changed", written({ titles: ["Counter", "counts up"] })],
    ["its describe block is gone", written({ titles: ["counts"] })],
    ["its file is gone", written({ file: "test/gone.test.ts" })]
  ])("fails for a listed test that no longer exists: %s", (_name, entry) => {
    const entries = entriesOf(entry)
    const verdict = compareRun(counter("passed"), entries)
    expect(verdictPasses(verdict)).toBe(false)
    expect(verdict.gone).toEqual([{ entry: entries[0], sameTitles: 0 }])
    expect(renderVerdict(verdict, entries, undefined)).toContain("  listed in known-failing.json but no such test ran (1):\n    tests[0] ")
  })

  it("tells tests with the same title chain apart by the order they run in", () => {
    const twice = record([moduleOf("test/counter.test.ts", [ran(["Counter", "counts"], "passed"), ran(["Counter", "counts"], "failed")])])
    expect(ranTests(twice).map((test) => test.occurrence)).toEqual([1, 2])
    expect(verdictPasses(compareRun(twice, entriesOf(written({ occurrence: 2 }))))).toBe(true)
    const first = compareRun(twice, entriesOf(written()))
    expect(first.stale.map((stale) => stale.entry.occurrence)).toEqual([1])
    expect(first.unlisted.map((test) => test.occurrence)).toEqual([2])
    const third = compareRun(twice, entriesOf(written({ occurrence: 2 }), written({ occurrence: 3 })))
    expect(third.gone.map((gone) => [gone.entry.occurrence, gone.sameTitles])).toEqual([[3, 2]])
  })

  it("does not mix up the same titles in two files", () => {
    const run = record([
      moduleOf("test/counter.test.ts", [ran(["Counter", "counts"], "passed")]),
      moduleOf("test/other.test.ts", [ran(["Counter", "counts"], "failed")])
    ])
    const verdict = compareRun(run, entriesOf(written()))
    expect(verdict.stale).toHaveLength(1)
    expect(verdict.unlisted.map((test) => test.file)).toEqual(["test/other.test.ts"])
  })

  it("counts a test as failing when a hook around it failed, so it must be listed too", () => {
    const blocked = counter("skipped", { hookFailure: "hook broke" })
    const unlisted = compareRun(blocked, [])
    expect(unlisted.unlisted.map((test) => test.message)).toEqual(["a hook around it failed: hook broke"])
    expect(verdictPasses(unlisted)).toBe(false)
    expect(verdictPasses(compareRun(blocked, entriesOf(written())))).toBe(true)
    expect(verdictPasses(compareRun(counter("passed", { hookFailure: "after hook broke" }), []))).toBe(false)
  })

  it.each([
    [
      "a file that did not load",
      record([moduleOf("test/counter.test.ts", [ran(["Counter", "counts"], "passed")]), moduleOf("test/broken.test.ts", [], ["Cannot find module"])]),
      "test/broken.test.ts: the file did not load, so none of its tests ran: Cannot find module"
    ],
    ["an error outside any test", { ...counter("passed"), unhandledErrors: ["stray rejection"] }, "outside any test: unhandled error: stray rejection"],
    ["an interrupted run", { ...counter("passed"), reason: "interrupted" as const }, "the run: it was interrupted before every test had run"],
    ["a run without a test file", record([]), "the run: no test file was found"],
    ["a test that did not finish", counter("pending"), "test/counter.test.ts: Counter › counts: the test did not finish"]
  ])("fails for %s, which no entry can cover", (_name, run, line) => {
    const verdict = compareRun(run, [])
    expect(verdictPasses(verdict)).toBe(false)
    expect(renderVerdict(verdict, [], undefined)).toContain(`  failed outside a test, which no entry can cover (1):\n    ${line}`)
  })

  it("fails for a test marked only, even when that test is listed", () => {
    const only = counter("failed", { message: "[Vitest] Unexpected .only modifier. Remove it or pass --allowOnly argument to bypass this error" })
    const verdict = compareRun(only, entriesOf(written()))
    expect(verdict.unlisted).toEqual([])
    expect(verdictPasses(verdict)).toBe(false)
    expect(verdict.otherFailures[0]?.message).toContain("marked only")
  })
})

describe("what every run prints", () => {
  it("prints the count and the list of known-failing tests when the run passes", () => {
    const entries = entriesOf(written(), written({ titles: ["Counter", "resets"], occurrence: 2, class: "not-yet-ported" }))
    const run = record([
      moduleOf("test/counter.test.ts", [
        ran(["Counter", "counts"], "failed"),
        ran(["Counter", "resets"], "passed"),
        ran(["Counter", "resets"], "failed"),
        ran(["Counter", "waits"], "skipped")
      ])
    ])
    expect(renderVerdict(compareRun(run, entries), entries, undefined)).toBe(
      [
        "known-failing.json: 2 known-failing test(s). Each is a debt, not a pass:",
        "  1. test/counter.test.ts › Counter › counts",
        `     timing-differs: ${sentence}`,
        "  2. test/counter.test.ts › Counter › resets (#2)",
        `     not-yet-ported: ${sentence}`,
        "test: 4 tests: 1 passed, 2 failing, 1 skipped",
        "test: PASS; the 2 failing test(s) are exactly the 2 listed in known-failing.json"
      ].join("\n")
    )
  })

  it("prints a count of 0 when the ledger is empty", () => {
    expect(renderVerdict(compareRun(counter("passed"), []), [], undefined)).toBe(
      [
        "known-failing.json: 0 known-failing test(s)",
        "test: 2 tests: 2 passed, 0 failing, 0 skipped",
        "test: PASS; no test fails and known-failing.json is empty"
      ].join("\n")
    )
  })

  it("prints the counts of each project when there is more than one, so the port's own number is there", () => {
    const run = record([
      moduleOf("test/counter.test.ts", [ran(["Counter", "counts"], "failed"), ran(["Counter", "renders"], "passed")]),
      { ...moduleOf("scripts/kit.test.ts", [ran(["kit"], "passed"), ran(["waits"], "skipped")]), project: "kit" }
    ])
    const entries = entriesOf(written())
    expect(renderVerdict(compareRun(run, entries), entries, undefined)).toContain(
      [
        "test: 4 tests: 2 passed, 1 failing, 1 skipped",
        "  port: 2 tests: 1 passed, 1 failing, 0 skipped",
        "  kit: 2 tests: 1 passed, 0 failing, 1 skipped"
      ].join("\n")
    )
  })

  it("prints an entry to paste for each failing test that is not listed, which is not valid until it has a class and a reason", () => {
    const twice = record([moduleOf("test/counter.test.ts", [ran(["Counter", "counts"], "passed"), ran(["Counter", "counts"], "failed")])])
    const verdict = compareRun(twice, [])
    const line = '{"file":"test/counter.test.ts","titles":["Counter","counts"],"occurrence":2,"class":"REPLACE","reason":"REPLACE"}'
    expect(verdict.unlisted.map(entryToPaste)).toEqual([line])
    expect(renderVerdict(verdict, [], undefined)).toContain(
      `  to keep one failing, add its entry to known-failing.json with a class and a reason of your own:\n    ${line}`
    )
    const pasted = loadLedger(`{ "tests": [${line}] }`)
    expect(pasted.entries).toEqual([])
    expect(pasted.problems.map((problem) => problem.entry)).toEqual([0, 0])
    const completed = entriesOf({ ...JSON.parse(line), class: "other", reason: sentence })
    expect(verdictPasses(compareRun(twice, completed))).toBe(true)
  })

  it("prints the count and the list when the run fails too", () => {
    const entries = entriesOf(written())
    const text = renderVerdict(compareRun(counter("passed"), entries), entries, undefined)
    expect(text).toContain(renderLedger(entries))
    expect(text).toContain("test: FAIL")
    expect(text).not.toContain("PASS")
  })
})

describe('the README section "Upstream tests that fail"', () => {
  const readme = (body: string): string => `# name\n\n## What is missing\n\nNothing known.\n\n${readmeHeading}\n\n${body}\n\n## Known differences\n\nNone.\n`

  it("says that nothing fails when the ledger is empty", () => {
    expect(renderReadmeBody([])).toBe("None: every test that `bun run test` runs passes, and `known-failing.json` is empty.")
    expect(readmeProblem(readme(renderReadmeBody([])), [])).toBeUndefined()
  })

  it("names every listed test with its file, class and reason", () => {
    const entries = entriesOf(written(), written({ titles: ["a | b", "resets"], occurrence: 2, class: "other" }))
    const body = renderReadmeBody(entries)
    expect(body).toContain("2 tests fail in this port.")
    expect(body).toContain("Each entry is a debt, not a pass.")
    expect(body).toContain(`| \`test/counter.test.ts\` | Counter › counts | timing-differs | ${sentence} |`)
    expect(body).toContain(`| \`test/counter.test.ts\` | a \\| b › resets (#2) | other | ${sentence} |`)
    expect(renderReadmeBody(entries.slice(0, 1))).toContain("1 test fails in this port. It runs on every `bun run test` and stays red")
    expect(readmeProblem(readme(body), entries)).toBeUndefined()
  })

  it.each([
    ["names no test while one is listed", () => renderReadmeBody([]), () => entriesOf(written())],
    ["names a test that is no longer listed", () => renderReadmeBody(entriesOf(written())), () => []],
    ["names another test", () => renderReadmeBody(entriesOf(written({ titles: ["Counter", "resets"] }))), () => entriesOf(written())],
    ["gives another reason", () => renderReadmeBody(entriesOf(written({ reason: "The port does this for another reason entirely." }))), () => entriesOf(written())],
    ["was left as a placeholder", () => "REPLACE", () => []]
  ])("fails when the section %s", (_name, body, entries) => {
    expect(readmeProblem(readme(body()), entries())).toContain(
      'README.md: the section "Upstream tests that fail" does not name the'
    )
  })

  it("fails when the README or the section is missing", () => {
    expect(readmeProblem(undefined, [])).toContain("README.md is missing")
    expect(readmeProblem("# name\n\n## Known differences\n", [])).toContain('README.md has no section "## Upstream tests that fail"')
    expect(withReadmeSection("# name\n", [])).toBeUndefined()
  })

  it("rewrites the section and leaves the rest of the README as it was", () => {
    const entries = entriesOf(written())
    const before = readme("REPLACE")
    const after = withReadmeSection(before, entries)
    expect(after).toBe(readme(renderReadmeBody(entries)))
    expect(readmeProblem(after, entries)).toBeUndefined()
    expect(withReadmeSection(after ?? "", entries)).toBe(after)
    expect(withReadmeSection(`# name\n\n${readmeHeading}\n`, [])).toBe(`# name\n\n${readmeHeading}\n\n${renderReadmeBody([])}\n`)
  })
})

describe("bun run test on a repository", () => {
  const roots: Array<string> = []

  afterAll(() => {
    for (const root of roots) {
      rmSync(root, { recursive: true, force: true })
    }
  })

  const passing = "import { expect, it } from 'vitest'\n\nit('adds', () => {\n  expect(1 + 1).toBe(2)\n})\n"
  const mixed = [
    "import { describe, expect, it } from 'vitest'",
    "",
    "describe('Counter', () => {",
    "  it('renders', () => {",
    "    expect(1).toBe(1)",
    "  })",
    "",
    "  it('counts', () => {",
    "    expect(1).toBe(2)",
    "  })",
    "})",
    ""
  ].join("\n")
  const readmeFor = (tests: ReadonlyArray<object>): string =>
    `# fixture\n\n${readmeHeading}\n\n${renderReadmeBody(loadLedger(JSON.stringify({ tests })).entries)}\n`

  const repository = (files: Record<string, string>, tests: ReadonlyArray<object>, readme = readmeFor(tests)): string => {
    const root = mkdtempSync(path.join(tmpdir(), "ledger-fixture-"))
    roots.push(root)
    symlinkSync(path.join(template, "node_modules"), path.join(root, "node_modules"), "dir")
    const all: Record<string, string> = {
      "vitest.config.ts": 'export default { test: { include: ["test/**/*.test.ts"] } }\n',
      "known-failing.json": `${JSON.stringify({ tests }, null, 2)}\n`,
      "README.md": readme,
      ...files
    }
    for (const [name, content] of Object.entries(all)) {
      const target = path.join(root, name)
      mkdirSync(path.dirname(target), { recursive: true })
      writeFileSync(target, content)
    }
    return root
  }

  const digest = (root: string): Record<string, string> =>
    Object.fromEntries(
      readdirSync(path.join(root, "test"))
        .sort()
        .map((name) => [name, createHash("sha256").update(readFileSync(path.join(root, "test", name))).digest("hex")])
    )

  const runIn = (root: string): ReturnType<typeof runLedgeredTests> => runLedgeredTests({ root, showVitest: false })

  it("passes with an empty ledger when every test passes", () => {
    const result = runIn(repository({ "test/sum.test.ts": passing }, []))
    expect(result.text).toContain("known-failing.json: 0 known-failing test(s)")
    expect(result.text).toContain("test: PASS; no test fails and known-failing.json is empty")
    expect(result.passed).toBe(true)
  })

  it("fails for a failing test that is not listed and names it", () => {
    const result = runIn(repository({ "test/sum.test.ts": passing, "test/counter.test.ts": mixed }, []))
    expect(result.passed).toBe(false)
    expect(result.text).toContain("failing and not listed in known-failing.json (1):\n    test/counter.test.ts › Counter › counts: expected 1 to be 2")
  })

  it("passes when the failing test is listed, runs every test, skips none and changes no test file", () => {
    const root = repository({ "test/sum.test.ts": passing, "test/counter.test.ts": mixed }, [written()])
    const before = digest(root)
    const result = runIn(root)
    expect(result.text).toContain("known-failing.json: 1 known-failing test(s). Each is a debt, not a pass:")
    expect(result.text).toContain(`  1. test/counter.test.ts › Counter › counts\n     timing-differs: ${sentence}`)
    expect(result.text).toContain("test: 3 tests: 2 passed, 1 failing, 0 skipped")
    expect(result.passed).toBe(true)
    expect(digest(root)).toEqual(before)
    expect(Object.keys(before)).toEqual(["counter.test.ts", "sum.test.ts"])
  })

  it("starts vitest without a filter, an exclusion, a bail or a pass on no tests", () => {
    const used = vitestArguments()
    expect(used.map((argument) => (argument.startsWith("--reporter=/") ? "--reporter=<ledger reporter>" : argument))).toEqual([
      "run",
      "--reporter=default",
      "--reporter=<ledger reporter>",
      "--allowOnly=false"
    ])
  })

  it("fails for a listed test that passes now", () => {
    const fixed = mixed.replace("expect(1).toBe(2)", "expect(2).toBe(2)")
    const result = runIn(repository({ "test/counter.test.ts": fixed }, [written()]))
    expect(result.passed).toBe(false)
    expect(result.text).toContain("a stale entry, remove it (1):\n    tests[0] test/counter.test.ts › Counter › counts: the test passed")
  })

  it("fails for a listed test that was switched off instead of left failing", () => {
    const switchedOff = mixed.replace("it('counts'", "it.skip('counts'")
    const result = runIn(repository({ "test/counter.test.ts": switchedOff }, [written()]))
    expect(result.passed).toBe(false)
    expect(result.text).toContain("tests[0] test/counter.test.ts › Counter › counts: the test was skipped")
  })

  it("fails for a listed test that no longer exists", () => {
    const result = runIn(repository({ "test/sum.test.ts": passing }, [written()]))
    expect(result.passed).toBe(false)
    expect(result.text).toContain("listed in known-failing.json but no such test ran (1):\n    tests[0] test/counter.test.ts › Counter › counts")
  })

  it("fails for a test marked only, which would keep the other tests from running", () => {
    const only = mixed.replace("it('renders'", "it.only('renders'")
    const result = runIn(repository({ "test/counter.test.ts": only }, []))
    expect(result.passed).toBe(false)
    expect(result.text).toContain("the test is marked only")
  })

  it("fails for a test file that does not load, whatever the ledger says", () => {
    const result = runIn(repository({ "test/sum.test.ts": passing, "test/broken.test.ts": `import './nowhere'\n${passing}` }, []))
    expect(result.passed).toBe(false)
    expect(result.text).toContain("test/broken.test.ts: the file did not load, so none of its tests ran")
  })

  it("fails without running a test when the ledger is not valid", () => {
    const result = runIn(repository({ "test/counter.test.ts": mixed }, [written({ reason: "Later." })]))
    expect(result.passed).toBe(false)
    expect(result.verdict).toBeUndefined()
    expect(result.text).toContain("known-failing.json is not valid, so no test was run\n  known-failing.json tests[0]: the reason has 1 word(s)")
  })

  it("fails when the README does not name the listed tests", () => {
    const result = runIn(repository({ "test/counter.test.ts": mixed }, [written()], readmeFor([])))
    expect(result.passed).toBe(false)
    expect(result.text).toContain('README.md: the section "Upstream tests that fail" does not name the 1 test(s) in known-failing.json')
  })

  it("exits with 0, 1 or 2 from the command line and prints the list each time it runs", () => {
    const script = path.join(template, "scripts/test.ts")
    const command = (root: string, ...extra: ReadonlyArray<string>): SpawnSyncReturns<string> =>
      spawnSync(process.execPath, [script, "--root", root, ...extra], { encoding: "utf8" })
    const listed = repository({ "test/counter.test.ts": mixed }, [written()])
    const green = command(listed)
    expect(green.status).toBe(0)
    expect(green.stdout).toContain("known-failing.json: 1 known-failing test(s)")
    const red = command(repository({ "test/counter.test.ts": mixed }, []))
    expect(red.status).toBe(1)
    expect(red.stderr).toContain("known-failing.json: 0 known-failing test(s)")
    expect(red.stderr).toContain("test: FAIL")
    const refused = command(listed, "--project", "port")
    expect(refused.status).toBe(2)
    expect(refused.stderr).toContain("bun run test takes no argument")
  })
})
