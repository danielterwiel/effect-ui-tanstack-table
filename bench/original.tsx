import { mountGrid } from "../oracle/original.tsx"
import type { BenchCases } from "../scripts/bench/types.ts"
import { all, drawn, pageChanges, paged, sortToggles } from "./shared.ts"

export const cases: BenchCases = {
  "first mount": (root) => {
    mountGrid(root, all)
    drawn(root, 1000)
  },
  "200 sort toggles": async (root) => {
    mountGrid(root, all)
    await sortToggles(root, 200)
  },
  "200 page changes": async (root) => {
    mountGrid(root, paged)
    await pageChanges(root, 200)
  }
}
