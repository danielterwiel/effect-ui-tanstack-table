import { afterEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "../src/index.ts"
import { api, Broken, Counter, CounterMessage, Loader, Resource, resources } from "./fixtures.ts"

afterEach(() => {
  vi.restoreAllMocks()
})

describe("render and query", () => {
  it("renders into a new div under document.body and queries through screen and the result", () => {
    const view = render(Counter, { props: { step: 1, label: "add" } })
    expect(view.baseElement).toBe(document.body)
    expect(view.container.parentElement).toBe(document.body)
    expect(view.container.firstElementChild!.tagName).toBe("DIV")
    expect(screen.getByRole("button", { name: "add" })).toBe(view.getByText("add"))
    expect(screen.getByLabelText("count").textContent).toBe("0")
    expect(screen.queryByText("missing")).toBeNull()
    expect(within(view.container).getAllByRole("button")).toHaveLength(1)
  })

  it("takes a container and a baseElement like @testing-library/react", () => {
    const host = document.body.appendChild(document.createElement("main"))
    const view = render(Counter, { props: { step: 1, label: "add" }, container: host })
    expect(view.container).toBe(host)
    expect(view.baseElement).toBe(host)
    expect(host.querySelector("button")!.textContent).toBe("add")
    host.remove()
  })

  it("exposes the root, for its Model and for sending a message", () => {
    const view = render(Counter, { props: { step: 5, label: "add" } })
    act(() => view.root.send(CounterMessage.ClickedAdd()))
    expect(view.root.model()).toEqual({ count: 5 })
    expect(screen.getByLabelText("count").textContent).toBe("5")
  })
})

describe("events", () => {
  it("a click updates the state and the DOM before fireEvent returns", () => {
    render(Counter, { props: { step: 2, label: "add" } })
    fireEvent.click(screen.getByText("add"))
    expect(screen.getByLabelText("count").textContent).toBe("2")
    fireEvent.click(screen.getByText("add"))
    expect(screen.getByLabelText("count").textContent).toBe("4")
  })

  it("a native click outside fireEvent is rendered by the next act, waitFor or find query", async () => {
    render(Counter, { props: { step: 1, label: "add" } })
    screen.getByText<HTMLButtonElement>("add").click()
    expect(screen.getByLabelText("count").textContent).toBe("0")
    act(() => {})
    expect(screen.getByLabelText("count").textContent).toBe("1")
    screen.getByText<HTMLButtonElement>("add").click()
    expect(await screen.findByText("2")).toBe(screen.getByLabelText("count"))
  })

  it("work nobody flushed is still rendered within a few milliseconds of real time", async () => {
    render(Counter, { props: { step: 1, label: "add" } })
    screen.getByText<HTMLButtonElement>("add").click()
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(screen.getByLabelText("count").textContent).toBe("1")
  })
})

describe("async commands", () => {
  it("a Command that awaits a Promise resolves and waitFor sees the result", async () => {
    const fetchUser = vi.spyOn(api, "fetchUser").mockImplementation(
      () => new Promise((resolve) => setTimeout(() => resolve("Grace"), 20))
    )
    render(Loader)
    fireEvent.click(screen.getByText("fetch"))
    expect(screen.getByRole("status").textContent).toBe("loading")
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Grace"))
    expect(fetchUser).toHaveBeenCalledTimes(1)
  })

  it("findBy queries wait the same way", async () => {
    render(Loader)
    fireEvent.click(screen.getByText("fetch"))
    expect(await screen.findByText("Ada")).toBe(screen.getByRole("status"))
  })

  it("waitFor rejects with the last error after its timeout", async () => {
    render(Loader)
    await expect(waitFor(() => screen.getByText("never"), { timeout: 60, interval: 10 })).rejects.toThrow(
      /Unable to find an element with the text: never/
    )
  })
})

describe("act", () => {
  it("a synchronous act flushes updates and renders before it returns", () => {
    const view = render(Counter, { props: { step: 1, label: "add" } })
    act(() => {
      view.root.send(CounterMessage.ClickedAdd())
      view.root.send(CounterMessage.ClickedAdd())
    })
    expect(screen.getByLabelText("count").textContent).toBe("2")
  })

  it("an awaited act also settles work that resolves on Promises", async () => {
    render(Loader)
    await act(async () => {
      screen.getByText<HTMLButtonElement>("fetch").click()
    })
    expect(screen.getByRole("status").textContent).toBe("Ada")
  })

  it("awaiting a synchronous act settles Promise work too, as React's act does", async () => {
    render(Loader)
    await act(() => {
      screen.getByText<HTMLButtonElement>("fetch").click()
    })
    expect(screen.getByRole("status").textContent).toBe("Ada")
  })

  it("returns the callback's value", async () => {
    expect(await act(() => 5)).toBe(5)
    expect(await act(async () => "x")).toBe("x")
  })
})

describe("rerender", () => {
  it("gives the root new props and keeps its Model and its DOM nodes", () => {
    const view = render(Counter, { props: { step: 1, label: "add" } })
    const button = screen.getByRole("button")
    fireEvent.click(button)
    view.rerender({ step: 10, label: "add ten" })
    expect(screen.getByRole("button")).toBe(button)
    expect(button.textContent).toBe("add ten")
    fireEvent.click(button)
    expect(screen.getByLabelText("count").textContent).toBe("11")
  })
})

describe("unmount and cleanup", () => {
  it("unmount runs mount finalizers, removes document and window listeners, and empties the container", () => {
    resources.log.length = 0
    const view = render(Resource)
    expect(resources.open).toBe(1)
    fireEvent(window, new Event("resize"))
    fireEvent.keyDown(document.body, { key: "a" })
    expect(view.container.textContent).toBe("1 a")
    view.unmount()
    expect(resources.log).toEqual(["acquire section", "release"])
    expect(view.container.innerHTML).toBe("")
    const model = view.root.model()
    fireEvent(window, new Event("resize"))
    fireEvent.keyDown(document.body, { key: "b" })
    expect(view.root.model()).toEqual(model)
  })

  it("cleanup unmounts every root and removes the containers it created", () => {
    const first = render(Resource)
    const second = render(Counter, { props: { step: 1, label: "add" } })
    expect(resources.open).toBe(1)
    cleanup()
    expect(resources.open).toBe(0)
    expect(first.container.isConnected).toBe(false)
    expect(second.container.isConnected).toBe(false)
    expect(document.body.innerHTML).toBe("")
  })

  it("cleanup runs after each test without being called", () => {
    expect(document.body.innerHTML).toBe("")
    expect(resources.open).toBe(0)
  })

  it("two roots of one component in one test get distinct paths", () => {
    const first = render(Counter, { props: { step: 1, label: "one" } })
    const second = render(Counter, { props: { step: 1, label: "two" } })
    expect(first.root.path).toBe("/Counter")
    expect(second.root.path).toBe("/Counter[2]")
    fireEvent.click(screen.getByText("two"))
    expect(within(second.container).getByLabelText("count").textContent).toBe("1")
    expect(within(first.container).getByLabelText("count").textContent).toBe("0")
  })
})

describe("failures", () => {
  it("a view that throws makes render throw the same error", () => {
    expect(() => render(Broken, { props: { when: "view" } })).toThrow("view exploded")
  })

  it("an update that throws makes the event that caused it throw", () => {
    render(Broken, { props: { when: "update" } })
    expect(() => fireEvent.click(screen.getByRole("button"))).toThrow("update exploded")
  })
})
