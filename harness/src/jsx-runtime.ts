import type { Component } from "effect/ui"

export const JsxElementTypeId = Symbol.for("effect-ui-harness/JsxElement")

export const Fragment = Symbol.for("effect-ui-harness/Fragment")

export interface JsxElement {
  readonly $$typeof: typeof JsxElementTypeId
  readonly type: unknown
  readonly props: Readonly<Record<string, any>>
  readonly key: string | undefined
}

export type JsxNode =
  | JsxElement
  | string
  | number
  | bigint
  | boolean
  | null
  | undefined
  | ReadonlyArray<JsxNode>

export const isJsxElement = (u: unknown): u is JsxElement =>
  typeof u === "object" && u !== null && (u as { readonly $$typeof?: unknown }).$$typeof === JsxElementTypeId

export const jsx = (type: unknown, props: Readonly<Record<string, any>> | null, key?: unknown): JsxElement => ({
  $$typeof: JsxElementTypeId,
  type,
  props: props ?? {},
  key: key === undefined || key === null ? undefined : String(key)
})

export const jsxs = jsx

export const jsxDEV = jsx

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

export namespace JSX {
  export type Element = JsxElement
  export type ElementType = any
  export interface ElementChildrenAttribute {
    children: {}
  }
  export interface IntrinsicAttributes {
    key?: string | number | bigint | null | undefined
  }
  export interface IntrinsicElements {
    [tag: string]: any
  }
  export type LibraryManagedAttributes<C, P> = C extends Component.Any
    ? Component.Props<C> & { readonly children?: unknown }
    : P
}
