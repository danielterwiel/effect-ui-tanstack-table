import type { BenchPlan } from "../scripts/bench/types.ts"

export const plan: BenchPlan = {
  runs: 10,
  cases: [{ name: "first mount" }, { name: "1,000 increments", note: "one click at a time, the DOM read after each" }]
}
