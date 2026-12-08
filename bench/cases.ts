import type { BenchPlan } from "../scripts/bench/types.ts"

export const plan: BenchPlan = {
  runs: 10,
  cases: [
    { name: "first mount", note: "1,000 rows of 10 columns, every row drawn, with the toolbar, the footer and the pager" },
    {
      name: "200 sort toggles",
      note: "the same table with every row drawn; one click on a header at a time, the header and the first row read after each"
    },
    {
      name: "200 page changes",
      note: "1,000 rows of 10 columns, 50 a page; one click on next (or first, at the end) at a time, the page label and the first row read after each"
    }
  ]
}
