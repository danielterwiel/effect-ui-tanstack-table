# @danielterwiel/effect-ui-tanstack-table

TanStack Table for Effect UI, the UI library that ships in the [`effect`](https://www.npmjs.com/package/effect) package as `effect/ui`: a minimal adapter that is the counterpart of `@tanstack/react-table` 9.3.1, one `UseTable` binding with `Subscribe` and `FlexRender` over the framework-neutral [`@tanstack/table-core`](https://www.npmjs.com/package/@tanstack/table-core) 9.3.1, with its feature registry, column definitions and row models, and with no React at run time.

> **Experimental.** Every export of `effect/ui` and `effect/ui/html` is marked `@stability experimental` in `effect` 4.2.1, and this package is built on them, so it is experimental too: a later `effect` may break it.
>
> It was tested with `effect` 4.2.1 and with no other version, so its peer dependency is exactly `4.2.1`. What you see when you add this package, without `effect@4.2.1` on the same line, to a project that has another `effect` (measured with npm 11.20.0 and bun 1.4.5, with `effect` 4.2.0 in the project):
>
> - npm, when the project's range for `effect` admits 4.2.1 (`^4.2.0`): it installs this package and moves `effect` to 4.2.1.
> - npm, when the project's range excludes 4.2.1 (an exact `4.2.0`): it stops with `ERESOLVE unable to resolve dependency tree` and names `peer effect@"4.2.1" from @danielterwiel/effect-ui-tanstack-table@0.1.0`. `--force` and `--legacy-peer-deps` install it anyway, against a version it was never run with.
> - bun, with an exact `4.2.0`: it installs this package without a warning and leaves `effect` at 4.2.0. Check the version yourself.

## Install

```sh
npm install @danielterwiel/effect-ui-tanstack-table effect@4.2.1
```

```sh
bun add @danielterwiel/effect-ui-tanstack-table effect@4.2.1
```

ESM only. Besides the `effect` peer, a consumer gets two dependencies, both used unchanged: `@tanstack/table-core`, pinned exactly at 9.3.1, and `@tanstack/store`, the store the core's atoms are made of, at the range the core itself asks for, `^0.11.2` (0.11.3 was installed on 2026-12-10). Everything `@tanstack/table-core` exports is re-exported, so an app imports from this package alone.

The exception is an atom of your own, for the option `atoms` or as a `source`: this package exports no `createAtom`, as the React package does not, so install the store beside it.

```sh
npm install @tanstack/store
```

Keep it in the core's range, so that the project has one copy. Measured on 2026-12-10 with this package in an empty project: `@tanstack/store` without a version and `@tanstack/store@0.11.2` with npm, and without a version with bun, each gave one copy, and the table followed atoms given as `atoms`. With `@tanstack/store@0.10.0` there were copies of two versions, nothing warned, and the table did not draw again when such an atom changed, as the core cannot follow an atom of another copy; `npm ls @tanstack/store` shows it.

This is version 9 of TanStack Table, the one with the feature registry (`tableFeatures`), not version 8.

## Usage

```ts
import { Effect, Layer, Schema } from "effect"
import { BrowserHost, Html } from "effect/ui/html"
import {
  createColumnHelper,
  createSortedRowModel,
  FlexRender,
  rowSortingFeature,
  sortFns,
  tableFeatures,
  UseTable
} from "@danielterwiel/effect-ui-tanstack-table"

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

const People = Html.component({ name: "People", model: Schema.Null, message: Schema.Never }).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) =>
    UseTable(h, { key: "people", props: { features, columns, data } }, (table) =>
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
      ))
})

const root = document.getElementById("root")
if (root !== null) {
  Effect.runFork(Layer.launch(BrowserHost.mount(People, {}, root)))
}
```

This is a whole entry file for a page that has an element with the id `root`. It draws a table of two people, "Grace" before "Ada", each age in bold; a click on the header "Name" sorts the rows by name, so "Ada" comes first.

The block above is tested as it stands: `scripts/readme-example.test.ts`, part of `bun run check`, reads it from this file, compiles it against the declarations the package ships, runs it against the built package imported by its name, clicks the header and reads the rows.

### How it maps from React

| React | This package |
| --- | --- |
| `const table = useTable(options, selector?)` in a function component | `UseTable(h, { key?, props: options, selector?, changes?, fallback? }, (table) => …)` in a `view`. What used the hook's result goes into the function that is the third argument |
| `table.state`, `table.options`, every method of the core table | the same, on the `table` the closure gets |
| `<table.Subscribe selector={…}>{(selected) => …}</table.Subscribe>` | `table.Subscribe(h, { key?, selector, fallback? }, (selected) => …)`; with `source` it reads that atom or store instead of the table's store |
| `<Subscribe source={atom} selector={…}>{(selected) => …}</Subscribe>` | `Subscribe(h, { key?, source, selector?, fallback? }, (selected) => …)` |
| `<FlexRender cell={cell} />`, `<table.FlexRender header={header} />` | `FlexRender(h, { cell })`, `table.FlexRender(h, { header })`: a function that returns what goes into `.children(…)` |
| `flexRender(template, props)` | `flexRender(h, template, props)` |
| `ReactTable<TFeatures, TData, TSelected>` | `EffectTable<TFeatures, TData, TSelected>` |
| a template that returns JSX | a template that returns text, a number, a view, or a function of the helper: `(context) => (h: Html.H<Msg>) => h.strong.children(…)`. `flexRender` calls that function with the `h` it was given |
| `onClick={() => table.nextPage()}` | `.on("click", () => { table.nextPage(); return undefined })`: the table's own store is the state, and the binding draws again when it changes |
| `state: { sorting }` with `onSortingChange: setSorting` | `state: { sorting: model.sorting }` with `changes: { sorting: (updater) => Message.SortingChanged({ updater }) }` (below) |


### State in the owner's Model

In React the caller passes `onSortingChange: setSorting`. In this package `changes` names the slices to report, and each change comes up as a message of the owner, whoever caused it: a handler, or the core itself (a page index reset, a column resize):

```ts
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import {
  createColumnHelper,
  createSortedRowModel,
  functionalUpdate,
  rowSortingFeature,
  sortFns,
  tableFeatures,
  UseTable
} from "@danielterwiel/effect-ui-tanstack-table"
import type { SortingState, Updater } from "@danielterwiel/effect-ui-tanstack-table"

interface Person {
  readonly name: string
  readonly age: number
}

const features = tableFeatures({ rowSortingFeature, sortedRowModel: createSortedRowModel(), sortFns })
const helper = createColumnHelper<typeof features, Person>()
const columns = helper.columns([helper.accessor("name", { header: "Name" })])
const data: ReadonlyArray<Person> = [{ name: "Grace", age: 45 }, { name: "Ada", age: 36 }]

const Message = UiSchema.TaggedEnum({
  SortingChanged: { updater: Schema.declare((input): input is Updater<SortingState> => true) }
})

export const Sorted = Html.component({
  name: "Sorted",
  model: Schema.Struct({ sorting: Schema.declare((input): input is SortingState => true) }),
  message: Message
}).make({
  init: () => ({ sorting: [] }),
  update: { SortingChanged: ($, { updater }) => $.evolve({ sorting: (old) => functionalUpdate(updater, old) }) },
  view: (h, model) =>
    UseTable(h, {
      props: { features, columns, data, state: { sorting: model.sorting } },
      changes: { sorting: (updater) => Message.SortingChanged({ updater }) }
    }, (table) =>
      h.button.on("click", () => {
        table.getColumn("name")?.toggleSorting()
        return undefined
      }).children("Sort by name"))
})
```

`changes: { sorting: … }` sets the core's `onSortingChange` option (and `pagination` sets `onPaginationChange`, and so on) to a callback that sends the message. A slice in `state` without an entry in `changes` and without an `on…Change` option of its own is read-only, as in React.

### The view is the third argument

Every call that draws takes three arguments: the helper, an options object, and the view. `UseTable(h, options, (table) => …)`, `table.Subscribe(h, options, (selected) => …)` and `Subscribe(h, options, (selected) => …)`. The options keep `key`, `props`, `selector`, `changes`, `source` and `fallback`. `FlexRender` and `flexRender` take no view.

Effect UI's own components take the view inside the options, `(h, { props, view })`. In this package it is a separate argument, because TypeScript 7.0.2 types the parameter of a function written in an object before it reads a call of a generic function in the same object. With the view in the options, `selector: memo((state: State) => state.sorting)` gave the view a table whose `state` was the whole state, and the call did not compile (TS2322); as a later argument the view is typed after the options are read.

What the view receives was compiled case by case, for this package and for `@tanstack/react-table` 9.3.1 with the same case. `memo` is `<A, B>(f: (a: A) => B) => (a: A) => B`, a generic function that returns a function.

| The view of | With | `@tanstack/react-table` | This package | This package, were the view in the options |
| --- | --- | --- | --- | --- |
| `UseTable` | options written in the call, through the core's `tableOptions`, or made by a generic function of the caller's | infers | infers: `EffectTable<Features, Person>`, `table.state` the whole state | infers |
| `UseTable` | `selector: (state) => state.sorting` | infers | infers: `table.state` is `Readonly<SortingState>` | infers |
| `UseTable` | `selector: memo((state: State) => state.sorting)`, also beside `tableOptions`, `key`, `changes` and `fallback` | infers | infers | the whole state, and TS2322 |
| `UseTable` | `selector: memo((state) => state.sorting)`, no annotation | infers | infers | the whole state, and TS2322 |
| `UseTable` | `getRowId: memo((row: Person) => row.name)` in the props | infers | infers | infers |
| `table.Subscribe` | `selector: (state) => state.sorting`, a `source` alone, a `source` with a selector written in the call | infers | infers | infers |
| `table.Subscribe` | `selector: memo((state: State) => state.sorting)`, with or without the annotation | `unknown` | `SortingState` | `unknown` |
| `table.Subscribe` | `source` with `selector: memo((pagination: PaginationState) => pagination.pageIndex)` | no overload matches | `number` | no overload matches |
| `Subscribe` | `source` alone, or with a selector written in the call | infers | infers | infers |
| `Subscribe` | `source` with `selector: memo((value: number) => String(value))`, with or without the annotation, also beside `key` and `fallback` | no overload matches | `string` | no overload matches |
| any of the three | a view declared before the call, `const shown = (sorting: SortingState) => …` (in React, such a function as `children`) | taken when it takes what is selected, refused when it takes something else, also beside a `memo` call | the same | the same |
| `Subscribe` | a selector that may be `undefined`, `selector: maybe` | no overload matches | no overload matches: leave the selector out or always give one | no overload matches |

Two things make the fourth column, and both are in the types only. The view is the third argument. And the overloads of `Subscribe` and `table.Subscribe` that take a selector are declared before the one that takes none, where the React package declares the one without a selector first: with the third argument alone the three cases of a `source` with `memo` still matched no overload, as a first overload that fails has already typed the view's parameter. No case that was tried is typed worse than in the React package, and one is refused on both sides: a selector that may be `undefined`.

## Exposed surface

| Export | What it is | Upstream counterpart |
| --- | --- | --- |
| `UseTable` | Keeps one core table for the life of the component, gives it the options of every render, and draws again when the selected state changes. The table the view gets has `state` (the selection, the whole state without a selector), `options`, `Subscribe` and `FlexRender`. `changes` turns the core's `on…Change` callbacks into messages of the owner | `useTable`; `changes` has no counterpart, React passes a state setter |
| `Subscribe` | Draws its view again only when the selected value of `source` (an atom or a store) changes | `Subscribe` |
| `FlexRender` | Renders the header, cell or footer template of a column; picks `aggregatedCell` for an aggregated cell and nothing for a placeholder cell | `FlexRender` |
| `flexRender` | Renders one template with its props | `flexRender` |
| `EffectTable`, `UseTableCall`, `StateChanges`, `SubscribeCallWithStore`, `SubscribeCallWithSourceIdentity`, `SubscribeCallWithSourceWithSelector`, `SubscribeSource`, `Shown`, `FlexRenderProps`, `Renderable`, `Rendered` | types of the above. The `…Call…` types are the options, the second argument; `Shown<Parts, Msg, RV>` is the view, the third | `ReactTable`, `SubscribePropsWithStore`, `SubscribePropsWithSourceIdentity`, `SubscribePropsWithSourceWithSelector`, `SubscribeSource`, `FlexRenderProps`, `Renderable` |
| everything `@tanstack/table-core` exports | `tableFeatures`, the features (`rowSortingFeature`, `columnFilteringFeature`, …), the row model factories (`createSortedRowModel`, …), `sortFns`, `filterFns`, `createColumnHelper`, `tableOptions`, `functionalUpdate`, `stockFeatures`, and every type (`ColumnDef`, `Row`, `Cell`, `Header`, `Table`, `TableState`, `SortingState`, …). Re-exported, not rewritten | the same re-export in `@tanstack/react-table` |

`Subscribe`, `table.Subscribe`, the `selector` and `flexRender` as a function are exposed because the React package has them and 20 of its 26 tests of `useTable` go through them. A consumer that calls only `UseTable` without a selector and `FlexRender` pays for them in size: `src/Subscribe.ts` is 29 of the 180 lines of this package's source (types and blank lines not counted). The React package's own code for the same surface is 116 lines counted the same way; its whole binding is 395.

Not exposed, the rest of `@tanstack/react-table`:

- `createTableHook` and `createTableHookContexts` (pre-bound features and component registries through React context), and their five upstream tests.
- `useLegacyTable` and the `/legacy` entry (the version 8 call shape), and their five upstream tests.
- The sub-entries `/flex-render`, `/static-functions` and `/experimental-worker-plugin`. Import `@tanstack/table-core/static-functions` and the others from the core directly.

## Known differences from `@tanstack/react-table`

- **The view is the third argument, and a hook becomes a call in a view.** See "How it maps from React" and "The view is the third argument".
- **The table's atoms are updated during the render, not after it.** React stages the options while it renders and publishes controlled state (`state`, external `atoms`) to the table's atoms in a layout effect, after the commit, because a React render can be thrown away. Effect UI commits every render, so `UseTable` publishes in the same pass. A subscriber outside the view (`table.store.subscribe(…)`) is therefore called while the page is being drawn, before the DOM shows the new state; in React it is called after.
- **No render is abandoned.** The upstream test of a suspended transition expects the table to be untouched by a render that React throws away. That cannot happen in Effect UI, and the test fails: it is the one listed under "Upstream tests that fail".
- **A template is called, not mounted.** React renders a function template as a component (`<Comp {...props} />`), so it may use hooks and has its own identity; it also accepts `React.memo` and `React.forwardRef` objects. `flexRender` of this package calls the template with its props and uses what it returns. The upstream test of memo and forwardRef templates passes because the stand-in for `React.memo` and `React.forwardRef` in the repository's `test-support/` returns a plain function.
- **A template that draws elements returns a function of the helper.** `(context) => (h) => h.strong.children(…)`, because an Effect UI view is built with the owner's `h`. A template may also return text, a number (drawn as text), `null`, or a view built elsewhere.
- **A row, cell, header or column given to a child component as a prop does not make that child draw again when only the table's state changed.** The core keeps the same row object across a selection or sorting change, and Effect UI skips a child whose props are equal. Pass the state the child shows as plain props next to the row (`{ row, selected: row.getIsSelected() }`), or draw rows inside the table's view. `test/native/table.test.ts` in the repository shows both. React has the same trap with `React.memo`.
- **A view declared before the call can claim a selection that the call does not make.** Beside a selector a wrong claim is refused, but `UseTable(h, { props }, (table: EffectTable<Features, Person, SortingState>) => …)` without a selector compiles, and `table.state` is the whole state at run time. The React package has the same hole: `const table: ReactTable<Features, Person, SortingState> = useTable(options)` compiles.
- **Event handlers.** An Effect UI handler gets a plain payload, not the DOM event. The core's handlers read a few fields of the event, so give them a plain object with those fields: `column.getToggleSortingHandler()?.({ shiftKey: payload.shift })` on `click`, `row.getToggleSelectedHandler()({ target: { checked } })` on `change`, `header.getResizeHandler()({ type: "mousedown", clientX: payload.x })` on `mousedown` (the core then listens on the document itself until the mouse is released). `test/native/handlers.test.ts` and the port's side of the comparison in Chromium do exactly this. Or call the method the handler would call (`column.toggleSorting()`, `row.toggleSelected(checked)`).
- **A keyed element that moves in the render that restyles it can keep its old style in Chromium.** Not in the binding, which draws no rows, but a view over a table meets it (a pinned row). "Stale style after a keyed element moves" below has the trigger, a page that shows it and what to do in a view.
- **A `table.Subscribe` inside a table whose state the owner holds runs once when the slice it selects changes, where React runs it twice.** A consequence of the second point: React draws the child with the owner's render and again when the layout effect publishes the state to the atoms; in this package both happen in one pass. The DOM is the same. Counts from a review, not measured again since (owner selects `pagination`, child selects `sorting`; five changes, the first and the fourth to the sorting): React 3, 4, 6, 8, 9 runs of the child, this package 2, 3, 5, 6, 7; the owner's view ran the same number of times on both sides.
- **A value the core cannot filter by stops the table in this package and not in React.** `column.setFilterValue(NaN)` on a number column (its range filter expects a pair) makes the core throw `TypeError: val is not iterable` while the rows are computed. The core throws once and on the next call returns the rows it had. React renders once more after a render that threw (its error 520, which it logs, says so), so its page keeps the old rows; a review saw exactly that. Effect UI does not try again: the `fallback` of the `UseTable` call is drawn and stays, also after the value is taken back, until the call gets a new `key`; without a `fallback` the error reaches the owner and nothing is left drawn. `test/native/failure.test.ts` pins this. Give the call a `fallback`, and give filters values of the shape they expect.
- **Server rendering.** `HtmlServer.renderToHtml` of a view that calls `UseTable` works and writes Effect UI's own component boundary comments; the stand-in for `react-dom/server` in the repository's `test-support/` removes them before the upstream assertions compare markup.
- **Speed and size**, medians of 10 runs in Chromium, the React original against this package: first mount of 1,000 rows by 10 columns 114.6 ms against 105.8 ms (0.92x); 200 sort toggles 4,080.7 ms against 2,450.0 ms (0.60x); 200 page changes 316.0 ms against 243.4 ms (0.77x); one long task a run on both sides in every case. Larger: a minimal consumer bundle is 88.5 kB gzip (88,527 bytes) against 84.0 kB (83,969 bytes), 1.05x ([BENCH.md][bench]).

### Stale style after a keyed element moves

Seen first in the screenshot comparison: after a click on a row's pin button the row had the same attributes as in the original (`data-pinned="top"`, and the comparison in Chromium checks attributes), `td.matches("tr[data-pinned=top] td")` was true, and the browser still computed and painted the cells without that rule: 17,924 pixels, 2.63% of the screenshot. It does not heal by itself; writing the attribute again repairs it.

[evidence/movebefore-stale-style.html][stale] in the repository shows it with no table and no library: eight cases of two rows each, and the page prints what the browser computed. The style goes stale when all three hold:

1. The style sheet has a selector with the attribute (or class) in a compound for an ancestor, such as `tr[data-pinned=top] td`.
2. The style sheet also has a selector with the same attribute (or class) name in its last compound, such as `th[data-pinned=start]` or `tr[data-pinned=top]`. It does not have to match anything.
3. The attribute is written or removed on an element, and before any style is read that same element is moved with `parent.moveBefore(element, …)`.

Then the descendants that the first selector selects keep the style they had. The moved element's own style, and what its descendants inherit from it, are right.

| Case of the page | Result |
| --- | --- |
| a: attribute, then `moveBefore`, with both kinds of selector | stale |
| b: the same without the selector of point 2 | fresh |
| c: attribute, then `insertBefore` | fresh |
| d: attribute, a style read, then `moveBefore` | fresh |
| e: `moveBefore`, then attribute | fresh |
| f: a class in place of the attribute | stale |
| g: attribute removed, then `moveBefore` (the cell keeps the style it should lose) | stale |
| h: the attribute written on the styled cell itself, then its row moved | fresh |

Measured in Playwright's Chromium 156.0.8078.4 and in the Chromium of agent-browser 0.45.0 (it reports Chrome/158), both headless, still stale one second later. Not measured: any other browser.

Effect UI 4.2.1 does point 3: for a keyed element it writes the attributes and then moves the element with `moveBefore` where the browser has it (recorded in the demo page: `setAttribute("data-pinned", "top")` on the row, then `moveBefore` of that row; with `moveBefore` replaced by `insertBefore` in the page the cells are painted as in the original). `UseTable` draws no rows and cannot change that order. A sort alone does not meet point 3 (rows move, no attribute changes); pinning a row does, and so does any view that changes a state attribute on a row in the render that reorders it.

What to do in a view, one of:

- **Let the element that the rule styles carry the attribute or class.** `tr[data-pinned=top] { background: … }` on the row, or the attribute on each cell with `td[data-pinned=top] { … }` (case h). The repository's demo page styles the row; with that the pinned row is painted as in the original (0.00% in the screenshot comparison), and focus stays on the button that was clicked.
- **Or put the state in the key**, so that the row is replaced and not moved: ``h.tr.key(`${row.id}:${row.getIsPinned()}`)``. A row's key then has to carry every state that changes an attribute its descendants are styled by. It is painted right, and it costs the element: with this key the comparison in Chromium reports 4 mismatches, all in `focus` (after a click on a row's pin button the original has focus on the button, the port on nothing).

