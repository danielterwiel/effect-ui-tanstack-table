import { Schema } from "effect"
import type { AsyncResult } from "effect/reactivity"
import { Component } from "effect/ui"
import type { View } from "effect/ui"
import type { Atom, ReadonlyAtom, ReadonlyStore, Store } from "@tanstack/store"
import { anyOf, byReference, Message, rethrow, select, watching } from "./binding.ts"
import type { Selection } from "./binding.ts"

export type SubscribeSource<TValue> = Atom<TValue> | ReadonlyAtom<TValue> | Store<TValue> | ReadonlyStore<TValue>

interface Call<TSelected, Msg, RV, RF> {
  readonly key?: string | undefined
  readonly view: (state: TSelected) => View.Content<NoInfer<Msg>, RV>
  readonly fallback?: ((failure: AsyncResult.Failure<never, unknown>) => View.Content<NoInfer<Msg>, RF>) | undefined
}

export interface SubscribeCallWithSourceIdentity<TSourceValue, Msg, RV = never, RF = never>
  extends Call<TSourceValue, Msg, RV, RF>
{
  readonly source: SubscribeSource<TSourceValue>
  readonly selector?: undefined
}

export interface SubscribeCallWithSourceWithSelector<TSourceValue, TSelected, Msg, RV = never, RF = never>
  extends Call<TSelected, Msg, RV, RF>
{
  readonly source: SubscribeSource<TSourceValue>
  readonly selector: (state: TSourceValue) => TSelected
}

interface Input {
  readonly source: SubscribeSource<any>
  readonly selector: ((state: any) => unknown) | undefined
}

const Selecting = Component.define({
  name: "Subscribe",
  props: anyOf<{ readonly input: Input }>(),
  model: Schema.Struct({ selection: anyOf<Selection>(), tick: Schema.Number }),
  message: Message
}).make({
  init: ($) => ({
    selection: byReference<Selection>({ ...$.props.input, selected: undefined, rendered: false }),
    tick: 0
  }),
  update: { Notified: ($) => $.evolve({ tick: (tick) => tick + 1 }) },
  subscriptions: ({ model, props }) => [watching(model.selection, props.input.source)],
  parts: (p, model) => {
    model.selection.source = p.props.input.source
    model.selection.selector = p.props.input.selector
    return select(model.selection)
  }
})

type Untyped = (h: unknown, options: unknown) => View.Child<any, any>

export function Subscribe<TSourceValue, Msg = never, RV = never, RF = never>(
  h: View.HelperBase<Msg, unknown>,
  call: SubscribeCallWithSourceIdentity<TSourceValue, Msg, RV, RF>
): View.Child<Msg, RV | RF>
export function Subscribe<TSourceValue, TSelected, Msg = never, RV = never, RF = never>(
  h: View.HelperBase<Msg, unknown>,
  call: SubscribeCallWithSourceWithSelector<TSourceValue, TSelected, Msg, RV, RF>
): View.Child<Msg, RV | RF>
export function Subscribe(
  h: View.HelperBase<any, unknown>,
  call: Call<any, any, any, any> & { readonly source: SubscribeSource<any>; readonly selector?: Input["selector"] }
): View.Child<any, any> {
  return (Selecting as Untyped)(h, {
    key: call.key,
    view: call.view,
    fallback: call.fallback ?? rethrow,
    props: { input: byReference<Input>({ source: call.source, selector: call.selector }) }
  })
}
