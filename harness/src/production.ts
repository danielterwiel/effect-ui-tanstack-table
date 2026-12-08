import { Effect, Exit, Scope } from "effect"
import type { Component, Renderer } from "effect/ui"
import { BrowserHost } from "effect/ui/html"

export interface ProductionMount<C> {
  readonly container: HTMLElement
  readonly root: Renderer.Root<Component.Model<C>, Component.Message<C>, Component.Props<C>>
  readonly unmount: () => Promise<void>
}

export const mountProduction = async <C extends Component.Any>(
  component: C,
  props: Component.Props<C>,
  container: HTMLElement = document.body.appendChild(document.createElement("div"))
): Promise<ProductionMount<C>> => {
  const scope = Effect.runSync(Scope.make())
  const mounting = BrowserHost.mountEffect(component as never, props as never, container) as unknown as Effect.Effect<
    Renderer.Root<Component.Model<C>, Component.Message<C>, Component.Props<C>>,
    never,
    Scope.Scope
  >
  const root = await Effect.runPromise(mounting.pipe(Scope.provide(scope)))
  return {
    container,
    root,
    unmount: async () => {
      await Effect.runPromise(Scope.close(scope, Exit.void))
      container.remove()
    }
  }
}

export const nextTask = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))
