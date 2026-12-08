import { isJsonObject } from "../kit/types.ts"
import type { Json, Subjects } from "../kit/types.ts"
import { drawBars, sparkPath, stepSizeOf } from "./draw.ts"

export const bugs = [
  "none",
  "third-increment",
  "text",
  "aria",
  "focus",
  "callback-argument",
  "callback-missing",
  "hover",
  "typing",
  "drag",
  "timer",
  "command-result",
  "svg",
  "canvas",
  "throws"
] as const

export type Bug = (typeof bugs)[number]

let labels = 0

const field = (params: Json, name: string): Json | undefined => (isJsonObject(params) ? params[name] : undefined)

const svgNamespace = "http://www.w3.org/2000/svg"

export const subjects: Subjects = {
  counter: ({ root, params, callback }) => {
    const startField = field(params, "start")
    const start = typeof startField === "number" ? startField : 0
    const bugField = field(params, "bug")
    const bug: Bug = bugs.find((candidate) => candidate === bugField) ?? "none"
    const onChange = callback("onChange")
    const document = root.ownerDocument
    const make = <K extends keyof HTMLElementTagNameMap>(tag: K, attributes: Record<string, string>, text?: string): HTMLElementTagNameMap[K] => {
      const element = document.createElement(tag)
      for (const [name, value] of Object.entries(attributes)) {
        element.setAttribute(name, value)
      }
      if (text !== undefined) {
        element.textContent = text
      }
      return element
    }

    labels += 1
    const labelId = `twin-label-${labels}`
    let count = start
    let consecutiveIncrements = 0
    let dragFrom = 0
    let dragging = false
    let timer: ReturnType<typeof setTimeout> | undefined

    const group = make("div", { "data-counter": "", role: "group", tabindex: "0", "aria-labelledby": labelId })
    const label = make("span", { id: labelId }, "Count")
    const output = make("output", { "data-testid": "count", "aria-live": "polite" })
    const decrement = make("button", { "data-testid": "decrement", type: "button" }, "-")
    const increment = make("button", { "data-testid": "increment", type: "button" }, "+")
    const reset = make("button", { "data-testid": "reset", type: "button" }, "reset")
    const step = make("input", { "data-testid": "step", "aria-label": "Step" })
    step.value = "1"
    step.setAttribute("value", "1")
    const handle = make("div", { "data-testid": "handle", role: "slider", tabindex: "-1", "aria-valuemin": "0" }, "drag")
    handle.style.width = "40px"
    handle.style.height = "20px"
    handle.style.touchAction = "none"
    const spark = document.createElementNS(svgNamespace, "svg")
    spark.setAttribute("data-testid", "spark")
    spark.setAttribute("viewBox", "0 0 100 20")
    spark.setAttribute("width", "100")
    spark.setAttribute("height", "20")
    const path = document.createElementNS(svgNamespace, "path")
    path.setAttribute("fill", "none")
    path.setAttribute("stroke", "currentColor")
    spark.append(path)
    const bars = make("canvas", { "data-testid": "bars", width: "100", height: "20" })
    group.append(label, output, decrement, increment, reset, step, handle, spark, bars)

    const paint = (): void => {
      group.setAttribute("data-parity", count % 2 === 0 ? "even" : "odd")
      output.textContent = bug === "text" && count === 2 ? "two" : String(count)
      decrement.disabled = count === 0
      handle.setAttribute("aria-valuenow", bug === "aria" ? String(start) : String(count))
      path.setAttribute("d", sparkPath(count, bug === "svg" ? 0.01 : 0.0000004))
      drawBars(bars, count, bug === "canvas")
    }

    const apply = (next: number, reason: string): number => {
      const bounded = Math.max(0, next)
      if (bounded !== count) {
        count = bounded
        paint()
        output.setAttribute("data-flash", "on")
        clearTimeout(timer)
        timer = setTimeout(() => output.removeAttribute("data-flash"), bug === "timer" ? 400 : 300)
        if (!(bug === "callback-missing" && reason === "reset")) {
          onChange(bounded, { reason: bug === "callback-argument" && reason === "decrement" ? "minus" : reason })
        }
      }
      return bounded
    }

    const stepSize = (): number => (bug === "typing" ? 1 : stepSizeOf(step.value))

    increment.addEventListener("click", () => {
      consecutiveIncrements += 1
      apply(count + stepSize() * (bug === "third-increment" && consecutiveIncrements === 3 ? 2 : 1), "increment")
    })
    decrement.addEventListener("click", () => {
      consecutiveIncrements = 0
      apply(count - stepSize(), "decrement")
    })
    reset.addEventListener("click", () => {
      consecutiveIncrements = 0
      apply(start, "reset")
      if (bug === "focus") {
        reset.blur()
      }
      if (bug === "throws") {
        throw new Error("the twin throws on reset")
      }
    })
    group.addEventListener("keydown", (event) => {
      if (event.key === "ArrowUp") {
        consecutiveIncrements = 0
        apply(count + stepSize(), "key")
      } else if (event.key === "ArrowDown") {
        consecutiveIncrements = 0
        apply(count - stepSize(), "key")
      }
    })
    step.addEventListener("input", () => {
      step.setAttribute("value", step.value)
    })
    output.addEventListener("mouseenter", () => {
      if (bug !== "hover") {
        output.setAttribute("data-hovered", "true")
      }
    })
    output.addEventListener("mouseleave", () => output.removeAttribute("data-hovered"))
    handle.addEventListener("pointerdown", (event) => {
      handle.setPointerCapture(event.pointerId)
      dragFrom = event.clientX
      dragging = true
      handle.setAttribute("data-dragging", "true")
    })
    handle.addEventListener("pointerup", (event) => {
      if (dragging) {
        dragging = false
        handle.removeAttribute("data-dragging")
        consecutiveIncrements = 0
        apply(count + Math.round((event.clientX - dragFrom) / (bug === "drag" ? 20 : 10)), "drag")
      }
    })

    paint()
    root.append(group)

    return {
      commands: {
        set: (value) => {
          consecutiveIncrements = 0
          const result = apply(Number(value), "set")
          return bug === "command-result" ? result + 1 : result
        }
      },
      unmount: () => {
        clearTimeout(timer)
        group.remove()
      }
    }
  }
}
