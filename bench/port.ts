import { Effect, Scope } from "effect"
import { BrowserHost } from "effect/ui/html"
import type { BenchCases } from "../scripts/bench/types.ts"
import { Counter } from "../src/index.ts"

const mount = async (root: HTMLElement): Promise<void> => {
  const scope = Effect.runSync(Scope.make())
  await Effect.runPromise(BrowserHost.mountEffect(Counter, { start: 0 }, root).pipe(Scope.provide(scope)))
}

export const cases: BenchCases = {
  "first mount": mount,
  "1,000 increments": async (root) => {
    await mount(root)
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
