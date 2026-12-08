import type { Json } from "./types.ts"

const maxDepth = 6

const isEventLike = (value: object): value is { readonly type: string } => {
  if (typeof Event !== "undefined" && value instanceof Event) {
    return true
  }
  const native = (value as { readonly nativeEvent?: unknown }).nativeEvent
  return typeof Event !== "undefined" && native instanceof Event && typeof (value as { type?: unknown }).type === "string"
}

const describeElement = (element: Element): string => {
  const testId = element.getAttribute("data-testid")
  const role = element.getAttribute("role")
  return `${element.localName}${testId === null ? "" : `[data-testid=${JSON.stringify(testId)}]`}${
    role === null ? "" : `[role=${JSON.stringify(role)}]`
  }`
}

export const serializeValue = (value: unknown, depth = 0, seen: ReadonlySet<object> = new Set()): Json => {
  if (value === null || typeof value === "boolean" || typeof value === "string") {
    return value
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : { $number: String(value) }
  }
  if (value === undefined) {
    return { $undefined: true }
  }
  if (typeof value === "bigint") {
    return { $bigint: value.toString() }
  }
  if (typeof value === "symbol") {
    return { $symbol: value.description ?? "" }
  }
  if (typeof value === "function") {
    return { $function: true }
  }
  if (seen.has(value)) {
    return { $cycle: true }
  }
  if (depth >= maxDepth) {
    return { $depth: true }
  }
  if (typeof Element !== "undefined" && value instanceof Element) {
    return { $element: describeElement(value) }
  }
  if (typeof Node !== "undefined" && value instanceof Node) {
    return value.nodeType === 3 ? { $text: value.nodeValue ?? "" } : { $node: value.nodeName.toLowerCase() }
  }
  if (typeof Window !== "undefined" && value instanceof Window) {
    return { $window: true }
  }
  if (isEventLike(value)) {
    return { $event: value.type }
  }
  if (value instanceof Date) {
    return { $date: Number.isNaN(value.getTime()) ? "invalid" : value.toISOString() }
  }
  if (value instanceof RegExp) {
    return { $regexp: String(value) }
  }
  if (value instanceof Error) {
    return { $error: value.name, message: value.message }
  }
  const next = new Set(seen).add(value)
  if (Array.isArray(value)) {
    return value.map((item) => serializeValue(item, depth + 1, next))
  }
  if (value instanceof Map) {
    return {
      $map: Array.from(value.entries()).map(([key, item]) => [
        serializeValue(key, depth + 1, next),
        serializeValue(item, depth + 1, next)
      ])
    }
  }
  if (value instanceof Set) {
    return { $set: Array.from(value.values()).map((item) => serializeValue(item, depth + 1, next)) }
  }
  if (ArrayBuffer.isView(value)) {
    return { $bytes: value.byteLength }
  }
  if (value instanceof Promise) {
    return { $promise: true }
  }
  const result: Record<string, Json> = {}
  for (const key of Object.keys(value).sort()) {
    result[key] = serializeValue((value as Record<string, unknown>)[key], depth + 1, next)
  }
  return result
}