For a report upstream: cases a, f and g are the browser's part; case e says that a kernel which moves first and writes attributes after would not meet it.


## How it was verified

The package was checked against `@tanstack/react-table` 9.3.1 on React 19.2.8, with `effect` 4.2.1 and, on both sides, `@tanstack/store` 0.11.3, in Chromium 156.0.8078.4 and in jsdom. Every number below was measured in the [repository][repository] and is written by a script there into the report named beside it; none of those files is in the npm package.

| Check | Result | Report | Command | Clock |
| --- | --- | --- | --- | --- |
| Upstream's own tests of the React package, copied byte for byte (36 tests in 6 files) | 26 ported with nothing but what their imports resolve to changed, 0 adapted, 0 not-applicable, 10 not-exposed (`createTableHook` 5, `useLegacyTable` 5), 0 missing; 25 of the 26 pass, **1 upstream test fails and is on the ledger of known failures below**. The unchanged share of upstream's lines is 100.0% (1,834 of 1,834) | [PARITY.md][parity] | `bun run check` | Real, in jsdom |
| Tests of this repository: `test/native/` (21 tests that run), the tooling's own tests and the usage example | `bun run check` runs 402 tests in all: 401 pass, 1 fails (the ledger row), 0 are skipped | [PARITY.md][parity] | `bun run check` | Real, in jsdom |
| Type tests of what each view receives, `test/native/view-inference.test-d.ts` (27 tests, compiled, not run) | compile against `src/` and against the declarations in `dist/`. Written first for the call with the view in the options, 10 of them failed with 22 errors; with the view's parameter typed `unknown` 64 errors, typed `any` 50 | none | `bun run check` | None |
| The React original and this package side by side in Chromium, compared after the mount and after every step: tags, every attribute, text, the value and checked state of form controls, focus, every callback with its arguments, return values and uncaught errors | 18 hand-written scenarios and 50 generated sequences, 470 steps compared, 0 mismatches. The subject with the state in the owner also shows the table's own atoms through `Subscribe`: with the call of `table_publishExternalState` taken out of `src/UseTable.ts` the same command reports 4 mismatches (each scenario of that subject at its first step) | [ORACLE.md][oracle] | `bun run oracle` | Real |
| Laws over generated histories (what the binding draws, templates, failures, sorting, filtering, pagination, selection, expansion, state in the owner), and mutants of `src/` against those laws | 9 laws with 9 models, 73 of 73 tests pass; the laws reject 186 of 227 mutants (81.9%) and let 41 through (`@tanstack/oracles` 0.0.1) | [LAWS.md][laws], [GAPS.md][gaps] | `bun run laws`, `bun run gap` | Real, in jsdom |
| Screenshots of both at the same 8 states, compared pixel by pixel | 8 pairs, all identical (0.00%), no allowance. The first run of the pinned-row state differed by 2.63%: see "Stale style after a keyed element moves" | [evidence/SCREENS.md][screens] | `bun run screens` | Real |
| Speed and bundle size of both | see "Known differences from `@tanstack/react-table`" | [BENCH.md][bench] | `bun run bench` | Real |
| A consumer who installs `@tanstack/store` themselves: the table follows their atoms and writes to them, also in a project laid out so that this package has a second copy of the store under it (`test/native/consumer-store.test.ts`, 2 tests) | passes; with the atoms made by this package's own copy, as before the fix, it failed | none | `bun run check` | Real, in jsdom |
| The usage example of this file | compiles and runs against the built package (see "Usage"). The packed package was also installed with npm into an empty project, beside `effect` 4.2.1, and the example was run there from the README inside the package | none | `bun run check` | Real, in jsdom |

