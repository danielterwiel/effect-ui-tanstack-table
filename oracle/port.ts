import { Effect, Exit, Schema, Scope } from "effect"
import { UiSchema } from "effect/ui"
import { BrowserHost, Html } from "effect/ui/html"
import { FlexRender, functionalUpdate, Subscribe, UseTable } from "../src/index.ts"
import type { EffectTable, Updater } from "../src/index.ts"
import type { Subjects } from "./kit/types.ts"
import {
  ariaSort,
  callbackName,
  columnsOf,
  controlledKeys,
  features,
  initialControlled,
  makePeople,
  pageSizes,
  paramsOf,
  stateText,
  statusValues
} from "./shared.ts"
import type { Controlled, ControlledKey, Features, Params, Person } from "./shared.ts"

const anyOf = <A>() => Schema.declare((_input: unknown): _input is A => true)

const columns = (wide: boolean) =>
  columnsOf(
    {
      strong: (text) => (h: Html.H<never>) => h.strong.children(text),
      badge: (status) => (h: Html.H<never>) => h.span.attr("data-status", status).children(status)
    },
    wide
  )

const narrow = columns(false)
const wide = columns(true)

const flag = (value: boolean): "true" | "false" => (value ? "true" : "false")

const quiet = (run: () => unknown) => (): undefined => {
  run()
  return undefined
}

