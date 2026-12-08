import { describe, expect, it } from "vitest"
import { isPass, renderOracleJson, renderOracleMarkdown } from "./report.ts"
import { validateSuite } from "./run.ts"
import type { OracleResult } from "./run.ts"
import { builtInIgnores, defaultCompareOptions } from "./types.ts"
import type { OracleSuite } from "./types.ts"

const passing: OracleResult = {
  chromium: "1.2.3",
  options: defaultCompareOptions,
  ignore: [{ kind: "callback-argument", callback: "onOpenChange", index: 1, reason: "React passes the event object" }],
  builtInIgnore: builtInIgnores,
  scenarios: [{ name: "opens", subject: "dialog", clock: "real", steps: 3, stepsCompared: 3, mismatch: null }],
  generated: [
    {
      name: "random",
      subject: "dialog",
      clock: "frozen",
      seed: 42,
      path: null,
      sequencesRequested: 20,
      sequencesRun: 20,
      longestSequence: 9,
      stepsCompared: 77,
      shrinks: 0,
      counterexample: null,
      mismatch: null
    }
  ],
  problems: [],
  totals: { handWritten: 1, generatedSequences: 20, stepsCompared: 80, mismatches: 0 }
}

const failing: OracleResult = {
  ...passing,
  scenarios: [
    {
      name: "closes on escape",
      subject: "dialog",
      clock: "real",
      steps: 2,
      stepsCompared: 2,
      mismatch: { step: 2, action: "key Escape", kinds: ["dom", "focus"], diff: '-<div data-state="closed">\n+<div data-state="open">\n```' }
    }
  ],
  generated: [
    {
      ...passing.generated[0]!,
      path: "3:1",
      shrinks: 4,
      sequencesRun: 12,
      counterexample: ["click button", "key Escape"],
      mismatch: { step: 2, action: "key Escape", kinds: ["callbacks"], diff: "-onClose()" }
    }
  ],
  totals: { handWritten: 1, generatedSequences: 12, stepsCompared: 40, mismatches: 2 }
}

describe("ORACLE.md", () => {
  it("has the four numbers on top and says PASS", () => {
    const markdown = renderOracleMarkdown(passing, "bun run oracle")
    expect(isPass(passing)).toBe(true)
    expect(markdown).toContain("Result: **PASS**")
    expect(markdown).toContain("| Scenarios hand-written | 1 |")
    expect(markdown).toContain("| Scenarios generated (sequences run, shrinking included) | 20 |")
    expect(markdown).toContain("| Steps compared | 80 |")
    expect(markdown).toContain("| Mismatches | 0 |")
    expect(markdown).not.toContain("## Mismatches")
  })

  it("prints the whole ignore list with its reasons, the kit's own rules included", () => {
    const markdown = renderOracleMarkdown(passing, "bun run oracle")
    expect(markdown).toContain("| argument 1 of callback `onOpenChange` | React passes the event object | this repository |")
    expect(markdown).toContain("| elements matching `head, script, style, link, template, noscript` | not rendered content | the kit |")
    expect(markdown).toContain("- `class`: not compared")
  })

  it("records the seed of generated scenarios", () => {
    expect(renderOracleMarkdown(passing, "bun run oracle")).toContain("| random | `dialog` | frozen | 42 | 20 | 20 | 9 | 77 | 0 | equal |")
  })

  it("shows each mismatch with its step, what differs, the diff and the shrunk sequence", () => {
    const markdown = renderOracleMarkdown(failing, "bun run oracle")
    expect(isPass(failing)).toBe(false)
    expect(markdown).toContain("Result: **FAIL**")
    expect(markdown).toContain("| closes on escape | `dialog` | real | 2 | 2 | MISMATCH at step 2 (dom, focus) |")
    expect(markdown).toContain("### closes on escape\n\nStep 2: `key Escape`. Differs in: dom, focus.")
    expect(markdown).toContain('+<div data-state="open">')
    expect(markdown).toContain("### random (seed 42, path 3:1)")
    expect(markdown).toContain("Shrunk sequence: `click button`, `key Escape`")
  })

  it("uses a longer fence when the diff holds a code fence itself", () => {
    expect(renderOracleMarkdown(failing, "bun run oracle")).toContain("````diff\n-<div data-state=\"closed\">")
  })

  it("fails on a problem even without a mismatch, and lists it", () => {
    const withProblem = { ...passing, problems: ['opens: the port side has no subject named "dialog"'] }
    expect(isPass(withProblem)).toBe(false)
    expect(renderOracleMarkdown(withProblem, "bun run oracle")).toContain('- opens: the port side has no subject named "dialog"')
  })

  it("writes the same data as JSON", () => {
    expect(JSON.parse(renderOracleJson(failing)).generated[0].counterexample).toEqual(["click button", "key Escape"])
  })
})

describe("a suite is checked before the browser starts", () => {
  const suite = (overrides: Partial<OracleSuite>): OracleSuite => ({ scenarios: [], generated: [], ignore: [], ...overrides })

  it("rejects a suite without scenarios", () => {
    expect(validateSuite(suite({}))).toEqual(["the suite has no scenario, so nothing was compared"])
  })

  it("rejects a clock step on a real clock and a wait on a frozen one", () => {
    const problems = validateSuite(
      suite({
        scenarios: [
          { name: "a", subject: "s", steps: [{ type: "clock", ms: 10 }] },
          { name: "b", subject: "s", clock: "frozen", steps: [{ type: "wait", ms: 10 }] }
        ]
      })
    )
    expect(problems).toEqual([
      'a: "clock +10 ms" needs clock: "frozen"',
      'b: "wait 10 ms" waits in real time; with clock: "frozen" use a clock step'
    ])
  })

  it("rejects an empty alphabet, a rule without a reason and a name used twice", () => {
    const problems = validateSuite(
      suite({
        scenarios: [
          { name: "same", subject: "s", steps: [] },
          { name: "same", subject: "s", steps: [] }
        ],
        generated: [{ name: "g", subject: "s", alphabet: [], sequences: 5, maxLength: 5 }],
        ignore: [{ kind: "callback", callback: "onX", reason: " " }]
      })
    )
    expect(problems).toEqual(["g: the alphabet is empty", "an ignore rule of kind callback has no reason", 'two scenarios are named "same"'])
  })

  it("accepts a valid suite", () => {
    expect(
      validateSuite(
        suite({
          scenarios: [{ name: "a", subject: "s", clock: "frozen", steps: [{ type: "clock", ms: 10 }] }],
          generated: [{ name: "g", subject: "s", alphabet: [{ type: "key", key: "Tab" }], sequences: 5, maxLength: 5 }]
        })
      )
    ).toEqual([])
  })
})
