import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, userEvent } from "../src/index.ts"

describe("more of the intrinsic element mapping", () => {
  it("renders SVG in the SVG namespace with its cased attributes", () => {
    const { container } = render(
      <svg viewBox="0 0 10 10" aria-label="chart">
        <path d="M0 0L10 10" strokeWidth={2} />
        <text x={1} y={2}>
          label
        </text>
      </svg>
    )
    const svg = container.querySelector("svg")!
    expect(svg.namespaceURI).toBe("http://www.w3.org/2000/svg")
    expect(svg.getAttribute("viewBox")).toBe("0 0 10 10")
    expect(svg.querySelector("path")!.getAttribute("stroke-width")).toBe("2")
    expect(svg.querySelector("text")!.textContent).toBe("label")
  })

  it("dangerouslySetInnerHTML sets innerHTML", () => {
    const { container } = render(<div dangerouslySetInnerHTML={{ __html: "<b>bold</b>" }} />)
    expect(container.querySelector("b")!.textContent).toBe("bold")
  })

  it("value is controlled: rerender with a new value writes it, and typing reaches onChange", async () => {
    const onChange = vi.fn()
    const view = render(<input aria-label="name" value="a" onChange={onChange} />)
    const input = screen.getByLabelText<HTMLInputElement>("name")
    expect(input.value).toBe("a")
    view.rerender(<input aria-label="name" value="b" onChange={onChange} />)
    expect(input.value).toBe("b")
    await userEvent.type(input, "c")
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it("capture handlers run before bubble handlers, and focus, blur and double click use the names React uses", async () => {
    const calls: Array<string> = []
    render(
      <div onClickCapture={() => calls.push("capture")} onClick={() => calls.push("bubble")}>
        <button
          onClick={() => calls.push("target")}
          onDoubleClick={() => calls.push("double")}
          onFocus={() => calls.push("focus")}
          onBlur={() => calls.push("blur")}
        >
          go
        </button>
      </div>
    )
    fireEvent.click(screen.getByText("go"))
    expect(calls).toEqual(["capture", "target", "bubble"])
    calls.length = 0
    fireEvent.doubleClick(screen.getByText("go"))
    fireEvent.focus(screen.getByText("go"))
    fireEvent.blur(screen.getByText("go"))
    expect(calls).toEqual(["double", "focus", "blur"])
  })
})

const DialogMessage = UiSchema.TaggedEnum({ ClickedClose: {} })
const DialogEvent = UiSchema.TaggedEnum({ OpenChanged: { open: Schema.Boolean } })

const Dialog = Html.component({
  name: "Dialog",
  props: Schema.Struct({ open: Schema.Boolean }),
  model: Schema.Null,
  message: DialogMessage,
  events: DialogEvent
}).make({
  init: () => null,
  update: { ClickedClose: ($) => $.emit(DialogEvent.OpenChanged({ open: false })) },
  view: (h) =>
    h.props.open
      ? h.div.attr("role", "dialog").children(h.button.on("click", DialogMessage.ClickedClose()).children("close"))
      : h.div.attr("hidden", "")
})

const Harness = Html.component({
  name: "Harness",
  model: Schema.Boolean,
  message: Schema.Boolean
}).make({
  init: () => false,
  update: (_, open) => open,
  view: (h, open) =>
    h.div.children(
      h.button.on("click", true).children("open"),
      Dialog(h, { props: { open }, onEmit: (event) => event.open })
    )
})

describe("the arrange-step rewrite for a test-local component with state", () => {
  it("the state moves into a small Effect UI component, and the act and assert steps stay as upstream wrote them", async () => {
    const user = userEvent.setup()
    render(Harness)
    expect(screen.queryByRole("dialog")).toBeNull()
    await user.click(screen.getByText("open"))
    expect(screen.getByRole("dialog")).toBeTruthy()
    await user.click(screen.getByText("close"))
    expect(screen.queryByRole("dialog")).toBeNull()
  })
})
