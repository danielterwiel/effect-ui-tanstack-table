import { Schema } from "effect"
import { Html } from "effect/ui/html"
import { act, render } from "effect-ui-harness"
import { describe, expect, it } from "vitest"
import { UseTable } from "../../src/index.ts"
import type { EffectTable } from "../../src/index.ts"
import { columns, features, people } from "./fixture.ts"
import type { Person } from "./fixture.ts"

type Roster = EffectTable<typeof features, Person>

const held: { tables: Record<string, Roster>; views: Record<string, number> } = { tables: {}, views: {} }

const roster = (h: Html.H<never>, name: string) =>
  UseTable(h, {
    key: name,
    props: { features, columns, data: people, getRowId: (row: Person) => row.id },
    view: (table) => {
      held.tables[name] = table
      held.views[name] = (held.views[name] ?? 0) + 1
      return h.ol.attr("data-table", name).children(
        table.getRowModel().rows.map((row) => h.li.key(row.id).children(row.original.name))
      )
    }
  })

const Pair = Html.component({
  name: "Pair",
  props: Schema.Struct({}),
  model: Schema.Null,
  message: Schema.Never
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => h.div.children(roster(h, "left"), roster(h, "right"))
})

const namesOf = (container: Element, name: string): Array<string> =>
  [...container.querySelectorAll(`[data-table=${name}] li`)].map((item) => item.textContent ?? "")

const sortByName = (name: string): void => {
  void act(() => held.tables[name]?.getColumn("name")?.toggleSorting(false))
}

describe("two tables on one page", () => {
  it("each keeps its own state and its own subscription: a change in one draws only that one", () => {
    held.views = {}
    const view = render(Pair, { props: {} })
    expect(held.tables["left"]).not.toBe(held.tables["right"])
    expect(held.views).toEqual({ left: 1, right: 1 })

    sortByName("left")
    expect(namesOf(view.container, "left")).toEqual(["Ada", "Grace", "Linus"])
    expect(namesOf(view.container, "right")).toEqual(["Grace", "Ada", "Linus"])
    expect(held.views).toEqual({ left: 2, right: 1 })

    sortByName("right")
    expect(namesOf(view.container, "right")).toEqual(["Ada", "Grace", "Linus"])
    expect(held.views).toEqual({ left: 2, right: 2 })
  })

  it("after an unmount a change to the old table draws nothing, and a new mount starts from a new table", () => {
    held.views = {}
    const first = render(Pair, { props: {} })
    const old = held.tables["left"]
    sortByName("left")
    first.unmount()
    expect(held.views).toEqual({ left: 2, right: 1 })

    void act(() => old?.getColumn("name")?.toggleSorting(true))
    expect(held.views).toEqual({ left: 2, right: 1 })

    const second = render(Pair, { props: {} })
    expect(held.tables["left"]).not.toBe(old)
    expect(namesOf(second.container, "left")).toEqual(["Grace", "Ada", "Linus"])
    expect(held.tables["left"]?.state.sorting).toEqual([])
  })
})
