import { differs, oracleProperty, pass } from "@tanstack/oracles"
import { act, render } from "effect-ui-harness"
import fc from "fast-check"
import { peopleOf, text } from "./people.ts"
import { atoms, draws, held, kinds, LawFailing, LawSelected, LawTemplates } from "./subject.ts"
import type { Kind } from "./subject.ts"
import { observeOrThrown } from "./support.ts"

type DrawAction =
  | { readonly type: "next" | "previous" | "sort" | "clear" | "select" | "flip" }
  | { readonly type: "size"; readonly size: 2 | 3 }
  | { readonly type: "a" | "b"; readonly value: number }

interface DrawHistory {
  readonly count: number
  readonly actions: ReadonlyArray<DrawAction>
}

const drawActions: fc.Arbitrary<DrawAction> = fc.oneof(
  { weight: 6, arbitrary: fc.record({ type: fc.constantFrom("next" as const, "previous" as const, "sort" as const, "clear" as const, "select" as const, "flip" as const) }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("size" as const), size: fc.constantFrom(2 as const, 3 as const) }) },
  { weight: 2, arbitrary: fc.record({ type: fc.constantFrom("a" as const, "b" as const), value: fc.integer({ min: 0, max: 3 }) }) }
)

oracleProperty<DrawHistory, ReadonlyArray<ReadonlyArray<string>>>({
  id: "binding.draws",
  law: {
    statement:
      "For an owner that keeps its options object and selects a fresh object holding the page index, a table.Subscribe inside it that selects the number of sorted columns, and a Subscribe on one of two atoms that selects twice its value: after every change made to the table or the atoms from outside a handler, each shows its current selection; the owner's view has run once more exactly when the page index changed or the owner got new props; the subscriber's view has run once more exactly when its number changed or the owner's view ran; a change of sorting direction, of the selection of rows or of the atom that is not the source runs neither; the table object and its state are new objects exactly when the page index changed, and table.options is the owner's object; the atom is subscribed to once at mount and once more for each switch of source, one subscription is live while mounted and none after unmount.",
    authority:
      "The React original: useTable(options, selector) renders its component only for a new selection, and Subscribe renders only its own children for its own (upstream tests useTable.test.tsx and adapterReactivity.test.tsx, which run against this binding in test/tests).",
    limits: "Counts views of the owner and of one subscriber: the view of the atom subscriber is not counted, only what it shows."
  },
  owns: ["src/binding.ts", "src/Subscribe.ts", "src/UseTable.ts"],
  histories: {
    arbitrary: fc.record({ count: fc.integer({ min: 1, max: 7 }), actions: fc.array(drawActions, { maxLength: 14 }) }),
    runs: 80,
    fixedSeeds: [1, 2],
    fixed: [
      {
        name: "a sort, its other direction, a page, the other atom, the switch",
        history: {
          count: 5,
          actions: [
            { type: "sort" },
            { type: "sort" },
            { type: "next" },
            { type: "b", value: 3 },
            { type: "flip" },
            { type: "a", value: 1 },
            { type: "b", value: 2 },
            { type: "sort" },
            { type: "flip" },
            { type: "a", value: 3 }
          ]
        }
      }
    ]
  },
  model: (plan) => {
    let index = 0
    let size = 2
    let sort: "none" | "first" | "second" = "none"
    let a = 0
    let b = 0
    let second = false
    let owner = 1
    let subscriber = 1
    let objects = 1
    let subscriptions = 1
    const snapshot = (): Array<string> => [
      String(index),
      String(sort === "none" ? 0 : 1),
      String((second ? b : a) * 2),
      String(owner),
      String(subscriber),
      `tables ${objects}, states ${objects}, the owner's options true`,
      `subscribed ${subscriptions}, live 1`
    ]
    const shown = [snapshot()]
    for (const action of plan.actions) {
      const before = { index, sorted: sort === "none" ? 0 : 1 }
      let props = false
      switch (action.type) {
        case "next":
          index += 1
          break
        case "previous":
          index = Math.max(0, index - 1)
          break
        case "size":
          index = Math.floor((size * index) / action.size)
          size = action.size
          break
        case "sort":
          sort = sort === "none" ? "first" : sort === "first" ? "second" : "none"
          break
        case "clear":
          sort = "none"
          break
        case "select":
          break
        case "a":
          a = action.value
          break
        case "b":
          b = action.value
          break
        case "flip":
          second = !second
          props = true
          subscriptions += 1
          break
      }
      const ownerRan = props || index !== before.index
      if (index !== before.index) objects += 1
      if (ownerRan) owner += 1
      if (ownerRan || (sort === "none" ? 0 : 1) !== before.sorted) subscriber += 1
      shown.push(snapshot())
    }
    return [...shown, ["live after unmount 0"]]
  },
  driver: (plan, observe) =>
    observeOrThrown(observe, "after every change", () => {
      const people = peopleOf(Array.from({ length: plan.count }, () => ({ firstName: "Ada", age: 20, status: "single", kids: 0 })))
      atoms.a.set(0)
      atoms.b.set(0)
      Object.assign(draws, { owner: 0, sorting: 0, tables: 0, states: 0, subscribed: 0, live: 0 })
      let second = false
      const view = render(LawSelected, { props: { people, second } })
      const read = (): Array<string> => [
        text(view.container, "page-index"),
        text(view.container, "sort-count"),
        text(view.container, "atom"),
        String(draws.owner),
        String(draws.sorting),
        `tables ${draws.tables}, states ${draws.states}, the owner's options ${held.table?.options === held.options}`,
        `subscribed ${draws.subscribed}, live ${draws.live}`
      ]
      const shown = [read()]
      for (const action of plan.actions) {
        void act(() => {
          const table = held.table
          if (table === undefined) throw new Error("the owner's view has not run")
          switch (action.type) {
            case "next":
              return table.nextPage()
            case "previous":
              return table.previousPage()
            case "size":
              return table.setPageSize(action.size)
            case "sort":
              return table.getColumn("firstName")?.toggleSorting()
            case "clear":
              return table.resetSorting(true)
            case "select":
              return table.toggleAllRowsSelected()
            case "a":
              return atoms.a.set(action.value)
            case "b":
              return atoms.b.set(action.value)
            case "flip":
              second = !second
              return view.rerender({ people, second })
          }
          return undefined
        })
        shown.push(read())
      }
      view.unmount()
      return [...shown, [`live after unmount ${draws.live}`]]
    }),
  check: (_plan, observations, expected) => differs("after every change", "selections and view counts", observations[0]?.value, expected) ?? pass,
  calibrations: [
    {
      name: "the owner's view runs for every change",
      law: "selections and view counts",
      history: { fixed: "a sort, its other direction, a page, the other atom, the switch" },
      corrupt: (trace) =>
        trace.map((each) => ({
          ...each,
          value: (each.value as ReadonlyArray<ReadonlyArray<string>>).map((step, index) =>
            step.length === 1 ? step : [step[0], step[1], step[2], String(index + 1), String(index + 1), step[5], step[6]])
        }))
    }
  ]
})

