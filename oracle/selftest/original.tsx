import { useEffect, useId, useImperativeHandle, useRef, useState } from "react"
import type { Ref } from "react"
import { flushSync } from "react-dom"
import { createRoot } from "react-dom/client"
import { isJsonObject } from "../kit/types.ts"
import type { Subjects } from "../kit/types.ts"
import { drawBars, sparkPath, stepSizeOf } from "./draw.ts"

interface CounterHandle {
  readonly set: (value: number) => number
}

interface CounterProps {
  readonly start: number
  readonly onChange: (count: number, detail: { readonly reason: string }) => void
  readonly ref: Ref<CounterHandle>
}

const Counter = ({ start, onChange, ref }: CounterProps) => {
  const [count, setCount] = useState(start)
  const [step, setStep] = useState("1")
  const [hovered, setHovered] = useState(false)
  const [flash, setFlash] = useState(false)
  const [dragging, setDragging] = useState(false)
  const labelId = useId()
  const current = useRef(start)
  const dragFrom = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const canvas = useRef<HTMLCanvasElement>(null)

  const apply = (next: number, reason: string): number => {
    const bounded = Math.max(0, next)
    if (bounded !== current.current) {
      current.current = bounded
      setCount(bounded)
      setFlash(true)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setFlash(false), 300)
      onChange(bounded, { reason })
    }
    return bounded
  }

  useImperativeHandle(ref, () => ({ set: (value) => apply(value, "set") }))

  useEffect(() => {
    if (canvas.current !== null) {
      drawBars(canvas.current, count, false)
    }
  }, [count])

  useEffect(() => () => clearTimeout(timer.current), [])

  return (
    <div
      data-counter=""
      data-parity={count % 2 === 0 ? "even" : "odd"}
      role="group"
      tabIndex={0}
      aria-labelledby={labelId}
      onKeyDown={(event) => {
        if (event.key === "ArrowUp") {
          apply(current.current + stepSizeOf(step), "key")
        } else if (event.key === "ArrowDown") {
          apply(current.current - stepSizeOf(step), "key")
        }
      }}
    >
      <span id={labelId}>Count</span>
      <output
        data-testid="count"
        aria-live="polite"
        data-hovered={hovered ? "true" : undefined}
        data-flash={flash ? "on" : undefined}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        {count}
      </output>
      <button data-testid="decrement" type="button" disabled={count === 0} onClick={() => apply(current.current - stepSizeOf(step), "decrement")}>
        -
      </button>
      <button data-testid="increment" type="button" onClick={() => apply(current.current + stepSizeOf(step), "increment")}>
        +
      </button>
      <button data-testid="reset" type="button" onClick={() => apply(start, "reset")}>
        reset
      </button>
      <input data-testid="step" aria-label="Step" value={step} onChange={(event) => setStep(event.target.value)} />
      <div
        data-testid="handle"
        role="slider"
        tabIndex={-1}
        aria-valuemin={0}
        aria-valuenow={count}
        data-dragging={dragging ? "true" : undefined}
        style={{ width: 40, height: 20, touchAction: "none" }}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          dragFrom.current = event.clientX
          setDragging(true)
        }}
        onPointerUp={(event) => {
          if (dragging) {
            setDragging(false)
            apply(current.current + Math.round((event.clientX - dragFrom.current) / 10), "drag")
          }
        }}
      >
        drag
      </div>
      <svg data-testid="spark" viewBox="0 0 100 20" width="100" height="20">
        <path d={sparkPath(count, 0)} fill="none" stroke="currentColor" />
      </svg>
      <canvas ref={canvas} data-testid="bars" width={100} height={20} />
    </div>
  )
}

export const subjects: Subjects = {
  counter: ({ root, params, callback }) => {
    const startField = isJsonObject(params) ? params["start"] : undefined
    const start = typeof startField === "number" ? startField : 0
    const handle: { current: CounterHandle | null } = { current: null }
    const reactRoot = createRoot(root)
    flushSync(() => {
      reactRoot.render(<Counter start={start} onChange={callback("onChange")} ref={handle} />)
    })
    return {
      commands: { set: (value) => handle.current?.set(Number(value)) },
      unmount: () => reactRoot.unmount()
    }
  }
}
