import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { createAtom } from "@tanstack/store"
import { describe, expect, expectTypeOf, it } from "vitest"
import { FlexRender, flexRender, Subscribe, UseTable } from "../../src/index.ts"
import type {
  Cell,
  EffectTable,
  Header,
  PaginationState,
  Row,
  RowSelectionState,
  SortingState,
  Table,
  TableState,
  Updater
} from "../../src/index.ts"
import { columns, features, helper, people } from "./fixture.ts"
import type { Person } from "./fixture.ts"

type Features = typeof features

declare const h: Html.H<"clicked">

const inferredFromTheRegistry = () =>
  UseTable(h, {
    props: { features, columns, data: people },
    view: (table) => {
      expectTypeOf(table).toEqualTypeOf<EffectTable<Features, Person>>()
      expectTypeOf(table).toExtend<Table<Features, Person>>()
      expectTypeOf(table.state).toEqualTypeOf<Readonly<TableState<Features>>>()
      expectTypeOf(table.state.sorting).toEqualTypeOf<SortingState>()
      expectTypeOf(table.state.pagination).toEqualTypeOf<PaginationState>()
      expectTypeOf(table.state.rowSelection).toEqualTypeOf<RowSelectionState>()
      // @ts-expect-error the registry has no expanding feature, so the state has no such slice
      table.state.expanded
      // @ts-expect-error the registry has no expanding feature, so the table has no such method
      table.toggleAllRowsExpanded()
      expectTypeOf(table.nextPage).toBeFunction()
      expectTypeOf(table.setSorting).parameter(0).toExtend<SortingState | ((old: SortingState) => SortingState)>()
      const row = table.getRowModel().rows[0]!
      expectTypeOf(row).toEqualTypeOf<Row<Features, Person>>()
      expectTypeOf(row.original).toEqualTypeOf<Person>()
      expectTypeOf(row.getIsSelected()).toEqualTypeOf<boolean>()
      expectTypeOf(row.getValue<number>("age")).toEqualTypeOf<number>()
      const cell = row.getAllCells()[0]!
      expectTypeOf(cell).toExtend<Cell<Features, Person>>()
      expectTypeOf(cell.row.original.name).toEqualTypeOf<string>()
      const header = table.getHeaderGroups()[0]!.headers[0]!
      expectTypeOf(header).toExtend<Header<Features, Person>>()
      expectTypeOf(header.column.getIsSorted()).toEqualTypeOf<false | "asc" | "desc">()
      expectTypeOf(table.FlexRender(h, { cell })).toEqualTypeOf<View.Input<"clicked", never>>()
      expectTypeOf(FlexRender(h, { header })).toEqualTypeOf<View.Input<"clicked", never>>()
      expectTypeOf(FlexRender(h, { footer: header })).toEqualTypeOf<View.Input<"clicked", never>>()
      // @ts-expect-error one of cell, header and footer, never two
      FlexRender(h, { cell, header })
      // @ts-expect-error a cell is not a header
      FlexRender(h, { header: cell })
      return h.button.on("click", "clicked")
    }
  })

const selected = () =>
  UseTable(h, {
    props: { features, columns, data: people },
    selector: (state) => {
      expectTypeOf(state).toEqualTypeOf<TableState<Features>>()
      return state.pagination.pageIndex
    },
    view: (table) => {
      expectTypeOf(table).toEqualTypeOf<EffectTable<Features, Person, number>>()
      expectTypeOf(table.state).toEqualTypeOf<number>()
      return h.span.children(String(table.state))
    }
  })

const nullSelection = () =>
  UseTable(h, {
    props: { features, columns, data: people },
    selector: () => null,
    view: (table) => {
      expectTypeOf(table).toEqualTypeOf<EffectTable<Features, Person, null>>()
      return h.span
    }
  })

