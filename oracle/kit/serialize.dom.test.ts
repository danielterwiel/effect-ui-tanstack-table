import { describe, expect, it } from "vitest"
import { serializeValue } from "./serialize.ts"

describe("callback arguments as plain data", () => {
  it("keeps JSON values and sorts object keys", () => {
    expect(serializeValue({ b: [1, "two", null, true], a: { d: 1, c: 2 } })).toEqual({ a: { c: 2, d: 1 }, b: [1, "two", null, true] })
    expect(JSON.stringify(serializeValue({ b: 1, a: 2 }))).toBe('{"a":2,"b":1}')
  })

  it("marks values JSON cannot hold", () => {
    expect(serializeValue(undefined)).toEqual({ $undefined: true })
    expect(serializeValue(Number.NaN)).toEqual({ $number: "NaN" })
    expect(serializeValue(10n)).toEqual({ $bigint: "10" })
    expect(serializeValue(() => 1)).toEqual({ $function: true })
    expect(serializeValue(Symbol("s"))).toEqual({ $symbol: "s" })
    expect(serializeValue(new Date("2026-01-01T00:00:00.000Z"))).toEqual({ $date: "2026-01-01T00:00:00.000Z" })
    expect(serializeValue(new TypeError("bad"))).toEqual({ $error: "TypeError", message: "bad" })
    expect(serializeValue(new Map([["k", 1]]))).toEqual({ $map: [["k", 1]] })
    expect(serializeValue(new Set([1, 2]))).toEqual({ $set: [1, 2] })
  })

  it("describes elements and events instead of walking into them", () => {
    const button = document.createElement("button")
    button.setAttribute("data-testid", "save")
    button.setAttribute("role", "menuitem")
    expect(serializeValue(button)).toEqual({ $element: 'button[data-testid="save"][role="menuitem"]' })
    expect(serializeValue(new MouseEvent("click"))).toEqual({ $event: "click" })
    expect(serializeValue({ type: "click", nativeEvent: new MouseEvent("click"), target: button })).toEqual({ $event: "click" })
    expect(serializeValue(document.createTextNode("t"))).toEqual({ $text: "t" })
  })

  it("stops at cycles and at a depth limit", () => {
    const cyclic: Record<string, unknown> = { name: "a" }
    cyclic["self"] = cyclic
    expect(serializeValue(cyclic)).toEqual({ name: "a", self: { $cycle: true } })
    const deep = { a: { b: { c: { d: { e: { f: { g: 1 } } } } } } }
    expect(JSON.stringify(serializeValue(deep))).toContain('{"$depth":true}')
  })

  it("serializes the same shared object twice when it is not a cycle", () => {
    const shared = { x: 1 }
    expect(serializeValue([shared, shared])).toEqual([{ x: 1 }, { x: 1 }])
  })
})
