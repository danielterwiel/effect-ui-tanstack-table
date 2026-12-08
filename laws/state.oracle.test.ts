import { differs, oracleProperty, pass } from "@tanstack/oracles"
import { fireEvent, render } from "effect-ui-harness"
import fc from "fast-check"
import type { Person } from "../oracle/shared.ts"
import { element, has, peopleOf, rowIds, seedLists, text } from "./people.ts"
import type { Seed } from "./people.ts"
import { LawGrid, LawOwned, owned } from "./subject.ts"
import { observeOrThrown } from "./support.ts"

const authority =
  "The React original, @tanstack/react-table 9.3.1 over the same core, which bun run oracle compares with the port step by step on the same grid."

const click = (container: HTMLElement, testId: string): boolean => {
  const target = element(container, testId)
  if (target === null) return false
  fireEvent.click(target)
  return true
}

type Sortable = "firstName" | "age" | "status"

type SortAction =
  | { readonly type: "sort"; readonly column: Sortable }
  | { readonly type: "clear" }
  | { readonly type: "data"; readonly seeds: ReadonlyArray<Seed> }

interface SortHistory {
  readonly seeds: ReadonlyArray<Seed>
  readonly actions: ReadonlyArray<SortAction>
}

const sortActions = fc.oneof(
  { weight: 6, arbitrary: fc.record({ type: fc.constant("sort" as const), column: fc.constantFrom<Sortable>("firstName", "age", "status") }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("clear" as const) }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("data" as const), seeds: seedLists(6) }) }
)

const visibleColumns = ["firstName", "lastName", "age", "status"]

const sortedBy = (rows: ReadonlyArray<Person>, sorting: { readonly column: Sortable; readonly desc: boolean } | undefined): Array<Person> => {
  if (sorting === undefined) return [...rows]
  const keyed = rows.map((row, index) => {
    const value = row[sorting.column]
    return { row, index, key: typeof value === "string" ? value.toLowerCase() : value }
  })
  keyed.sort((a, b) => {
    const order = a.key === b.key ? 0 : a.key > b.key ? 1 : -1
    return order === 0 ? a.index - b.index : sorting.desc ? -order : order
  })
  return keyed.map((each) => each.row)
}

const sortSnapshot = (rows: ReadonlyArray<Person>, sorting: { readonly column: Sortable; readonly desc: boolean } | undefined): Array<string> => [
  sortedBy(rows, sorting).map((row) => row.id).join(","),
  visibleColumns.map((column) => (sorting?.column === column ? (sorting.desc ? "descending" : "ascending") : "none")).join(",")
]

