import { Schema } from "effect"
import { Html } from "effect/ui/html"
import {
  createColumnHelper,
  createSortedRowModel,
  FlexRender,
  rowSortingFeature,
  sortFns,
  tableFeatures,
  UseTable
} from "../../src/index.ts"

interface Person {
  readonly name: string
  readonly age: number
}

const features = tableFeatures({ rowSortingFeature, sortedRowModel: createSortedRowModel(), sortFns })
const helper = createColumnHelper<typeof features, Person>()
const columns = helper.columns([
  helper.accessor("name", { header: "Name", cell: (context) => context.getValue() }),
  helper.accessor("age", {
    header: "Age",
    cell: (context) => (h: Html.H<never>) => h.strong.children(String(context.getValue()))
  })
])
const data: ReadonlyArray<Person> = [{ name: "Grace", age: 45 }, { name: "Ada", age: 36 }]

export const People = Html.component({ name: "People", model: Schema.Null, message: Schema.Never }).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) =>
    UseTable(h, {
      key: "people",
      props: { features, columns, data },
      view: (table) =>
        h.table.children(
          h.thead.children(
            table.getHeaderGroups().map((group) =>
              h.tr.key(group.id).children(
                group.headers.map((header) =>
                  h.th.key(header.id).on("click", () => {
                    header.column.toggleSorting()
                    return undefined
                  }).children(FlexRender(h, { header }))
                )
              )
            )
          ),
          h.tbody.children(
            table.getRowModel().rows.map((row) =>
              h.tr.key(row.id).children(
                row.getAllCells().map((cell) => h.td.key(cell.id).children(FlexRender(h, { cell })))
              )
            )
          )
        )
    })
})

import { fireEvent, render } from "effect-ui-harness"
import { expect, it } from "vitest"

it("the example of the README sorts by a click on a header", () => {
  const { container } = render(People)
  const first = (): string | null | undefined => container.querySelector("tbody td")?.textContent
  expect(first()).toBe("Grace")
  fireEvent.click(container.querySelector("th")!)
  expect(first()).toBe("Ada")
  expect(container.querySelector("tbody strong")?.textContent).toBe("36")
})