### Whose tests are whose

The four test files of exposed APIs under `test/tests/` are byte-identical to `upstream/tests/`. Their imports resolve to stand-ins in `test-support/`: `react` and its JSX runtime to a small function-component runtime (state, effects, memo) that runs each component body once per render, `@testing-library/react` to a harness over `@testing-library/dom`, and `../src` to a `useTable` that mounts this package's `UseTable` and hands its table back to the component. So the assertions and the components are upstream's, and the code under test is `src/`.

`test/native/` was written for this repository and tests the binding's own call shape, with type tests of its signatures (`test/native/types.test.ts`) and of what each view receives. Upstream has no type tests for the React package.

### The upstream test that fails

`useTable state subscriptions › does not mutate base state or notify subscribers from a suspended render` starts a React transition whose render suspends and is thrown away, and expects the table to be untouched. Effect UI has no render that is abandoned: every render is committed, so the binding publishes the options of that render to the table's atoms and the page shows them. It fails on every run (it is not flaky), it is not skipped and not changed, and `bun run check` fails when the list of failing tests and the ledger differ.

### What the mutants leave out

41 of 227 mutants survive. 24 of them change a schema declaration of the two headless components, which Effect UI does not read at run time. The others change a first value that is overwritten before it is read, the direction of the counter that only has to change, `null` against `undefined` for an empty template, and the optional chaining on `changes`. [GAPS.md][gaps] lists each.

