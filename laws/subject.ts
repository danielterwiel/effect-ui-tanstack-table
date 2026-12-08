import { Cause, Schema } from "effect"
import { UiSchema } from "effect/ui"
import type { View } from "effect/ui"
import { Html } from "effect/ui/html"
import { createAtom } from "@tanstack/store"
import type { Atom, ReadonlyAtom } from "@tanstack/store"
import { gridView, tableOptions } from "../oracle/port.ts"
import { controlledKeys, features, initialControlled } from "../oracle/shared.ts"
import type { Controlled, ControlledKey, Features, Person } from "../oracle/shared.ts"
import { createColumnHelper, FlexRender, flexRender, functionalUpdate, Subscribe, UseTable } from "../src/index.ts"
import type { EffectTable, Updater } from "../src/index.ts"

const anyOf = <A>() => Schema.declare((_input: unknown): _input is A => true)

const narrow = { wide: false }

const one: ReadonlyArray<Person> = [
  { id: "p0", firstName: "Ada", lastName: "Lovelace", age: 36, status: "single", visits: 1, progress: 1, city: "Oslo", team: "red", score: 1 }
]

export const LawGrid = Html.component({
  name: "LawGrid",
  props: Schema.Struct({ people: anyOf<ReadonlyArray<Person>>(), pageSize: Schema.Number }),
  model: Schema.Null,
  message: Schema.Never
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) =>
    UseTable(h, {
      key: "table",
      props: {
        ...tableOptions(narrow, h.props.people),
        initialState: { pagination: { pageIndex: 0, pageSize: h.props.pageSize } }
      },
      view: (table) => gridView(h, table)
    })
})

const Message = UiSchema.TaggedEnum({ Changed: { key: anyOf<ControlledKey>(), updater: anyOf<Updater<unknown>>() } })

export const owned: { table: EffectTable<Features, Person> | undefined; early: boolean; views: number } = {
  table: undefined,
  early: false,
  views: 0
}

export const LawOwned = Html.component({
  name: "LawOwned",
  props: Schema.Struct({ people: anyOf<ReadonlyArray<Person>>(), pageSize: Schema.Number }),
  model: Schema.Struct({ state: anyOf<Controlled>(), messages: Schema.Number }),
  message: Message
}).make({
  init: ($) => ({ state: initialControlled($.props.pageSize), messages: 0 }),
  update: {
    Changed: ($, { key, updater }) =>
      $.evolve({
        state: (old) => ({ ...old, [key]: functionalUpdate(updater, old[key]) }) as Controlled,
        messages: (count) => count + 1
      })
  },
  view: (h, model) =>
    h.div.children(
      UseTable(h, {
        key: "table",
        props: { ...tableOptions(narrow, h.props.people), state: model.state },
        changes: Object.fromEntries(
          controlledKeys.map((key) => [key, (updater: Updater<unknown>) => Message.Changed({ key, updater })])
        ),
        view: (table) => {
          owned.table = table
          owned.views++
          if (owned.early) {
            owned.early = false
            table.setPageSize(10)
          }
          return gridView(h, table)
        }
      }),
      h.output.attr("data-testid", "owner").children(
        JSON.stringify({
          pagination: model.state.pagination,
          selected: Object.keys(model.state.rowSelection).sort(),
          messages: model.messages
        })
      )
    )
})

export const draws = { owner: 0, sorting: 0, tables: 0, states: 0, subscribed: 0, live: 0 }

const seen = { tables: new WeakSet<object>(), states: new WeakSet<object>() }

export const held: {
  table: EffectTable<Features, Person, { readonly pageIndex: number }> | undefined
  options: unknown
} = { table: undefined, options: undefined }

export const atoms = { a: createAtom(0), b: createAtom(0) }

const counted = (atom: Atom<number>): ReadonlyAtom<number> =>
  ({
    get: () => atom.get(),
    subscribe: (listener: (value: number) => void) => {
      draws.subscribed++
      draws.live++
      const subscription = atom.subscribe(listener)
      return {
        unsubscribe: () => {
          draws.live--
          subscription.unsubscribe()
        }
      }
    }
  }) as unknown as ReadonlyAtom<number>

const sources = { a: counted(atoms.a), b: counted(atoms.b) }

const selectedOptions = (people: ReadonlyArray<Person>) => ({
  ...tableOptions(narrow, people),
  initialState: { pagination: { pageIndex: 0, pageSize: 2 } }
})

export const LawSelected = Html.component({
  name: "LawSelected",
  props: Schema.Struct({ people: anyOf<ReadonlyArray<Person>>(), second: Schema.Boolean }),
  model: Schema.Struct({ options: anyOf<ReturnType<typeof selectedOptions>>() }),
  message: Schema.Never
}).make({
  init: ($) => ({ options: selectedOptions($.props.people) }),
  update: ($) => $.model,
  view: (h, model) =>
    UseTable(h, {
      key: "table",
      props: model.options,
      selector: (state) => ({ pageIndex: state.pagination.pageIndex }),
      view: (table) => {
        held.table = table
        held.options = model.options
        draws.owner++
        if (!seen.tables.has(table)) {
          seen.tables.add(table)
          draws.tables++
        }
        if (!seen.states.has(table.state)) {
          seen.states.add(table.state)
          draws.states++
        }
        return h.div.children(
          h.output.attr("data-testid", "page-index").children(String(table.state.pageIndex)),
          table.Subscribe(h, {
            key: "sorting",
            selector: (state) => state.sorting.length,
            view: (count) => {
              draws.sorting++
              return h.output.attr("data-testid", "sort-count").children(String(count))
            }
          }),
          Subscribe(h, {
            key: "atom",
            source: h.props.second ? sources.b : sources.a,
            selector: (value) => value * 2,
            view: (doubled) => h.output.attr("data-testid", "atom").children(String(doubled))
          })
        )
      }
    })
})

