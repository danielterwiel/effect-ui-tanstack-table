import { Effect, Schema, Stream } from "effect"
import { Component, Mount, View } from "effect/ui"
import { Html } from "effect/ui/html"
import { Fragment, isJsxElement, type JsxElement, type JsxNode } from "./jsx-runtime.ts"

const AdapterTypeId = Symbol.for("effect-ui-harness/Adapter")

export interface AdapterContext {
  readonly key: string
  readonly render: (node: JsxNode) => any
}

export type Adapter<Props> = (props: Props & { readonly key?: string | number }) => JsxElement

export const adapt = <Props = Record<string, never>>(
  view: (h: Html.H<any>, props: Props & { readonly children?: JsxNode }, context: AdapterContext) => unknown
): Adapter<Props & { readonly children?: JsxNode }> => {
  const adapter = () => {
    throw new Error("effect-ui-harness: an adapter is a JSX element type, not a function to call")
  }
  return Object.assign(adapter, { [AdapterTypeId]: view }) as never
}

type Listener = readonly [type: string, capture: boolean, handler: (event: Event) => void]

interface Bindings {
  readonly ref: unknown
  readonly focus: boolean
  readonly listeners: ReadonlyArray<Listener>
}

const noBindings: Bindings = { ref: undefined, focus: false, listeners: [] }

const setRef = (ref: unknown, node: Element | null): void => {
  if (typeof ref === "function") ref(node)
  else if (typeof ref === "object" && ref !== null) (ref as { current: unknown }).current = node
}

const Bind = Mount.make(
  "effect-ui-harness/Bind",
  { args: { bindings: Schema.Any } },
  (node: Element, initial, changes) =>
    Effect.gen(function*() {
      let attached = noBindings
      const apply = (next: Bindings) => {
        for (const [type, capture, handler] of attached.listeners) node.removeEventListener(type, handler, capture)
        for (const [type, capture, handler] of next.listeners) node.addEventListener(type, handler, capture)
        if (attached.ref !== next.ref) {
          setRef(attached.ref, null)
          setRef(next.ref, node)
        }
        attached = next
      }
      yield* Effect.addFinalizer(() => Effect.sync(() => apply(noBindings)))
      if ((initial.bindings as Bindings).focus && node instanceof HTMLElement) node.focus()
      yield* Stream.runForEach(changes, ({ bindings }) => Effect.sync(() => apply(bindings as Bindings)))
      return Component.noop
    })
)

const lowercased = new Set([
  "tabIndex",
  "readOnly",
  "autoFocus",
  "autoComplete",
  "autoCapitalize",
  "maxLength",
  "minLength",
  "colSpan",
  "rowSpan",
  "spellCheck",
  "contentEditable",
  "crossOrigin",
  "srcSet",
  "noValidate",
  "formAction",
  "formNoValidate",
  "inputMode",
  "enterKeyHint",
  "popoverTarget",
  "popoverTargetAction",
  "dateTime",
  "useMap",
  "cellPadding",
  "cellSpacing",
  "allowFullScreen",
  "playsInline",
  "srcDoc",
  "hrefLang",
  "referrerPolicy"
])

const renamed: Readonly<Record<string, string>> = {
  className: "class",
  htmlFor: "for",
  acceptCharset: "accept-charset",
  httpEquiv: "http-equiv",
  defaultValue: "value",
  defaultChecked: "checked"
}

const svgCased = new Set([
  "viewBox",
  "preserveAspectRatio",
  "gradientUnits",
  "gradientTransform",
  "patternUnits",
  "patternTransform",
  "markerWidth",
  "markerHeight",
  "refX",
  "refY",
  "textLength",
  "lengthAdjust",
  "stdDeviation",
  "pathLength",
  "clipPathUnits",
  "maskUnits",
  "spreadMethod",
  "startOffset",
  "baseFrequency",
  "numOctaves"
])

const attributeName = (name: string): string => {
  const known = renamed[name]
  if (known !== undefined) return known
  if (lowercased.has(name)) return name.toLowerCase()
  if (svgCased.has(name) || !/[A-Z]/.test(name) || name.startsWith("data-") || name.startsWith("aria-")) return name
  return name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
}

const unitless = new Set([
  "opacity",
  "zIndex",
  "fontWeight",
  "lineHeight",
  "flex",
  "flexGrow",
  "flexShrink",
  "order",
  "zoom",
  "scale",
  "aspectRatio",
  "columnCount",
  "gridRow",
  "gridColumn",
  "fillOpacity",
  "strokeOpacity",
  "animationIterationCount"
])

const styleText = (style: Readonly<Record<string, unknown>>): string | undefined => {
  const declarations: Array<string> = []
  for (const [name, value] of Object.entries(style)) {
    if (value === null || value === undefined || value === false || value === "") continue
    const property = name.startsWith("--") ? name : name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
    const text = typeof value === "number" && value !== 0 && !name.startsWith("--") && !unitless.has(name)
      ? `${value}px`
      : String(value)
    declarations.push(`${property}:${text}`)
  }
  return declarations.length === 0 ? undefined : declarations.join(";")
}

const changeEvent = (tag: string, props: Readonly<Record<string, any>>): string =>
  tag === "textarea" || (tag === "input" && !["checkbox", "radio", "file"].includes(String(props.type ?? "text")))
    ? "input"
    : "change"

const eventNames: Readonly<Record<string, string>> = {
  doubleclick: "dblclick",
  focus: "focusin",
  blur: "focusout"
}