oracleProperty<SortHistory, ReadonlyArray<ReadonlyArray<string>>>({
  id: "table.sorting",
  law: {
    statement:
      "For every list of rows and every sequence of header clicks, clears and new lists from the owner, the rows drawn after each step are the current list in the order of the one sorted column (text without regard to case, equal values in their original order), a header goes from its first direction (ascending for text, descending for numbers and for an empty list) to the other and then to unsorted, a click on another header replaces the sorting, and a new list keeps the sorting.",
    authority,
    limits: "One sorted column at a time: nothing about Shift, which the oracle and test/native/handlers.test.ts cover."
  },
  owns: ["src/binding.ts", "src/UseTable.ts", "src/FlexRender.ts"],
  histories: {
    arbitrary: fc.record({ seeds: seedLists(8), actions: fc.array(sortActions, { maxLength: 10 }) }),
    runs: 60,
    fixedSeeds: [1, 2],
    fixed: [
      {
        name: "age twice, then a new list, then first name",
        history: {
          seeds: [
            { firstName: "grace", age: 22, status: "single", kids: 0 },
            { firstName: "Ada", age: 25, status: "single", kids: 0 },
            { firstName: "alan", age: 22, status: "complicated", kids: 0 }
          ],
          actions: [
            { type: "sort", column: "age" },
            { type: "sort", column: "age" },
            { type: "data", seeds: [{ firstName: "Ken", age: 21, status: "single", kids: 0 }, { firstName: "Barbara", age: 20, status: "single", kids: 0 }] },
            { type: "sort", column: "firstName" }
          ]
        }
      }
    ]
  },
  model: (plan) => {
    let rows = peopleOf(plan.seeds)
    let sorting: { readonly column: Sortable; readonly desc: boolean } | undefined
    const shown = [sortSnapshot(rows, sorting)]
    for (const action of plan.actions) {
      if (action.type === "clear") sorting = undefined
      else if (action.type === "data") rows = peopleOf(action.seeds)
      else {
        const first = rows.length === 0 || typeof rows[0]?.[action.column] !== "string"
        if (sorting?.column !== action.column) sorting = { column: action.column, desc: first }
        else if (sorting.desc !== first) sorting = undefined
        else sorting = { column: action.column, desc: !sorting.desc }
      }
      shown.push(sortSnapshot(rows, sorting))
    }
    return shown
  },
  driver: (plan, observe) =>
    observeOrThrown(observe, "after every step", () => {
      const view = render(LawGrid, { props: { people: peopleOf(plan.seeds), pageSize: 20 } })
      const read = (): Array<string> => [
        rowIds(view.container).join(","),
        Array.from(view.container.querySelectorAll("th[data-column]"), (header) => header.getAttribute("aria-sort")).join(",")
      ]
      const shown = [read()]
      for (const action of plan.actions) {
        if (action.type === "clear") click(view.container, "clear-sorting")
        else if (action.type === "data") view.rerender({ people: peopleOf(action.seeds), pageSize: 20 })
        else click(view.container, `sort-${action.column}`)
        shown.push(read())
      }
      view.unmount()
      return shown
    }),
  check: (_plan, observations, expected) => differs("after every step", "rows and headers", observations[0]?.value, expected) ?? pass,
  calibrations: [
    {
      name: "the new list is ignored",
      law: "rows and headers",
      history: { fixed: "age twice, then a new list, then first name" },
      corrupt: (trace) =>
        trace.map((each) => ({ ...each, value: (each.value as ReadonlyArray<unknown>).map((_, index, all) => all[Math.min(index, 2)]) }))
    }
  ]
})

type FilterAction =
  | { readonly type: "name"; readonly text: string }
  | { readonly type: "status"; readonly value: "all" | "single" | "relationship" | "complicated" }

interface FilterHistory {
  readonly seeds: ReadonlyArray<Seed>
  readonly actions: ReadonlyArray<FilterAction>
}

const statuses = ["complicated", "relationship", "single"]

oracleProperty<FilterHistory, ReadonlyArray<ReadonlyArray<string>>>({
  id: "table.filtering",
  law: {
    statement:
      "For every list of rows and every sequence of texts typed into the first-name filter and clicks on the status buttons, the rows drawn after each step are those whose first name contains the text without regard to case (an empty text filters nothing) and whose status equals the chosen one; a status has a button exactly when a row that passes the first-name filter has it; and the count reads the rows left of all rows.",
    authority,
    limits: "Column filters only: the global filter and the page reset after a filter change are covered by the oracle."
  },
  owns: ["src/binding.ts", "src/UseTable.ts", "src/FlexRender.ts"],
  histories: {
    arbitrary: fc.record({
      seeds: seedLists(9),
      actions: fc.array(
        fc.oneof(
          fc.record({ type: fc.constant("name" as const), text: fc.constantFrom("", "a", "A", "an", "e", "KEN", "z") }),
          fc.record({ type: fc.constant("status" as const), value: fc.constantFrom("all" as const, "single" as const, "relationship" as const, "complicated" as const) })
        ),
        { maxLength: 10 }
      )
    }),
    runs: 60,
    fixedSeeds: [1, 2]
  },
  model: (plan) => {
    const rows = peopleOf(plan.seeds)
    let name = ""
    let status: string | undefined
    const snapshot = (): Array<string> => {
      const named = rows.filter((row) => row.firstName.toLowerCase().includes(name.toLowerCase()))
      const left = named.filter((row) => status === undefined || row.status === status)
      return [
        left.map((row) => row.id).join(","),
        statuses.filter((value) => named.some((row) => row.status === value)).join(","),
        `${left.length} of ${rows.length} rows`
      ]
    }
    const shown = [snapshot()]
    for (const action of plan.actions) {
      if (action.type === "name") name = action.text
      else if (action.value === "all") status = undefined
      else if (rows.some((row) => row.firstName.toLowerCase().includes(name.toLowerCase()) && row.status === action.value)) status = action.value
      shown.push(snapshot())
    }
    return shown
  },
  driver: (plan, observe) =>
    observeOrThrown(observe, "after every step", () => {
      const view = render(LawGrid, { props: { people: peopleOf(plan.seeds), pageSize: 20 } })
      const read = (): Array<string> => [
        rowIds(view.container).join(","),
        statuses.filter((value) => has(view.container, `status-${value}`)).join(","),
        text(view.container, "count")
      ]
      const shown = [read()]
      for (const action of plan.actions) {
        if (action.type === "status") click(view.container, `status-${action.value}`)
        else fireEvent.input(element(view.container, "filter-name") as HTMLElement, { target: { value: action.text } })
        shown.push(read())
      }
      view.unmount()
      return shown
    }),
  check: (_plan, observations, expected) => differs("after every step", "rows, buttons and count", observations[0]?.value, expected) ?? pass
})

