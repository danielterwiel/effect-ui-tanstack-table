import { defaultCompareOptions } from "../kit/types.ts"
import type { GeneratedScenario, IgnoreRule, MismatchKind, OracleSuite, Scenario, Step } from "../kit/types.ts"
import type { Bug } from "./twin.ts"

const click = (id: string): Step => ({ type: "click", target: `[data-testid=${id}]` })
const increment = click("increment")
const decrement = click("decrement")
const reset = click("reset")
const group = "[data-counter]"
const output = "[data-testid=count]"
const handle = "[data-testid=handle]"

const ignore: ReadonlyArray<IgnoreRule> = [
  {
    kind: "attribute",
    name: "d",
    selector: "[data-testid=spark] path",
    reason: "the two sides format floats differently; the svg probe compares the path rounded to 3 decimals"
  }
]

const options = { generatedIds: [...defaultCompareOptions.generatedIds, "twin-label-\\d+"] }

const handWritten: ReadonlyArray<Scenario> = [
  { name: "clicks and reset", subject: "counter", steps: [increment, increment, decrement, reset] },
  {
    name: "keyboard and focus",
    subject: "counter",
    steps: [
      { type: "focus", target: group },
      { type: "key", key: "ArrowUp" },
      { type: "key", key: "ArrowUp" },
      { type: "key", key: "ArrowDown" },
      { type: "key", key: "Tab" },
      { type: "key", key: "Shift+Tab" },
      { type: "blur" }
    ]
  },
  {
    name: "typing a step size",
    subject: "counter",
    steps: [{ type: "type", text: "2", target: "[data-testid=step]" }, increment, decrement]
  },
  {
    name: "hover",
    subject: "counter",
    steps: [
      { type: "hover", target: output },
      { type: "hover", target: "[data-testid=increment]" }
    ]
  },
  {
    name: "drag",
    subject: "counter",
    steps: [
      { type: "drag", target: handle, by: { x: 35, y: 0 } },
      { type: "pointer", action: "down", target: handle },
      { type: "pointer", action: "move", by: { x: -20, y: 0 } },
      { type: "pointer", action: "up" }
    ]
  },
  {
    name: "timer on a frozen clock",
    subject: "counter",
    clock: "frozen",
    steps: [increment, { type: "clock", ms: 299 }, { type: "clock", ms: 1 }]
  },
  {
    name: "commands",
    subject: "counter",
    steps: [
      { type: "call", command: "set", args: [5] },
      { type: "call", command: "set", args: [5] },
      { type: "call", command: "unknown" }
    ]
  },
  {
    name: "drawn output on a frozen clock",
    subject: "counter",
    clock: "frozen",
    probes: [
      { kind: "svg", selector: "[data-testid=spark]", precision: 3 },
      { kind: "canvas", selector: "[data-testid=bars]" },
      { kind: "screenshot", selector: "[data-testid=bars]" }
    ],
    steps: [increment, increment, increment, { type: "call", command: "set", args: [7] }]
  },
  {
    name: "targets that do not exist, and the rest of the steps",
    subject: "counter",
    params: { start: 3 },
    steps: [
      click("nothing"),
      { type: "dblclick", target: "[data-testid=increment]" },
      { type: "resize", width: 500, height: 400 },
      { type: "wait", ms: 20 },
      reset
    ]
  }
]

const alphabet: ReadonlyArray<Step> = [
  increment,
  decrement,
  reset,
  { type: "key", key: "ArrowUp" },
  { type: "key", key: "ArrowDown" },
  { type: "focus", target: group },
  { type: "hover", target: output },
  { type: "drag", target: handle, by: { x: 20, y: 0 } },
  { type: "call", command: "set", args: [3] }
]

const generated = (name: string, bug: Bug, sequences: number): GeneratedScenario => ({
  name,
  subject: "counter",
  params: { bug },
  alphabet,
  sequences,
  maxLength: 10
})

export const equalSuite: OracleSuite = {
  scenarios: handWritten,
  generated: [
    generated("random sequences", "none", 20),
    {
      ...generated("random sequences on a frozen clock", "none", 10),
      clock: "frozen",
      alphabet: [...alphabet, { type: "clock", ms: 100 }, { type: "clock", ms: 300 }]
    }
  ],
  ignore,
  options
}

export interface Expected {
  readonly scenario: string
  readonly step: number | null
  readonly kinds: ReadonlyArray<MismatchKind>
}

const broken = (
  bug: Bug,
  steps: ReadonlyArray<Step>,
  step: number | null,
  kinds: ReadonlyArray<MismatchKind>,
  extra: Partial<Scenario> = {}
): { readonly scenario: Scenario; readonly expected: Expected } => ({
  scenario: { name: `difference: ${bug}`, subject: "counter", params: { bug }, steps, ...extra },
  expected: { scenario: `difference: ${bug}`, step, kinds }
})

const deliberate = [
  broken("text", [increment, increment], 2, ["dom"]),
  broken("aria", [increment], 1, ["dom"]),
  broken("focus", [increment, reset], 2, ["focus"]),
  broken("callback-argument", [increment, decrement], 2, ["callbacks"]),
  broken("callback-missing", [increment, reset], 2, ["callbacks"]),
  broken("hover", [{ type: "hover", target: output }], 1, ["dom"]),
  broken("typing", [{ type: "type", text: "2", target: "[data-testid=step]" }, increment], 2, ["dom", "callbacks"]),
  broken("drag", [{ type: "drag", target: handle, by: { x: 40, y: 0 } }], 1, ["dom", "callbacks"]),
  broken("timer", [increment, { type: "clock", ms: 300 }], 2, ["dom"], { clock: "frozen" }),
  broken("command-result", [{ type: "call", command: "set", args: [4] }], 1, ["callbacks"]),
  broken("svg", [increment], 0, ["drawn"], { probes: [{ kind: "svg", selector: "[data-testid=spark]", precision: 3 }] }),
  broken("canvas", [increment], 1, ["drawn"], { clock: "frozen", probes: [{ kind: "canvas", selector: "[data-testid=bars]" }] }),
  broken("canvas", [increment], 1, ["drawn"], {
    name: "difference: canvas, by screenshot",
    clock: "frozen",
    probes: [{ kind: "screenshot", selector: "[data-testid=bars]" }]
  }),
  broken("throws", [increment, reset], 2, ["callbacks"]),
  broken("third-increment", [increment, increment], null, [])
]

export const differingSuite: OracleSuite = {
  scenarios: deliberate.map((entry) => entry.scenario),
  generated: [generated("random sequences find the third increment", "third-increment", 60)],
  ignore,
  options
}

export const expectedDifferences: ReadonlyArray<Expected> = deliberate.map((entry) => ({
  ...entry.expected,
  scenario: entry.scenario.name
}))

export const expectedShrunkSequence: ReadonlyArray<string> = [
  "click [data-testid=increment]",
  "click [data-testid=increment]",
  "click [data-testid=increment]"
]