const listenerOf = (
  tag: string,
  props: Readonly<Record<string, any>>,
  prop: string,
  handler: (event: Event) => void
): Listener => {
  let name = prop.slice(2)
  let capture = false
  if (name.endsWith("Capture") && name !== "GotPointerCapture" && name !== "LostPointerCapture") {
    capture = true
    name = name.slice(0, -"Capture".length)
  }
  const lower = name.toLowerCase()
  const type = lower === "change" ? changeEvent(tag, props) : eventNames[lower] ?? lower
  return [
    type,
    capture,
    (event) => {
      if (!("nativeEvent" in event)) {
        Object.defineProperty(event, "nativeEvent", { value: event, configurable: true })
        Object.defineProperty(event, "persist", { value: () => {}, configurable: true })
      }
      handler(event)
    }
  ]
}

const tagNames: Readonly<Record<string, string>> = { text: "svgText" }

const intrinsic = (h: any, tag: string, props: Readonly<Record<string, any>>, children: unknown): unknown => {
  const typed = h[tagNames[tag] ?? tag]
  let builder: any = typed !== undefined && typeof typed.attr === "function" ? typed : h.el(tag)
  const listeners: Array<Listener> = []
  let ref: unknown
  let focus = false
  for (const [name, value] of Object.entries(props)) {
    if (name === "children" || name === "key") continue
    if (name === "ref") {
      ref = value
    } else if (/^on[A-Z]/.test(name)) {
      if (typeof value === "function") listeners.push(listenerOf(tag, props, name, value))
    } else if (name === "style") {
      builder = builder.attr("style", typeof value === "string" ? value : styleText(value ?? {}))
    } else if (name === "dangerouslySetInnerHTML") {
      builder = builder.prop("innerHTML", value?.__html ?? "")
    } else if (name === "value" && typeof builder.value === "function" && value !== undefined && value !== null) {
      builder = builder.value(String(value))
    } else if (name === "checked" && typeof builder.checked === "function") {
      builder = builder.checked(Boolean(value))
    } else if (name === "autoFocus") {
      focus = Boolean(value)
    } else if (value === true) {
      builder = builder.attr(attributeName(name), name.startsWith("aria-") || name.startsWith("data-") ? "true" : "")
    } else if (value === false && (name.startsWith("aria-") || name.startsWith("data-"))) {
      builder = builder.attr(name, "false")
    } else if (value !== false && value !== null && value !== undefined) {
      builder = builder.attr(attributeName(name), String(value))
    }
  }
  if (ref !== undefined || focus || listeners.length > 0) {
    builder = builder.onMount(Bind({ bindings: { ref, focus, listeners } satisfies Bindings }))
  }
  return children === undefined || typeof builder.children !== "function"
    ? builder
    : builder.children(Array.isArray(children) ? flatten(children) : children)
}

const isComponent = (type: unknown): type is { readonly definition: { readonly name: string } } =>
  typeof type === "function" && "definition" in type

const describe = (type: unknown): string =>
  isComponent(type) ? type.definition.name : typeof type === "function" ? type.name || "anonymous" : String(type)

const convert = (h: any, node: JsxNode, path: string): unknown => {
  if (node === null || node === undefined || typeof node === "boolean") return false
  if (typeof node === "string") return node
  if (typeof node === "number" || typeof node === "bigint") return String(node)
  if (Array.isArray(node)) {
    return node.map((child: JsxNode, index: number) =>
      convert(h, child, `${path}.${isJsxElement(child) && child.key !== undefined ? `$${child.key}` : index}`)
    )
  }
  if (!isJsxElement(node)) {
    throw new Error(`effect-ui-harness: cannot render ${Object.prototype.toString.call(node)} as a JSX child`)
  }
  const { key, props, type } = node
  const render = (child: JsxNode) => convert(h, child, `${path}/`)
  if (type === Fragment) return render(props.children)
  if (typeof type === "string") {
    const built: any = intrinsic(h, type, props, props.children === undefined ? undefined : render(props.children))
    return key === undefined ? built : built.key(key)
  }
  const adapter = (type as { readonly [AdapterTypeId]?: (h: any, props: any, context: AdapterContext) => unknown })[
    AdapterTypeId
  ]
  if (adapter !== undefined) return adapter(h, props, { key: key ?? path, render })
  if (isComponent(type)) {
    if (typeof (type as { readonly parts?: unknown }).parts === "function") {
      throw new Error(
        `effect-ui-harness: <${describe(type)}> is a headless component, which needs a view closure: wrap it with adapt()`
      )
    }
    const { children, ...rest } = props
    if (children !== undefined) {
      throw new Error(
        `effect-ui-harness: <${describe(type)}> was given children; say where they go by wrapping it with adapt()`
      )
    }
    return (type as unknown as (h: any, options: any) => unknown)(h, { key: key ?? path, props: rest })
  }
  if (typeof type === "function") return convert(h, (type as (props: any) => JsxNode)(props), `${path}:`)
  throw new Error(`effect-ui-harness: cannot render a JSX element of type ${describe(type)}`)
}

const flatten = (content: unknown, out: Array<unknown> = []): Array<unknown> => {
  if (Array.isArray(content)) for (const each of content) flatten(each, out)
  else if (content !== false && content !== null && content !== undefined) out.push(content)
  return out
}

export const JsxRoot = Html.component({
  name: "Jsx",
  props: Schema.Struct({ tree: Schema.Any, version: Schema.Number }),
  model: Schema.Null,
  message: Schema.Never
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h): any => {
    const items = flatten(convert(h, h.props.tree as JsxNode, "0"))
    if (items.length === 1) return typeof items[0] === "string" ? View.text(items[0]) : items[0]
    if (items.length === 0) return View.text("")
    return h.div.attr("style", "display:contents").attr("data-jsx-fragment", "").children(items as never)
  }
})