type PageAction =
  | { readonly type: "next" | "previous" | "first" | "last" }
  | { readonly type: "size"; readonly size: 5 | 10 | 20 }

const pageActions: fc.Arbitrary<PageAction> = fc.oneof(
  { weight: 4, arbitrary: fc.record({ type: fc.constantFrom("next" as const, "previous" as const, "first" as const, "last" as const) }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("size" as const), size: fc.constantFrom(5 as const, 10 as const, 20 as const) }) }
)

interface Pagination {
  readonly index: number
  readonly size: number
}

const paged = (pagination: Pagination, count: number, action: PageAction): Pagination => {
  const pages = Math.ceil(count / pagination.size)
  switch (action.type) {
    case "next":
      return { ...pagination, index: pagination.index + 1 }
    case "previous":
      return { ...pagination, index: Math.max(0, pagination.index - 1) }
    case "first":
      return { ...pagination, index: 0 }
    case "last":
      return pages <= 0 ? pagination : { ...pagination, index: pages - 1 }
    case "size":
      return { index: Math.floor((pagination.size * pagination.index) / action.size), size: action.size }
  }
}

const pageOf = <A>(rows: ReadonlyArray<A>, pagination: Pagination): Array<A> =>
  rows.slice(pagination.index * pagination.size, (pagination.index + 1) * pagination.size)

const pageClick = (container: HTMLElement, action: PageAction): boolean =>
  click(container, action.type === "size" ? `size-${action.size}` : action.type)

interface PageHistory {
  readonly count: number
  readonly actions: ReadonlyArray<PageAction>
}

oracleProperty<PageHistory, ReadonlyArray<ReadonlyArray<string>>>({
  id: "table.pagination",
  law: {
    statement:
      "For every number of rows and every sequence of next, previous, first, last and page-size clicks, the page drawn after each step is the slice of rows of that page, and the label reads its number of the number of pages: previous stops at the first page, next goes on past the last one to an empty page, last does nothing when there are no pages, and a new page size keeps the first row of the page on the page.",
    authority,
    limits: "Client-side pagination with the three page sizes of the grid: nothing about manual pagination or a page count from the server."
  },
  owns: ["src/binding.ts", "src/UseTable.ts", "src/FlexRender.ts"],
  histories: {
    arbitrary: fc.record({ count: fc.integer({ min: 0, max: 23 }), actions: fc.array(pageActions, { maxLength: 12 }) }),
    runs: 60,
    fixedSeeds: [1, 2],
    fixed: [{ name: "to the end, past it, and a larger page", history: { count: 12, actions: [{ type: "last" }, { type: "next" }, { type: "size", size: 10 }, { type: "previous" }] } }]
  },
  model: (plan) => {
    const ids = Array.from({ length: plan.count }, (_, index) => `p${index}`)
    let pagination: Pagination = { index: 0, size: 5 }
    const snapshot = (): Array<string> => [
      pageOf(ids, pagination).join(","),
      `Page ${pagination.index + 1} of ${Math.ceil(plan.count / pagination.size)}`
    ]
    const shown = [snapshot()]
    for (const action of plan.actions) {
      pagination = paged(pagination, plan.count, action)
      shown.push(snapshot())
    }
    return shown
  },
  driver: (plan, observe) =>
    observeOrThrown(observe, "after every step", () => {
      const seeds = Array.from({ length: plan.count }, () => ({ firstName: "Ada", age: 20, status: "single", kids: 0 }))
      const view = render(LawGrid, { props: { people: peopleOf(seeds), pageSize: 5 } })
      const read = (): Array<string> => [rowIds(view.container).join(","), text(view.container, "page")]
      const shown = [read()]
      for (const action of plan.actions) {
        pageClick(view.container, action)
        shown.push(read())
      }
      view.unmount()
      return shown
    }),
  check: (_plan, observations, expected) => differs("after every step", "page and label", observations[0]?.value, expected) ?? pass,
  calibrations: [
    {
      name: "next stops at the last page",
      law: "page and label",
      history: { fixed: "to the end, past it, and a larger page" },
      corrupt: (trace) =>
        trace.map((each) => ({
          ...each,
          value: (each.value as ReadonlyArray<unknown>).map((step, index, all) => (index === 2 ? all[1] : step))
        }))
    }
  ]
})

