import { useState } from "react"
import { flushSync } from "react-dom"
import { createRoot } from "react-dom/client"
import type { Subjects } from "./kit/types.ts"

const Counter = ({ start }: { readonly start: number }) => {
  const [count, setCount] = useState(start)
  return (
    <div data-counter="">
      <output data-testid="count" aria-live="polite">
        {count}
      </output>
      <button data-testid="decrement" type="button" onClick={() => setCount((value) => value - 1)}>
        -
      </button>
      <button data-testid="increment" type="button" onClick={() => setCount((value) => value + 1)}>
        +
      </button>
      <button data-testid="reset" type="button" onClick={() => setCount(start)}>
        reset
      </button>
    </div>
  )
}

export const subjects: Subjects = {
  counter: ({ root, params }) => {
    const start = typeof params === "number" ? params : 0
    const reactRoot = createRoot(root)
    flushSync(() => {
      reactRoot.render(<Counter start={start} />)
    })
    return { unmount: () => reactRoot.unmount() }
  }
}
