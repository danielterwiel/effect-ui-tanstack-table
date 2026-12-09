# effect-ui-tanstack-table

The Effect UI counterpart of `@tanstack/react-table`: a binding that lets an Effect UI application keep its `@tanstack/table-core` tables, with their feature registry, column definitions and row models.

| | |
| --- | --- |
| Derived from | `@tanstack/react-table` 9.3.1 (tag and commit in [UPSTREAM.md](UPSTREAM.md)), over `@tanstack/table-core` 9.3.1 and `@tanstack/store` 0.11.2, pinned exactly |
| Kind | **minimal adapter** (175 lines by `bun run loc`, binding the framework-neutral core `@tanstack/table-core`). The React package's own code for the same surface is 116 lines counted the same way; its whole binding is 395 |
| Tests | **upstream's own tests**, copied byte-identical into `upstream/` and ported into `test/tests/`; plus `test/native/`, which was written for this repository and tests the binding's own call shape, with type tests of its signatures (`test/native/types.test.ts`) and of the type each `view` receives (`test/native/view-inference.test-d.ts`). Upstream has no type tests for the React package |
| Runs on | `effect` 4.2.1 (peer dependency). No React at run time. |

This is version 9 of TanStack Table, the one with the feature registry (`tableFeatures`), not version 8.

## Install

Nothing is published to npm. Install from the repository URL at a commit:

```sh
bun add github:danielterwiel/effect-ui-tanstack-table#<commit>
```

```ts
import { Schema } from "effect"
import { Html } from "effect/ui/html"
import {
  createColumnHelper,
  createSortedRowModel,
  FlexRender,
  rowSortingFeature,
  sortFns,
  tableFeatures,
  UseTable
} from "effect-ui-tanstack-table"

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

export const People = Html.component({ name: "People", model: Schema.Null, message: Schema.Never }).make({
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
```

### How it maps from React

| React | Here |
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

State in the owner's Model. In React the caller passes `onSortingChange: setSorting`. Here `changes` names the slices to report, and each change comes up as a message of the owner, whoever caused it: a handler, or the core itself (a page index reset, a column resize):

```ts
const Message = UiSchema.TaggedEnum({ SortingChanged: { updater: Schema.declare((u): u is Updater<SortingState> => true) } })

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
```

`changes: { sorting: … }` sets the core's `onSortingChange` option (and `pagination` sets `onPaginationChange`, and so on) to a callback that sends the message. A slice in `state` without an entry in `changes` and without an `on…Change` option of its own is read-only, as in React.

### The view is the third argument

Every call that draws takes three arguments: the helper, an options object, and the view. `UseTable(h, options, (table) => …)`, `table.Subscribe(h, options, (selected) => …)` and `Subscribe(h, options, (selected) => …)`. The options keep `key`, `props`, `selector`, `changes`, `source` and `fallback`. `FlexRender` and `flexRender` take no view and are called as before.

Effect UI's own components take the view inside the options, `(h, { props, view })`, and so did this package. It is a separate argument because TypeScript 7.0.2 types the parameter of a function written in an object before it reads a call of a generic function in the same object. With the view in the options, `selector: memo((state: State) => state.sorting)` gave the view a table whose `state` was the whole state, and the call did not compile (TS2322); as a later argument the view is typed after the options are read.

`test/native/view-inference.test-d.ts` pins the exact type the view receives in 27 tests; `bun run check` compiles it against `src/` and against the declarations in `dist/`. Written first for the call with the view in the options, 10 of them failed with 22 errors. `memo` is `<A, B>(f: (a: A) => B) => (a: A) => B`, a generic function that returns a function; "the React original" is `@tanstack/react-table` 9.3.1 compiled with the same case.

| The view of | With | The React original | This package |
| --- | --- | --- | --- |
| `UseTable` | options written in the call, through the core's `tableOptions`, or made by a generic function of the caller's | infers | `EffectTable<Features, Person>`, `table.state` the whole state |
| `UseTable` | `selector: (state) => state.sorting` | infers | `table.state` is `Readonly<SortingState>` |
| `UseTable` | `selector: memo((state: State) => state.sorting)`, also beside `tableOptions`, `key`, `changes` and `fallback` | infers | infers; with the view in the options it was the whole state and TS2322 |
| `UseTable` | `selector: memo((state) => state.sorting)`, no annotation | infers | infers; with the view in the options it was the whole state and TS2322 |
| `UseTable` | `getRowId: memo((row: Person) => row.name)` in the props | infers | infers, as before |
| `table.Subscribe` | `selector: (state) => state.sorting`, a `source` alone, a `source` with a selector written in the call | infers | infers, as before |
| `table.Subscribe` | `selector: memo((state: State) => state.sorting)`, with or without the annotation | `unknown` | `SortingState`; with the view in the options it was `unknown` |
| `table.Subscribe` | `source` with `selector: memo((pagination: PaginationState) => pagination.pageIndex)` | no overload matches | `number`; with the view in the options no overload matched |
| `Subscribe` | `source` alone, or with a selector written in the call | infers | infers, as before |
| `Subscribe` | `source` with `selector: memo((value: number) => String(value))`, with or without the annotation, also beside `key` and `fallback` | no overload matches | `string`; with the view in the options no overload matched |
| any of the three | a view declared before the call, `const shown = (sorting: SortingState) => …` (in React, such a function as `children`) | taken when it takes what is selected, refused when it takes something else, also beside a `memo` call | the same |
| `Subscribe` | a selector that may be `undefined`, `selector: maybe` | no overload matches | no overload matches: leave the selector out or always give one |

