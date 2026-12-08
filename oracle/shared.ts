import {
  columnFacetingFeature,
  columnFilteringFeature,
  columnOrderingFeature,
  columnPinningFeature,
  columnResizingFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  createColumnHelper,
  createExpandedRowModel,
  createFacetedRowModel,
  createFacetedUniqueValues,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFns,
  globalFilteringFeature,
  rowExpandingFeature,
  rowPaginationFeature,
  rowPinningFeature,
  rowSelectionFeature,
  rowSortingFeature,
  sortFns,
  tableFeatures
} from "@tanstack/table-core"
import type { Table, TableState } from "@tanstack/table-core"

export const features = tableFeatures({
  columnFacetingFeature,
  columnFilteringFeature,
  columnOrderingFeature,
  columnPinningFeature,
  columnResizingFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  globalFilteringFeature,
  rowExpandingFeature,
  rowPaginationFeature,
  rowPinningFeature,
  rowSelectionFeature,
  rowSortingFeature,
  expandedRowModel: createExpandedRowModel(),
  facetedRowModel: createFacetedRowModel(),
  facetedUniqueValues: createFacetedUniqueValues(),
  filteredRowModel: createFilteredRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortedRowModel: createSortedRowModel(),
  filterFns,
  sortFns
})

export type Features = typeof features

export interface Person {
  readonly id: string
  readonly firstName: string
  readonly lastName: string
  readonly age: number
  readonly status: string
  readonly visits: number
  readonly progress: number
  readonly city: string
  readonly team: string
  readonly score: number
  readonly subRows?: ReadonlyArray<Person>
}

const firstNames = ["Ada", "Grace", "Linus", "Barbara", "Alan", "Edsger", "Margaret", "Donald", "Frances", "Ken", "Radia", "Dennis"]
const lastNames = ["Lovelace", "Hopper", "Torvalds", "Liskov", "Turing", "Dijkstra", "Hamilton", "Knuth", "Allen", "Thompson", "Perlman"]
const statuses = ["single", "relationship", "complicated"]
const cities = ["Utrecht", "Lagos", "Osaka", "Lima", "Oslo", "Perth", "Quito"]
const teams = ["red", "green", "blue", "amber", "violet"]

const pick = (values: ReadonlyArray<string>, index: number): string => values[index % values.length] ?? ""

const person = (id: string, seed: number): Person => ({
  id,
  firstName: pick(firstNames, seed * 7 + 3),
  lastName: pick(lastNames, seed * 5 + 1),
  age: 20 + ((seed * 13) % 45),
  status: pick(statuses, seed * 2 + (seed % 5)),
  visits: (seed * 37) % 400,
  progress: (seed * 17) % 101,
  city: pick(cities, seed * 3),
  team: pick(teams, seed * 11),
  score: (seed * 29) % 1000
})

export const makePeople = (count: number, children = 0): Array<Person> =>
  Array.from({ length: count }, (_, index) => {
    const base = person(`p${index}`, index)
    return children > 0 && index % 3 === 0
      ? { ...base, subRows: Array.from({ length: children }, (_unused, child) => person(`p${index}-${child}`, index * 31 + child + 7)) }
      : base
  })

export interface Draw {
  readonly strong: (text: string) => unknown
  readonly badge: (status: string) => unknown
}

const helper = createColumnHelper<Features, Person>()

export const columnsOf = (draw: Draw, wide: boolean) =>
  helper.columns([
    helper.accessor("firstName", { header: "First name", cell: (context) => context.getValue(), footer: () => "Total", size: 160 }),
    helper.accessor("lastName", { header: () => "Last name", size: 160 }),
    helper.accessor("age", {
      header: "Age",
      cell: (context) => draw.strong(String(context.getValue())),
      footer: (context) =>
        String(context.table.getFilteredRowModel().rows.reduce((sum, row) => sum + row.original.age, 0)),
      size: 80
    }),
    helper.accessor("status", {
      header: "Status",
      cell: (context) => draw.badge(context.getValue()),
      filterFn: "equalsString",
      size: 140
    }),
    ...(wide
      ? [
        helper.accessor("visits", { header: "Visits", size: 90 }),
        helper.accessor("progress", { header: "Progress", cell: (context) => `${context.getValue()}%`, size: 90 }),
        helper.accessor("city", { header: "City", size: 120 }),
        helper.accessor("team", { header: "Team", cell: (context) => draw.badge(context.getValue()), size: 100 }),
        helper.accessor("score", { header: "Score", cell: (context) => draw.strong(String(context.getValue())), size: 90 }),
        helper.accessor("id", { header: "Id", size: 80 })
      ]
      : [])
  ])

export interface Params {
  readonly rows: number
  readonly children: number
  readonly pageSize: number
  readonly wide: boolean
}

export const paramsOf = (params: unknown): Params => {
  const given = typeof params === "object" && params !== null ? (params as Partial<Params>) : {}
  return { rows: given.rows ?? 12, children: given.children ?? 2, pageSize: given.pageSize ?? 5, wide: given.wide ?? false }
}

export const pageSizes = [5, 10, 20]

export const controlledKeys = [
  "sorting",
  "pagination",
  "rowSelection",
  "expanded",
  "globalFilter",
  "columnFilters",
  "columnVisibility",
  "columnOrder",
  "columnPinning",
  "columnSizing"
] as const

export type ControlledKey = (typeof controlledKeys)[number]

export type Controlled = Pick<TableState<Features>, ControlledKey>

export const initialControlled = (pageSize: number): Controlled => ({
  sorting: [],
  pagination: { pageIndex: 0, pageSize },
  rowSelection: {},
  expanded: {},
  globalFilter: "",
  columnFilters: [],
  columnVisibility: {},
  columnOrder: [],
  columnPinning: { start: [], end: [] },
  columnSizing: {}
})

export const callbackName = (key: string): string => `on${key.charAt(0).toUpperCase()}${key.slice(1)}Change`

export const stateText = (state: TableState<Features>): string =>
  JSON.stringify(Object.fromEntries(controlledKeys.map((key) => [key, state[key]])))

export const statusValues = (table: Table<Features, Person>): Array<string> =>
  [...(table.getColumn("status")?.getFacetedUniqueValues().keys() ?? [])].map(String).sort()

export const ariaSort = (sorted: false | "asc" | "desc"): "ascending" | "descending" | "none" =>
  sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : "none"
