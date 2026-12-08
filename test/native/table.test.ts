import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import type { View } from "effect/ui"
import { Html } from "effect/ui/html"
import { fireEvent, render, screen } from "effect-ui-harness"
import { createAtom } from "@tanstack/store"
import { describe, expect, it } from "vitest"
import { FlexRender, flexRender, functionalUpdate, Subscribe, UseTable } from "../../src/index.ts"
import type { EffectTable, PaginationState, SortingState, TableState, Updater } from "../../src/index.ts"
import { anyOf, columns, features, names, people } from "./fixture.ts"
import type { Person } from "./fixture.ts"

type Roster<TSelected = TableState<typeof features>> = EffectTable<typeof features, Person, TSelected>

const grid = <Msg>(h: Html.H<Msg>, table: Roster, sort: (id: string) => View.Handler<NoInfer<Msg>, unknown>) =>
  h.table.children(
    h.thead.children(
      table.getHeaderGroups().map((group) =>
        h.tr.key(group.id).children(
          group.headers.map((header) =>
            h.th.key(header.id).children(
              h.button.attr("aria-label", `Sort by ${header.column.id}`).on("click", sort(header.column.id)).children(
                table.FlexRender(h, { header })
              )
            )
          )
        )
      )
    ),
    h.tbody.children(
      table.getRowModel().rows.map((row) =>
        h.tr.key(row.id).children(row.getAllCells().map((cell) => h.td.key(cell.id).children(FlexRender(h, { cell }))))
      )
    ),
    h.tfoot.children(
      table.getFooterGroups().map((group) =>
        h.tr.key(group.id).children(
          group.headers.map((footer) => h.td.key(footer.id).children(FlexRender(h, { footer })))
        )
      )
    )
  )

const status = (name: string): string | null => screen.getByRole("status", { name }).textContent

const click = (name: string): boolean => fireEvent.click(screen.getByRole("button", { name }))

describe("UseTable with the table's own state", () => {
  const Own = Html.component({
    name: "Own",
    props: Schema.Struct({ people: anyOf<ReadonlyArray<Person>>() }),
    model: Schema.Null,
    message: Schema.Never
  }).make({
    init: () => null,
    update: ($) => $.model,
    view: (h) =>
      UseTable(h, {
        key: "table",
        props: { features, columns, data: h.props.people },
        view: (table) =>
          h.div.children(
            grid(h, table, (id) => () => {
              table.getColumn(id)?.toggleSorting()
              return undefined
            }),
            h.output.attr("aria-label", "Sorting").children(JSON.stringify(table.state.sorting))
          )
      })
  })

  it("renders header, cell and footer templates of every kind", () => {
    const { container } = render(Own, { props: { people } })
    expect([...container.querySelectorAll("th")].map((cell) => cell.textContent)).toEqual(["Name", "Age of 3"])
    expect(names(container)).toEqual(["Grace", "Ada", "Linus"])
    expect([...container.querySelectorAll("tbody strong")].map((cell) => cell.textContent)).toEqual(["45", "36", "28"])
    expect([...container.querySelectorAll("tfoot td")].map((cell) => cell.innerHTML)).toEqual(["", "109"])
  })

  it("sorts when a handler calls the table, and draws the new order", () => {
    const { container } = render(Own, { props: { people } })
    click("Sort by name")
    expect(names(container)).toEqual(["Ada", "Grace", "Linus"])
    expect(status("Sorting")).toBe("[{\"id\":\"name\",\"desc\":false}]")
    click("Sort by name")
    expect(names(container)).toEqual(["Linus", "Grace", "Ada"])
    click("Sort by name")
    expect(names(container)).toEqual(["Grace", "Ada", "Linus"])
    expect(status("Sorting")).toBe("[]")
  })

  it("takes new data from the owner's props and keeps the sorting", () => {
    const rendered = render(Own, { props: { people } })
    click("Sort by name")
    rendered.rerender({ people: [...people, { id: "p4", name: "Barbara", age: 60 }] })
    expect(names(rendered.container)).toEqual(["Ada", "Barbara", "Grace", "Linus"])
    expect(rendered.container.querySelector("th:last-child")?.textContent).toBe("Age of 4")
  })
})