type SelectAction = { readonly type: "row"; readonly index: number } | { readonly type: "page" } | { readonly type: "next" | "previous" }

const selectActions: fc.Arbitrary<SelectAction> = fc.oneof(
  { weight: 4, arbitrary: fc.record({ type: fc.constant("row" as const), index: fc.integer({ min: 0, max: 4 }) }) },
  { weight: 2, arbitrary: fc.record({ type: fc.constant("page" as const) }) },
  { weight: 2, arbitrary: fc.record({ type: fc.constantFrom("next" as const, "previous" as const) }) }
)

interface SelectHistory {
  readonly count: number
  readonly actions: ReadonlyArray<SelectAction>
}

const selectStep = (
  ids: ReadonlyArray<string>,
  pagination: Pagination,
  selected: ReadonlySet<string>,
  action: SelectAction
): { readonly pagination: Pagination; readonly selected: ReadonlySet<string>; readonly sent: boolean } => {
  if (action.type === "next" || action.type === "previous") {
    return { pagination: paged(pagination, ids.length, action), selected, sent: true }
  }
  const page = pageOf(ids, pagination)
  const next = new Set(selected)
  if (action.type === "row") {
    const id = page[action.index]
    if (id === undefined) return { pagination, selected, sent: false }
    if (!next.delete(id)) next.add(id)
    return { pagination, selected: next, sent: true }
  }
  const all = page.length > 0 && page.every((id) => selected.has(id))
  for (const id of page) {
    if (all) next.delete(id)
    else next.add(id)
  }
  return { pagination, selected: next, sent: true }
}

const selectClick = (container: HTMLElement, action: SelectAction): boolean =>
  action.type === "row"
    ? click(container, `select-${rowIds(container)[action.index] ?? "none"}`)
    : click(container, action.type === "page" ? "select-all" : action.type)

const selectHistories = {
  arbitrary: fc.record({ count: fc.integer({ min: 0, max: 12 }), actions: fc.array(selectActions, { maxLength: 12 }) }),
  runs: 60,
  fixedSeeds: [1, 2],
  fixed: [
    {
      name: "one row, the page, the next page, the page again",
      history: {
        count: 8,
        actions: [{ type: "row", index: 1 }, { type: "page" }, { type: "next" }, { type: "page" }, { type: "page" }, { type: "previous" }] as ReadonlyArray<SelectAction>
      }
    }
  ]
}

const plain = (count: number): Array<Person> =>
  peopleOf(Array.from({ length: count }, () => ({ firstName: "Ada", age: 20, status: "single", kids: 0 })))

