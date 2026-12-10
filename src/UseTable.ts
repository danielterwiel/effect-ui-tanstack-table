import { Schema } from "effect"
import type { AsyncResult } from "effect/reactivity"
import { Component, Subscription, UiSchema } from "effect/ui"
import type { View } from "effect/ui"
import { shallow } from "@tanstack/store"
import { constructTable } from "@tanstack/table-core"
import type { CellData, RowData, Table, TableFeatures, TableOptions, TableState, Updater } from "@tanstack/table-core"
import { renderPhaseReactivity } from "@tanstack/table-core/reactivity"
import type { RenderPhaseReactivityPrimitives, TableAtomOptions } from "@tanstack/table-core/reactivity"
import { table_publishExternalState, table_setOptions } from "@tanstack/table-core/static-functions"
import { storeReactivityBindings } from "@tanstack/table-core/store-reactivity-bindings"
import { anyOf, byReference, identityOf, rethrow, select, watching } from "./binding.ts"
import type { Selection, Shown } from "./binding.ts"
import { FlexRender } from "./FlexRender.ts"
import type { FlexRenderProps, Rendered } from "./FlexRender.ts"
import { Subscribe } from "./Subscribe.ts"
import type { SubscribeCallWithSourceIdentity, SubscribeCallWithSourceWithSelector } from "./Subscribe.ts"

export interface SubscribeCallWithStore<TFeatures extends TableFeatures, TSelected, Msg, RF = never> {
  readonly key?: string | undefined
  readonly source?: undefined
  readonly selector: (state: TableState<TFeatures>) => TSelected
  readonly fallback?: ((failure: AsyncResult.Failure<never, unknown>) => View.Content<NoInfer<Msg>, RF>) | undefined
}

export type EffectTable<
  TFeatures extends TableFeatures,
  TData extends RowData,
  TSelected = TableState<TFeatures>
> = Table<TFeatures, TData> & {
  readonly Subscribe: {
    <TSourceValue, TSubSelected, Msg = never, RV = never, RF = never>(
      h: View.HelperBase<Msg, unknown>,
      call: SubscribeCallWithSourceWithSelector<TSourceValue, TSubSelected, Msg, RF>,
      view: Shown<TSubSelected, Msg, RV>
    ): View.Child<Msg, RV | RF>
    <TSubSelected, Msg = never, RV = never, RF = never>(
      h: View.HelperBase<Msg, unknown>,
      call: SubscribeCallWithStore<TFeatures, TSubSelected, Msg, RF>,
      view: Shown<TSubSelected, Msg, RV>
    ): View.Child<Msg, RV | RF>
    <TSourceValue, Msg = never, RV = never, RF = never>(
      h: View.HelperBase<Msg, unknown>,
      call: SubscribeCallWithSourceIdentity<TSourceValue, Msg, RF>,
      view: Shown<TSourceValue, Msg, RV>
    ): View.Child<Msg, RV | RF>
  }
  readonly FlexRender: <Msg, TValue extends CellData = CellData>(
    h: View.HelperBase<Msg, unknown>,
    props: FlexRenderProps<TFeatures, TData, TValue>
  ) => Rendered<Msg>
  readonly state: Readonly<TSelected>
}

export type StateChanges<TFeatures extends TableFeatures, Msg> = {
  readonly [K in keyof TableState<TFeatures>]?:
    | ((updater: Updater<TableState<TFeatures>[K]>) => Msg | undefined)
    | undefined
}

export interface UseTableCall<TFeatures extends TableFeatures, TData extends RowData, TSelected, Msg, RF = never> {
  readonly key?: string | undefined
  readonly props: TableOptions<TFeatures, TData>
  readonly selector?: ((state: TableState<TFeatures>) => TSelected) | undefined
  readonly changes?: StateChanges<TFeatures, NoInfer<Msg>> | undefined
  readonly fallback?: ((failure: AsyncResult.Failure<never, unknown>) => View.Content<NoInfer<Msg>, RF>) | undefined
}

interface Input {
  readonly options: TableOptions<any, any>
  readonly selector: ((state: any) => unknown) | undefined
  readonly changes: Readonly<Record<string, unknown>> | undefined
}

const Message = UiSchema.TaggedEnum({ Notified: {}, Changed: { key: Schema.String, updater: anyOf<unknown>() } })

const Event = UiSchema.TaggedEnum({ StateChanged: { key: Schema.String, updater: anyOf<unknown>() } })