export const LawFailing = Html.component({
  name: "LawFailing",
  props: Schema.Struct({
    where: Schema.Literals(["none", "table", "subscribe", "source"]),
    message: Schema.String,
    caught: Schema.Boolean
  }),
  model: Schema.Null,
  message: Schema.Never
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => {
    const { caught, message, where } = h.props
    const failing = (place: string) => (): Html.H<never>["span"] => {
      if (where === place) throw new Error(message)
      return h.span
    }
    const catching = (place: string) =>
      caught && where === place
        ? (failure: { readonly cause: Cause.Cause<unknown> }) =>
          h.output.attr("data-testid", "caught").children(`${place} caught ${String(Cause.squash(failure.cause))}`)
        : undefined
    return h.div.children(
      UseTable(h, { key: "other", props: { ...tableOptions(narrow, one) }, view: (table) => h.i.children(String(table.getRowCount())) }),
      failingTable(h, failing, catching)
    )
  }
})

const failingTable = (
  h: Html.H<never>,
  failing: (place: string) => () => Html.H<never>["span"],
  catching: (place: string) => ((failure: { readonly cause: Cause.Cause<unknown> }) => View.Content<never>) | undefined
) =>
  UseTable(h, {
      key: "table",
      props: { ...tableOptions(narrow, one) },
      fallback: catching("table"),
      view: (table) =>
        h.div.attr("data-testid", "drawn").children(
          failing("table")(),
          table.Subscribe(h, {
            key: "subscribe",
            selector: (state) => state.sorting.length,
            fallback: catching("subscribe"),
            view: failing("subscribe")
          }),
          Subscribe(h, { key: "source", source: atoms.a, fallback: catching("source"), view: failing("source") })
        )
    })

export const kinds = [
  "text",
  "number",
  "zero",
  "null",
  "missing",
  "fnText",
  "fnNumber",
  "fnNull",
  "fnTrue",
  "fnElement",
  "fnShorthand",
  "fnHelperText"
] as const

export type Kind = (typeof kinds)[number]

const template = (kind: Kind, label: string): unknown => {
  switch (kind) {
    case "text":
      return label
    case "number":
      return 42
    case "zero":
      return 0
    case "null":
      return null
    case "missing":
      return undefined
    case "fnText":
      return () => `fn ${label}`
    case "fnNumber":
      return () => 7
    case "fnNull":
      return () => null
    case "fnTrue":
      return () => true
    case "fnElement":
      return () => (h: Html.H<never>) => h.em.children(`em ${label}`)
    case "fnShorthand":
      return () => (h: Html.H<never>) => h.em
    case "fnHelperText":
      return () => () => `late ${label}`
  }
}

const helper = createColumnHelper<Features, Person>()

const defined = (entries: Readonly<Record<string, unknown>>): Record<string, never> =>
  Object.fromEntries(Object.entries(entries).filter((entry) => entry[1] !== undefined)) as Record<string, never>

const templateColumns = (chosen: ReadonlyArray<Kind>) =>
  helper.columns(
    chosen.map((kind, index) =>
      helper.accessor("firstName", {
        id: `c${index}`,
        ...defined({
          header: template(kind, `header${index}`),
          cell: template(kind, `cell${index}`),
          footer: template(kind, `footer${index}`),
          aggregatedCell: index % 2 === 0 ? () => `aggregate${index}` : undefined
        })
      })
    )
  )


export const LawTemplates = Html.component({
  name: "LawTemplates",
  props: Schema.Struct({ kinds: anyOf<ReadonlyArray<Kind>>() }),
  model: Schema.Struct({ columns: anyOf<ReturnType<typeof templateColumns>>() }),
  message: Schema.Never
}).make({
  init: ($) => ({ columns: templateColumns($.props.kinds) }),
  update: ($) => $.model,
  view: (h, model) =>
    UseTable(h, {
      key: "table",
      props: { features, columns: model.columns, data: one },
      view: (table) =>
        h.div.children(
          table.getHeaderGroups()[0]?.headers.map((header) =>
            h.div.key(header.id).children(
              h.span.attr("data-slot", "header").children(FlexRender(h, { header })),
              h.span.attr("data-slot", "footer").children(table.FlexRender(h, { footer: header }))
            )
          ),
          table.getRowModel().rows[0]?.getAllCells().map((cell) =>
            h.div.key(cell.id).children(
              h.span.attr("data-slot", "cell").children(FlexRender(h, { cell })),
              h.span.attr("data-slot", "direct").children(flexRender(h, cell.column.columnDef.cell, cell.getContext())),
              h.span.attr("data-slot", "aggregated").children(
                FlexRender(h, { cell: Object.assign(Object.create(cell), { getIsAggregated: () => true }) })
              ),
              h.span.attr("data-slot", "placeholder").children(
                FlexRender(h, {
                  cell: Object.assign(Object.create(cell), { getIsAggregated: () => false, getIsPlaceholder: () => true })
                })
              )
            )
          )
        )
    })
})