Two things make the last column, and both are in the types only. The view is the third argument. And the overloads of `Subscribe` and `table.Subscribe` that take a selector are declared before the one that takes none, where the React package declares the one without a selector first: with the third argument alone the three `source` with `memo` cases still matched no overload (7 errors in 3 of the tests), as a first overload that fails has already typed the view's parameter. No case that was tried is typed worse than in the React original.

## Exposed surface

| Export | What it is | Upstream counterpart |
| --- | --- | --- |
| `UseTable` | Keeps one core table for the life of the component, gives it the options of every render, and draws again when the selected state changes. The table the `view` closure gets has `state` (the selection, the whole state without a selector), `options`, `Subscribe` and `FlexRender`. `changes` turns the core's `on…Change` callbacks into messages of the owner | `useTable`; `changes` has no counterpart, React passes a state setter |
| `Subscribe` | Draws its `view` again only when the selected value of `source` (an atom or a store) changes | `Subscribe` |
| `FlexRender` | Renders the header, cell or footer template of a column; picks `aggregatedCell` for an aggregated cell and nothing for a placeholder cell | `FlexRender` |
| `flexRender` | Renders one template with its props | `flexRender` |
| `EffectTable`, `UseTableCall`, `StateChanges`, `SubscribeCallWithStore`, `SubscribeCallWithSourceIdentity`, `SubscribeCallWithSourceWithSelector`, `SubscribeSource`, `Shown`, `FlexRenderProps`, `Renderable`, `Rendered` | types of the above. The `…Call…` types are the options, the second argument; `Shown<Parts, Msg, RV>` is the view, the third | `ReactTable`, `SubscribePropsWithStore`, `SubscribePropsWithSourceIdentity`, `SubscribePropsWithSourceWithSelector`, `SubscribeSource`, `FlexRenderProps`, `Renderable` |
| everything `@tanstack/table-core` exports | `tableFeatures`, the features (`rowSortingFeature`, `columnFilteringFeature`, …), the row model factories (`createSortedRowModel`, …), `sortFns`, `filterFns`, `createColumnHelper`, `functionalUpdate`, `stockFeatures`, and every type (`ColumnDef`, `Row`, `Cell`, `Header`, `Table`, `TableState`, `SortingState`, …). Re-exported, not rewritten | the same re-export in `@tanstack/react-table` |

`Subscribe`, `table.Subscribe`, the `selector` and `flexRender` as a function are here because the React package has them and 20 of its 26 tests of `useTable` go through them. A consumer that calls only `UseTable` without a selector and `FlexRender` pays for them in size: `src/Subscribe.ts` is 29 of the 175 lines.

## What is missing

- `createTableHook` and `createTableHookContexts` (pre-bound features and component registries through React context), and their five upstream tests. Not exposed.
- `useLegacyTable` and the `/legacy` entry (the version 8 call shape), and their five upstream tests. Not exposed.
- The sub-entries `/flex-render`, `/static-functions` and `/experimental-worker-plugin`. Import `@tanstack/table-core/static-functions` and the others from the core directly.
- One upstream test fails; it is listed in the next section.

## Upstream tests that fail

1 test fails in this port. It runs on every `bun run test` and stays red: nothing is skipped and no test is changed to hide it. `known-failing.json` holds the list, and `bun run check` fails when the list and the run differ. Each entry is a debt, not a pass.

| Test file | Test | Class | Reason |
| --- | --- | --- | --- |
| `test/tests/useTable.test.tsx` | useTable state subscriptions › does not mutate base state or notify subscribers from a suspended render | no-equivalent-in-effect-ui | The test starts a React transition whose render suspends and is thrown away, and expects the table to be untouched. Effect UI has no render that is abandoned: every render is committed, so the binding publishes the options of that render to the table's atoms and the page shows them. |

## Known differences

