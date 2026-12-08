import { configure, fireEvent as domFireEvent, getQueriesForElement, prettyDOM } from "@testing-library/dom"
import { Schema } from "effect"
import type { Component, Renderer } from "effect/ui"
import { View } from "effect/ui"
import { Html } from "effect/ui/html"
import { afterEach } from "vitest"
import { JsxRoot } from "./jsx.ts"
import { createElement, isJsxElement, type JsxElement } from "./jsx-runtime.ts"
import { type Queries, queries, type Screen, screen, within } from "./queries.ts"
import { closeSession, drain, type MountedRoot, type MountOptions, mountRoot, settle } from "./session.ts"
import { waitFor, waitForElementToBeRemoved, type WaitForOptions } from "./wait.ts"

export { default as userEvent } from "@testing-library/user-event"
export {
  buildQueries,
  configure,
  createEvent,
  getConfig,
  getDefaultNormalizer,
  getNodeText,
  getRoles,
  isInaccessible,
  logRoles,
  prettyDOM,
  prettyFormat,
  queryHelpers
} from "@testing-library/dom"
export { adapt, type Adapter, type AdapterContext } from "./jsx.ts"
export { createElement, Fragment, type JsxElement, type JsxNode } from "./jsx-runtime.ts"
export { drain, queries, type Queries, type Screen, screen, waitFor, waitForElementToBeRemoved, type WaitForOptions, within }

configure({
  eventWrapper: (callback) => {
    const result = callback()
    drain()
    return result
  },
  asyncWrapper: async (callback) => {
    const result = await callback()
    drain()
    return result
  }
})

const isThenable = (u: unknown): u is PromiseLike<unknown> =>
  typeof u === "object" && u !== null && typeof (u as { readonly then?: unknown }).then === "function"

export const act = <T>(callback: () => T | PromiseLike<T>): PromiseLike<T> => {
  const result = callback()
  if (isThenable(result)) {
    return (async () => {
      const value = await result
      await settle()
      return value as T
    })()
  }
  drain()
  return {
    then: (onFulfilled, onRejected) => settle().then(() => result as T).then(onFulfilled, onRejected)
  }
}

type FireEvent = typeof domFireEvent

const sequence = (...names: ReadonlyArray<keyof FireEvent>) => (element: Element, init?: {}) => {
  let result = true
  for (const name of names) result = (domFireEvent[name] as (element: Element, init?: {}) => boolean)(element, init)
  return result
}

export const fireEvent: FireEvent = Object.assign(
  ((element: Element, event: Event) => domFireEvent(element, event)) as FireEvent,
  domFireEvent,
  {
    mouseEnter: sequence("pointerOver", "pointerEnter", "mouseOver", "mouseEnter"),
    mouseLeave: sequence("pointerOut", "pointerLeave", "mouseOut", "mouseLeave"),
    mouseMove: sequence("pointerMove", "mouseMove"),
    pointerEnter: sequence("pointerOver", "pointerEnter"),
    pointerLeave: sequence("pointerOut", "pointerLeave"),
    focus: sequence("focusIn", "focus"),
    blur: sequence("focusOut", "blur"),
    change: sequence("input", "change")
  }
)

export interface RenderOptions<Props = unknown> extends MountOptions {
  readonly props?: Props
  readonly container?: HTMLElement | undefined
  readonly baseElement?: HTMLElement | undefined
  readonly wrapper?: ((inner: any) => any) | undefined
}

export type RenderResult<Props, Model = unknown, Msg = unknown> = Queries & {
  readonly container: HTMLElement
  readonly baseElement: HTMLElement
  readonly root: Renderer.Root<Model, Msg, Props>
  readonly debug: Screen["debug"]
  readonly rerender: (next?: Props | JsxElement) => void
  readonly unmount: () => void
  readonly asFragment: () => DocumentFragment
}

interface Live {
  readonly mounted: MountedRoot
  readonly container: HTMLElement
  readonly owned: boolean
}

const live = new Set<Live>()

let versions = 0

type PropsOptions<C> = {} extends Component.Props<C> ? [options?: RenderOptions<Component.Props<C>>]
  : [options: RenderOptions<Component.Props<C>> & { readonly props: Component.Props<C> }]

