import { Schema } from "effect"
import { Html } from "effect/ui/html"
import { fireEvent, render, screen } from "effect-ui-harness"
import { describe, expect, it } from "vitest"
import {
  columnResizingFeature,
  columnSizingFeature,
  createColumnHelper,
  createSortedRowModel,
  rowSelectionFeature,
  rowSortingFeature,
  sortFns,
  tableFeatures,
  UseTable
} from "../../src/index.ts"
import { people } from "./fixture.ts"
import type { Person } from "./fixture.ts"

const features = tableFeatures({
  columnResizingFeature,
  columnSizingFeature,
  rowSelectionFeature,
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns
})

const helper = createColumnHelper<typeof features, Person>()

const columns = helper.columns([helper.accessor("name", { header: "Name" }), helper.accessor("age", { header: "Age" })])

const Handled = Html.component({
  name: "Handled",
  props: Schema.Struct({}),
  model: Schema.Null,
  message: Schema.Never
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) =>
    UseTable(h, {
      key: "table",
      props: { features, columns, data: people, columnResizeMode: "onChange" },
      view: (table) =>
        h.div.children(
          table.getHeaderGroups()[0]?.headers.map((header) =>
            h.div.key(header.id).children(
              h.button.attr("aria-label", `Sort by ${header.column.id}`).on("click", ({ shift }) => {
                header.column.getToggleSortingHandler()?.({ shiftKey: shift })
                return undefined
              }),
              h.span.attr("data-testid", `resize-${header.column.id}`).on("mousedown", ({ x }) => {
                header.getResizeHandler()({ type: "mousedown", clientX: x })
                return undefined
              }),
              h.output.attr("aria-label", `Size of ${header.column.id}`).children(String(header.getSize()))
            )
          ),
          h.input.attr("type", "checkbox").attr("aria-label", "Select all").checked(table.getIsAllRowsSelected()).on(
            "change",
            ({ checked }) => {
              table.getToggleAllRowsSelectedHandler()({ target: { checked } })
              return undefined
            }
          ),
          h.output.attr("aria-label", "Sorting").children(table.state.sorting.map((sort) => sort.id).join(",")),
          h.output.attr("aria-label", "Selected").children(Object.keys(table.state.rowSelection).join(","))
        )
    })
})

const status = (name: string): string | null => screen.getByRole("status", { name }).textContent

describe("the core's event handlers, given a plain object for the DOM event", () => {
  it("add a column to the sorting when the click payload says Shift was held", () => {
    render(Handled)
    fireEvent.click(screen.getByRole("button", { name: "Sort by name" }))
    fireEvent.click(screen.getByRole("button", { name: "Sort by age" }), { shiftKey: true })
    expect(status("Sorting")).toBe("name,age")
    fireEvent.click(screen.getByRole("button", { name: "Sort by age" }))
    expect(status("Sorting")).toBe("age")
  })

  it("resize a column while the mouse moves after a mousedown on its handle", () => {
    render(Handled)
    expect(status("Size of age")).toBe("150")
    fireEvent.mouseDown(screen.getByTestId("resize-age"), { clientX: 100 })
    fireEvent(document, new MouseEvent("mousemove", { clientX: 140 }))
    expect(status("Size of age")).toBe("190")
    fireEvent(document, new MouseEvent("mouseup", { clientX: 125 }))
    expect(status("Size of age")).toBe("175")
    expect(status("Size of name")).toBe("150")
  })

  it("select every row from a checkbox's change payload", () => {
    render(Handled)
    fireEvent.click(screen.getByRole("checkbox", { name: "Select all" }))
    expect(status("Selected")).toBe("0,1,2")
    fireEvent.click(screen.getByRole("checkbox", { name: "Select all" }))
    expect(status("Selected")).toBe("")
  })
})