export const gridView = <Msg>(h: Html.H<Msg>, table: EffectTable<Features, Person>) => {
  const name = table.getColumn("firstName")
  const status = table.getColumn("status")
  const age = table.getColumn("age")
  const { pageIndex, pageSize } = table.state.pagination
  const button = (id: string, label: string, run: () => unknown) =>
    h.button.attr("data-testid", id).attr("type", "button").on("click", quiet(run)).children(label)
  return h.div.attr("data-grid", "").children(
    h.div.attr("data-toolbar", "").children(
      h.input.attr("data-testid", "global").attr("type", "text").attr("placeholder", "Search")
        .value(String(table.state.globalFilter ?? ""))
        .on("input", ({ value }) => quiet(() => table.setGlobalFilter(value))()),
      h.input.attr("data-testid", "filter-name").attr("type", "text").attr("placeholder", "Filter first name")
        .value(String(name?.getFilterValue() ?? ""))
        .on("input", ({ value }) => quiet(() => name?.setFilterValue(value))()),
      button("status-all", "all", () => status?.setFilterValue(undefined))
        .attr("aria-pressed", flag(status?.getFilterValue() === undefined)),
      statusValues(table).map((value) =>
        button(`status-${value}`, value, () => status?.setFilterValue(value))
          .key(value)
          .attr("aria-pressed", flag(status?.getFilterValue() === value))
      ),
      button("clear-sorting", "Clear sorting", () => table.resetSorting(true)),
      table.getAllLeafColumns().map((column) =>
        button(`toggle-${column.id}`, column.id, () => column.toggleVisibility())
          .key(column.id)
          .attr("aria-pressed", flag(column.getIsVisible()))
      ),
      button("reverse", table.state.columnOrder.length > 0 ? "Reset order" : "Reverse columns", () =>
        table.state.columnOrder.length > 0
          ? table.resetColumnOrder(true)
          : table.setColumnOrder(table.getAllLeafColumns().map((column) => column.id).reverse())),
      button("pin-age", age?.getIsPinned() === false ? "Pin age" : "Unpin age", () =>
        age?.pin(age.getIsPinned() === false ? "start" : false)),
      button("expand-all", table.getIsAllRowsExpanded() ? "Collapse all" : "Expand all", () =>
        table.toggleAllRowsExpanded()),
      button("wider", "Wider", () =>
        table.setColumnSizing((old) => ({ ...old, firstName: (old["firstName"] ?? 160) + 20 }))),
      button("reset-size", "Reset sizes", () => table.resetColumnSizing(true))
    ),
    h.table.children(
      h.thead.children(
        table.getHeaderGroups().map((group) =>
          h.tr.key(group.id).children(
            h.th.attr("colspan", "3").children(
              h.input.attr("data-testid", "select-all").attr("type", "checkbox").attr("aria-label", "Select page")
                .checked(table.getIsAllPageRowsSelected())
                .on("change", ({ checked }) =>
                  quiet(() => table.getToggleAllPageRowsSelectedHandler()({ target: { checked } }))())
            ),
            group.headers.map((header) =>
              h.th.key(header.id)
                .attr("data-column", header.column.id)
                .attr("data-size", String(header.getSize()))
                .attr("data-pinned", String(header.column.getIsPinned()))
                .attr("aria-sort", ariaSort(header.column.getIsSorted()))
                .children(
                  h.button.attr("data-testid", `sort-${header.column.id}`).attr("type", "button")
                    .on("click", ({ shift }) =>
                      quiet(() => header.column.getToggleSortingHandler()?.({ shiftKey: shift }))())
                    .children(FlexRender(h, { header })),
                  header.column.getIsSorted() === false
                    ? null
                    : h.span.attr("data-direction", "").children(header.column.getIsSorted() === "asc" ? "up" : "down"),
                  h.span.attr("data-testid", `resize-${header.column.id}`)
                    .on("mousedown", ({ x }) => quiet(() => header.getResizeHandler()({ type: "mousedown", clientX: x }))())
                    .children("||")
                )
            )
          )
        )
      ),
      h.tbody.children(
        [...table.getTopRows(), ...table.getCenterRows()].map((row) =>
          h.tr.key(row.id)
            .attr("data-row", row.id)
            .attr("data-depth", String(row.depth))
            .attr("data-selected", String(row.getIsSelected()))
            .attr("data-pinned", String(row.getIsPinned()))
            .children(
              h.td.children(
                h.input.attr("data-testid", `select-${row.id}`).attr("type", "checkbox").attr("aria-label", `Select ${row.id}`)
                  .checked(row.getIsSelected())
                  .on("change", ({ checked }) => quiet(() => row.getToggleSelectedHandler()({ target: { checked } }))())
              ),
              h.td.children(
                row.getCanExpand()
                  ? button(`expand-${row.id}`, row.getIsExpanded() ? "close" : "open", () => row.toggleExpanded())
                    .attr("aria-expanded", flag(row.getIsExpanded()))
                  : null
              ),
              h.td.children(
                button(`pin-${row.id}`, row.getIsPinned() === false ? "pin" : "unpin", () =>
                  row.pin(row.getIsPinned() === false ? "top" : false))
              ),
              row.getVisibleCells().map((cell) =>
                h.td.key(cell.id).attr("data-cell", cell.column.id).children(table.FlexRender(h, { cell }))
              )
            )
        )
      ),
      h.tfoot.children(
        table.getFooterGroups().map((group) =>
          h.tr.key(group.id).children(
            h.td.attr("colspan", "3"),
            group.headers.map((footer) =>
              h.td.key(footer.id).attr("data-footer", footer.column.id).children(FlexRender(h, { footer }))
            )
          )
        )
      )
    ),
    h.div.attr("data-pager", "").children(
      button("first", "first", () => table.firstPage()).attr("aria-disabled", flag(!table.getCanPreviousPage())),
      button("previous", "previous", () => table.previousPage()).attr("aria-disabled", flag(!table.getCanPreviousPage())),
      button("next", "next", () => table.nextPage()).attr("aria-disabled", flag(!table.getCanNextPage())),
      button("last", "last", () => table.lastPage()).attr("aria-disabled", flag(!table.getCanNextPage())),
      h.span.attr("data-testid", "page").children(`Page ${pageIndex + 1} of ${table.getPageCount()}`),
      h.span.attr("data-testid", "count").children(
        `${table.getFilteredRowModel().rows.length} of ${table.getPreFilteredRowModel().rows.length} rows`
      ),
      pageSizes.map((size) =>
        button(`size-${size}`, String(size), () => table.setPageSize(size))
          .key(String(size))
          .attr("aria-pressed", flag(pageSize === size))
      )
    ),
    h.output.attr("data-testid", "state").children(stateText(table.state))
  )
}