const rejected = () => {
  // @ts-expect-error data must be rows of the type the columns were made for
  UseTable(h, { props: { features, columns, data: [{ id: 1 }] }, view: () => h.span })
  // @ts-expect-error a view must not send a message the owner does not have
  UseTable(h, { props: { features, columns, data: people }, view: () => h.button.on("click", "other") })
  UseTable(h, {
    props: {
      features,
      columns,
      data: people,
      // @ts-expect-error the registry has no expanding feature, so there is no such option
      onExpandedChange: () => undefined
    },
    view: () => h.span
  })
}

const reported = () =>
  UseTable(h, {
    props: { features, columns, data: people },
    changes: {
      sorting: (updater) => {
        expectTypeOf(updater).toEqualTypeOf<Updater<SortingState>>()
        return "clicked" as const
      },
      pagination: (updater) => {
        expectTypeOf(updater).toEqualTypeOf<Updater<PaginationState>>()
        return undefined
      },
      // @ts-expect-error the registry has no expanding feature, so there is no such slice to report
      expanded: () => undefined
    },
    view: () => h.span
  })

const subscribed = (table: EffectTable<Features, Person, null>) => {
  const atom = createAtom<RowSelectionState>({})
  table.Subscribe(h, {
    selector: (state) => {
      expectTypeOf(state).toEqualTypeOf<TableState<Features>>()
      return state.pagination.pageSize
    },
    view: (pageSize) => {
      expectTypeOf(pageSize).toEqualTypeOf<number>()
      return h.span
    }
  })
  table.Subscribe(h, {
    source: table.atoms.rowSelection,
    view: (rowSelection) => {
      expectTypeOf(rowSelection).toEqualTypeOf<RowSelectionState>()
      return h.span
    }
  })
  table.Subscribe(h, {
    source: atom,
    selector: (rowSelection) => Object.keys(rowSelection).length,
    view: (count) => {
      expectTypeOf(count).toEqualTypeOf<number>()
      return h.span
    }
  })
  Subscribe(h, {
    source: table.store,
    selector: (state) => state.sorting,
    view: (sorting) => {
      expectTypeOf(sorting).toEqualTypeOf<SortingState>()
      return h.button.on("click", "clicked")
    }
  })
  // @ts-expect-error without a source, table.Subscribe needs a selector
  table.Subscribe(h, { view: () => h.span })
  // @ts-expect-error Subscribe on its own needs a source
  Subscribe(h, { selector: (state: number) => state, view: () => h.span })
  return Subscribe(h, { source: atom, view: (rowSelection) => h.span.children(String(rowSelection["a"])) })
}

const templates = () => {
  helper.accessor("name", {
    cell: (context) => {
      expectTypeOf(context.getValue()).toEqualTypeOf<string>()
      expectTypeOf(context.row.original).toEqualTypeOf<Person>()
      expectTypeOf(context.table).toExtend<Table<Features, Person>>()
      return context.getValue()
    }
  })
  helper.accessor((person) => person.age * 2, {
    id: "double",
    cell: (context) => {
      expectTypeOf(context.getValue()).toEqualTypeOf<number>()
      return (inner: Html.H<"clicked">) => inner.strong.on("click", "clicked").children(String(context.getValue()))
    }
  })
  // @ts-expect-error a person has no such key
  helper.accessor("email", {})
  expectTypeOf(flexRender(h, (props: { readonly value: number }) => props.value, { value: 1 })).toEqualTypeOf<
    View.Input<"clicked", never>
  >()
  // @ts-expect-error the props must be the ones the template takes
  flexRender(h, (props: { readonly value: number }) => props.value, { value: "one" })
}

describe("types of the binding", () => {
  it("are checked by the compiler; the functions above are never called", () => {
    expect([inferredFromTheRegistry, selected, nullSelection, rejected, reported, subscribed, templates]).toHaveLength(7)
    expectTypeOf(inferredFromTheRegistry).returns.toEqualTypeOf<View.Child<"clicked", never>>()
    expectTypeOf(subscribed).returns.toEqualTypeOf<View.Child<"clicked", never>>()
  })
})
