import type { DemoState } from "../scripts/screens/types.ts"

export const states: ReadonlyArray<DemoState> = [
  { name: "initial", steps: [] },
  {
    name: "after two increments",
    steps: [
      ["click", "[data-testid=increment]"],
      ["click", "[data-testid=increment]"]
    ]
  },
  {
    name: "focus on reset",
    steps: [
      ["click", "[data-testid=increment]"],
      ["focus", "[data-testid=reset]"]
    ]
  }
]
