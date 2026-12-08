import { Equal, Schema } from "effect"
import { Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { adapt, JsxRoot } from "../harness/src/jsx.ts"
import { Fragment, isJsxElement, jsx as harnessJsx } from "../harness/src/jsx-runtime.ts"
import type { JsxElement, JsxNode } from "../harness/src/jsx-runtime.ts"

export { Fragment }
export type { JsxElement, JsxNode }

const anyOf = <A>() => Schema.declare((_input: unknown): _input is A => true)

export const byReference = <A>(value: A): A => {
  if ((typeof value === "object" || typeof value === "function") && value !== null) Equal.byReferenceUnsafe(value)
  return value
}

const identities = new WeakMap<object, number>()
let identityCount = 0

const identityOf = (value: object): number => {
  const known = identities.get(value)
  if (known !== undefined) return known
  identityCount++
  identities.set(value, identityCount)
  return identityCount
}

type Deps = ReadonlyArray<unknown> | undefined

interface EffectSlot {
  readonly layout: boolean
  ran: boolean
  deps: Deps
  cleanup: (() => void) | void
  next: { readonly run: () => (() => void) | void; readonly deps: Deps } | undefined
  queued: boolean
}

interface Disposable {
  readonly dispose?: () => void
}

interface Owner {
  readonly children: Map<string, Fiber>
  readonly depth: number
  alive: boolean
}

export interface Fiber extends Owner {
  readonly fn: (props: any) => JsxNode
  readonly element: JsxElement
  readonly slots: Array<any>
  readonly effects: Array<EffectSlot>
  props: any
  output: JsxNode
  version: number
  emit: (() => void) | undefined
  dirty: boolean
  rendered: boolean
}

export interface Root extends Owner {}

interface Frame {
  readonly fiber: Fiber
  index: number
}

interface Dom {
  readonly drain: () => void
}

let dom: Dom | undefined
let current: Frame | undefined
let depth = 0
let flushing = false
let scheduled = false
let versions = 0
const dirty: Array<Fiber> = []
const ticked = new Set<Fiber>()
const effectQueue: Array<{ readonly fiber: Fiber; readonly slot: EffectSlot }> = []
const memoized = new WeakSet<object>()

export const installDom = (installed: Dom): void => {
  dom = installed
}

const Tick = UiSchema.TaggedEnum({ Tick: {} })

const emitter = (fiber: Fiber) =>
  Subscription.direct<null, typeof Tick.Type>("fn", identityOf(fiber), null, (_context, controls) => {
    fiber.emit = () => controls.emit(Tick.Tick())
    return () => {
      fiber.emit = undefined
    }
  })

export const content = (h: any, key: string, tree: unknown): any =>
  JsxRoot(h, { key, props: { version: ++versions, tree: byReference(tree) as never } })

const Host: any = Html.component({
  name: "Fn",
  props: anyOf<{ readonly fiber: Fiber }>(),
  model: Schema.Number,
  message: Tick
}).make({
  init: () => 0,
  update: { Tick: ($) => $.model + 1 },
  subscriptions: ({ props }) => [emitter(props.fiber)],
  view: (h: any): any => content(h, "out", h.props.fiber.output)
})

const HostElement = adapt<{ readonly fiber: Fiber }>((h, props, context) =>
  Host(h, { key: context.key, props: { fiber: props.fiber } })
)

const sameDeps = (a: ReadonlyArray<unknown>, b: ReadonlyArray<unknown>): boolean =>
  a.length === b.length && a.every((value, index) => Object.is(value, b[index]))

const sameProps = (a: Readonly<Record<string, unknown>>, b: Readonly<Record<string, unknown>>): boolean => {
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((key) => Object.is(a[key], b[key]))
}

const AdapterTypeId = Symbol.for("effect-ui-harness/Adapter")

const isFunctionComponent = (type: unknown): type is (props: any) => JsxNode =>
  typeof type === "function" && !(AdapterTypeId in type) && !("definition" in type)

const isThenable = (value: unknown): value is PromiseLike<unknown> =>
  typeof value === "object" && value !== null && typeof (value as { then?: unknown }).then === "function"

const dispose = (fiber: Fiber): void => {
  fiber.alive = false
  for (const child of fiber.children.values()) dispose(child)
  fiber.children.clear()
  for (const slot of fiber.effects) {
    if (typeof slot.cleanup === "function") slot.cleanup()
    slot.cleanup = undefined
  }
  for (const slot of fiber.slots) (slot as Disposable).dispose?.()
}

export const disposeRoot = (root: Root): void => {
  root.alive = false
  for (const child of root.children.values()) dispose(child)
  root.children.clear()
}

const renderFiber = (fiber: Fiber, props: any): void => {
  fiber.props = props
  fiber.dirty = false
  const frame: Frame = { fiber, index: 0 }
  const outer = current
  current = frame
  let out: JsxNode
  try {
    out = fiber.fn(props)
  } catch (thrown) {
    if (!isThenable(thrown)) throw thrown
    void Promise.resolve(thrown).then(() => invalidate(fiber), () => invalidate(fiber))
    out = null
  } finally {
    current = outer
  }
  const seen = new Set<string>()
  fiber.output = resolve(out, fiber, "0", seen)
  for (const [slot, child] of fiber.children) {
    if (seen.has(slot)) continue
    fiber.children.delete(slot)
    dispose(child)
  }
  fiber.version++
  if (fiber.rendered) ticked.add(fiber)
  fiber.rendered = true
}

const resolve = (node: JsxNode, owner: Owner, path: string, seen: Set<string>): JsxNode => {
  if (Array.isArray(node)) {
    return node.map((child: JsxNode, index: number) =>
      resolve(child, owner, `${path}.${isJsxElement(child) && child.key !== undefined ? `$${child.key}` : index}`, seen)
    )
  }
  if (!isJsxElement(node)) return node
  const { key, props, type } = node
  if (isFunctionComponent(type)) {
    const slot = `${path}#${identityOf(type)}`
    seen.add(slot)
    let fiber = owner.children.get(slot)
    if (fiber === undefined) {
      const made: Fiber = byReference({
        fn: type,
        element: undefined as never,
        slots: [],
        effects: [],
        children: new Map(),
        depth: owner.depth + 1,
        alive: true,
        props,
        output: null,
        version: 0,
        emit: undefined,
        dirty: false,
        rendered: false
      })
      ;(made as { element: JsxElement }).element = byReference(harnessJsx(HostElement, { fiber: made }, key ?? slot))
      owner.children.set(slot, made)
      fiber = made
    }
    if (!fiber.rendered || fiber.dirty || !memoized.has(type) || !sameProps(fiber.props, props)) renderFiber(fiber, props)
    return fiber.element
  }
  const children = props.children
  if (children === undefined || typeof children === "function") return node
  return byReference(harnessJsx(type, { ...props, children: resolve(children, owner, `${path}/`, seen) }, key))
}

let inline = false

export const isInline = (): boolean => inline

const resolveInline = (node: JsxNode): JsxNode => {
  if (Array.isArray(node)) return node.map(resolveInline)
  if (!isJsxElement(node)) return node
  const { key, props, type } = node
  if (type === Fragment) return resolveInline(props.children)
  if (isFunctionComponent(type)) {
    const fiber = {
      fn: type,
      slots: [],
      effects: [],
      children: new Map(),
      depth: 0,
      alive: true,
      props
    } as unknown as Fiber
    const outer = current
    current = { fiber, index: 0 }
    try {
      return resolveInline(type(props))
    } finally {
      current = outer
    }
  }
  const children = props.children
  if (children === undefined || typeof children === "function") return node
  return byReference(harnessJsx(type, { ...props, children: resolveInline(children) }, key))
}

export const inlined = (node: JsxNode): JsxNode => {
  inline = true
  try {
    return resolveInline(node)
  } finally {
    inline = false
  }
}

export const makeRoot = (): Root => ({ children: new Map(), depth: 0, alive: true })

export const resolveRoot = (root: Root, node: JsxNode): JsxElement => {
  const seen = new Set<string>()
  const resolved = resolve(node, root, "0", seen)
  for (const [slot, child] of root.children) {
    if (seen.has(slot)) continue
    root.children.delete(slot)
    dispose(child)
  }
  return isJsxElement(resolved) ? resolved : byReference(harnessJsx(Fragment, { children: resolved }))
}

const runEffect = (fiber: Fiber, slot: EffectSlot): void => {
  slot.queued = false
  const next = slot.next
  slot.next = undefined
  if (!fiber.alive || next === undefined) return
  if (slot.ran && next.deps !== undefined && slot.deps !== undefined && sameDeps(slot.deps, next.deps)) return
  if (typeof slot.cleanup === "function") slot.cleanup()
  slot.ran = true
  slot.deps = next.deps
  slot.cleanup = next.run()
}

export const flush = (): void => {
  if (flushing) return
  flushing = true
  try {
    for (let round = 0; round < 100; round++) {
      dom?.drain()
      const batch = dirty.splice(0).sort((a, b) => a.depth - b.depth)
      if (batch.length === 0 && ticked.size === 0 && effectQueue.length === 0) return
      for (const fiber of batch) {
        if (fiber.alive && fiber.dirty) renderFiber(fiber, fiber.props)
      }
      const emitting = [...ticked]
      ticked.clear()
      for (const fiber of emitting) fiber.emit?.()
      dom?.drain()
      const effects = effectQueue.splice(0)
      for (const { fiber, slot } of effects) if (slot.layout) runEffect(fiber, slot)
      for (const { fiber, slot } of effects) if (!slot.layout) runEffect(fiber, slot)
    }
    throw new Error("test-support: 100 rounds of rendering did not settle")
  } finally {
    flushing = false
  }
}

const requestFlush = (): void => {
  if (depth > 0 || flushing || scheduled) return
  scheduled = true
  queueMicrotask(() => {
    scheduled = false
    if (depth === 0) flush()
  })
}

export const invalidate = (fiber: Fiber): void => {
  if (!fiber.alive) return
  if (!fiber.dirty) {
    fiber.dirty = true
    dirty.push(fiber)
  }
  requestFlush()
}

export const enter = (): void => {
  depth++
}

export const leave = (): void => {
  depth--
  if (depth === 0) flush()
}

export const scoped = <A>(run: () => A): A => {
  enter()
  try {
    return run()
  } finally {
    leave()
  }
}

export const resetShim = (): void => {
  dirty.length = 0
  ticked.clear()
  effectQueue.length = 0
  depth = 0
}

const frame = (): Frame => {
  if (current === undefined) throw new Error("test-support: a hook was called outside a function component")
  return current
}

export const useCell = <A>(make: (fiber: Fiber) => A): A => {
  const active = frame()
  const index = active.index++
  if (index >= active.fiber.slots.length) active.fiber.slots.push(make(active.fiber))
  return active.fiber.slots[index]
}

export const useState = (initial?: unknown): [any, (next: unknown) => void] => {
  const slot = useCell((fiber) => {
    const made = {
      value: typeof initial === "function" ? (initial as () => unknown)() : initial,
      set: (next: unknown) => {
        const value = typeof next === "function" ? (next as (previous: unknown) => unknown)(made.value) : next
        if (Object.is(value, made.value)) return
        made.value = value
        invalidate(fiber)
      }
    }
    return made
  })
  return [slot.value, slot.set]
}

export const useRef = (initial?: unknown): { current: any } => useCell(() => ({ current: initial }))

export const useMemo = <A>(make: () => A, deps?: ReadonlyArray<unknown>): A => {
  const slot = useCell(() => ({ value: undefined as A, deps: undefined as Deps, made: false }))
  if (!slot.made || deps === undefined || slot.deps === undefined || !sameDeps(slot.deps, deps)) {
    slot.value = make()
    slot.deps = deps
    slot.made = true
  }
  return slot.value
}

export const useCallback = <A>(callback: A, deps?: ReadonlyArray<unknown>): A => useMemo(() => callback, deps)

const effectHook = (layout: boolean) => (run: () => (() => void) | void, deps?: ReadonlyArray<unknown>): void => {
  if (inline) return
  const fiber = frame().fiber
  const slot = useCell((owner): EffectSlot => {
    const made: EffectSlot = { layout, ran: false, deps: undefined, cleanup: undefined, next: undefined, queued: false }
    owner.effects.push(made)
    return made
  })
  slot.next = { run, deps }
  if (!slot.queued) {
    slot.queued = true
    effectQueue.push({ fiber, slot })
  }
  requestFlush()
}

export const useEffect = effectHook(false)

export const useLayoutEffect = effectHook(true)

export const memo = <F extends (props: any) => JsxNode>(fn: F): F => {
  const wrapped = (props: any) => fn(props)
  memoized.add(wrapped)
  return wrapped as F
}

export const forwardRef = (fn: (props: any, ref: unknown) => JsxNode) => (props: any): JsxNode => fn(props, props?.ref ?? null)

export const startTransition = (run: () => void): void => run()

export const jsx = (type: unknown, props: Readonly<Record<string, any>> | null, key?: unknown): JsxElement =>
  byReference(harnessJsx(type, props, key))

export const createElement = (
  type: unknown,
  props?: Readonly<Record<string, any>> | null,
  ...children: Array<JsxNode>
): JsxElement => {
  const { key, ...rest } = props ?? {}
  return jsx(
    type,
    children.length === 0 ? rest : { ...rest, children: children.length === 1 ? children[0] : children },
    key
  )
}

export const StrictMode: any = adapt<any>((_h, props, context) => context.render(props.children))
