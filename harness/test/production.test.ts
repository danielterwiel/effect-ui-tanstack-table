import { describe, expect, it } from "vitest"
import { mountProduction, nextTask } from "../src/production.ts"
import { Counter, Ticker } from "./fixtures.ts"

describe("mountProduction: the scheduling a page gets, with no test host", () => {
  it("a click changes the Model inside the event and the DOM one microtask later", async () => {
    const mounted = await mountProduction(Counter, { step: 1, label: "add" })
    const output = mounted.container.querySelector("output")!
    mounted.container.querySelector("button")!.click()
    expect(mounted.root.model()).toEqual({ count: 1 })
    expect(output.textContent).toBe("0")
    await Promise.resolve()
    expect(output.textContent).toBe("1")
    await mounted.unmount()
    expect(mounted.container.isConnected).toBe(false)
  })

  it("a Stream Subscription starts in a later task, so its first tick needs real time", async () => {
    const mounted = await mountProduction(Ticker, { everyMs: 5 })
    expect(mounted.root.model()).toEqual({ ticks: 0 })
    await nextTask()
    const deadline = Date.now() + 2000
    while (mounted.root.model()!.ticks < 2 && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 5))
    }
    expect(mounted.root.model()!.ticks).toBeGreaterThanOrEqual(2)
    await Promise.resolve()
    expect(Number(mounted.container.textContent)).toBeGreaterThanOrEqual(2)
    await mounted.unmount()
  })
})