export function render(ui: JsxElement, options?: RenderOptions<never>): RenderResult<never, null, never>
export function render<C extends Component.Any>(
  component: C,
  ...options: PropsOptions<C>
): RenderResult<Component.Props<C>, Component.Model<C>, Component.Message<C>>
export function render(ui: unknown, options: RenderOptions<any> = {}): RenderResult<any, any, any> {
  const baseElement = options.baseElement ?? options.container ?? document.body
  const container = options.container ?? baseElement.appendChild(document.createElement("div"))
  const jsx = isJsxElement(ui)
  const wrapper = options.wrapper
  const component = (jsx ? JsxRoot : wrapper === undefined ? ui : wrapper(ui)) as Component.Any
  const propsOf = (next: unknown) =>
    jsx
      ? { tree: wrapper === undefined ? next : createElement(wrapper, null, next as JsxElement), version: ++versions }
      : next ?? {}
  let entry: Live
  const start = (props: unknown): Live => {
    const mounted = mountRoot(component, props, container, options)
    const started = { mounted, container, owned: options.container === undefined }
    live.add(started)
    return started
  }
  try {
    entry = start(propsOf(jsx ? ui : options.props))
  } catch (error) {
    if (options.container === undefined) container.remove()
    throw error
  }
  return {
    container,
    baseElement,
    get root() {
      return entry.mounted.root
    },
    debug: (element = baseElement, maxLength, debugOptions) => screen.debug(element, maxLength, debugOptions),
    rerender: (next) => {
      if (jsx !== isJsxElement(next)) {
        throw new Error("effect-ui-harness: rerender takes what render took: a JSX element, or new props")
      }
      entry.mounted.root.setProps(propsOf(next))
      drain()
    },
    unmount: () => {
      entry.mounted.unmount()
      drain()
    },
    asFragment: () => {
      const template = document.createElement("template")
      template.innerHTML = container.innerHTML
      return template.content
    },
    ...getQueriesForElement(baseElement, queries)
  }
}

export const cleanup = (): void => {
  const failures: Array<unknown> = []
  for (const entry of [...live]) {
    live.delete(entry)
    try {
      entry.mounted.unmount()
    } catch (error) {
      failures.push(error)
    }
    if (entry.owned) entry.container.remove()
  }
  try {
    closeSession()
  } catch (error) {
    failures.push(error)
  }
  if (failures.length > 0) throw failures[0]
}

const environment = (globalThis as { readonly process?: { readonly env?: Record<string, string | undefined> } })
  .process?.env

if (!environment?.RTL_SKIP_AUTO_CLEANUP) {
  afterEach(() => {
    cleanup()
  })
}

export interface RenderHookOptions<Props> extends Omit<RenderOptions<Props>, "props"> {
  readonly props?: Props
  readonly initialProps?: Props
  readonly wrapper?: ((host: any) => any) | undefined
}

export interface RenderHookResult<Result, Props> {
  readonly result: { readonly current: Result }
  readonly rerender: (props?: Props) => void
  readonly unmount: () => void
}

type HookView<Result, Props> = (h: Html.H<never>, report: (value: Result) => void, props: Props) => unknown

type HeadlessProps<C> = C extends { readonly props: Schema.Codec<infer P, any> } ? P : never

export function renderHook<C extends Component.Headless.Any>(
  binding: C,
  options?: RenderHookOptions<HeadlessProps<C>>
): RenderHookResult<Component.Headless.Parts<C>, HeadlessProps<C>>
export function renderHook<Result, Props = undefined>(
  view: HookView<Result, Props>,
  options?: RenderHookOptions<Props>
): RenderHookResult<Result, Props>
export function renderHook(binding: any, options: RenderHookOptions<any> = {}): RenderHookResult<any, any> {
  const result: { current: unknown } = { current: undefined }
  const report = (value: unknown) => {
    result.current = value
  }
  const headless = typeof binding.parts === "function" && "definition" in binding
  const Host = Html.component({
    name: "HookHost",
    props: Schema.Struct({ props: Schema.Any }),
    model: Schema.Null,
    message: Schema.Never
  }).make({
    init: () => null,
    update: ($) => $.model,
    view: (h): any =>
      headless
        ? binding(h, {
          key: "hook",
          props: h.props.props ?? {},
          view: (parts: unknown) => {
            report(parts)
            return View.text("")
          }
        })
        : binding(h, report, h.props.props) ?? View.text("")
  })
  let props = options.initialProps ?? options.props
  const rendered = render(Host, { ...options, props: { props } })
  return {
    result: result as { readonly current: unknown },
    rerender: (next) => {
      if (next !== undefined) props = next
      rendered.rerender({ props })
    },
    unmount: rendered.unmount
  }
}

export const debug = (element?: Element): void => {
  console.log(prettyDOM(element ?? document.body))
}