oracleProperty<SelectHistory, ReadonlyArray<ReadonlyArray<string>>>({
  id: "table.selection",
  law: {
    statement:
      "For every number of rows and every sequence of clicks on row checkboxes, on the page checkbox and on next and previous, the selected rows after each step are those toggled an odd number of times, where the page checkbox selects every row of the page unless all of them are selected and then clears them; each row checkbox on the page shows its row's state, and the page checkbox is checked exactly when the page has rows and all are selected.",
    authority,
    limits: "Rows without sub rows, five to a page: nothing about selecting a parent with its children or about ranges."
  },
  owns: ["src/binding.ts", "src/UseTable.ts", "src/FlexRender.ts"],
  histories: selectHistories,
  model: (plan) => {
    const ids = Array.from({ length: plan.count }, (_, index) => `p${index}`)
    let pagination: Pagination = { index: 0, size: 5 }
    let selected: ReadonlySet<string> = new Set()
    const snapshot = (): Array<string> => {
      const page = pageOf(ids, pagination)
      return [
        ids.filter((id) => selected.has(id)).join(","),
        page.map((id) => `${id}:${selected.has(id)}`).join(","),
        String(page.length > 0 && page.every((id) => selected.has(id)))
      ]
    }
    const shown = [snapshot()]
    for (const action of plan.actions) {
      ;({ pagination, selected } = selectStep(ids, pagination, selected, action))
      shown.push(snapshot())
    }
    return shown
  },
  driver: (plan, observe) =>
    observeOrThrown(observe, "after every step", () => {
      const view = render(LawGrid, { props: { people: plain(plan.count), pageSize: 5 } })
      const read = (): Array<string> => [
        Object.keys(JSON.parse(text(view.container, "state")).rowSelection).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1))).join(","),
        rowIds(view.container).map((id) => `${id}:${(element(view.container, `select-${id}`) as HTMLInputElement).checked}`).join(","),
        String((element(view.container, "select-all") as HTMLInputElement).checked)
      ]
      const shown = [read()]
      for (const action of plan.actions) {
        selectClick(view.container, action)
        shown.push(read())
      }
      view.unmount()
      return shown
    }),
  check: (_plan, observations, expected) => differs("after every step", "selection", observations[0]?.value, expected) ?? pass
})

type ExpandAction = { readonly type: "row"; readonly index: number } | { readonly type: "all" }

interface ExpandHistory {
  readonly seeds: ReadonlyArray<Seed>
  readonly actions: ReadonlyArray<ExpandAction>
}

oracleProperty<ExpandHistory, ReadonlyArray<ReadonlyArray<string>>>({
  id: "table.expansion",
  law: {
    statement:
      "For every list of rows with zero to two sub rows each and every sequence of clicks on a row's expander and on the expand-all button, the rows drawn after each step are the top rows in order, each followed by its sub rows exactly when it is expanded; a row has an expander exactly when it has sub rows; expand-all expands every such row unless all are expanded and then collapses them, and its label says which of the two it will do.",
    authority,
    limits: "One level of sub rows, all on one page: nothing about expanded rows across pages."
  },
  owns: ["src/binding.ts", "src/UseTable.ts", "src/FlexRender.ts"],
  histories: {
    arbitrary: fc.record({
      seeds: seedLists(6),
      actions: fc.array(
        fc.oneof(
          { weight: 3, arbitrary: fc.record({ type: fc.constant("row" as const), index: fc.integer({ min: 0, max: 5 }) }) },
          { weight: 1, arbitrary: fc.record({ type: fc.constant("all" as const) }) }
        ),
        { maxLength: 10 }
      )
    }),
    runs: 60,
    fixedSeeds: [1, 2]
  },
  model: (plan) => {
    const rows = peopleOf(plan.seeds, true)
    const parents = rows.filter((row) => (row.subRows?.length ?? 0) > 0).map((row) => row.id)
    let expanded: true | ReadonlySet<string> = new Set()
    const open = (id: string): boolean => expanded === true || expanded.has(id)
    const all = (): boolean => expanded === true || (expanded.size > 0 && parents.length > 0 && parents.every(open))
    const snapshot = (): Array<string> => [
      rows.flatMap((row) => [row.id, ...(open(row.id) ? (row.subRows ?? []).map((sub) => sub.id) : [])]).join(","),
      parents.map((id) => `${id}:${open(id)}`).join(","),
      all() ? "Collapse all" : "Expand all"
    ]
    const shown = [snapshot()]
    for (const action of plan.actions) {
      if (action.type === "all") {
        if (all()) expanded = new Set()
        else if (parents.length > 0) expanded = true
      } else {
        const id = rows[action.index]?.id
        if (id !== undefined && parents.includes(id)) {
          const next: Set<string> = new Set(expanded === true ? parents : expanded)
          if (!next.delete(id)) next.add(id)
          expanded = next
        }
      }
      shown.push(snapshot())
    }
    return shown
  },
  driver: (plan, observe) =>
    observeOrThrown(observe, "after every step", () => {
      const view = render(LawGrid, { props: { people: peopleOf(plan.seeds, true), pageSize: 20 } })
      const read = (): Array<string> => [
        rowIds(view.container).join(","),
        Array.from(view.container.querySelectorAll("[data-testid^=expand-p]"), (button) =>
          `${button.getAttribute("data-testid")?.slice(7)}:${button.getAttribute("aria-expanded")}`).join(","),
        text(view.container, "expand-all")
      ]
      const shown = [read()]
      for (const action of plan.actions) {
        click(view.container, action.type === "all" ? "expand-all" : `expand-p${action.index}`)
        shown.push(read())
      }
      view.unmount()
      return shown
    }),
  check: (_plan, observations, expected) => differs("after every step", "rows and expanders", observations[0]?.value, expected) ?? pass
})