describe("UseTable with state in the owner's Model", () => {
  const Message = UiSchema.TaggedEnum({
    SortingChanged: { updater: anyOf<Updater<SortingState>>() },
    PaginationChanged: { updater: anyOf<Updater<PaginationState>>() }
  })
  const seen: { table: Roster | undefined } = { table: undefined }

  const Owned = Html.component({
    name: "Owned",
    props: Schema.Struct({}),
    model: Schema.Struct({ sorting: anyOf<SortingState>(), pagination: anyOf<PaginationState>() }),
    message: Message
  }).make({
    init: () => ({ sorting: [], pagination: { pageIndex: 0, pageSize: 10 } }),
    update: {
      SortingChanged: ($, { updater }) => $.evolve({ sorting: (old) => functionalUpdate(updater, old) }),
      PaginationChanged: ($, { updater }) => $.evolve({ pagination: (old) => functionalUpdate(updater, old) })
    },
    view: (h, model) =>
      UseTable(h, {
        key: "table",
        props: { features, columns, data: people, state: { sorting: model.sorting, pagination: model.pagination } },
        changes: {
          sorting: (updater) => Message.SortingChanged({ updater }),
          pagination: (updater) => Message.PaginationChanged({ updater })
        },
        view: (table) => {
          seen.table = table
          return h.div.children(
            grid(h, table, (id) => () => {
              table.getColumn(id)?.toggleSorting()
              return undefined
            }),
            h.output.attr("aria-label", "Sorting").children(JSON.stringify(model.sorting)),
            h.output.attr("aria-label", "Pagination").children(JSON.stringify(model.pagination))
          )
        }
      })
  })

  it("gets each change as a message, draws from the Model and publishes it to the table's atoms", () => {
    const { container } = render(Owned)
    click("Sort by age")
    expect(status("Sorting")).toBe("[{\"id\":\"age\",\"desc\":true}]")
    expect(names(container)).toEqual(["Grace", "Ada", "Linus"])
    click("Sort by age")
    expect(names(container)).toEqual(["Linus", "Ada", "Grace"])
    expect(seen.table?.state.sorting).toEqual([{ id: "age", desc: false }])
    expect(seen.table?.baseAtoms.sorting.get()).toEqual([{ id: "age", desc: false }])
  })

  it("applies changes made outside a handler in order, each to the Model the one before left", () => {
    const { container } = render(Owned)
    seen.table?.setPageSize(1)
    seen.table?.setPageIndex((old) => old + 1)
    seen.table?.setPageIndex((old) => old + 1)
    fireEvent.click(document.body, { bubbles: true })
    expect(status("Pagination")).toBe("{\"pageIndex\":2,\"pageSize\":1}")
    expect(names(container)).toEqual(["Linus"])
    expect(seen.table?.state.pagination).toEqual({ pageIndex: 2, pageSize: 1 })
  })
})

describe("selector, table.Subscribe and Subscribe", () => {
  const seen: { table: Roster<number> | undefined; owner: number; page: number; atom: number } = {
    table: undefined,
    owner: 0,
    page: 0,
    atom: 0
  }
  const pagination = createAtom<PaginationState>({ pageIndex: 0, pageSize: 1 })

  const Selected = Html.component({
    name: "Selected",
    props: Schema.Struct({}),
    model: Schema.Null,
    message: Schema.Never
  }).make({
    init: () => null,
    update: ($) => $.model,
    view: (h) =>
      UseTable(h, {
        key: "table",
        props: { features, columns, data: people, atoms: { pagination } },
        selector: (state) => state.sorting.length,
        view: (table) => {
          seen.table = table
          seen.owner++
          return h.div.children(
            h.output.attr("aria-label", "Sorted columns").children(String(table.state)),
            table.Subscribe(h, {
              key: "page",
              selector: (state) => state.pagination.pageIndex,
              view: (pageIndex) => {
                seen.page++
                return h.output.attr("aria-label", "Page").children(String(pageIndex))
              }
            }),
            Subscribe(h, {
              key: "atom",
              source: pagination,
              selector: (state) => state.pageSize,
              view: (pageSize) => {
                seen.atom++
                return h.output.attr("aria-label", "Page size").children(String(pageSize))
              }
            }),
            table.Subscribe(h, {
              key: "first",
              source: table.atoms.pagination,
              view: (state) => h.output.attr("aria-label", "First name").children(
                `${state.pageIndex}:${table.getRowModel().rows[0]?.original.name}`
              )
            })
          )
        }
      })
  })

  it("draws the owner only when its selection changes, and each subscriber only for its own", () => {
    const rendered = render(Selected)
    expect([seen.owner, seen.page, seen.atom]).toEqual([1, 1, 1])
    fireEvent.click(document.body, { bubbles: true })
    seen.table?.nextPage()
    fireEvent.click(document.body, { bubbles: true })
    expect([status("Sorted columns"), status("Page"), status("Page size"), status("First name")]).toEqual([
      "0",
      "1",
      "1",
      "1:Ada"
    ])
    expect([seen.owner, seen.page, seen.atom]).toEqual([1, 2, 1])
    pagination.set({ pageIndex: 0, pageSize: 2 })
    fireEvent.click(document.body, { bubbles: true })
    expect([status("Page"), status("Page size"), status("First name")]).toEqual(["0", "2", "0:Grace"])
    expect([seen.owner, seen.page, seen.atom]).toEqual([1, 3, 2])
    seen.table?.setSorting([{ id: "name", desc: false }])
    fireEvent.click(document.body, { bubbles: true })
    expect(status("Sorted columns")).toBe("1")
    expect(seen.owner).toBe(2)
    const drawn = [seen.owner, seen.page, seen.atom]
    rendered.unmount()
    seen.table?.nextPage()
    pagination.set({ pageIndex: 0, pageSize: 3 })
    expect([seen.owner, seen.page, seen.atom]).toEqual(drawn)
  })
})

