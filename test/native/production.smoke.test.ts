import { Schema } from "effect"
import { Html } from "effect/ui/html"
import { mountProduction } from "effect-ui-harness/production.ts"
import { describe, expect, it } from "vitest"
import { FlexRender, UseTable } from "../../src/index.ts"
import { columns, features, names, people } from "./fixture.ts"

const Sortable = Html.component({
  name: "Sortable",
  props: Schema.Struct({}),
  model: Schema.Null,
  message: Schema.Never
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) =>
    UseTable(h, {
      key: "table",
      props: { features, columns, data: people },
      view: (table) =>
        h.table.children(
          h.thead.children(
            h.tr.children(
              table.getHeaderGroups()[0]?.headers.map((header) =>
                h.th.key(header.id).on("click", () => {
                  header.column.toggleSorting()
                  return undefined
                }).children(FlexRender(h, { header }))
              )
            )
          ),
          h.tbody.children(
            table.getRowModel().rows.map((row) =>
              h.tr.key(row.id).children(row.getAllCells().map((cell) => h.td.key(cell.id).children(FlexRender(h, { cell }))))
            )
          )
        )
    })
})

describe("UseTable with the scheduling a page gets", () => {
  it("draws the sorted rows one microtask after the click that sorted them", async () => {
    const mounted = await mountProduction(Sortable, {})
    expect(names(mounted.container)).toEqual(["Grace", "Ada", "Linus"])
    mounted.container.querySelector<HTMLElement>("th")?.click()
    expect(names(mounted.container)).toEqual(["Grace", "Ada", "Linus"])
    await Promise.resolve()
    expect(names(mounted.container)).toEqual(["Ada", "Grace", "Linus"])
    await mounted.unmount()
  })
})
