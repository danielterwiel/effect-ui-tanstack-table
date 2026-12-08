import type { DemoState } from "../scripts/screens/types.ts"

const viewport = { width: 1100, height: 620 }

const click = (id: string): ReadonlyArray<string> => ["click", `[data-testid=${id}]`]

export const states: ReadonlyArray<DemoState> = [
  { name: "initial", steps: [], viewport },
  { name: "sorted by age, then by first name", steps: [click("sort-age"), click("sort-age"), click("sort-firstName")], viewport },
  {
    name: "filtered by text and by status",
    steps: [["fill", "[data-testid=global]", "a"], click("status-single")],
    viewport
  },
  { name: "second page with every row selected", steps: [click("next"), click("select-all")], viewport },
  { name: "ten rows a page, all expanded, one selected", steps: [click("size-10"), click("expand-all"), click("select-p0-1")], viewport: { width: 1100, height: 900 } },
  {
    name: "columns hidden, reversed and pinned, one widened",
    steps: [click("toggle-lastName"), click("reverse"), click("pin-age"), click("wider"), click("wider")],
    viewport
  },
  {
    name: "a pinned row and keyboard focus on a header",
    steps: [click("pin-p3"), ["focus", "[data-testid=sort-status]"]],
    viewport,
    allow: {
      percent: 3,
      reason:
        "A real difference, counted as one: the pinned row has the same attributes on both sides (data-pinned=top, and the oracle compares them), but the browser paints its cells without the style of tr[data-pinned=top] td on the port's side. Effect UI moves a keyed element with moveBefore after it wrote the attribute, and this browser then keeps the cells' earlier style; with moveBefore replaced by insertBefore in the page the cells are painted as in the original."
    }
  }
]
