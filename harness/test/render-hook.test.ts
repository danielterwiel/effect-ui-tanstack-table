import { Schema } from "effect"
import { Component, Subscription, UiSchema } from "effect/ui"
import { describe, expect, it } from "vitest"
import { act, renderHook, waitFor } from "../src/index.ts"

const makeStore = (initial: number) => {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    get: () => value,
    set: (next: number) => {
      value = next
      for (const listener of [...listeners]) listener()
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    listeners: () => listeners.size
  }
}

type Store = ReturnType<typeof makeStore>

const Message = UiSchema.TaggedEnum({ Changed: { value: Schema.Number } })

const UseStore = Component.define({
  name: "UseStore",
  props: Schema.Struct({ store: Schema.Any, scale: Schema.Number }),
  model: Schema.Struct({ value: Schema.Number }),
  message: Message
}).make({
  init: ($) => $.set({ value: ($.props.store as Store).get() }),
  update: { Changed: ($, { value }) => $.evolve({ value }) },
  subscriptions: ({ props }) => [
    Subscription.direct<null, typeof Message.Type>("store", undefined, null, (_context, controls) => {
      const store = props.store as Store
      return store.subscribe(() => controls.emit(Message.Changed({ value: store.get() })))
    })
  ],
  parts: (p, model) => ({ value: model.value, scaled: model.value * p.props.scale })
})

describe("renderHook", () => {
  it("renders a headless component and keeps its latest parts in result.current", () => {
    const store = makeStore(1)
    const { result } = renderHook(UseStore, { initialProps: { store, scale: 10 } })
    expect(result.current).toEqual({ value: 1, scaled: 10 })
    act(() => store.set(2))
    expect(result.current).toEqual({ value: 2, scaled: 20 })
  })

  it("rerender passes new props, and unmount ends the subscription", () => {
    const store = makeStore(3)
    const { rerender, result, unmount } = renderHook(UseStore, { initialProps: { store, scale: 1 } })
    rerender({ store, scale: 2 })
    expect(result.current.scaled).toBe(6)
    expect(store.listeners()).toBe(1)
    unmount()
    expect(store.listeners()).toBe(0)
  })

  it("waitFor sees a change that arrives later", async () => {
    const store = makeStore(0)
    const { result } = renderHook(UseStore, { initialProps: { store, scale: 1 } })
    setTimeout(() => store.set(9), 10)
    await waitFor(() => expect(result.current.value).toBe(9))
  })

  it("also takes a view function that reports a value, for bindings that are plain view functions", () => {
    const { rerender, result } = renderHook<string, { readonly name: string }>((h, report, props) => {
      report(`${h.id("field")}:${props.name}`)
      return undefined
    }, { initialProps: { name: "a" } })
    expect(result.current).toMatch(/HookHost-field:a$/)
    rerender({ name: "b" })
    expect(result.current).toMatch(/HookHost-field:b$/)
  })
})

class Client {
  constructor(readonly name: string) {}
}

const ClientProvider = Component.define({
  name: "ClientProvider",
  props: Schema.Struct({ client: Schema.instanceOf(Client) }),
  model: Schema.Null,
  message: Schema.Never,
  shares: ({ props }) => props.client
}).make({ init: () => null, update: ($) => $.model })

const UseClientName = Component.define({
  name: "UseClientName",
  props: Schema.Struct({ suffix: Schema.String }),
  model: Schema.Null,
  message: Schema.Never,
  reads: { client: ClientProvider }
}).make({
  init: () => null,
  update: ($) => $.model,
  parts: (p) => ({ name: `${p.reads.client.name}${p.props.suffix}` })
})

describe("renderHook with a wrapper", () => {
  it("the wrapper hosts the providers the binding reads, as a React wrapper hosts context providers", () => {
    const client = new Client("primary")
    const { result, rerender } = renderHook(UseClientName, {
      initialProps: { suffix: "!" },
      wrapper: (Host) => Component.provide(Host, [{ provider: ClientProvider, props: () => ({ client }) }])
    })
    expect(result.current).toEqual({ name: "primary!" })
    rerender({ suffix: "?" })
    expect(result.current).toEqual({ name: "primary?" })
  })
})
