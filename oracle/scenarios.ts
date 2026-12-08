import type { OracleSuite, Step } from "./kit/types.ts"

const click = (id: string): Step => ({ type: "click", target: `[data-testid=${id}]` })

export const suite: OracleSuite = {
  scenarios: [
    { name: "counts up and down", subject: "counter", steps: [click("increment"), click("increment"), click("decrement")] },
    { name: "resets to the start", subject: "counter", params: 5, steps: [click("increment"), click("reset")] },
    {
      name: "keyboard",
      subject: "counter",
      steps: [{ type: "focus", target: "[data-testid=increment]" }, { type: "key", key: "Enter" }, { type: "key", key: "Tab" }, { type: "key", key: "Space" }]
    }
  ],
  generated: [
    {
      name: "random clicks and keys",
      subject: "counter",
      alphabet: [click("increment"), click("decrement"), click("reset"), { type: "key", key: "Tab" }, { type: "key", key: "Enter" }],
      sequences: 15,
      maxLength: 10
    }
  ],
  ignore: []
}