describe("flexRender", () => {
  it("returns text for a number, nothing for an empty template, and calls a template with its props", () => {
    const h = undefined as never
    expect(flexRender(h, null, {})).toBeNull()
    expect(flexRender(h, undefined, {})).toBeNull()
    expect(flexRender(h, 0, {})).toBe("0")
    expect(flexRender(h, "plain", {})).toBe("plain")
    expect(flexRender(h, (props: { readonly value: string }) => `got ${props.value}`, { value: "a" })).toBe("got a")
    expect(flexRender(h, () => true, {})).toBeNull()
    expect(flexRender("the helper" as never, () => (helper) => `drawn with ${String(helper)}`, {})).toBe(
      "drawn with the helper"
    )
  })
})

describe("a row as a prop of a child component", () => {
  const seen: { table: Roster | undefined; rows: number } = { table: undefined, rows: 0 }
  const Row = Html.component({
    name: "Row",
    props: Schema.Struct({ row: anyOf<ReturnType<Roster["getRow"]>>(), selected: Schema.optional(Schema.Boolean) }),
    model: Schema.Null,
    message: Schema.Never
  }).make({
    init: () => null,
    update: ($) => $.model,
    view: (h) => {
      seen.rows++
      return h.li.children(`${h.props.row.original.name}:${h.props.row.getIsSelected()}`)
    }
  })
  const List = Html.component({
    name: "List",
    props: Schema.Struct({ withState: Schema.Boolean }),
    model: Schema.Null,
    message: Schema.Never
  }).make({
    init: () => null,
    update: ($) => $.model,
    view: (h) =>
      UseTable(h, {
        key: "table",
        props: { features, columns, data: people },
        view: (table) => {
          seen.table = table
          return h.ul.children(
            table.getRowModel().rows.map((row) =>
              Row(h, { key: row.id, props: h.props.withState ? { row, selected: row.getIsSelected() } : { row } })
            )
          )
        }
      })
  })

  it("is the same object after a state change, so a child that gets only the row is not drawn again", () => {
    seen.rows = 0
    const { container } = render(List, { props: { withState: false } })
    expect(seen.rows).toBe(3)
    seen.table?.getRow("0").toggleSelected()
    fireEvent.click(document.body, { bubbles: true })
    expect(seen.table?.getRow("0").getIsSelected()).toBe(true)
    expect(seen.rows).toBe(3)
    expect(container.querySelector("li")?.textContent).toBe("Grace:false")
  })

  it("draws the one child whose plain props changed when the state it shows is passed next to the row", () => {
    seen.rows = 0
    const { container } = render(List, { props: { withState: true } })
    seen.table?.getRow("0").toggleSelected()
    fireEvent.click(document.body, { bubbles: true })
    expect(seen.rows).toBe(4)
    expect(container.querySelector("li")?.textContent).toBe("Grace:true")
  })
})
