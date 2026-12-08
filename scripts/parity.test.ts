import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll, describe, expect, it } from "vitest"
import type { ParityReport, ProblemKind } from "./parity/model.ts"
import { parseSources } from "./parity/parse.ts"
import { assignEntries, chainMatches, titlePattern } from "./parity/known-failing.ts"
import { defaultOptions, runParity } from "./parity/run.ts"

const roots: Array<string> = []

afterAll(() => {
  for (const root of roots) {
    rmSync(root, { recursive: true, force: true })
  }
})

const fixture = (files: Record<string, string | object>): string => {
  const root = mkdtempSync(path.join(tmpdir(), "parity-fixture-"))
  roots.push(root)
  for (const [name, content] of Object.entries({ "known-failing.json": { tests: [] }, ...files })) {
    const target = path.join(root, name)
    mkdirSync(path.dirname(target), { recursive: true })
    writeFileSync(target, typeof content === "string" ? content : JSON.stringify(content, null, 2))
  }
  return root
}

const run = (files: Record<string, string | object>): ParityReport => runParity(defaultOptions(fixture(files)))

const kinds = (report: ParityReport): Array<ProblemKind> => report.problems.map((problem) => problem.kind)

const original = [
  "import { render, screen } from '@testing-library/react'",
  "import { Dialog } from '../src'",
  "",
  "describe('Dialog', () => {",
  "  it('opens', () => {",
  "    render(<Dialog open />)",
  "    expect(screen.getByRole('dialog')).toBeTruthy()",
  "    expect(document.body.dataset.open).toBe('true')",
  "  })",
  "",
  "  it('closes on escape', () => {",
  "    render(<Dialog open />)",
  "    expect(screen.queryByRole('dialog')).toBeNull()",
  "  })",
  "})",
  ""
].join("\n")

const faithful = original
  .replace("'@testing-library/react'", "'../harness'")
  .replace("import { Dialog } from '../src'", "import { Dialog } from '../src/index'")

describe("a faithful port", () => {
  it("passes when only the import lines differ", () => {
    const report = run({ "upstream/dialog.test.tsx": original, "test/dialog.test.tsx": faithful })
    expect(report.problems).toEqual([])
    expect(report.totals).toMatchObject({ upstreamFiles: 1, upstreamTests: 2, ported: 2, adapted: 0, missing: 0 })
    expect(report.files[0]).toMatchObject({ upstreamLines: 15, unchangedLines: 13, outsideChanged: false })
  })

  it("passes through the command line with exit code 0 and writes both reports without an absolute path", () => {
    const root = fixture({ "upstream/dialog.test.tsx": original, "test/dialog.test.tsx": faithful })
    const script = fileURLToPath(new URL("parity.ts", import.meta.url))
    const result = spawnSync(process.execPath, [script, "--root", root], { encoding: "utf8" })
    expect(result.status).toBe(0)
    expect(result.stdout).toContain("parity: PASS")
    const markdown = readFileSync(path.join(root, "PARITY.md"), "utf8")
    const json = readFileSync(path.join(root, "parity.json"), "utf8")
    expect(markdown).toContain("Result: **PASS**")
    expect(markdown).toContain("`upstream/dialog.test.tsx`")
    expect(markdown).not.toContain(root)
    expect(json).not.toContain(root)
    expect(JSON.parse(json).totals.ported).toBe(2)
  })

  it("writes the same bytes on a second run", () => {
    const root = fixture({ "upstream/dialog.test.tsx": original, "test/dialog.test.tsx": faithful })
    runParity(defaultOptions(root))
    const first = readFileSync(path.join(root, "PARITY.md"), "utf8") + readFileSync(path.join(root, "parity.json"), "utf8")
    runParity(defaultOptions(root))
    const second = readFileSync(path.join(root, "PARITY.md"), "utf8") + readFileSync(path.join(root, "parity.json"), "utf8")
    expect(second).toBe(first)
  })

  it("pairs a file whose script extension changed", () => {
    const plain = "it('adds', () => { expect(1 + 1).toBe(2) })\n"
    const report = run({ "upstream/sum.test.tsx": plain, "test/sum.test.ts": plain })
    expect(report.problems).toEqual([])
    expect(report.files[0]?.portFile).toBe("test/sum.test.ts")
  })

  it("pairs tests with the same titles by order of appearance", () => {
    const twice = "it('same', () => { expect(1).toBe(1) })\nit('same', () => { expect(2).toBe(2); expect(3).toBe(3) })\n"
    const report = run({ "upstream/a.test.ts": twice, "test/a.test.ts": twice })
    expect(report.problems).toEqual([])
    expect(report.files[0]?.tests.map((test) => [test.occurrence, test.upstreamExpects])).toEqual([
      [0, 1],
      [1, 2]
    ])
  })

  it("lists test files that exist only in the port without failing", () => {
    const report = run({
      "upstream/dialog.test.tsx": original,
      "test/dialog.test.tsx": faithful,
      "test/own.test.ts": "it('extra', () => { expect(1).toBe(1) })\n"
    })
    expect(report.problems).toEqual([])
    expect(report.portOnlyFiles).toEqual([{ file: "test/own.test.ts", tests: 1 }])
    expect(report.totals.extraPortTests).toBe(1)
  })
})