The laws drive the table inside one synchronous step, so the core's automatic resets (a page reset after a filter, queued as a microtask) are covered by the comparison in Chromium and the upstream tests, not by the laws.

### What an independent review found

The finished package was reviewed from a fresh clone, with scenarios of the review's own against both implementations in Chromium. Each finding is fixed or listed:

- Fixed in the demo page, and listed: a pinned row was painted without its style (2.63% of one screenshot). The trigger was found; it is the browser's and Effect UI's, not the binding's ("Stale style after a keyed element moves").
- Fixed: the comparison in Chromium did not see the table's own atoms under state held by the owner. Its subject now draws every base atom through `Subscribe` on both sides; without the binding's publishing call it reports 4 mismatches where it reported none.
- Fixed: a screenshot allowance looser than the measurement. No pair has an allowance now.
- Listed under "Known differences": the NaN filter value, the run counts of `table.Subscribe`, the surface beyond what a minimal consumer needs (under "Exposed surface"), and times that move between runs (below).
- Added: `test/native/failure.test.ts` (a core that throws) and `test/native/two-tables.test.ts` (two tables on one page, unmount and remount), which the review had not covered.

After that review the call shape changed (the view became the third argument) and a second review, again from a fresh clone, went over the result and the packed package:

- Fixed: a table with `atoms` never drew again when the consumer had installed `@tanstack/store` themselves. This package pinned 0.11.2, so a newer store left two copies, and the table's atoms were made with the one the consumer's atoms were not from. The atoms are now made by the core's own copy, whichever that is, and the dependency has the core's range.
- Listed: a declared view that claims a selection ("Known differences").

