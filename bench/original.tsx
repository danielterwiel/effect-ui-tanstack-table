import { useState } from "react"
import { flushSync } from "react-dom"
import { createRoot } from "react-dom/client"
import type { BenchCases } from "../scripts/bench/types.ts"

const Counter = ({ start }: { readonly start: number }) => {
  const [count, setCount] = useState(start)
  return (
    <div data-counter="">
      <output data-testid="count" aria-live="polite">
        {count}
      </output>
      <button data-testid="increment" type="button" onClick={() => setCount((value) => value + 1)}>
        +
      </button>
    </div>
  )
}

const mount = (root: HTMLElement): void => {
  flushSync(() => {
    createRoot(root).render(<Counter start={0} />)
  })
}

export const cases: BenchCases = {
  "first mount": mount,
  "1,000 increments": async (root) => {
    mount(root)
    const button = root.querySelector<HTMLElement>("[data-testid=increment]")
    const output = root.querySelector("[data-testid=count]")
    for (let index = 1; index <= 1000; index += 1) {
      button?.click()
      await Promise.resolve()
      if (output?.textContent !== String(index)) {
        throw new Error(`after ${index} clicks the count shows ${output?.textContent}`)
      }
    }
  }
}