interface OwnerHistory extends SelectHistory {
  readonly early: boolean
}

oracleProperty<OwnerHistory, ReadonlyArray<ReadonlyArray<string>>>({
  id: "table.owner",
  law: {
    statement:
      "With the pagination and the selection held in the owner's Model and reported through changes, for every number of rows and every sequence of clicks on row checkboxes, the page checkbox, next and previous, the owner's Model after each step holds the page and the selected rows that the table's own state would hold, the owner has received exactly one message for each click that found its target, the page drawn is the page of the Model, the table's own atoms hold what the Model holds, and the table's view has run once at mount and once for each message; a change made while the first view is drawn, before the binding can send, arrives as one message once it is mounted.",
    authority,
    limits: "Pagination and selection only, changed by clicks: a change the core makes on its own later (a page reset) is covered by the oracle."
  },
  owns: ["src/binding.ts", "src/UseTable.ts", "src/FlexRender.ts"],
  histories: {
    arbitrary: fc.record({
      count: fc.integer({ min: 0, max: 12 }),
      actions: fc.array(selectActions, { maxLength: 12 }),
      early: fc.boolean()
    }),
    runs: 60,
    fixedSeeds: [1, 2],
    fixed: [
      {
        name: "a page size set while the first view is drawn, then the next page",
        history: { count: 12, actions: [{ type: "next" }, { type: "row", index: 0 }, { type: "page" }], early: true }
      }
    ]
  },
  model: (plan) => {
    const ids = Array.from({ length: plan.count }, (_, index) => `p${index}`)
    let pagination: Pagination = { index: 0, size: plan.early ? 10 : 5 }
    let selected: ReadonlySet<string> = new Set()
    let messages = plan.early ? 1 : 0
    const snapshot = (): Array<string> => {
      const held = { pageIndex: pagination.index, pageSize: pagination.size }
      const chosen = ids.filter((id) => selected.has(id)).sort()
      return [
        JSON.stringify({ pagination: held, selected: chosen, messages }),
        pageOf(ids, pagination).map((id) => `${id}:${selected.has(id)}`).join(","),
        JSON.stringify({ pagination: held, selected: chosen }),
        `views ${messages + 1}`
      ]
    }
    const shown = [snapshot()]
    for (const action of plan.actions) {
      const step = selectStep(ids, pagination, selected, action)
      pagination = step.pagination
      selected = step.selected
      messages += step.sent ? 1 : 0
      shown.push(snapshot())
    }
    return shown
  },
  driver: (plan, observe) =>
    observeOrThrown(observe, "after every step", () => {
      owned.early = plan.early
      owned.views = 0
      const view = render(LawOwned, { props: { people: plain(plan.count), pageSize: 5 } })
      const read = (): Array<string> => [
        text(view.container, "owner"),
        rowIds(view.container).map((id) => `${id}:${(element(view.container, `select-${id}`) as HTMLInputElement).checked}`).join(","),
        JSON.stringify({
          pagination: owned.table?.baseAtoms.pagination.get(),
          selected: Object.keys(owned.table?.baseAtoms.rowSelection.get() ?? {}).sort()
        }),
        `views ${owned.views}`
      ]
      const shown = [read()]
      for (const action of plan.actions) {
        selectClick(view.container, action)
        shown.push(read())
      }
      view.unmount()
      return shown
    }),
  check: (_plan, observations, expected) => differs("after every step", "the owner's Model, the page and the table's atoms", observations[0]?.value, expected) ?? pass
})
