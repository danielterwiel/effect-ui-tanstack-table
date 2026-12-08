import { Schema } from "effect"
import { Html } from "effect/ui/html"
import { afterEach, describe, expect, it, vi } from "vitest"
import { act, fireEvent, render, screen, userEvent, waitFor } from "../src/index.ts"

afterEach(() => {
  vi.useRealTimers()
})

const Hover = Html.component({
  name: "Hover",
  model: Schema.Struct({ over: Schema.Boolean, moves: Schema.Number }),
  message: Schema.Literals(["entered", "left", "moved"])
}).make({
  init: () => ({ over: false, moves: 0 }),
  update: ($, message) =>
    message === "moved"
      ? $.evolve({ moves: (moves) => moves + 1 })
      : $.evolve({ over: message === "entered" }),
  view: (h, model) =>
    h.div.attr("role", "group")
      .on("pointerenter", "entered")
      .on("pointerleave", "left")
      .on("pointermove", "moved")
      .children(`${model.over ? "over" : "out"} ${model.moves}`)
})

describe("hover, which Effect UI hears as pointer events", () => {
  it("fireEvent.mouseEnter and mouseLeave dispatch the pointer events a real mouse sends first", () => {
    render(Hover)
    const group = screen.getByRole("group")
    fireEvent.mouseEnter(group)
    expect(group.textContent).toBe("over 0")
    fireEvent.mouseLeave(group)
    expect(group.textContent).toBe("out 0")
  })

  it("a pointermove handler runs on the next animation frame, so a move is awaited", async () => {
    render(Hover)
    const group = screen.getByRole("group")
    fireEvent.mouseMove(group)
    fireEvent.mouseMove(group)
    expect(group.textContent).toBe("out 0")
    await waitFor(() => expect(group.textContent).toBe("out 1"))
  })

  it("with fake timers the frame is advanced inside act, which also renders", () => {
    vi.useFakeTimers()
    render(Hover)
    const group = screen.getByRole("group")
    fireEvent.pointerMove(group)
    vi.advanceTimersToNextFrame()
    expect(group.textContent).toBe("out 0")
    act(() => {})
    expect(group.textContent).toBe("out 1")
    fireEvent.pointerMove(group)
    act(() => {
      vi.advanceTimersToNextFrame()
    })
    expect(group.textContent).toBe("out 2")
  })

  it("userEvent.hover and unhover reach the same handlers", async () => {
    const user = userEvent.setup()
    render(Hover)
    const group = screen.getByRole("group")
    await user.hover(group)
    expect(group.textContent).toMatch(/^over/)
    await user.unhover(group)
    expect(group.textContent).toMatch(/^out/)
  })
})