describe("a tree without original tests", () => {
  it("fails, because nothing holds the port to the original", () => {
    const report = run({ "test/own.test.ts": "it('extra', () => { expect(1).toBe(1) })\n" })
    expect(report.problems.map((problem) => [problem.kind, problem.file])).toEqual([["no-originals", "upstream"]])
  })

  it("fails when the originals hold helpers only", () => {
    const report = run({ "upstream/helpers.ts": "export const one = 1\n", "test/helpers.ts": "export const one = 1\n" })
    expect(report.problems.map((problem) => problem.kind)).toEqual(["no-originals"])
  })
})

describe("a missing counterpart", () => {
  it("fails when the file is absent", () => {
    const root = fixture({ "upstream/dialog.test.tsx": original })
    const script = fileURLToPath(new URL("parity.ts", import.meta.url))
    const result = spawnSync(process.execPath, [script, "--root", root], { encoding: "utf8" })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain("missing: upstream/dialog.test.tsx › Dialog › opens: no file at test/dialog.test.tsx")
    expect(readFileSync(path.join(root, "PARITY.md"), "utf8")).toContain("Result: **FAIL**")
  })

  it("fails when a test title changed", () => {
    const report = run({
      "upstream/dialog.test.tsx": original,
      "test/dialog.test.tsx": faithful.replace("'closes on escape'", "'closes'")
    })
    expect(kinds(report)).toEqual(["missing"])
    expect(report.totals).toMatchObject({ ported: 1, missing: 1, extraPortTests: 1 })
  })

  it("fails when a describe title changed", () => {
    const report = run({ "upstream/dialog.test.tsx": original, "test/dialog.test.tsx": faithful.replace("'Dialog'", "'Modal'") })
    expect(kinds(report)).toEqual(["missing", "missing"])
  })
})

describe("a ported test that does not run", () => {
  const skipped: Array<[string, string, string]> = [
    ["it.skip", "it('opens', () => {", "it.skip('opens', () => {"],
    ["xit", "it('opens', () => {", "xit('opens', () => {"],
    ["test.fixme", "it('opens', () => {", "it.fixme('opens', () => {"],
    ["it.fails", "it('opens', () => {", "it.fails('opens', () => {"],
    ["it.skipIf", "it('opens', () => {", "it.skipIf(true)('opens', () => {"],
    ["it.runIf", "it('opens', () => {", "it.runIf(false)('opens', () => {"],
    ["a skip option", "it('opens', () => {", "it('opens', { skip: true }, () => {"],
    ["describe.skip", "describe('Dialog', () => {", "describe.skip('Dialog', () => {"],
    ["a skip while running", "    render(<Dialog open />)\n    expect(screen.getByRole", "    ctx.skip()\n    expect(screen.getByRole"]
  ]

  it.each(skipped)("fails for %s", (_name, from, to) => {
    const report = run({
      "upstream/dialog.test.tsx": original,
      "test/dialog.test.tsx": faithful.replace(from, to),
      "parity.overrides.json": { overrides: [{ kind: "adapted", file: "upstream/dialog.test.tsx", reason: "fixture" }] }
    })
    expect(kinds(report)).toContain("skipped")
  })

  it("fails for a todo", () => {
    const report = run({
      "upstream/a.test.ts": "it('works', () => { expect(1).toBe(1) })\n",
      "test/a.test.ts": "it.todo('works')\n",
      "parity.overrides.json": { overrides: [{ kind: "adapted", file: "upstream/a.test.ts", reason: "fixture" }] }
    })
    expect(kinds(report)).toEqual(["skipped", "fewer-expects"])
  })

  it("fails for only, which stops the other tests", () => {
    const report = run({
      "upstream/dialog.test.tsx": original,
      "test/dialog.test.tsx": faithful.replace("it('opens'", "it.only('opens'"),
      "parity.overrides.json": { overrides: [{ kind: "adapted", file: "upstream/dialog.test.tsx", reason: "fixture" }] }
    })
    expect(kinds(report)).toEqual(["only"])
  })

  it("accepts a test that the original skips in the same way, and counts it", () => {
    const withSkip = original.replace("it('opens'", "it.skip('opens'")
    const report = run({ "upstream/dialog.test.tsx": withSkip, "test/dialog.test.tsx": withSkip })
    expect(report.problems).toEqual([])
    expect(report.totals.skippedUpstream).toBe(1)
  })
})

