import { Cause, Equal, Schema } from "effect"
import type { AsyncResult } from "effect/reactivity"
import { Subscription, UiSchema } from "effect/ui"
import type { View } from "effect/ui"
import { shallow } from "@tanstack/store"

export interface Source<Value> {
  readonly get: () => Value
  readonly subscribe: (listener: (value: Value) => void) => { readonly unsubscribe: () => void }
}

export interface Selection {
  source: Source<any>
  selector: ((value: any) => unknown) | undefined
  selected: unknown
  rendered: boolean
}

export type Shown<Parts, Msg, RV = never> = (parts: Parts) => View.Content<NoInfer<Msg>, RV>

export const Message = UiSchema.TaggedEnum({ Notified: {} })

export const anyOf = <A>() => Schema.declare((_input: unknown): _input is A => true)

export const byReference = <A extends object>(value: A): A => Equal.byReferenceUnsafe(value)

export const rethrow = (failure: AsyncResult.Failure<never, unknown>): never => {
  throw Cause.squash(failure.cause)
}

const identities = new WeakMap<object, number>()
let identityCount = 0

export const identityOf = (value: object): number => {
  const known = identities.get(value)
  if (known !== undefined) return known
  identityCount++
  identities.set(value, identityCount)
  return identityCount
}

const read = (selection: Selection): unknown => {
  const value = selection.source.get()
  return selection.selector === undefined ? value : selection.selector(value)
}

export const select = (selection: Selection): unknown => {
  const next = read(selection)
  if (!selection.rendered || !shallow(selection.selected, next)) selection.selected = next
  selection.rendered = true
  return selection.selected
}

export const watching = (
  selection: Selection,
  source: Source<any> = selection.source
): Subscription.Subscription<typeof Message.Type> =>
  Subscription.direct("source", identityOf(source), null, (_context, controls) => {
    const check = (): void =>
      controls.enter(() => {
        if (!shallow(selection.selected, read(selection))) controls.emit(Message.Notified())
      })
    const subscription = source.subscribe(check)
    return { close: () => subscription.unsubscribe(), start: check }
  })
