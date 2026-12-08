# effect-ui-test-harness

The names of `@testing-library/react` (`render`, `screen`, `fireEvent`, `act`, `waitFor`, `cleanup`, `renderHook`, `userEvent`) on top of `@testing-library/dom`, `@testing-library/user-event` and an Effect UI mount, so an upstream React test file can be kept almost as it is.

It is test-only code. Copy `index.ts`, `src/`, `test/` and `README.md` into a port as `harness/`, next to the port's `src/` and `test/`; nothing in a port's `src/` imports it, and JSX stays out of `src/`.

- Tests: `mise exec -- bun install && mise exec -- bun run test` runs 10 files, 70 tests. `mise exec -- bun run typecheck` is clean. `node_modules` is not kept in this folder, so a copy stays small.
- Proven with `effect@4.2.1`, `vitest@4.1.12`, `jsdom@30.1.3`, `vite@8.3.5`, `typescript@7.0.2`, bun 1.4.5.

## devDependencies

Exact versions, all in `devDependencies`:

```json
{
  "@testing-library/dom": "10.4.2",
  "@testing-library/jest-dom": "7.0.1",
  "@testing-library/user-event": "14.6.14",
  "effect": "4.2.1",
  "jsdom": "30.1.3",
  "typescript": "7.0.2",
  "vite": "8.3.5",
  "vitest": "4.1.12"
}
```

- `@testing-library/jest-dom` is optional (only for `toBeInTheDocument` and the like). Version 8 needs vitest 5, so stay on 7.0.1.
- `effect` is also the port's own dependency; the harness needs the same copy.
- Do not install `@testing-library/react`, `react` or `react-dom` for the harness. The alias below answers the import.

## Configuration in a port made from the shared template

The template's `vitest.config.ts` reads `tsconfig.test.json`: it turns `paths` into aliases and `jsxImportSource` into the JSX setting. So one file carries everything:

```json
{
  "extends": "./tsconfig.base.json",
  "compilerOptions": {
    "allowImportingTsExtensions": true,
    "types": ["node"],
    "jsx": "react-jsx",
    "jsxImportSource": "effect-ui-harness",
    "paths": {
      "@testing-library/react": ["./harness/src/index.ts"],
      "effect-ui-harness": ["./harness/src/index.ts"],
      "effect-ui-harness/*": ["./harness/src/*"]
    }
  },
  "include": ["test", "harness"]
}
```

- The first path lets an upstream file keep `import { render, screen } from "@testing-library/react"` unchanged. `import { render } from "../harness"` reaches the same module through `harness/index.ts`.
- The root `tsconfig.json` can keep `"jsxImportSource": "react"` for the files that are real React. Measured: with that line in the root file and `react` not installed, the `.tsx` tests under `test/` still got the harness runtime.
- The harness passes its own 70 tests from inside a port (`vitest run --project harness`, include `harness/test/**/*.test.{ts,tsx}`), and typechecks under the template's `tsconfig.base.json` (`verbatimModuleSyntax`, `isolatedModules`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`).
- `test.globals` can be `true` or `false`: the harness imports `afterEach` from `vitest` itself.
- Proof: `_shared/scratch/harness-consumer/` has this layout. There `vitest run --project port` passes 2 files, 5 tests, `vitest run --project harness` passes 10 files, 70 tests, and `tsc -p tsconfig.test.json` is clean.

## Configuration without the template

```ts
import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"

const harness = fileURLToPath(new URL("./harness/src", import.meta.url))

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@testing-library\/react$/, replacement: `${harness}/index.ts` },
      { find: /^effect-ui-harness$/, replacement: `${harness}/index.ts` },
      { find: /^effect-ui-harness\/(.*)$/, replacement: `${harness}/$1` }
    ]
  },
  oxc: {
    jsx: { runtime: "automatic", importSource: "effect-ui-harness" }
  },
  test: {
    environment: "jsdom",
    include: ["test/**/*.test.{ts,tsx}"]
  }
})
```

- The `oxc.jsx` lines are needed only for `.tsx` tests. vite 8.3.5 also reads `jsxImportSource` from the nearest `tsconfig.json`; either one alone passed the JSX tests here.
- The tsconfig that covers the tests needs the same `compilerOptions` as the block above.

The harness sources import each other with `.ts` extensions, so `allowImportingTsExtensions` (with `noEmit`) is required.

## What each name does

