import { useState } from "react"
import { flushSync } from "react-dom"
import { createRoot } from "react-dom/client"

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

export const mount = (root: HTMLElement): void => {
  flushSync(() => {
    createRoot(root).render(<Counter start={0} />)
  })
}
