import type { BenchCases } from "../types.ts"

export const fill = (root: HTMLElement, busyMs: number): void => {
  const until = performance.now() + busyMs
  while (performance.now() < until) {
    root.setAttribute("data-busy", "")
  }
  for (let index = 0; index < 100; index += 1) {
    const row = document.createElement("p")
    row.textContent = `row ${index}`
    root.append(row)
  }
}

export const cases: BenchCases = {
  "first mount": (root) => fill(root, 0),
  "quick on both sides": (root) => fill(root, 0)
}