interface TemplateHistory {
  readonly kinds: ReadonlyArray<Kind>
}

const drawn = (kind: Kind, slot: "header" | "cell" | "footer", index: number): string => {
  const label = `${slot}${index}`
  switch (kind) {
    case "text":
      return label
    case "number":
      return "42"
    case "zero":
      return "0"
    case "null":
    case "fnNull":
    case "fnTrue":
      return ""
    case "missing":
      return slot === "header" ? "firstName" : slot === "cell" ? "Ada" : ""
    case "fnText":
      return `fn ${label}`
    case "fnNumber":
      return "7"
    case "fnElement":
      return `<em>em ${label}</em>`
    case "fnShorthand":
      return "<em></em>"
    case "fnHelperText":
      return `late ${label}`
  }
}

oracleProperty<TemplateHistory, ReadonlyArray<string>>({
  id: "flex.render",
  law: {
    statement:
      "For every choice of template per column (text, a number, zero, null, none, or a function that returns text, a number, null, true, an element built with the helper, the helper's bare tag, or text from the helper), FlexRender draws for the header, the cell and the footer, and flexRender for the cell template with the cell's context: the text as it is, a number as its digits, nothing for null and for true, the core's default for a missing header (the accessor key) and a missing cell (the value), and what the helper function returns; an aggregated cell draws the column's aggregatedCell when it has one and its cell otherwise; a placeholder cell draws nothing.",
    authority:
      "The React original's FlexRender and flexRender (FlexRender.tsx at the tag): the same branches, with a React element where this draws an Effect UI view.",
    limits: "One row and plain templates: nothing about templates that hold state."
  },
  owns: ["src/FlexRender.ts", "src/UseTable.ts"],
  histories: {
    arbitrary: fc.record({ kinds: fc.array(fc.constantFrom(...kinds), { minLength: 1, maxLength: kinds.length }) }),
    runs: 60,
    fixedSeeds: [1, 2],
    fixed: [{ name: "one of each", history: { kinds: [...kinds] } }]
  },
  model: (plan) =>
    plan.kinds.flatMap((kind, index) => [
      `header:${drawn(kind, "header", index)}`,
      `footer:${drawn(kind, "footer", index)}`,
      `cell:${drawn(kind, "cell", index)}`,
      `direct:${drawn(kind, "cell", index)}`,
      `aggregated:${index % 2 === 0 ? `aggregate${index}` : drawn(kind, "cell", index)}`,
      "placeholder:"
    ]),
  driver: (plan, observe) =>
    observeOrThrown(observe, "after mount", () => {
      const view = render(LawTemplates, { props: { kinds: plan.kinds } })
      const slot = (name: string): Array<string> =>
        Array.from(view.container.querySelectorAll(`[data-slot=${name}]`), (element) => `${name}:${element.innerHTML}`)
      const slots = ["header", "footer", "cell", "direct", "aggregated", "placeholder"].map(slot)
      const shown = plan.kinds.flatMap((_, index) => slots.map((each) => each[index] ?? "(not drawn)"))
      view.unmount()
      return shown
    }),
  check: (_plan, observations, expected) => differs("after mount", "what each slot draws", observations[0]?.value, expected) ?? pass,
  calibrations: [
    {
      name: "a number is not drawn",
      law: "what each slot draws",
      history: { fixed: "one of each" },
      corrupt: (trace) =>
        trace.map((each) => ({ ...each, value: (each.value as ReadonlyArray<string>).map((drawing) => drawing.replace(/:42$/, ":")) }))
    }
  ]
})