describe("fewer expect calls", () => {
  const fewer = faithful.replace("    expect(document.body.dataset.open).toBe('true')\n", "")
  const adapted = { kind: "adapted", file: "upstream/dialog.test.tsx", reason: "fixture" }

  it("fails without a recorded reason", () => {
    const report = run({
      "upstream/dialog.test.tsx": original,
      "test/dialog.test.tsx": fewer,
      "parity.overrides.json": { overrides: [adapted] }
    })
    expect(kinds(report)).toEqual(["fewer-expects"])
    expect(report.problems[0]?.detail).toContain("1 expect call(s) against 2 upstream")
  })

  it("passes with a recorded reason and lists it", () => {
    const root = fixture({
      "upstream/dialog.test.tsx": original,
      "test/dialog.test.tsx": fewer,
      "parity.overrides.json": {
        overrides: [
          adapted,
          {
            kind: "fewer-expects",
            file: "upstream/dialog.test.tsx",
            describe: ["Dialog"],
            test: "opens",
            reason: "the body dataset is a React portal detail"
          }
        ]
      }
    })
    const report = runParity(defaultOptions(root))
    expect(report.problems).toEqual([])
    expect(report.totals.fewerExpectsWithReason).toBe(1)
    expect(readFileSync(path.join(root, "PARITY.md"), "utf8")).toContain("the body dataset is a React portal detail")
  })

  it("counts each-table rows, so a dropped row fails", () => {
    const upstream = "it.each([1, 2, 3])('is positive %s', (n) => { expect(n).toBeGreaterThan(0) })\n"
    const report = run({
      "upstream/a.test.ts": upstream,
      "test/a.test.ts": upstream.replace("[1, 2, 3]", "[1, 2]"),
      "parity.overrides.json": { overrides: [{ kind: "adapted", file: "upstream/a.test.ts", reason: "fixture" }] }
    })
    expect(kinds(report)).toEqual(["fewer-expects"])
    expect(report.problems[0]?.detail).toContain("2 expect call(s) against 3 upstream")
  })

  it("does not count asymmetric matchers, and counts soft, poll and type assertions", () => {
    const parsed = parseSources(
      new Map([
        [
          "a.test.ts",
          [
            "it('counts', async () => {",
            "  expect(a).toEqual(expect.objectContaining({ b: expect.any(Number) }))",
            "  expect.soft(a).toBe(1)",
            "  await expect.poll(() => a).toBe(1)",
            "  expectTypeOf(a).toEqualTypeOf<number>()",
            "  assert.equal(a, 1)",
            "  expect.assertions(3)",
            "  ;[1].forEach((n) => { expect(n).toBe(1) })",
            "})"
          ].join("\n")
        ]
      ])
    )
    expect(parsed.get("a.test.ts")?.tests[0]?.expects).toBe(6)
  })
})

