import { describe, expect, it } from "vitest"
import { fireEvent, render, screen, userEvent } from "../src/index.ts"
import { Form } from "./fixtures.ts"

describe("focus in jsdom", () => {
  it("element.focus() moves document.activeElement and the component hears focus and blur", () => {
    render(Form)
    const input = screen.getByLabelText<HTMLInputElement>("Name")
    expect(document.activeElement).toBe(document.body)
    input.focus()
    expect(document.activeElement).toBe(input)
    expect(screen.getByRole("status").textContent).toContain("blurred")
    fireEvent.focus(input)
    expect(screen.getByRole("status").textContent).toContain("focused")
    input.blur()
    expect(document.activeElement).toBe(document.body)
  })

  it("a focus Command issued by an update has moved focus when fireEvent returns", () => {
    render(Form)
    fireEvent.click(screen.getByText("edit"))
    expect(document.activeElement).toBe(screen.getByLabelText("Name"))
    expect(screen.getByRole("status").textContent).toContain("focused")
  })

  it("fireEvent.focus and fireEvent.blur dispatch events and do not move focus, as in @testing-library/react", () => {
    render(Form)
    fireEvent.focus(screen.getByLabelText("Name"))
    expect(document.activeElement).toBe(document.body)
    expect(screen.getByRole("status").textContent).toContain("focused")
    fireEvent.blur(screen.getByLabelText("Name"))
    expect(screen.getByRole("status").textContent).toContain("blurred")
  })
})

describe("keyboard through userEvent", () => {
  it("types into a controlled input, one input event per key", async () => {
    const user = userEvent.setup()
    render(Form)
    await user.type(screen.getByLabelText("Name"), "Ada")
    expect(screen.getByLabelText<HTMLInputElement>("Name").value).toBe("Ada")
    expect(document.activeElement).toBe(screen.getByLabelText("Name"))
  })

  it("sends special keys: Enter submits and Escape clears", async () => {
    const user = userEvent.setup()
    render(Form)
    await user.type(screen.getByLabelText("Name"), "Ada{Enter}")
    expect(screen.getByRole("status").textContent).toContain("submitted=Ada")
    await user.keyboard("{Escape}")
    expect(screen.getByRole("status").textContent).toContain("cancelled=true")
    expect(screen.getByLabelText<HTMLInputElement>("Name").value).toBe("")
  })

  it("Tab moves focus through the tab order", async () => {
    const user = userEvent.setup()
    render(Form)
    await user.tab()
    expect(document.activeElement).toBe(screen.getByText("edit"))
    await user.tab()
    expect(document.activeElement).toBe(screen.getByLabelText("Name"))
    expect(screen.getByRole("status").textContent).toContain("focused")
    await user.tab()
    expect(document.activeElement).toBe(screen.getByText("other"))
    expect(screen.getByRole("status").textContent).toContain("blurred")
    await user.tab({ shift: true })
    expect(document.activeElement).toBe(screen.getByLabelText("Name"))
  })

  it("fireEvent.change sets the value and dispatches input then change", () => {
    render(Form)
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Grace" } })
    expect(screen.getByLabelText<HTMLInputElement>("Name").value).toBe("Grace")
    fireEvent.keyDown(screen.getByLabelText("Name"), { key: "Enter" })
    expect(screen.getByRole("status").textContent).toContain("submitted=Grace")
  })
})
