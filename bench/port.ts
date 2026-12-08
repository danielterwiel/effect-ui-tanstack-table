import { mountGrid } from "../oracle/port.ts"
import type { BenchCases } from "../scripts/bench/types.ts"
import { all, drawn, pageChanges, paged, sortToggles } from "./shared.ts"

export const cases: BenchCases = {
  "first mount": async (root) => {
    await mountGrid(root, all)
    drawn(root, 1000)
  },
  "200 sort toggles": async (root) => {
    await mountGrid(root, all)
    await sortToggles(root, 200)
  },
  "200 page changes": async (root) => {
    await mountGrid(root, paged)
    await pageChanges(root, 200)
  }
}