- **The table's atoms are updated during the render, not after it.** React stages the options while it renders and publishes controlled state (`state`, external `atoms`) to the table's atoms in a layout effect, after the commit, because a React render can be thrown away. Effect UI commits every render, so `UseTable` publishes in the same pass. A subscriber outside the view (`table.store.subscribe(…)`) is therefore called while the page is being drawn, before the DOM shows the new state; in React it is called after.
- **No render is abandoned.** The upstream test of a suspended transition expects the table to be untouched by a render that React throws away. That cannot happen here, and the test is listed above.
- **A template is called, not mounted.** React renders a function template as a component (`<Comp {...props} />`), so it may use hooks and has its own identity; it also accepts `React.memo` and `React.forwardRef` objects. Here `flexRender` calls the template with its props and uses what it returns. The upstream test of memo and forwardRef templates passes because the stand-in for `React.memo` and `React.forwardRef` in `test-support/` returns a plain function.
- **A template that draws elements returns a function of the helper.** `(context) => (h) => h.strong.children(…)`, because an Effect UI view is built with the owner's `h`. A template may also return text, a number (drawn as text), `null`, or a view built elsewhere.
- **A row, cell, header or column given to a child component as a prop does not make that child draw again when only the table's state changed.** The core keeps the same row object across a selection or sorting change, and Effect UI skips a child whose props are equal. Pass the state the child shows as plain props next to the row (`{ row, selected: row.getIsSelected() }`), or draw rows inside the table's `view` closure. `test/native/table.test.ts` shows both. React has the same trap with `React.memo`.
- **Event handlers.** An Effect UI handler gets a plain payload, not the DOM event. The core's handlers read a few fields of the event, so give them a plain object with those fields: `column.getToggleSortingHandler()?.({ shiftKey: payload.shift })` on `click`, `row.getToggleSelectedHandler()({ target: { checked } })` on `change`, `header.getResizeHandler()({ type: "mousedown", clientX: payload.x })` on `mousedown` (the core then listens on the document itself until the mouse is released). `test/native/handlers.test.ts` and the oracle's port side do exactly this. Or call the method the handler would call (`column.toggleSorting()`, `row.toggleSelected(checked)`).
- **A keyed element that moves in the render that restyles it can keep its old style in Chromium.** Not in the binding, which draws no rows, but a view over a table meets it (a pinned row). The section "Stale style after a keyed element moves" below has the trigger, a page that shows it and what to do in a view.
- **A `table.Subscribe` inside a table whose state the owner holds runs once when the slice it selects changes, where React runs it twice.** A consequence of the first point: React draws the child with the owner's render and again when the layout effect publishes the state to the atoms; here both happen in one pass. The DOM is the same. Counts from the review, not measured again here (owner selects `pagination`, child selects `sorting`; five changes, the first and the fourth to the sorting): React 3, 4, 6, 8, 9 runs of the child, this port 2, 3, 5, 6, 7; the owner's view ran the same number of times on both sides.
- **A value the core cannot filter by stops the table here and not in React.** `column.setFilterValue(NaN)` on a number column (its range filter expects a pair) makes the core throw `TypeError: val is not iterable` while the rows are computed. The core throws once and on the next call returns the rows it had. React renders once more after a render that threw (its error 520, which it logs, says so), so its page keeps the old rows; the review saw exactly that. Effect UI does not try again: the `fallback` of the `UseTable` call is drawn and stays, also after the value is taken back, until the call gets a new `key`; without a `fallback` the error reaches the owner and nothing is left drawn. `test/native/failure.test.ts` pins this. Give the call a `fallback`, and give filters values of the shape they expect.
- **Server rendering.** `HtmlServer.renderToHtml` of a view that calls `UseTable` works and writes Effect UI's own component boundary comments; the stand-in for `react-dom/server` in `test-support/` removes them before the upstream assertions compare markup.

## Stale style after a keyed element moves

Seen first in Gate 4: after a click on a row's pin button the row had the same attributes as in the original (`data-pinned="top"`, and the oracle compares attributes), `td.matches("tr[data-pinned=top] td")` was true, and the browser still computed and painted the cells without that rule: 17,924 pixels, 2.63% of the screenshot. It does not heal by itself; writing the attribute again repairs it.

[evidence/movebefore-stale-style.html](evidence/movebefore-stale-style.html) shows it with no table and no library: eight cases of two rows each, and the page prints what the browser computed. The style goes stale when all three hold:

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

- **Let the element that the rule styles carry the attribute or class.** `tr[data-pinned=top] { background: … }` on the row, or the attribute on each cell with `td[data-pinned=top] { … }` (case h). The demo styles the row; with that the pinned row is painted as in the original (Gate 4, 0.00%), and focus stays on the button that was clicked.
- **Or put the state in the key**, so that the row is replaced and not moved: ``h.tr.key(`${row.id}:${row.getIsPinned()}`)``. A row's key then has to carry every state that changes an attribute its descendants are styled by. It is painted right, and it costs the element: with this key the oracle reports 4 mismatches, all in `focus` (after a click on a row's pin button the original has focus on the button, the port on nothing).

