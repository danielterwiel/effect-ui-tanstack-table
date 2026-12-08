import { Schema } from "effect"
import type { AsyncResult } from "effect/reactivity"
import { Component } from "effect/ui"
import type { View } from "effect/ui"
import { batch, createAtom, shallow } from "@tanstack/store"
import { constructTable } from "@tanstack/table-core"
import type { CellData, RowData, Table, TableFeatures, TableOptions, TableState } from "@tanstack/table-core"
import { createRenderPhaseSource, renderPhaseReactivity } from "@tanstack/table-core/reactivity"
import type { RenderPhaseSource } from "@tanstack/table-core/reactivity"
import { table_publishExternalState, table_setOptions } from "@tanstack/table-core/static-functions"
import { anyOf, byReference, Message, rethrow, select, watching } from "./binding.ts"
import type { Selection } from "./binding.ts"
import { FlexRender } from "./FlexRender.ts"
import type { FlexRenderProps, Rendered } from "./FlexRender.ts"
import { Subscribe } from "./Subscribe.ts"
import type { SubscribeCallWithSourceIdentity, SubscribeCallWithSourceWithSelector } from "./Subscribe.ts"

export interface SubscribeCallWithStore<TFeatures extends TableFeatures, TSelected, Msg, RV = never, RF = never> {
  readonly key?: string | undefined
  readonly source?: undefined
  readonly selector: (state: TableState<TFeatures>) => TSelected
  readonly view: (state: TSelected) => View.Content<NoInfer<Msg>, RV>
  readonly fallback?: ((failure: AsyncResult.Failure<never, unknown>) => View.Content<NoInfer<Msg>, RF>) | undefined
}

export type EffectTable<
  TFeatures extends TableFeatures,
  TData extends RowData,
  TSelected = TableState<TFeatures>
> = Table<TFeatures, TData> & {
  readonly Subscribe: {
    <TSourceValue, Msg = never, RV = never, RF = never>(
      h: View.HelperBase<Msg, unknown>,
      call: SubscribeCallWithSourceIdentity<TSourceValue, Msg, RV, RF>
    ): View.Child<Msg, RV | RF>
    <TSourceValue, TSubSelected, Msg = never, RV = never, RF = never>(
      h: View.HelperBase<Msg, unknown>,
      call: SubscribeCallWithSourceWithSelector<TSourceValue, TSubSelected, Msg, RV, RF>
    ): View.Child<Msg, RV | RF>
    <TSubSelected, Msg = never, RV = never, RF = never>(
      h: View.HelperBase<Msg, unknown>,
      call: SubscribeCallWithStore<TFeatures, TSubSelected, Msg, RV, RF>
    ): View.Child<Msg, RV | RF>
  }
  readonly FlexRender: <Msg, TValue extends CellData = CellData>(
    h: View.HelperBase<Msg, unknown>,
    props: FlexRenderProps<TFeatures, TData, TValue>
  ) => Rendered<Msg>
  readonly state: Readonly<TSelected>
}

export interface UseTableCall<
  TFeatures extends TableFeatures,
  TData extends RowData,
  TSelected,
  Msg,
  RV = never,
  RF = never
> {
  readonly key?: string | undefined
  readonly props: TableOptions<TFeatures, TData>
  readonly selector?: ((state: TableState<TFeatures>) => TSelected) | undefined
  readonly view: (table: EffectTable<TFeatures, TData, TSelected>) => View.Content<NoInfer<Msg>, RV>
  readonly fallback?: ((failure: AsyncResult.Failure<never, unknown>) => View.Content<NoInfer<Msg>, RF>) | undefined
}

interface Input {
  readonly options: TableOptions<any, any>
  readonly selector: ((state: any) => unknown) | undefined
}

interface Handle extends Selection {
  readonly table: Table<any, any>
  readonly source: RenderPhaseSource<any>
  options: TableOptions<any, any> | undefined
  parts: unknown
}

const makeHandle = ({ options, selector }: Input): Handle => {
  const table = constructTable<any, any>({
    ...options,
    features: { coreReactivityFeature: renderPhaseReactivity({ createAtom, batch }), ...options.features }
  })
  Object.assign(table, {
    FlexRender,
    Subscribe: (h: View.HelperBase<any, unknown>, call: SubscribeCallWithStore<any, any, any>) =>
      Subscribe(h, { ...call, source: call.source ?? table.store })
  })
  return byReference<Handle>({
    table,
    source: createRenderPhaseSource(table.store, shallow),
    selector,
    selected: undefined,
    rendered: false,
    options: undefined,
    parts: undefined
  })
}

const Binding = Component.define({
  name: "UseTable",
  props: anyOf<{ readonly input: Input }>(),
  model: Schema.Struct({ handle: anyOf<Handle>(), tick: Schema.Number }),
  message: Message
}).make({
  init: ($) => ({ handle: makeHandle($.props.input), tick: 0 }),
  update: { Notified: ($) => $.evolve({ tick: (tick) => tick + 1 }) },
  subscriptions: ({ model }) => [watching(model.handle)],
  parts: (p, { handle }) => {
    const { options, selector } = p.props.input
    table_setOptions(handle.table, (previous) => ({ ...previous, ...options }), { syncExternalState: false })
    const controlled = handle.table.options.state
    const snapshot = handle.source.get()
    const before = handle.selected
    handle.selector = selector
    const state = select(handle)
    handle.source.markCommitted(snapshot)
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
  call: UseTableCall<TFeatures, TData, TSelected, Msg, RV, RF>
): View.Child<Msg, RV | RF> =>
  (Binding as Untyped)(h, {
    key: call.key,
    view: call.view,
    fallback: call.fallback ?? rethrow,
    props: { input: byReference<Input>({ options: call.props as never, selector: call.selector }) }
  })
