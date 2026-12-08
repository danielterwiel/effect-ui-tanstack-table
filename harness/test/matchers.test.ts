import "@testing-library/jest-dom/vitest"
import { describe, expect, it } from "vitest"
import { render, screen, userEvent, waitForElementToBeRemoved } from "../src/index.ts"
import { Counter, Loader } from "./fixtures.ts"

describe("@testing-library/jest-dom matchers", () => {
  it("work on what the harness renders", async () => {
    render(Counter, { props: { step: 1, label: "add" } })
    expect(screen.getByRole("button", { name: "add" })).toBeInTheDocument()
    expect(screen.getByLabelText("count")).toHaveTextContent("0")
    await userEvent.click(screen.getByText("add"))
    expect(screen.getByLabelText("count")).toHaveTextContent("1")
    expect(screen.getByText("add")).toHaveFocus()
  })
})

describe("waitForElementToBeRemoved", () => {
  it("resolves once the element has left the document", async () => {
    render(Loader)
    await userEvent.click(screen.getByText("fetch"))
    expect(screen.queryByText("Ada")).toBeInTheDocument()
    const view = render(Counter, { props: { step: 1, label: "gone soon" } })
    setTimeout(() => view.unmount(), 10)
    await waitForElementToBeRemoved(() => screen.getByText("gone soon"))
    expect(screen.queryByText("gone soon")).not.toBeInTheDocument()
  })
})