Every check in the table above was run again after that fix; the review was not repeated.

### What is not proven

- No version of `effect` other than 4.2.1 was tried, and no version of `@tanstack/table-core` other than 9.3.1. The checks ran with `@tanstack/store` 0.11.3, and before the last change with 0.11.2; a later version that the range `^0.11.2` admits was not tried.
- The type tests are this repository's own: upstream has none for the React package. They are compiled, not run: the 402 tests of `bun run check` do not include the 27 of `test/native/view-inference.test-d.ts`. What the React original infers was measured by compiling the same cases against `@tanstack/react-table` 9.3.1 outside the repository; no test in it repeats that.
- The screenshots were taken in the Chromium that agent-browser 0.45.0 installs, the comparison and the bench in Playwright's Chromium 156.0.8078.4, headless, on one machine. No other browser was tried.
- The times move between runs. A review ran the bench on the same machine and got 110.6 ms against 102.4 ms for the first mount, and 4,028.7 ms for the original's 200 sort toggles, 15 to 30% above the run before it; the ratios agree (this package at about 0.9 and 0.6 of the original), so read the bench for those, not for the milliseconds. The run quoted above was made while the machine did other work; the run before it, with `@tanstack/store` 0.11.2, gave 98.8 ms against 93.0 ms, 3,169.2 ms against 1,955.9 ms, 308.9 ms against 236.9 ms, and 88,451 bytes gzip for this package's bundle, 76 bytes less.
- The run counts of `table.Subscribe` under "Known differences" come from the review and were not measured again.
- The stale style was measured in two Chromium builds only.
- Not tried: `metaHelper`, feature objects of your own, server rendering in a browser.
- The usage example is run in jsdom, not in a browser.