describe("an adapted test", () => {
  const rewritten = faithful.replace("    render(<Dialog open />)\n    expect(screen.getByRole", "    mount(Dialog, { open: true })\n    expect(screen.getByRole")

  it("fails when the test differs from the original and no reason is recorded", () => {
    const report = run({ "upstream/dialog.test.tsx": original, "test/dialog.test.tsx": rewritten })
    expect(kinds(report)).toEqual(["adapted-without-reason"])
    expect(report.totals).toMatchObject({ ported: 1, adapted: 1 })
  })

  it.each([
    ["the file", {}],
    ["a describe block", { describe: ["Dialog"] }],
    ["one test", { describe: ["Dialog"], test: "opens" }]
  ])("passes with a reason recorded for %s", (_scope, scope) => {
    const report = run({
      "upstream/dialog.test.tsx": original,
      "test/dialog.test.tsx": rewritten,
      "parity.overrides.json": {
        overrides: [{ kind: "adapted", file: "upstream/dialog.test.tsx", ...scope, reason: "render became mount" }]
      }
    })
    expect(report.problems).toEqual([])
    expect(report.files[0]?.tests[0]).toMatchObject({ status: "adapted", reason: "render became mount", bodyChanged: true })
  })

  it("treats every test of a file as adapted when code outside the tests changed", () => {
    const withHook = original.replace("describe('Dialog', () => {", "describe('Dialog', () => {\n  beforeEach(() => { setup() })")
    const report = run({
      "upstream/dialog.test.tsx": withHook,
      "test/dialog.test.tsx": withHook.replace("setup()", "setupPort()")
    })
    expect(kinds(report)).toEqual(["adapted-without-reason", "adapted-without-reason"])
    expect(report.files[0]?.outsideChanged).toBe(true)
  })

  it("does not treat the other tests as adapted when a not-applicable test or an emptied describe block is left out", () => {
    const upstream = `${original}describe('StrictMode', () => {\n  it('mounts twice', () => { expect(1).toBe(1) })\n})\n`
    const report = run({
      "upstream/dialog.test.tsx": upstream,
      "test/dialog.test.tsx": faithful,
      "parity.overrides.json": {
        overrides: [
          {
            kind: "not-applicable",
            file: "upstream/dialog.test.tsx",
            describe: ["StrictMode"],
            concept: "strict-mode",
            reason: "double invocation exists only in React"
          }
        ]
      }
    })
    expect(report.problems).toEqual([])
    expect(report.totals).toMatchObject({ ported: 2, notApplicable: 1, adapted: 0 })
  })
})

describe("not-applicable and not-exposed", () => {
  it("accepts not-exposed for a whole folder and names the API", () => {
    const root = fixture({
      "upstream/dialog.test.tsx": original,
      "test/dialog.test.tsx": faithful,
      "upstream/accordion/a.test.tsx": "it('a', () => { expect(1).toBe(1) })\n",
      "upstream/accordion/b.test.tsx": "it('b', () => { expect(1).toBe(1) })\n",
      "parity.overrides.json": { overrides: [{ kind: "not-exposed", file: "upstream/accordion/", api: "Accordion" }] }
    })
    const report = runParity(defaultOptions(root))
    expect(report.problems).toEqual([])
    expect(report.totals).toMatchObject({ ported: 2, notExposed: 2 })
    expect(readFileSync(path.join(root, "PARITY.md"), "utf8")).toContain("`Accordion`")
  })

  it("fails when an override says a test is not ported but the port has it", () => {
    const report = run({
      "upstream/dialog.test.tsx": original,
      "test/dialog.test.tsx": faithful,
      "parity.overrides.json": { overrides: [{ kind: "not-exposed", file: "upstream/dialog.test.tsx", api: "Dialog" }] }
    })
    expect(kinds(report)).toEqual(["contradicted-override", "contradicted-override"])
  })

  it.each([
    ["not-applicable without a concept", { kind: "not-applicable", file: "upstream/dialog.test.tsx", reason: "hard to port" }],
    ["not-applicable with an unknown concept", { kind: "not-applicable", file: "upstream/dialog.test.tsx", concept: "hard", reason: "x" }],
    ["not-exposed without an API name", { kind: "not-exposed", file: "upstream/dialog.test.tsx" }],
    ["adapted without a reason", { kind: "adapted", file: "upstream/dialog.test.tsx", reason: " " }],
    ["an unknown kind", { kind: "skip", file: "upstream/dialog.test.tsx", reason: "x" }],
    ["an unknown key", { kind: "adapted", file: "upstream/dialog.test.tsx", reason: "x", because: "y" }],
    ["an absolute path", { kind: "adapted", file: "/upstream/dialog.test.tsx", reason: "x" }]
  ])("rejects %s", (_name, override) => {
    const report = run({
      "upstream/dialog.test.tsx": original,
      "test/dialog.test.tsx": faithful,
      "parity.overrides.json": { overrides: [override] }
    })
    expect(kinds(report)).toEqual(["invalid-override"])
  })

  it("rejects an overrides file that is not JSON", () => {
    const report = run({
      "upstream/dialog.test.tsx": original,
      "test/dialog.test.tsx": faithful,
      "parity.overrides.json": "{ overrides: ["
    })
    expect(kinds(report)).toEqual(["invalid-override"])
  })
})