For a report upstream: cases a, f and g are the browser's part; case e says that a kernel which moves first and writes attributes after would not meet it.

## Proof

Every number below is written by a script in this repository; the command is in the report it names.

| Gate | Measured | Report | Command |
| --- | --- | --- | --- |
| 1. Upstream tests, same premise | 36 upstream tests in 6 files: ported 26, adapted 0, not-applicable 0, not-exposed 10, failing 1 (listed above); lines unchanged 100.0% | [PARITY.md](PARITY.md) | `bun run parity` |
| 2. The React original as the oracle, in Chromium | 18 hand-written scenarios and 50 generated sequences, 470 steps compared, 0 mismatches. The subject with the state in the owner also shows the table's own atoms through `Subscribe`: with the call of `table_publishExternalState` taken out of `src/UseTable.ts` the same command reports 4 mismatches (each scenario of that subject at its first step) | [ORACLE.md](ORACLE.md) | `bun run oracle` |
| 3. Laws, models, mutants | 9 laws, 9 models, 73 of 73 tests; mutants 182 of 223 killed = 81.6% (`@tanstack/oracles` 0.0.1) | [LAWS.md](LAWS.md), [GAPS.md](GAPS.md) | `bun run laws`, `bun run gap` |
| 4. Screenshots of both, same states | 8 pairs, all identical (0.00%), no allowance. The first run of the pinned-row state differed by 2.63%: see "Stale style after a keyed element moves" | [evidence/SCREENS.md](evidence/SCREENS.md) | `bun run screens` |
| 5. Performance | Medians of 10 runs, original against port: first mount of 1,000 rows by 10 columns 98.8 ms / 93.0 ms; 200 sort toggles 3169.2 ms / 1955.9 ms; 200 page changes 308.9 ms / 236.9 ms; one long task a run on both sides in every case. Larger: the minimal consumer bundle is 88.5 kB gzip (88,451 bytes) against 84.0 kB (83,969 bytes) | [BENCH.md](BENCH.md) | `bun run bench` |

What these do not prove:

- The type tests in `test/native/types.test.ts` and `test/native/view-inference.test-d.ts` are this repository's own: upstream has none for the React package. They are compiled, not run: `bun run check` counts 397 tests without the 27 of the second file. What the React original infers was measured by compiling the same cases against `@tanstack/react-table` 9.3.1 outside this repository; no test here repeats that.
- 41 mutants survive. 24 of them change a schema declaration of the two headless components, which Effect UI does not read at run time. The others change a first value that is overwritten before it is read, the direction of the counter that only has to change, `null` against `undefined` for an empty template, and the optional chaining on `changes`. [GAPS.md](GAPS.md) lists each.
- The laws drive the table inside one synchronous step, so the core's automatic resets (a page reset after a filter, queued as a microtask) are covered by the oracle and the upstream tests, not by the laws.
- Gate 4 ran in the Chromium that agent-browser installs and Gate 5 in Playwright's Chromium, headless, on one machine.
- The times of Gate 5 move between runs. The review ran the same command on the same machine and got 110.6 ms against 102.4 ms for the first mount, and 4028.7 ms for the original's 200 sort toggles: 15 to 30% above the run in the table. The ratios agree (the port at about 0.9 and 0.6 of the original); read the table for those, not for the milliseconds. The run in the table was made after the view became the third argument; the run before it gave 97.9 ms / 92.1 ms, 3023.0 ms / 1932.3 ms, 296.0 ms / 223.1 ms and 88,392 bytes gzip for the port's bundle, 59 bytes less.
- Not tried: `metaHelper`, feature objects of your own, server rendering in a browser.

How Gate 1 keeps the upstream files unchanged: the four test files of exposed APIs under `test/tests/` are byte-identical to `upstream/tests/`. Their imports resolve to stand-ins in `test-support/`: `react` and its JSX runtime to a small function-component runtime (state, effects, memo) that runs each component body once per render, `@testing-library/react` to the harness, and `../src` to a `useTable` that mounts this package's `UseTable` and hands its table back to the component. So the assertions and the components are upstream's, and the code under test is `src/`.

## Development

```sh
mise trust && mise install
bun install
bun run check
```

`bun run check` is typecheck, tests, parity and build. The test step runs every test and passes only when the failing tests are exactly the ones listed in `known-failing.json`; `bun run known-failing --write` rewrites the section "Upstream tests that fail" above from that file. `dist/` is committed, so a build must leave `git status` clean. [TEMPLATE.md](TEMPLATE.md) describes every script.

## Licence

MIT. [LICENSE](LICENSE) keeps the upstream text and copyright line and adds the port's.

Generated with Claude Code.
