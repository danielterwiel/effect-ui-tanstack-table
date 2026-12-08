import type { BenchCases, RunSample } from "../../scripts/bench/types.ts"

interface BenchRuntime {
  readonly cases: () => ReadonlyArray<string>
  readonly run: (name: string) => Promise<RunSample | { readonly error: string }>
}

declare global {
  interface Window {
    __bench?: BenchRuntime
  }
}

const side = new URLSearchParams(window.location.search).get("side")
const root = document.getElementById("root")

if (root === null || (side !== "original" && side !== "port")) {
  throw new Error("bench.html needs ?side=original or ?side=port")
}

const loaded: { readonly cases: BenchCases } =
  side === "original" ? await import("bench-sides/original") : await import("bench-sides/port")

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

window.__bench = {
  cases: () => Object.keys(loaded.cases),
  run: async (name) => {
    const run = loaded.cases[name]
    if (run === undefined) {
      return { error: `the ${side} side has no case named "${name}"` }
    }
    const durations: Array<number> = []
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        durations.push(entry.duration)
      }
    })
    observer.observe({ type: "longtask" })
    await pause(50)
    durations.length = 0
    const start = performance.now()
    await run(root)
    void document.body.offsetHeight
    const ms = performance.now() - start
    await pause(120)
    for (const entry of observer.takeRecords()) {
      durations.push(entry.duration)
    }
    observer.disconnect()
    const long = durations.filter((duration) => duration > 50)
    return { ms, longTasks: long.length, longTaskMs: long.reduce((longest, duration) => Math.max(longest, duration), 0) }
  }
}

export {}