describe("a stale override", () => {
  it.each([
    ["a file that does not exist", { file: "upstream/gone.test.tsx" }],
    ["a describe block that does not exist", { file: "upstream/dialog.test.tsx", describe: ["Popover"] }],
    ["a test that does not exist", { file: "upstream/dialog.test.tsx", describe: ["Dialog"], test: "renamed" }]
  ])("fails for %s", (_name, scope) => {
    const report = run({
      "upstream/dialog.test.tsx": original,
      "test/dialog.test.tsx": faithful,
      "parity.overrides.json": { overrides: [{ kind: "adapted", ...scope, reason: "x" }] }
    })
    expect(kinds(report)).toEqual(["stale-override"])
  })
})

describe("test declarations the parser understands", () => {
  const titles = (source: string, name = "a.test.tsx"): Array<string> =>
    (parseSources(new Map([[name, source]])).get(name)?.tests ?? []).map((test) => [...test.describes, test.title].join(" > "))

  it("reads each, template-literal titles, concatenated titles and titles that are expressions", () => {
    const source = [
      "describe.each([['a'], ['b']])('group %s', (name) => {",
      "  it.each`",
      "    a    | b",
      "    ${1} | ${2}",
      "    ${3} | ${4}",
      "  `('adds $a and $b', ({ a, b }) => { expect(a + b).toBeGreaterThan(0) })",
      "  test(`renders ${name} twice`, () => {})",
      "  it('joins ' + 'titles', () => {})",
      "  it(Component.displayName, () => {})",
      "})"
    ].join("\n")
    const parsed = parseSources(new Map([["a.test.ts", source]])).get("a.test.ts")
    expect(parsed?.syntaxErrors).toBe(0)
    expect(parsed?.tests.map((test) => [test.title, test.cases, test.dynamicCases])).toEqual([
      ["adds $a and $b", 4, false],
      ["renders ${name} twice", 2, false],
      ["joins titles", 2, false],
      ["{Component.displayName}", 2, false]
    ])
  })

  it("marks an each table it cannot count, and then compares plain expect counts", () => {
    const upstream = "it.each(cases)('works %s', (c) => { expect(c).toBeTruthy(); expect(c).toBeDefined() })\n"
    const report = run({ "upstream/a.test.ts": upstream, "test/a.test.ts": upstream })
    expect(report.problems).toEqual([])
    expect(report.files[0]?.tests[0]).toMatchObject({ upstreamExpects: 2, portExpects: 2 })
  })

  it("reads Playwright specs and ignores hooks, steps and configuration", () => {
    const source = [
      "import { test, expect } from '@playwright/test'",
      "test.describe.configure({ mode: 'serial' })",
      "test.beforeEach(async ({ page }) => { await page.goto('/') })",
      "test.use({ viewport: { width: 600, height: 400 } })",
      "test.describe('toasts', () => {",
      "  test('shows a toast', async ({ page }) => {",
      "    await test.step('click', async () => { await page.click('button') })",
      "    await expect(page.locator('[data-sonner-toast]')).toHaveCount(1)",
      "  })",
      "  test.describe.serial('ordering', () => {",
      "    test.skip('is stacked', async () => {})",
      "  })",
      "})",
      "test('top level', async ({ page }) => {",
      "  test.skip(process.env.CI === 'true', 'flaky on CI')",
      "  await expect(page).toHaveTitle('x')",
      "})"
    ].join("\n")
    const parsed = parseSources(new Map([["basic.spec.ts", source]])).get("basic.spec.ts")
    expect(parsed?.tests.map((test) => [[...test.describes, test.title].join(" > "), test.expects, test.skips, test.runtimeSkips])).toEqual([
      ["toasts > shows a toast", 1, [], 0],
      ["toasts > ordering > is stacked", 0, ["skip"], 0],
      ["top level", 1, [], 1]
    ])
  })

  it("fails a Playwright spec whose port adds a conditional skip for a whole describe block", () => {
    const upstream = "test.describe('panel', () => {\n  test('drags', async ({ page }) => { await expect(page).toHaveTitle('x') })\n})\n"
    const report = run({
      "upstream/e2e/panel.spec.ts": upstream,
      "test/e2e/panel.spec.ts": upstream.replace("test('drags'", "test.skip(({ browserName }) => browserName === 'chromium', 'slow')\n  test('drags'"),
      "parity.overrides.json": { overrides: [{ kind: "adapted", file: "upstream/e2e/panel.spec.ts", reason: "fixture" }] }
    })
    expect(kinds(report)).toEqual(["skipped"])
  })

  it("finds tests declared in loops and reads JSX in .js files", () => {
    expect(titles("for (const mode of ['a', 'b']) {\n  it(`runs in ${mode}`, () => {})\n}\n")).toEqual(["runs in ${mode}"])
    expect(titles("describe('x', () => { it('y', () => { render(<div />) }) })\n", "a.test.js")).toEqual(["x > y"])
  })

  it("reports a file that does not parse", () => {
    const report = run({
      "upstream/dialog.test.tsx": original,
      "test/dialog.test.tsx": faithful.replace("toBeNull()", "toBeNull(")
    })
    expect(kinds(report)).toContain("syntax-error")
  })
})

