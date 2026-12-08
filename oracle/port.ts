import { Effect, Exit, Scope } from "effect"
import { BrowserHost } from "effect/ui/html"
import { Counter } from "../src/index.ts"
import type { Subjects } from "./kit/types.ts"

export const subjects: Subjects = {
  counter: async ({ root, params }) => {
    const scope = Effect.runSync(Scope.make())
    await Effect.runPromise(
      BrowserHost.mountEffect(Counter, { start: typeof params === "number" ? params : 0 }, root).pipe(Scope.provide(scope))
    )
    return { unmount: () => Effect.runPromise(Scope.close(scope, Exit.void)) }
  }
}
