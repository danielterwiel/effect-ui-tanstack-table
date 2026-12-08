import { Clock, Effect, Schema } from "effect"
import { Command } from "effect/ui"
import { Html } from "effect/ui/html"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, fireEvent, render, screen, userEvent, waitFor } from "../src/index.ts"
import { Loader, Ticker } from "./fixtures.ts"

const ReadClock = Command.make("ReadClock", {}, () => Clock.currentTimeMillis)

const Stamp = Html.component({
  name: "Stamp",
  model: Schema.Number,
  message: Schema.Union([Schema.Literal("clicked"), Schema.Number])
}).make({
  init: () => 0,
  update: ($, message) => (message === "clicked" ? $.run(ReadClock.make()) : message),
  view: (h, at) => h.button.on("click", "clicked").children(String(at))
})

describe("vi.useFakeTimers with Effect timers", () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("Effect.sleep in a Command is moved by vi.advanceTimersByTime, and the DOM is rendered when it returns", () => {
    render(Loader)
    fireEvent.click(screen.getByText("slow"))
    expect(screen.getByRole("status").textContent).toBe("loading")
    vi.advanceTimersByTime(1999)
    expect(screen.getByRole("status").textContent).toBe("loading")
    vi.advanceTimersByTime(1)
    expect(screen.getByRole("status").textContent).toBe("after 2000ms")
  })

  it("the same inside act, as upstream React tests write it", () => {
    render(Loader)
    fireEvent.click(screen.getByText("slow"))
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(screen.getByRole("status").textContent).toBe("after 2000ms")
  })

  it("a Stream.tick Subscription ticks once per interval, every tick rendered", () => {
    render(Ticker, { props: { everyMs: 1000 } })
    expect(screen.getByRole("timer").textContent).toBe("0")
    vi.advanceTimersByTime(3500)
    expect(screen.getByRole("timer").textContent).toBe("3")
    vi.advanceTimersByTime(500)
    expect(screen.getByRole("timer").textContent).toBe("4")
  })

  it("vi.runOnlyPendingTimers and vi.advanceTimersToNextTimer move them too", () => {
    render(Ticker, { props: { everyMs: 250 } })
    vi.advanceTimersToNextTimer()
    expect(screen.getByRole("timer").textContent).toBe("1")
    vi.runOnlyPendingTimers()
    expect(screen.getByRole("timer").textContent).toBe("2")
  })

  it("unmounting clears the timers a component's Commands and Subscriptions hold", () => {
    const ticker = render(Ticker, { props: { everyMs: 1000 } })
    render(Loader)
    fireEvent.click(screen.getByText("slow"))
    expect(vi.getTimerCount()).toBe(2)
    ticker.unmount()
    expect(vi.getTimerCount()).toBe(1)
  })

  it("Effect's Clock reads the faked Date, so time read in a Command follows vi.setSystemTime and advances", () => {
    vi.setSystemTime(1_000)
    render(Stamp)
    fireEvent.click(screen.getByRole("button"))
    expect(screen.getByRole("button").textContent).toBe("1000")
    vi.advanceTimersByTime(250)
    fireEvent.click(screen.getByRole("button"))
    expect(screen.getByRole("button").textContent).toBe("1250")
  })

  it("an awaited act does not hang on fake timers", async () => {
    render(Loader)
    await act(async () => {
      fireEvent.click(screen.getByText("fetch"))
    })
    expect(screen.getByRole("status").textContent).toBe("Ada")
  })

  it("waitFor advances the fake clock by its interval while it polls", async () => {
    render(Loader)
    fireEvent.click(screen.getByText("slow"))
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("after 2000ms"), { timeout: 3000 })
  })

  it("userEvent needs advanceTimers, as with React", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(Loader)
    await user.click(screen.getByText("slow"))
    expect(screen.getByRole("status").textContent).toBe("loading")
    vi.advanceTimersByTime(2000)
    expect(screen.getByRole("status").textContent).toBe("after 2000ms")
  })
})

describe("real timers", () => {
  it("Effect.sleep runs on the real clock and waitFor polls until it is done", async () => {
    render(Ticker, { props: { everyMs: 20 } })
    await waitFor(() => expect(Number(screen.getByRole("timer").textContent)).toBeGreaterThanOrEqual(2))
  })
})
