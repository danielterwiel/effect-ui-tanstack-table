import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { adapt, type JsxNode } from "../src/index.ts"
import { Counter } from "./fixtures.ts"

const Toaster = adapt<{ readonly position?: string }>((h, props) =>
  h.section.attr("aria-label", "Notifications").attr("data-position", props.position ?? "bottom-right")
)

describe("an upstream test file kept as it is", () => {
  it("imports from @testing-library/react resolve to the harness, and the arrange line stays byte-identical", () => {
    render(<Toaster position="top-left" />)
    expect(screen.getByRole("region", { name: "Notifications" }).getAttribute("data-position")).toBe("top-left")
  })

  it("userEvent from @testing-library/user-event is the real package, default import included", async () => {
    const user = userEvent.setup()
    render(<Counter step={1} label="add" />)
    await user.click(screen.getByText("add"))
    fireEvent.click(screen.getByText("add"))
    expect(screen.getByLabelText("count").textContent).toBe("2")
  })

  it("a wrapper option wraps the tree, as in @testing-library/react", () => {
    const Wrapper = (props: { readonly children?: JsxNode }) => <main data-wrapper="">{props.children}</main>
    const view = render(<Counter step={1} label="add" />, { wrapper: Wrapper })
    expect(view.container.firstElementChild!.tagName).toBe("MAIN")
    view.rerender(<Counter step={4} label="add four" />)
    fireEvent.click(screen.getByText("add four"))
    expect(view.container.querySelector("main output")!.textContent).toBe("4")
  })
})
