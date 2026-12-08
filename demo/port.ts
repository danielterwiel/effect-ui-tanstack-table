import { Effect, Scope } from "effect"
import { BrowserHost } from "effect/ui/html"
import { Counter } from "../src/index.ts"

export const mount = async (root: HTMLElement): Promise<void> => {
  const scope = Effect.runSync(Scope.make())
  await Effect.runPromise(BrowserHost.mountEffect(Counter, { start: 0 }, root).pipe(Scope.provide(scope)))
}