export const tableOptions = (params: Pick<Params, "wide">, data: ReadonlyArray<Person>) => ({
  features,
  columns: params.wide ? wide : narrow,
  data,
  getRowId: (row: Person) => row.id,
  getSubRows: (row: Person) => row.subRows,
  columnResizeMode: "onChange" as const
})

export const Grid = Html.component({
  name: "Grid",
  props: Schema.Struct({ params: anyOf<Params>() }),
  model: Schema.Struct({ data: anyOf<ReadonlyArray<Person>>() }),
  message: Schema.Never
}).make({
  init: ($) => ({ data: makePeople($.props.params.rows, $.props.params.children) }),
  update: ($) => $.model,
  view: (h, model) =>
    UseTable(h, {
      key: "table",
      props: {
        ...tableOptions(h.props.params, model.data),
        initialState: { pagination: { pageIndex: 0, pageSize: h.props.params.pageSize } }
      },
      view: (table) => gridView(h, table)
    })
})

type Report = (name: string) => (...args: ReadonlyArray<unknown>) => void

const Message = UiSchema.TaggedEnum({ Changed: { key: anyOf<ControlledKey>(), updater: anyOf<Updater<unknown>>() } })

const ControlledGrid = Html.component({
  name: "ControlledGrid",
  props: Schema.Struct({ params: anyOf<Params>(), report: anyOf<Report>() }),
  model: Schema.Struct({ data: anyOf<ReadonlyArray<Person>>(), state: anyOf<Controlled>() }),
  message: Message
}).make({
  init: ($) => ({
    data: makePeople($.props.params.rows, $.props.params.children),
    state: initialControlled($.props.params.pageSize)
  }),
  update: {
    Changed: ($, { key, updater }) =>
      $.evolve({ state: (old) => ({ ...old, [key]: functionalUpdate(updater, old[key]) }) as Controlled })
  },
  view: (h, model) =>
    UseTable(h, {
      key: "table",
      props: { ...tableOptions(h.props.params, model.data), state: model.state },
      changes: Object.fromEntries(
        controlledKeys.map((key) => [
          key,
          (updater: Updater<unknown>) => {
            h.props.report(callbackName(key))(functionalUpdate(updater, model.state[key]))
            return Message.Changed({ key, updater })
          }
        ])
      ),
      view: (table) =>
        h.div.attr("data-controlled", "").children(
          gridView(h, table),
          h.output.attr("data-testid", "atoms").children(
            controlledKeys.map((key) =>
              Subscribe(h, {
                key,
                source: table.baseAtoms[key],
                selector: (value: unknown) => JSON.stringify(value),
                view: (text) => h.span.attr("data-atom", key).children(text)
              })
            )
          )
        )
    })
})

const mounting = async <A>(mount: (scope: Scope.Scope) => Effect.Effect<A>): Promise<{ readonly unmount: () => Promise<void> }> => {
  const scope = Effect.runSync(Scope.make())
  await Effect.runPromise(mount(scope))
  return { unmount: () => Effect.runPromise(Scope.close(scope, Exit.void)) }
}

export const mountGrid = (root: HTMLElement, params: Params) =>
  mounting((scope) => BrowserHost.mountEffect(Grid, { params }, root).pipe(Scope.provide(scope)))

export const subjects: Subjects = {
  grid: ({ root, params }) => mountGrid(root, paramsOf(params)),
  controlled: ({ root, params, callback }) =>
    mounting((scope) =>
      BrowserHost.mountEffect(ControlledGrid, { params: paramsOf(params), report: callback }, root).pipe(Scope.provide(scope))
    )
}