interface FailureHistory {
  readonly where: "none" | "table" | "subscribe" | "source"
  readonly message: string
  readonly caught: boolean
}

oracleProperty<FailureHistory, string>({
  id: "binding.failures",
  law: {
    statement:
      "For a view closure that throws in UseTable, in table.Subscribe or in Subscribe: with a fallback on that call the fallback is drawn with the error, and only it; without one the error reaches the caller of the owner unchanged, as an error thrown in a React component reaches its boundary; when nothing throws, everything is drawn.",
    authority:
      "The React original: an error thrown while rendering a component that calls useTable, or the children of Subscribe, goes to the nearest error boundary.",
    limits: "Errors thrown by the view closures at mount: nothing about errors thrown later or inside the core."
  },
  owns: ["src/binding.ts", "src/Subscribe.ts", "src/UseTable.ts"],
  histories: {
    arbitrary: fc.record({
      where: fc.constantFrom("none" as const, "table" as const, "subscribe" as const, "source" as const),
      message: fc.constantFrom("broken", "no rows", "x"),
      caught: fc.boolean()
    }),
    runs: 24,
    fixedSeeds: [1, 2],
    fixed: [{ name: "the table's view throws and nothing catches", history: { where: "table", message: "broken", caught: false } }]
  },
  model: (plan) =>
    plan.where === "none"
      ? "drew 3 parts"
      : plan.caught
      ? `${plan.where} caught Error: ${plan.message}`
      : `threw ${plan.message}`,
  driver: (plan, observe) =>
    observeOrThrown(observe, "after mount", () => {
      try {
        const view = render(LawFailing, { props: plan })
        const caught = view.container.querySelector("[data-testid=caught]")?.textContent
        const drawn = `drew ${view.container.querySelectorAll("[data-testid=drawn] > span").length} parts`
        view.unmount()
        return caught ?? drawn
      } catch (error) {
        return `threw ${error instanceof Error ? error.message : String(error)}`
      }
    }),
  check: (_plan, observations, expected) => differs("after mount", "what the caller sees", observations[0]?.value, expected) ?? pass,
  calibrations: [
    {
      name: "the error is swallowed",
      law: "what the caller sees",
      history: { fixed: "the table's view throws and nothing catches" },
      corrupt: (trace) => trace.map((each) => ({ ...each, value: "drew 0 parts" }))
    }
  ]
})
