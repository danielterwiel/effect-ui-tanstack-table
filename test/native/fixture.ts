import { Schema } from "effect"
import type { Html } from "effect/ui/html"
import {
  columnFilteringFeature,
  createColumnHelper,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFns,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  sortFns,
  tableFeatures
} from "../../src/index.ts"

export const anyOf = <A>() => Schema.declare((_input: unknown): _input is A => true)

export const features = tableFeatures({
  columnFilteringFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  filteredRowModel: createFilteredRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortedRowModel: createSortedRowModel(),
  filterFns,
  sortFns
})

export interface Person {
  readonly id: string
  readonly name: string
  readonly age: number
}

export const people: ReadonlyArray<Person> = [
  { id: "p1", name: "Grace", age: 45 },
  { id: "p2", name: "Ada", age: 36 },
  { id: "p3", name: "Linus", age: 28 }
]

export const helper = createColumnHelper<typeof features, Person>()

export const columns = helper.columns([
  helper.accessor("name", { header: "Name", cell: (context) => context.getValue(), footer: () => null }),
  helper.accessor("age", {
    header: (context) => `Age of ${context.table.getRowModel().rows.length}`,
    cell: (context) => (h: Html.H<never>) => h.strong.children(String(context.getValue())),
    footer: (context) => context.table.getRowModel().rows.reduce((sum, row) => sum + row.original.age, 0)
  })
])

export const names = (container: Element): Array<string> =>
  [...container.querySelectorAll("tbody tr td:first-child")].map((cell) => cell.textContent ?? "")
