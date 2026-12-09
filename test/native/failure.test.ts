import { Cause, Schema } from "effect"
import { Html } from "effect/ui/html"
import { act, render, screen } from "effect-ui-harness"
import { describe, expect, it } from "vitest"
import { UseTable } from "../../src/index.ts"
import type { EffectTable } from "../../src/index.ts"
import { columns, features, names, people } from "./fixture.ts"
import type { Person } from "./fixture.ts"

const held: { table: EffectTable<typeof features, Person> | undefined } = { table: undefined }

const Roster = Html.component({
  name: "Roster",
  props: Schema.Struct({ caught: Schema.Boolean, generation: Schema.Number }),
  model: Schema.Null,
  message: Schema.Never
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) =>
    UseTable(h, {
      key: `table-${h.props.generation}`,
      props: { features, columns, data: people, getRowId: (row: Person) => row.id },
      fallback: h.props.caught
        ? (failure) => h.output.attr("data-testid", "failed").children(String(Cause.squash(failure.cause)))
        : undefined,
      view: (table) => {
        held.table = table
        return h.table.children(
          h.tbody.children(
            table.getRowModel().rows.map((row) => h.tr.key(row.id).children(h.td.children(row.original.name)))
          )
        )
      }
    })
})

const filterAgeBy = (value: unknown): void => {
  void act(() => held.table?.getColumn("age")?.setFilterValue(value))
}

describe("a value the core cannot filter by (the range filter of a number column given NaN)", () => {
  it("draws the fallback of the UseTable call (the core throws once, then gives the rows it had), keeps it when the value is taken back, and draws rows again under a new key", () => {
    const view = render(Roster, { props: { caught: true, generation: 0 } })
    expect(names(view.container)).toEqual(["Grace", "Ada", "Linus"])

    filterAgeBy(Number.NaN)
    expect(screen.getByTestId("failed").textContent).toBe("TypeError: val is not iterable")
    expect(names(view.container)).toEqual([])
    expect(held.table?.getRowModel().rows.map((row) => row.original.name)).toEqual(["Grace", "Ada", "Linus"])

    filterAgeBy(undefined)
    expect(screen.getByTestId("failed").textContent).toBe("TypeError: val is not iterable")

    view.rerender({ caught: true, generation: 1 })
    expect(screen.queryByTestId("failed")).toBeNull()
    expect(names(view.container)).toEqual(["Grace", "Ada", "Linus"])
  })

  it("fails the owner when the call has no fallback: the error reaches the caller and nothing is left drawn", () => {
    const view = render(Roster, { props: { caught: false, generation: 0 } })
    expect(() => filterAgeBy(Number.NaN)).toThrow("val is not iterable")
    expect(view.container.innerHTML).toBe("")
  })
})
