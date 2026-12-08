import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { describe, expect, it, vi } from "vitest"
import { adapt, fireEvent, type JsxNode, render, screen, userEvent } from "../src/index.ts"
import { Counter } from "./fixtures.ts"

describe("intrinsic elements", () => {
  it("renders tags, attributes, className, style objects and text children", () => {
    const { container } = render(
      <div className="box" id="a" style={{ marginTop: 4, opacity: 0.5, "--gap": 2 }} data-state="open" hidden={false}>
        <span aria-hidden>one</span>
        {"two"}
        {3}
        {null}
        {false}
        <label htmlFor="field" tabIndex={-1}>
          label
        </label>
        <input id="field" defaultValue="x" readOnly disabled={false} />
      </div>
    )
    expect(container.innerHTML).toBe(
      `<div class="box" id="a" style="margin-top:4px;opacity:0.5;--gap:2" data-state="open">` +
        `<span aria-hidden="true">one</span>two3` +
        `<label for="field" tabindex="-1">label</label>` +
        `<input id="field" value="x" readonly="">` +
        `</div>`
    )
  })

  it("an event prop is a native listener that gets the real event", () => {
    const onClick = vi.fn((event: MouseEvent) => event.preventDefault())
    render(
      <a href="#x" onClick={onClick}>
        go
      </a>
    )
    const event = new MouseEvent("click", { bubbles: true, cancelable: true })
    fireEvent(screen.getByText("go"), event)
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(onClick.mock.calls[0]![0]).toBe(event)
    expect(event.defaultPrevented).toBe(true)
    expect((event as { nativeEvent?: unknown }).nativeEvent).toBe(event)
  })

  it("onChange on a text input hears typing, and on a checkbox hears the click", async () => {
    const user = userEvent.setup()
    const values: Array<string> = []
    const checks: Array<boolean> = []
    render(
      <form>
        <input aria-label="text" onChange={(event: Event) => values.push((event.target as HTMLInputElement).value)} />
        <input
          aria-label="check"
          type="checkbox"
          onChange={(event: Event) => checks.push((event.target as HTMLInputElement).checked)}
        />
      </form>
    )
    await user.type(screen.getByLabelText("text"), "ab")
    fireEvent.change(screen.getByLabelText("text"), { target: { value: "abc" } })
    await user.click(screen.getByLabelText("check"))
    expect(values).toEqual(["a", "ab", "abc"])
    expect(checks).toEqual([true])
  })

  it("a ref, as an object or a function, gets the node and is cleared on unmount", () => {
    const object: { current: HTMLButtonElement | null } = { current: null }
    const fn = vi.fn()
    const view = render(
      <div>
        <button ref={object}>a</button>
        <button ref={fn}>b</button>
      </div>
    )
    expect(object.current).toBe(screen.getByText("a"))
    expect(fn).toHaveBeenLastCalledWith(screen.getByText("b"))
    view.unmount()
    expect(object.current).toBeNull()
    expect(fn).toHaveBeenLastCalledWith(null)
  })

  it("rerender patches in place, swaps listeners, and keyed children keep their nodes when reordered", () => {
    const first = vi.fn()
    const second = vi.fn()
    const list = (ids: ReadonlyArray<string>, onClick: () => void) => (
      <ul onClick={onClick}>
        {ids.map((id) => <li key={id}>{id}</li>)}
      </ul>
    )
    const view = render(list(["a", "b", "c"], first))
    const a = screen.getByText("a")
    view.rerender(list(["c", "a"], second))
    expect([...view.container.querySelectorAll("li")].map((li) => li.textContent)).toEqual(["c", "a"])
    expect(screen.getByText("a")).toBe(a)
    fireEvent.click(a)
    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)
  })

  it("a fragment at the root is wrapped in one display:contents element, since a view has one root node", () => {
    const { container } = render(
      <>
        <p>one</p>
        <p>two</p>
      </>
    )
    expect(container.innerHTML).toBe(`<div style="display:contents" data-jsx-fragment=""><p>one</p><p>two</p></div>`)
  })

  it("autoFocus focuses the element when it is attached", () => {
    render(<input aria-label="name" autoFocus />)
    expect(document.activeElement).toBe(screen.getByLabelText("name"))
  })
})

describe("components", () => {
  it("an Effect UI component is an element type: its JSX props are its props, and rerender keeps its Model", () => {
    const view = render(<Counter step={2} label="add" />)
    fireEvent.click(screen.getByText("add"))
    expect(screen.getByLabelText("count").textContent).toBe("2")
    view.rerender(<Counter step={3} label="add three" />)
    fireEvent.click(screen.getByText("add three"))
    expect(screen.getByLabelText("count").textContent).toBe("5")
  })

  it("Effect UI components nest inside intrinsic elements, next to test-side buttons", () => {
    const onClick = vi.fn()
    render(
      <main>
        <Counter step={1} label="first" />
        <Counter key="second" step={10} label="second" />
        <button onClick={onClick}>outside</button>
      </main>
    )
    fireEvent.click(screen.getByText("second"))
    fireEvent.click(screen.getByText("outside"))
    expect(screen.getAllByLabelText("count").map((output) => output.textContent)).toEqual(["0", "10"])
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it("a function component without hooks is called with its props and children", () => {
    const Card = (props: { readonly title: string; readonly children?: JsxNode }) => (
      <section aria-label={props.title}>
        <h2>{props.title}</h2>
        {props.children}
      </section>
    )
    render(
      <Card title="Totals">
        <Counter step={1} label="add" />
      </Card>
    )
    expect(screen.getByRole("region", { name: "Totals" }).querySelector("button")!.textContent).toBe("add")
  })

  const PanelMessage = UiSchema.TaggedEnum({ ClickedToggle: {} })
  const PanelEvent = UiSchema.TaggedEnum({ Toggled: { open: Schema.Boolean } })

  const Panel = Html.component({
    name: "Panel",
    props: Schema.Struct({ title: Schema.String }),
    model: Schema.Struct({ open: Schema.Boolean }),
    message: PanelMessage,
    events: PanelEvent,
    slots: ["body"]
  }).make({
    init: () => ({ open: false }),
    update: {
      ClickedToggle: ($) => $.evolve({ open: !$.model.open }).emit(PanelEvent.Toggled({ open: !$.model.open }))
    },
    view: (h, model) =>
      h.section.children(
        h.button.on("click", PanelMessage.ClickedToggle()).children(h.props.title),
        model.open && h.div.attr("role", "region").children(h.slots.body)
      )
  })

  const PanelJsx = adapt<{ readonly title: string; readonly onToggle?: (open: boolean) => void }>(
    (h, props, { key, render }) =>
      Panel(h, {
        key,
        props: { title: props.title },
        slots: { body: render(props.children) },
        onEmit: (event) => {
          props.onToggle?.(event.open)
          return undefined
        }
      })
  )

  it("an adapter maps an upstream JSX shape onto a port's view call: children to a slot, callbacks to onEmit", () => {
    const onToggle = vi.fn()
    render(
      <PanelJsx title="Details" onToggle={onToggle}>
        <p>inside</p>
      </PanelJsx>
    )
    expect(screen.queryByText("inside")).toBeNull()
    fireEvent.click(screen.getByText("Details"))
    expect(screen.getByRole("region").textContent).toBe("inside")
    expect(onToggle).toHaveBeenCalledWith(true)
  })

  it("says what to do when JSX cannot express the call", () => {
    expect(() =>
      render(
        <Counter step={1} label="add">
          <p>child</p>
        </Counter>
      )
    ).toThrow("<Counter> was given children; say where they go by wrapping it with adapt()")
  })
})