describe("the share of unchanged lines", () => {
  it("comes from a line diff, so an inserted line does not shift everything after it", () => {
    const report = run({
      "upstream/dialog.test.tsx": original,
      "test/dialog.test.tsx": `import { mount } from '../harness/mount'\n${faithful}`
    })
    expect(report.files[0]).toMatchObject({ upstreamLines: 15, unchangedLines: 13 })
    expect(report.totals).toMatchObject({ pairedUpstreamLines: 15, pairedUnchangedLines: 13 })
  })

  it("is reported for support files that have a counterpart", () => {
    const report = run({
      "upstream/dialog.test.tsx": original,
      "test/dialog.test.tsx": faithful,
      "upstream/utils.ts": "export const a = 1\nexport const b = 2\n",
      "test/utils.ts": "export const a = 1\nexport const b = 3\n"
    })
    expect(report.supportFiles).toEqual([{ file: "upstream/utils.ts", upstreamLines: 2, unchangedLines: 1 }])
  })
})

describe("more than one pair of folders", () => {
  it("compares each original folder with its own port folder", () => {
    const root = fixture({
      "upstream/dialog.test.tsx": original,
      "test/dialog.test.tsx": faithful,
      "characterization/original/icon.test.tsx": "it('draws', () => { expect(1).toBe(1) })\n",
      "characterization/port/icon.test.tsx": "it('draws', () => { expect(1).toBe(1) })\n"
    })
    const report = runParity({
      ...defaultOptions(root),
      pairs: [
        { upstream: "upstream", port: "test" },
        { upstream: "characterization/original", port: "characterization/port" }
      ]
    })
    expect(report.problems).toEqual([])
    expect(report.files.map((file) => [file.file, file.portFile])).toEqual([
      ["upstream/dialog.test.tsx", "test/dialog.test.tsx"],
      ["characterization/original/icon.test.tsx", "characterization/port/icon.test.tsx"]
    ])
  })
})

