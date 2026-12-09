import { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { createAtom } from "@tanstack/store"
import { describe, expectTypeOf, it } from "vitest"
import {
  createColumnHelper,
  createPaginatedRowModel,
  createSortedRowModel,
  rowPaginationFeature,
  rowSortingFeature,
  sortFns,
  Subscribe,
  tableFeatures,
  tableOptions,
  UseTable
} from "@danielterwiel/effect-ui-tanstack-table"
import type {
  ColumnDef,
  EffectTable,
  PaginationState,
  RowData,
  SortingState,
  TableState,
  Updater
} from "@danielterwiel/effect-ui-tanstack-table"

interface Person {
  readonly name: string
  readonly age: number
}

const features = tableFeatures({
  rowPaginationFeature,
  rowSortingFeature,
  paginatedRowModel: createPaginatedRowModel(),
  sortedRowModel: createSortedRowModel(),
  sortFns
})
type Features = typeof features
type State = TableState<Features>

const helper = createColumnHelper<Features, Person>()
const columns = helper.columns([helper.accessor("name", { header: "Name" })])

declare const h: Html.H<never>
declare const data: ReadonlyArray<Person>
declare const memo: <A, B>(f: (a: A) => B) => (a: A) => B
declare const maybe: ((value: number) => string) | undefined
const nothing = View.text("")
const count = createAtom(1)

function make<TData extends RowData>(rows: ReadonlyArray<TData>, defs: Array<ColumnDef<Features, TData>>) {
  return { features, columns: defs, data: rows }
}

describe("what view receives from UseTable", () => {
  it("options written in the call, no selector", () => {
    UseTable(h, { props: { features, columns, data } }, (table) => {
      expectTypeOf(table).toEqualTypeOf<EffectTable<Features, Person>>()
      expectTypeOf(table.state).toEqualTypeOf<Readonly<State>>()
      expectTypeOf(table.getRowModel().rows[0]?.original).toEqualTypeOf<Person | undefined>()
      return nothing
    })
  })

  it("options through the core's tableOptions", () => {
    UseTable(h, { props: tableOptions({ features, columns, data }) }, (table) => {
      expectTypeOf(table).toEqualTypeOf<EffectTable<Features, Person>>()
      expectTypeOf(table.state).toEqualTypeOf<Readonly<State>>()
      return nothing
    })
  })

  it("options made by a generic helper of the user's", () => {
    UseTable(h, { props: make(data, columns) }, (table) => {
      expectTypeOf(table).toEqualTypeOf<EffectTable<Features, Person>>()
      expectTypeOf(table.getRowModel().rows[0]?.original).toEqualTypeOf<Person | undefined>()
      return nothing
    })
  })

  it("a selector written in the call", () => {
    UseTable(h, { props: { features, columns, data }, selector: (state) => state.sorting }, (table) => {
      expectTypeOf(table).toEqualTypeOf<EffectTable<Features, Person, SortingState>>()
      expectTypeOf(table.state).toEqualTypeOf<Readonly<SortingState>>()
      return nothing
    })
  })

  it("a selector that is the call of a generic helper", () => {
    UseTable(h, { props: { features, columns, data }, selector: memo((state: State) => state.sorting) }, (table) => {
      expectTypeOf(table).toEqualTypeOf<EffectTable<Features, Person, SortingState>>()
      expectTypeOf(table.state).toEqualTypeOf<Readonly<SortingState>>()
      expectTypeOf(table.getRowModel().rows[0]?.original).toEqualTypeOf<Person | undefined>()
      return nothing
    })
  })

  it("the same beside options through the core's tableOptions", () => {
    UseTable(h, {
      props: tableOptions({ features, columns, data }),
      selector: memo((state: State) => state.pagination.pageIndex)
    }, (table) => {
      expectTypeOf(table).toEqualTypeOf<EffectTable<Features, Person, number>>()
      expectTypeOf(table.state).toEqualTypeOf<number>()
      return nothing
    })
  })

  it("a selector the helper call takes without an annotation", () => {
    UseTable(h, { props: { features, columns, data }, selector: memo((state) => state.sorting) }, (table) => {
      expectTypeOf(table.state).toEqualTypeOf<Readonly<SortingState>>()
      return nothing
    })
  })

  it("a selector made by the helper before the call", () => {
    const sortingOf = memo((state: State) => state.sorting)
    UseTable(h, { props: { features, columns, data }, selector: sortingOf }, (table) => {
      expectTypeOf(table.state).toEqualTypeOf<Readonly<SortingState>>()
      return nothing
    })
  })

  it("a core option that is the call of a generic helper", () => {
    UseTable(h, { props: { features, columns, data, getRowId: memo((row: Person) => row.name) } }, (table) => {
      expectTypeOf(table).toEqualTypeOf<EffectTable<Features, Person>>()
      expectTypeOf(table.getRowModel().rows[0]?.original).toEqualTypeOf<Person | undefined>()
      return nothing
    })
  })

  it("a key, changes and a fallback beside the props and a selector that is the call of a generic helper", () => {
    UseTable(h, {
      key: "people",
      props: { features, columns, data },
      changes: {
        sorting: (updater) => {
          expectTypeOf(updater).toEqualTypeOf<Updater<SortingState>>()
          return undefined
        }
      },
      selector: memo((state: State) => state.pagination),
      fallback: (failure) => {
        expectTypeOf(failure.cause).not.toBeAny()
        return nothing
      }
    }, (table) => {
      expectTypeOf(table).toEqualTypeOf<EffectTable<Features, Person, PaginationState>>()
      expectTypeOf(table.state).toEqualTypeOf<Readonly<PaginationState>>()
      return nothing
    })
  })

  it("a view that is a function declared elsewhere", () => {
    const shown = (table: EffectTable<Features, Person, SortingState>) => View.text(String(table.state.length))
    UseTable(h, { props: { features, columns, data }, selector: (state) => state.sorting }, shown)
    UseTable(h, { props: { features, columns, data }, selector: memo((state: State) => state.sorting) }, shown)
    // @ts-expect-error the view takes a table with another selection
    UseTable(h, { props: { features, columns, data }, selector: (state) => state.pagination }, shown)
    // @ts-expect-error the view takes a table with another selection, also beside the call of a generic helper
    UseTable(h, { props: { features, columns, data }, selector: memo((state: State) => state.pagination) }, shown)
  })
})

describe("what view receives from table.Subscribe", () => {
  it("a selector written in the call", () => {
    UseTable(h, { props: { features, columns, data } }, (table) =>
      table.Subscribe(h, { selector: (state) => state.sorting }, (sorting) => {
        expectTypeOf(sorting).toEqualTypeOf<SortingState>()
        return nothing
      }))
  })

  it("a selector that is the call of a generic helper", () => {
    UseTable(h, { props: { features, columns, data } }, (table) =>
      table.Subscribe(h, { selector: memo((state: State) => state.sorting) }, (sorting) => {
        expectTypeOf(sorting).toEqualTypeOf<SortingState>()
        return nothing
      }))
  })

  it("a selector the helper call takes without an annotation", () => {
    UseTable(h, { props: { features, columns, data } }, (table) =>
      table.Subscribe(h, { selector: memo((state) => state.sorting) }, (sorting) => {
        expectTypeOf(sorting).toEqualTypeOf<SortingState>()
        return nothing
      }))
  })

  it("a source without a selector", () => {
    UseTable(h, { props: { features, columns, data } }, (table) =>
      table.Subscribe(h, { source: table.atoms.pagination }, (pagination) => {
        expectTypeOf(pagination).toEqualTypeOf<PaginationState>()
        return nothing
      }))
  })

  it("the table's store as the source, with a selector written in the call", () => {
    UseTable(h, { props: { features, columns, data } }, (table) =>
      table.Subscribe(h, { source: table.store, selector: (state) => state.sorting }, (sorting) => {
        expectTypeOf(sorting).toEqualTypeOf<SortingState>()
        return nothing
      }))
  })

  it("a source with a selector written in the call", () => {
    UseTable(h, { props: { features, columns, data } }, (table) =>
      table.Subscribe(h, {
        source: table.atoms.pagination,
        selector: (pagination) => pagination.pageIndex
      }, (pageIndex) => {
        expectTypeOf(pageIndex).toEqualTypeOf<number>()
        return nothing
      }))
  })

  it("a source with a selector that is the call of a generic helper", () => {
    UseTable(h, { props: { features, columns, data } }, (table) =>
      table.Subscribe(h, {
        source: table.atoms.pagination,
        selector: memo((pagination: PaginationState) => pagination.pageIndex)
      }, (pageIndex) => {
        expectTypeOf(pageIndex).toEqualTypeOf<number>()
        return nothing
      }))
  })
})

describe("a view of table.Subscribe that is a function declared elsewhere", () => {
  const shown = (pagination: PaginationState) => View.text(String(pagination.pageIndex))

  it("is taken when it takes what is selected", () => {
    UseTable(h, { props: { features, columns, data } }, (table) =>
      h.div.children(
        table.Subscribe(h, { source: table.atoms.pagination }, shown),
        table.Subscribe(h, { selector: (state) => state.pagination }, shown),
        table.Subscribe(h, { selector: memo((state: State) => state.pagination) }, shown)
      ))
  })

  it("is refused when it takes something else", () => {
    UseTable(h, { props: { features, columns, data } }, (table) =>
      h.div.children(
        // @ts-expect-error the view takes the pagination and the source holds the sorting
        table.Subscribe(h, { source: table.atoms.sorting }, shown),
        // @ts-expect-error the view takes the pagination and the selector gives the sorting
        table.Subscribe(h, { selector: (state) => state.sorting }, shown),
        // @ts-expect-error the same beside the call of a generic helper
        table.Subscribe(h, { selector: memo((state: State) => state.sorting) }, shown)
      ))
  })
})

describe("what view receives from Subscribe", () => {
  it("a source without a selector", () => {
    Subscribe(h, { source: count }, (value) => {
      expectTypeOf(value).toEqualTypeOf<number>()
      return nothing
    })
  })

  it("a selector written in the call", () => {
    Subscribe(h, { source: count, selector: (value) => String(value) }, (text) => {
      expectTypeOf(text).toEqualTypeOf<string>()
      return nothing
    })
  })

  it("a selector that is the call of a generic helper", () => {
    Subscribe(h, { source: count, selector: memo((value: number) => String(value)) }, (text) => {
      expectTypeOf(text).toEqualTypeOf<string>()
      return nothing
    })
  })

  it("a selector the helper call takes without an annotation", () => {
    Subscribe(h, { source: count, selector: memo((value) => String(value)) }, (text) => {
      expectTypeOf(text).toEqualTypeOf<string>()
      return nothing
    })
  })

  it("a key and a fallback beside the source and a selector that is the call of a generic helper", () => {
    Subscribe(h, {
      key: "count",
      source: count,
      selector: memo((value: number) => ({ text: String(value) })),
      fallback: (failure) => {
        expectTypeOf(failure.cause).not.toBeAny()
        return nothing
      }
    }, (selected) => {
      expectTypeOf(selected).toEqualTypeOf<{ text: string }>()
      return nothing
    })
  })

  it("a view that is a function declared elsewhere", () => {
    const shown = (text: string) => View.text(text)
    Subscribe(h, { source: count, selector: (value) => String(value) }, shown)
    Subscribe(h, { source: count, selector: memo((value: number) => String(value)) }, shown)
    // @ts-expect-error the view takes a string and the source holds a number
    Subscribe(h, { source: count }, shown)
    // @ts-expect-error the view takes a string and the selector gives a number, also beside the call of a generic helper
    Subscribe(h, { source: count, selector: memo((value: number) => value + 1) }, shown)
  })
})

describe("what Subscribe refuses, as the original does", () => {
  it("a selector that may be undefined", () => {
    // @ts-expect-error one overload takes a selector and the other takes none: neither takes one that may be undefined
    Subscribe(h, { source: count, selector: maybe }, () => nothing)
  })
})