interface Handle extends Selection {
  readonly table: Table<any, any>
  readonly callbacks: Record<string, (updater: unknown) => void>
  readonly pending: Array<typeof Message.Type>
  send: ((message: typeof Message.Type) => void) | undefined
  options: TableOptions<any, any> | undefined
  parts: unknown
}

const callbacksOf = (handle: Handle, changes: Readonly<Record<string, unknown>>) =>
  Object.fromEntries(
    Object.keys(changes).map((key) => [
      `on${key.charAt(0).toUpperCase()}${key.slice(1)}Change`,
      handle.callbacks[key] ??= (updater) => {
        const message = Message.Changed({ key, updater })
        if (handle.send === undefined) handle.pending.push(message)
        else handle.send(message)
      }
    ])
  )

const reporting = (handle: Handle): Subscription.Subscription<typeof Message.Type> =>
  Subscription.direct("changes", identityOf(handle), null, (_context, controls) => {
    handle.send = (message) => controls.enter(() => controls.emit(message))
    return {
      close: () => {
        handle.send = undefined
      },
      start: () => handle.pending.splice(0).forEach((message) => controls.emit(message))
    }
  })

const coreStore = storeReactivityBindings()

const createAtomOfTheCore = ((value: unknown, options?: TableAtomOptions<unknown>) =>
  typeof value === "function"
    ? coreStore.createReadonlyAtom(value as () => unknown, options)
    : coreStore.createWritableAtom(value, options)) as RenderPhaseReactivityPrimitives["createAtom"]

const makeHandle = ({ options, selector }: Input): Handle => {
  const table = constructTable<any, any>({
    ...options,
    features: { coreReactivityFeature: renderPhaseReactivity({ createAtom: createAtomOfTheCore, batch: coreStore.batch }), ...options.features }
  })
  Object.assign(table, {
    FlexRender,
    Subscribe: (
      h: View.HelperBase<any, unknown>,
      call: SubscribeCallWithStore<any, any, any>,
      view: Shown<any, any, any>
    ) => Subscribe(h, { ...call, source: call.source ?? table.store }, view)
  })
  return byReference<Handle>({
    table,
    source: table.store,
    selector,
    selected: undefined,
    rendered: false,
    callbacks: {},
    pending: [],
    send: undefined,
    options: undefined,
    parts: undefined
  })
}

const Binding = Component.define({
  name: "UseTable",
  props: anyOf<{ readonly input: Input }>(),
  model: Schema.Struct({ handle: anyOf<Handle>(), tick: Schema.Number }),
  message: Message,
  events: Event
}).make({
  init: ($) => ({ handle: makeHandle($.props.input), tick: 0 }),
  update: {
    Notified: ($) => $.evolve({ tick: (tick) => tick + 1 }),
    Changed: ($, { key, updater }) => $.emit(Event.StateChanged({ key, updater }))
  },
  subscriptions: ({ model }) => [watching(model.handle), reporting(model.handle)],
  parts: (p, { handle }) => {
    const { changes, options, selector } = p.props.input
    const callbacks = changes === undefined ? undefined : callbacksOf(handle, changes)
    table_setOptions(handle.table, (previous) => ({ ...previous, ...options, ...callbacks }), {
      syncExternalState: false
    })
    const controlled = handle.table.options.state
    const before = handle.selected
    handle.selector = selector
    const state = select(handle)
    table_publishExternalState(handle.table, controlled ?? null, shallow)
    if (handle.options !== options || before !== state || handle.parts === undefined) {
      handle.options = options
      handle.parts = byReference({ ...handle.table, options, state })
    }
    return handle.parts
  }
})

type Untyped = (h: unknown, options: unknown) => View.Child<any, any>

export const UseTable = <
  TFeatures extends TableFeatures,
  TData extends RowData,
  TSelected = TableState<TFeatures>,
  Msg = never,
  RV = never,
  RF = never
>(
  h: View.HelperBase<Msg, unknown>,
  call: UseTableCall<TFeatures, TData, TSelected, Msg, RF>,
  view: Shown<EffectTable<TFeatures, TData, TSelected>, Msg, RV>
): View.Child<Msg, RV | RF> =>
  (Binding as Untyped)(h, {
    key: call.key,
    view,
    fallback: call.fallback ?? rethrow,
    onEmit: (event: typeof Event.Type) =>
      (call.changes as Record<string, ((updater: unknown) => Msg | undefined) | undefined> | undefined)?.[event.key]?.(
        event.updater
      ),
    props: { input: byReference<Input>({ options: call.props as never, selector: call.selector, changes: call.changes }) }
  })