describe("tests listed in known-failing.json", () => {
  const sentence = "The port closes a microtask later than the original does."
  const entry = (extra: object = {}): object => ({
    file: "test/dialog.test.tsx",
    titles: ["Dialog", "closes on escape"],
    class: "timing-differs",
    reason: sentence,
    ...extra
  })
  const tree = { "upstream/dialog.test.tsx": original, "test/dialog.test.tsx": faithful }

  it("reports a count of 0 in the totals and per file when the ledger is empty", () => {
    const root = fixture(tree)
    const report = runParity(defaultOptions(root))
    expect(report.problems).toEqual([])
    expect(report.totals).toMatchObject({ knownFailing: 0, knownFailingEntries: 0, knownFailingOutsideOriginals: 0 })
    expect(report.files[0]?.knownFailing).toBe(0)
    const markdown = readFileSync(path.join(root, "PARITY.md"), "utf8")
    expect(markdown).toContain("| failing (listed in known-failing.json) | 0 |")
    expect(markdown).toContain("| missing | failing (listed) | Only in the port |")
    expect(markdown).not.toContain("## failing (listed in known-failing.json)")
  })

  it("counts a listed test in the totals and per file, and lists it with its class and reason in both reports", () => {
    const root = fixture({ ...tree, "known-failing.json": { tests: [entry()] } })
    const report = runParity(defaultOptions(root))
    expect(report.problems).toEqual([])
    expect(report.totals).toMatchObject({ ported: 2, knownFailing: 1, knownFailingEntries: 1, knownFailingOutsideOriginals: 0 })
    expect(report.files[0]?.knownFailing).toBe(1)
    const markdown = readFileSync(path.join(root, "PARITY.md"), "utf8")
    expect(markdown).toContain("Result: **PASS, with 1 original test(s) failing (1 entry in known-failing.json)**")
    expect(markdown).toContain("| failing (listed in known-failing.json) | 1 |")
    expect(markdown).toContain("| `upstream/dialog.test.tsx` | 2 | 2 | 0 | 0 | 0 | 0 | 1 | 0 |")
    expect(markdown).toContain("## failing (listed in known-failing.json)")
    expect(markdown).toContain(`| \`upstream/dialog.test.tsx\` | Dialog › closes on escape | timing-differs | ${sentence} |`)
    const json = JSON.parse(readFileSync(path.join(root, "parity.json"), "utf8"))
    expect(json.totals.knownFailing).toBe(1)
    expect(json.files[0].knownFailing).toBe(1)
    expect(json.files[0].tests[1].knownFailing).toEqual([
      { index: 0, file: "test/dialog.test.tsx", titles: ["Dialog", "closes on escape"], occurrence: 1, class: "timing-differs", reason: sentence }
    ])
    expect(json.files[0].tests[0].knownFailing).toEqual([])
  })

  it("says the count on the command line", () => {
    const root = fixture({ ...tree, "known-failing.json": { tests: [entry()] } })
    const script = path.join(path.dirname(fileURLToPath(import.meta.url)), "parity.ts")
    const result = spawnSync(process.execPath, [script, "--root", root], { encoding: "utf8" })
    expect(result.status).toBe(0)
    expect(result.stdout).toContain("failing (listed in known-failing.json) 1;")
    expect(result.stdout).toContain("parity: PASS, with 1 original test(s) failing (1 entry in known-failing.json); wrote")
  })

  it.each([
    ["not-applicable", { kind: "not-applicable", file: "upstream/dialog.test.tsx", test: "closes on escape", concept: "react-only", reason: "x" }],
    ["not-exposed", { kind: "not-exposed", file: "upstream/dialog.test.tsx", test: "closes on escape", api: "Dialog.close" }]
  ])("fails when a test is both listed and marked %s", (status, override) => {
    const report = run({
      "upstream/dialog.test.tsx": original,
      "test/dialog.test.tsx": faithful.replace(/\n  it\('closes on escape'[\s\S]*?\n  \}\)\n/, "\n"),
      "parity.overrides.json": { overrides: [override] },
      "known-failing.json": { tests: [entry()] }
    })
    expect(kinds(report)).toEqual(["known-failing-conflict"])
    expect(report.problems[0]).toMatchObject({ file: "upstream/dialog.test.tsx", test: "Dialog › closes on escape" })
    expect(report.problems[0]?.detail).toContain(`known-failing.json tests[0] lists this test as failing and parity.overrides.json marks it ${status}`)
  })

  it("fails for a whole file that is not exposed and has a listed test, though the port has no such file", () => {
    const report = run({
      ...tree,
      "upstream/accordion.test.js": "it('opens', () => { expect(1).toBe(1) })\n",
      "parity.overrides.json": { overrides: [{ kind: "not-exposed", file: "upstream/accordion.test.js", api: "Accordion" }] },
      "known-failing.json": { tests: [entry({ file: "test/accordion.test.tsx", titles: ["opens"] })] }
    })
    expect(kinds(report)).toEqual(["known-failing-conflict"])
  })

  it("fails when known-failing.json is missing", () => {
    const root = fixture(tree)
    rmSync(path.join(root, "known-failing.json"))
    const report = runParity(defaultOptions(root))
    expect(kinds(report)).toEqual(["invalid-known-failing"])
    expect(report.problems[0]).toMatchObject({ file: "known-failing.json", test: "" })
  })

  it("fails for an entry that is not valid and names it", () => {
    const report = run({ ...tree, "known-failing.json": { tests: [entry({ reason: "Later." })] } })
    expect(kinds(report)).toEqual(["invalid-known-failing"])
    expect(report.problems[0]).toMatchObject({ file: "known-failing.json", test: "tests[0]" })
    expect(report.totals.knownFailing).toBe(0)
  })

  it("lists an entry for a test that only the port has apart from the original tests", () => {
    const root = fixture({
      ...tree,
      "test/extra.test.ts": "it('port only', () => { expect(1).toBe(1) })\n",
      "known-failing.json": { tests: [entry({ file: "test/extra.test.ts", titles: ["port only"], class: "other" })] }
    })
    const report = runParity(defaultOptions(root))
    expect(report.problems).toEqual([])
    expect(report.totals).toMatchObject({ knownFailing: 0, knownFailingEntries: 1, knownFailingOutsideOriginals: 1 })
    const markdown = readFileSync(path.join(root, "PARITY.md"), "utf8")
    expect(markdown).toContain("## Entries in known-failing.json that match no original test")
    expect(markdown).toContain(`| \`test/extra.test.ts\` | port only | other | ${sentence} |`)
    expect(markdown).toContain("Result: **PASS, with 0 original test(s) failing (1 entry in known-failing.json)**")
  })

  it("pairs the rows of an each table with the one test that declares them and counts that test once", () => {
    const table = "describe('sum', () => {\n  it.each([1, 2, 3])('adds %i', (n) => { expect(n).toBe(1) })\n})\n"
    const report = run({
      "upstream/sum.test.ts": table,
      "test/sum.test.ts": table,
      "known-failing.json": {
        tests: [
          entry({ file: "test/sum.test.ts", titles: ["sum", "adds 2"] }),
          entry({ file: "test/sum.test.ts", titles: ["sum", "adds 3"] })
        ]
      }
    })
    expect(report.problems).toEqual([])
    expect(report.totals).toMatchObject({ knownFailing: 1, knownFailingEntries: 2, knownFailingOutsideOriginals: 0 })
    expect(report.files[0]?.tests[0]?.knownFailing.map((listed) => listed.titles.at(-1))).toEqual(["adds 2", "adds 3"])
  })

  it("uses the occurrence to tell tests with the same titles apart", () => {
    const twice = "it('same', () => { expect(1).toBe(1) })\nit('same', () => { expect(2).toBe(2) })\n"
    const report = run({
      "upstream/twice.test.ts": twice,
      "test/twice.test.ts": twice,
      "known-failing.json": { tests: [entry({ file: "test/twice.test.ts", titles: ["same"], occurrence: 2 })] }
    })
    expect(report.problems).toEqual([])
    expect(report.files[0]?.tests.map((test) => test.knownFailing.length)).toEqual([0, 1])
  })

  it("matches a title as it ran against the title as it is written", () => {
    expect(titlePattern("adds %i and %s").test("adds 1 and two")).toBe(true)
    expect(titlePattern("adds %i").test("removes 1")).toBe(false)
    expect(titlePattern("is $a.b wide").test("is 3 wide")).toBe(true)
    expect(titlePattern("runs in ${mode({ a: 1 })} mode").test("runs in fast mode")).toBe(true)
    expect(titlePattern("{Component.displayName}").test("Dialog")).toBe(true)
    expect(titlePattern("100%% of (a|b)").test("100% of (a|b)")).toBe(true)
    expect(titlePattern("plain.title").test("plainXtitle")).toBe(false)
    expect(chainMatches(["a", "row %i"], ["a", "row 2"])).toBe(true)
    expect(chainMatches(["a", "row %i"], ["row 2"])).toBe(false)
    expect(chainMatches(["a", "row %i"], ["b", "row 2"])).toBe(false)
  })

  it("prefers a test whose titles are equal over one that only matches as a pattern", () => {
    const listed = { index: 0, file: "test/a.test.ts", titles: ["row 2"], occurrence: 1, class: "other" as const, reason: sentence }
    const assignment = assignEntries([listed], [
      { describes: [], title: "row %i" },
      { describes: [], title: "row 2" }
    ])
    expect([...assignment.byTest.keys()]).toEqual([1])
    expect(assignEntries([listed], [{ describes: ["x"], title: "row 2" }]).unmatched).toEqual([listed])
  })
})