### Running the checks

```sh
git clone https://github.com/danielterwiel/effect-ui-tanstack-table
cd effect-ui-tanstack-table
mise trust && mise install
bun install
bun run check
bun run check:browser
```

`bun run check` is typecheck, build, tests and parity; the build comes before the tests, so the test of the usage example runs against a fresh `dist/`. The typecheck compiles the type tests of the views against the committed `dist/` as well, so after a change to a signature in `src/` run `bun run build` first. The test step runs every test and passes only when the failing tests are exactly the ones listed in `known-failing.json`; `bun run known-failing --write` rewrites the section "Upstream tests that fail" below from that file. `bun run check:browser` runs the comparison and the screenshots, one after the other, each in Chromium; they serve on `127.0.0.1` ports 4700 (comparison), 4701 (screenshots) and 4702 (bench). `dist/` is committed, so a build must leave `git status` clean. [TEMPLATE.md][template] describes every script.

## Upstream tests that fail

1 test fails in this port. It runs on every `bun run test` and stays red: nothing is skipped and no test is changed to hide it. `known-failing.json` holds the list, and `bun run check` fails when the list and the run differ. Each entry is a debt, not a pass.

| Test file | Test | Class | Reason |
| --- | --- | --- | --- |
| `test/tests/useTable.test.tsx` | useTable state subscriptions › does not mutate base state or notify subscribers from a suspended render | no-equivalent-in-effect-ui | The test starts a React transition whose render suspends and is thrown away, and expects the table to be untouched. Effect UI has no render that is abandoned: every render is committed, so the binding publishes the options of that render to the table's atoms and the page shows them. |