| Name | Behaviour | Difference from `@testing-library/react` |
| --- | --- | --- |
| `render(Component, { props })` | Mounts an Effect UI component into a new `div` under `document.body` and returns `container`, `baseElement`, `rerender`, `unmount`, `debug`, `asFragment`, every query, and `root`. The DOM is complete when it returns. | The first argument is a component value and its props go in `props`. `root` is extra: `root.model()`, `root.send(message)`. |
| `render(<Jsx />)` | The same through the test-only JSX runtime (below). | See "JSX runtime". |
| options `container`, `baseElement` | As upstream. A given container is not removed by `cleanup`. | The mount appends after what the container already holds. |
| option `wrapper` | For JSX: a function component that gets `children`. For a component: `(Component) => Component`, such as `(C) => Component.provide(C, [...])`. | No React context: a wrapper hosts providers. |
| options `key`, `onEmit`, `head` | Passed to the mount. `onEmit` receives the root's events. `head` defaults to `false`. | Effect UI only. |
| `rerender(props)` / `rerender(<Jsx />)` | New props for the same root; Model and DOM nodes are kept. | Takes what `render` took: props after a component, JSX after JSX. Props structurally equal to the last ones are not a change in Effect UI: no view runs. |
| `unmount()` | Closes the root's Scope: mount finalizers run, Subscriptions and Commands are interrupted, listeners and timers are removed, the container is emptied. | None. |
| `cleanup()` | Unmounts every root, removes the containers the harness made, and throws the first failure nobody saw. Runs after each test by itself unless `RTL_SKIP_AUTO_CLEANUP` is set. | None. |
| `screen`, `within`, `queries` | `@testing-library/dom` queries. `findBy*` use the harness `waitFor`. | None. |
| `fireEvent` | Dispatches, then flushes updates, Commands that do not wait, and the render, before it returns. | See "fireEvent". |
| `act(callback)` | Runs the callback, then flushes the same way before it returns. `await act(...)` also waits for work that resolves on Promises and real macrotasks. | Never needed around `fireEvent`, `render` or `vi.advanceTimersByTime`; harmless when upstream has it. |
| `waitFor`, `waitForElementToBeRemoved` | Flush before each attempt. With fake timers they advance the fake clock by `interval` (50 ms) per attempt. | No MutationObserver; they poll. |
| `userEvent` | The real `@testing-library/user-event`. Each of its awaited actions ends flushed. | None. |
| `renderHook` | See "renderHook". | Takes a headless component, not a hook. |
| `drain()` | The synchronous flush on its own. | Extra. |
| `adapt`, `createElement`, `Fragment` | The JSX runtime's extension points. | Extra. |
| `mountProduction` (`effect-ui-harness/production.ts`) | Mounts with the scheduling a page gets, with no test host. | Extra; see "What the harness does not show". |

A view or an update that throws makes `render`, `fireEvent` or `act` throw that error (Effect UI itself only logs it and blanks the root).

## What gets flushed, and when

The harness mounts with `BrowserHost.mountEffect` on jsdom, inside `TestHost.layer()` from `effect/ui/testing`, so fiber work and renders run when the harness drains, synchronously:

- `render`, `rerender`, `unmount`, `fireEvent.*`, `act`, `drain`, each `userEvent` action, and each `waitFor` attempt end with a drain.
- A native call outside them (`button.click()`, `store.set(1)` from the test body) changes the Model at once but the DOM only at the next drain. A 4 ms real-time interval drains leftover work, so `await` of anything real also gets there.
- A Command that awaits a Promise finishes on a microtask: use `await act(async () => ...)`, `await waitFor(...)`, or a `findBy*` query.

## Fake timers

`vi.useFakeTimers()` works with Effect timers, with no extra setup:

- A port's timers must go through **Effect's default `Clock`** (`Effect.sleep`, `Stream.tick`, `Effect.timeout`, `Effect.delay`, `Schedule`, `Clock.currentTimeMillis`) or call the global `setTimeout`, `setInterval`, `requestAnimationFrame` **at the time of use**. Effect's default Clock calls `setTimeout` and `Date.now`, which vitest fakes.
- `vi.advanceTimersByTime(ms)`, `vi.advanceTimersToNextTimer()`, `vi.runOnlyPendingTimers()` then move them. For an Effect timer the DOM is rendered when the call returns, with no `act`.
- A raw `setTimeout` or `requestAnimationFrame` callback (in a mount body, or the host's own frame work for `pointermove` and controlled inputs) changes the Model when `vi` fires it, but the DOM waits for a drain. Wrap the call as upstream React tests do: `act(() => { vi.advanceTimersToNextFrame() })`.
- `vi.advanceTimersToNextFrame()` moves `requestAnimationFrame` loops.
- Do **not** provide Effect's `TestClock`: `vi.advanceTimersByTime` does not move it, and upstream tests are written against `vi` timers.
- Do not capture a timer function at module load (`const later = setTimeout`): that copy is the real one and fake timers never move it.
- `userEvent` needs `userEvent.setup({ advanceTimers: vi.advanceTimersByTime })`, as with React.
- `await act(...)` and `waitFor` wait on the real clock underneath, so they do not hang.

## fireEvent

Effect UI listens with one capturing listener per event name on the mount container, so an event that does not bubble still reaches it, but only under its own name. React maps some names; the harness does the same by dispatching two events:

| Call | Dispatches |
| --- | --- |
| `fireEvent.mouseEnter` | `pointerover`, `pointerenter`, `mouseover`, `mouseenter` |
| `fireEvent.mouseLeave` | `pointerout`, `pointerleave`, `mouseout`, `mouseleave` |
| `fireEvent.mouseMove` | `pointermove`, `mousemove` |
| `fireEvent.pointerEnter` / `pointerLeave` | `pointerover` then `pointerenter` / `pointerout` then `pointerleave` |
| `fireEvent.focus` / `blur` | `focusin` then `focus` / `focusout` then `blur` |
| `fireEvent.change` | sets the value, then `input` then `change` |

The mouse rows send the pointer events a real mouse sends first, because the Effect UI vocabulary has `pointerenter`, `pointerleave` and `pointermove` and no `mouseenter`, `mouseleave` or `mousemove`. `userEvent.hover` and `unhover` reach the same handlers.

A `.on("pointermove", …)` handler runs on the **next animation frame** (the host coalesces moves), not inside `fireEvent.pointerMove`: `await waitFor(...)`, or with fake timers `act(() => { vi.advanceTimersToNextFrame() })`. A `pointerdown` or `pointerup` of the same pointer sends the queued move first. A port that must react inside the event listens natively in a mount body.

As upstream, `fireEvent.focus` does not move focus: call `element.focus()` or use `userEvent`. `document.activeElement` works in jsdom, and a `HtmlCommand.focus` issued by an update has moved it when `fireEvent` returns.

## JSX runtime

Verdict: **workable for the arrange step, not for React itself.** `jsxImportSource: "effect-ui-harness"` turns JSX in a test file into a plain tree, and `render` maps that tree onto view functions. `render(<Toaster position="top-left" />)` stays byte-identical when `Toaster` is an Effect UI component with that prop, or an adapter.

What works (each has a test in `test/jsx.test.tsx`, `test/jsx-more.test.tsx` or `test/alias.test.tsx`):

- Intrinsic elements: `<div>`, `<button onClick>`, SVG tags, with `className`, `htmlFor`, `style` objects (numbers become `px`), `data-*`, `aria-*`, boolean attributes, `defaultValue`, controlled `value` and `checked`, `dangerouslySetInnerHTML`, `autoFocus`.
- Event props: native listeners on the element, given the real DOM event (with `nativeEvent` added). `onChange` listens to `input` on text inputs and `change` elsewhere, `onFocus` and `onBlur` to `focusin` and `focusout`, `onDoubleClick` to `dblclick`, `on…Capture` in the capture phase.
- `ref`: an object gets `.current`, a function gets the node, and both get `null` at unmount.
- Children, arrays, `key` (keyed nodes keep their DOM nodes when reordered), fragments, `null` and `false` holes.
- An Effect UI component as an element type: its JSX props are its props, typed.
- A function component without hooks: called with its props, as a view helper.
- `adapt((h, props, { key, render }) => View)`: an element type that maps any upstream prop shape onto a port's call, such as children to a slot and a callback prop to `onEmit`:

```tsx
const PanelJsx = adapt<{ title: string; onToggle?: (open: boolean) => void }>((h, props, { key, render }) =>
  Panel(h, {
    key,
    props: { title: props.title },
    slots: { body: render(props.children) },
    onEmit: (event) => {
      props.onToggle?.(event.open)
      return undefined
    }
  })
)
```

Limits:

- No hooks. A test-local component that calls `useState`, `useEffect`, `useRef` or `useContext` cannot run. Rewrite it (below).
- No React context, `forwardRef`, `memo`, `createPortal`, `Suspense`, error boundaries or `StrictMode`.
- Handlers get native events, not SyntheticEvents: no `event.persist` pooling, no `currentTarget` rewriting, and an `onClick` on a parent runs through native bubbling.
- A fragment or several nodes at the root are wrapped in `<div style="display:contents" data-jsx-fragment>`, because a view has one root node. `container.firstChild` is that wrapper.
- An Effect UI component given children, or a headless component, needs an adapter: the error message says so.
- A headless child needs a view closure, so it is always adapted.
- Element props are typed loosely (`IntrinsicElements` is an index signature).

The smallest arrange-step rewrite, for a test-local component with state. Upstream:

```tsx
function Harness() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button onClick={() => setOpen(true)}>open</button>
      <Dialog open={open} onOpenChange={setOpen} />
    </>
  )
}
render(<Harness />)
```

Rewritten (run in `test/jsx-more.test.tsx`): the state moves into a small Effect UI component, and the act and assert steps do not change.

```ts
const Harness = Html.component({
  name: "Harness",
  model: Schema.Boolean,
  message: Schema.Boolean
}).make({
  init: () => false,
  update: (_, open) => open,
  view: (h, open) =>
    h.div.children(
      h.button.on("click", true).children("open"),
      Dialog(h, { props: { open }, onEmit: (event) => event.open })
    )
})
render(Harness)
```

## renderHook

A React hook that returns reactive state is, in Effect UI, a **headless component whose `parts` is that state**: `UseX(h, { key, props, view: (state) => View })` (see `EFFECT_UI_NOTES.md`, "The shape of a use-X API"). `renderHook` maps onto that shape:

| `@testing-library/react` | Harness |
| --- | --- |
| `renderHook(() => useX(options))` | `renderHook(UseX, { initialProps: options })` |
| `result.current` | the latest `parts`, updated on every render of the binding |
| `rerender(newOptions)` | `rerender(newOptions)`: new props for the binding, Model kept; options structurally equal to the last ones change nothing, and a client or store with private state must be marked with `Equal.byReferenceUnsafe` to be swapped (see `EFFECT_UI_NOTES.md`, traps 6 and 7) |
| `unmount()` | `unmount()`: Subscriptions and mounts end |
| `wrapper: ({ children }) => <Provider client={c}>{children}</Provider>` | `wrapper: (Host) => Component.provide(Host, [{ provider: ClientProvider, props: () => ({ client: c }) }])` |
| `act(() => result.current.refetch())` | call the method on the external handle the parts expose (`act(() => result.current.observer.refetch())`), or change the store (`act(() => store.set(1))`); parts hold values and decorators, never a function that sends a message |
| `waitFor(() => expect(result.current.isSuccess).toBe(true))` | the same line |

For a binding that is a plain view function, pass `(h, report, props) => { report(value) }`.

## What the harness does not show

Tests run on the test host's executor, where work runs when the harness drains. A page runs differently, and a port can pass here and still be wrong there:

- In a page a click changes the Model inside the event and the DOM **one microtask later**.
- In a page a Subscription built from a Stream starts in a **later task** (MessageChannel in jsdom), which fake timers do not move.
- `HtmlScheduler` is not in play under the harness.

So each port keeps at least one smoke test on `mountProduction`, with real timers:

```ts
import { mountProduction, nextTask } from "effect-ui-harness/production.ts"

const mounted = await mountProduction(Counter, { step: 1, label: "add" })
mounted.container.querySelector("button")!.click()
await Promise.resolve()
expect(mounted.container.querySelector("output")!.textContent).toBe("1")
await mounted.unmount()
```

## Files

| File | Holds |
| --- | --- |
| `src/index.ts` | `render`, `cleanup`, `act`, `fireEvent`, `renderHook`, re-exports |
| `src/session.ts` | the test host session: mount, drain, settle, failures |
| `src/wait.ts` | `waitFor`, `waitForElementToBeRemoved` |
| `src/queries.ts` | `screen`, `within`, `queries` |
| `src/jsx-runtime.ts`, `src/jsx-dev-runtime.ts` | `jsx`, `jsxs`, `jsxDEV`, `Fragment`, the `JSX` namespace |
| `src/jsx.ts` | the tree-to-view mapping, `adapt` |
| `src/production.ts` | `mountProduction`, `nextTask` |
| `index.ts` | re-exports `src/index.ts`, so `"../harness"` is an import path |
| `test/*.test.ts(x)` | the proofs, one file per topic |