## Licence and attribution

MIT. [LICENSE](https://github.com/danielterwiel/effect-ui-tanstack-table/blob/main/LICENSE), which is in the package, keeps upstream's copyright line (Copyright (c) 2016 Tanner Linsley) and adds the package's (Copyright (c) 2026 danielterwiel).

This is a minimal adapter over `@tanstack/table-core` 9.3.1 and `@tanstack/store`, dependencies used unchanged and never copied, and an Effect UI counterpart of `@tanstack/react-table` 9.3.1 (tag `@tanstack/react-table@9.3.1`, commit `95c4768496c07b45b1e65d8e33c3291ac66eae9b`). Nothing of the React package's source is in this package: the 180 lines of `src/` are written for Effect UI, and only upstream's tests are copied, into the repository. [UPSTREAM.md][upstream] lists what was taken and how to check it. This package is not affiliated with TanStack or its authors, nor endorsed by them.

Generated with Claude Code.

[repository]: https://github.com/danielterwiel/effect-ui-tanstack-table
[parity]: https://github.com/danielterwiel/effect-ui-tanstack-table/blob/main/PARITY.md
[oracle]: https://github.com/danielterwiel/effect-ui-tanstack-table/blob/main/ORACLE.md
[laws]: https://github.com/danielterwiel/effect-ui-tanstack-table/blob/main/LAWS.md
[gaps]: https://github.com/danielterwiel/effect-ui-tanstack-table/blob/main/GAPS.md
[screens]: https://github.com/danielterwiel/effect-ui-tanstack-table/blob/main/evidence/SCREENS.md
[bench]: https://github.com/danielterwiel/effect-ui-tanstack-table/blob/main/BENCH.md
[template]: https://github.com/danielterwiel/effect-ui-tanstack-table/blob/main/TEMPLATE.md
[upstream]: https://github.com/danielterwiel/effect-ui-tanstack-table/blob/main/UPSTREAM.md
[stale]: https://github.com/danielterwiel/effect-ui-tanstack-table/blob/main/evidence/movebefore-stale-style.html
