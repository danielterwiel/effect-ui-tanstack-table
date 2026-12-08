import { Cause, Clock, Context, Effect, Exit, Layer, Scope } from "effect"
import type { Component, Renderer } from "effect/ui"
import { View } from "effect/ui"
import { BrowserHost } from "effect/ui/html"
import { TestHost } from "effect/ui/testing"

type TimerName = "setTimeout" | "clearTimeout" | "setInterval" | "clearInterval"

const realTimer = <K extends TimerName>(name: K): (typeof globalThis)[K] => {
  let fn: any = globalThis[name]
  for (;;) {
    const next = fn?.clock?.[`_${name}`]
    if (typeof next !== "function" || next === fn) return fn.bind(globalThis)
    fn = next
  }
}

export const realMacrotask = (): Promise<void> => new Promise((resolve) => realTimer("setTimeout")(resolve, 0))

export const realSleep = (ms: number): Promise<void> => new Promise((resolve) => realTimer("setTimeout")(resolve, ms))

interface Session {
  readonly scope: Scope.Closeable
  readonly context: Context.Context<TestHost.TestHost | Renderer.Renderer>
  readonly host: TestHost.TestHost
  readonly failures: Array<unknown>
  readonly names: Map<string, number>
  readonly watch: ReturnType<typeof setInterval>
}

let current: Session | undefined

const collect = (session: Session): void => {
  for (const failure of session.host.failures()) {
    session.host.expectFailure(failure.path)
    session.failures.push(Cause.squash(failure.cause))
  }
}

const raise = (session: Session): void => {
  collect(session)
  if (session.failures.length === 0) return
  const [first] = session.failures.splice(0)
  throw first
}

const run = (session: Session): void => {
  if (!session.host.drain(session.host.budget)) {
    session.failures.push(
      new Error(`effect-ui-harness: ${session.host.budget} tasks ran and work is still being scheduled`)
    )
  }
}

const open = (): Session => {
  const scope = Effect.runSync(Scope.make())
  const context = Effect.runSync(Layer.buildWithScope(TestHost.layer(), scope))
  const host = Context.get(context, TestHost.TestHost)
  const session: Session = {
    scope,
    context,
    host,
    failures: [],
    names: new Map(),
    watch: realTimer("setInterval")(() => {
      if (host.busy()) run(session)
    }, 4)
  }
  ;(session.watch as { unref?: () => void }).unref?.()
  current = session
  return session
}

export const drain = (): void => {
  const session = current
  if (session === undefined) return
  run(session)
  raise(session)
}

export const settle = async (): Promise<void> => {
  const session = current
  if (session === undefined) {
    await realMacrotask()
    return
  }
  run(session)
  raise(session)
  const exit = await Effect.runPromiseExit(TestHost.settle.pipe(Effect.provideContext(session.context)))
  if (current !== session) return
  raise(session)
  if (Exit.isFailure(exit)) throw Cause.squash(exit.cause)
}

export interface MountOptions {
  readonly key?: string | undefined
  readonly head?: boolean | undefined
  readonly onEmit?: ((event: any) => void) | undefined
}

export interface MountedRoot {
  readonly root: Renderer.Root<any, any, any>
  readonly unmount: () => void
}

export const mountRoot = (
  component: Component.Any,
  props: unknown,
  container: Element,
  options: MountOptions = {}
): MountedRoot => {
  const session = current ?? open()
  const name = component.definition.name
  const live = session.names.get(name) ?? 0
  session.names.set(name, live + 1)
  const scope = Effect.runSync(Scope.fork(session.scope))
  const mountOptions = {
    head: options.head ?? false,
    key: options.key ?? (live === 0 ? undefined : String(live + 1)),
    onEmit: options.onEmit,
    fallback: (failure: { readonly cause: Cause.Cause<unknown> }) => {
      session.failures.push(Cause.squash(failure.cause))
      return View.text("")
    }
  }
  const mounting = BrowserHost.mountEffect(
    component as never,
    props as never,
    container,
    mountOptions as never
  ) as unknown as Effect.Effect<Renderer.Root<any, any, any>, never, Scope.Scope>
  let root: Renderer.Root<any, any, any>
  try {
    root = Effect.runSync(
      Effect.gen(function*() {
        const outer = yield* Effect.context<never>()
        return yield* mounting.pipe(
          Effect.provideService(Clock.Clock, session.host.drainingClock(Context.get(outer, Clock.Clock), outer))
        )
      }).pipe(Effect.provideContext(session.context), Scope.provide(scope))
    )
  } catch (error) {
    session.names.set(name, live)
    Effect.runFork(Scope.close(scope, Exit.void))
    throw error
  }
  let mounted = true
  const unmount = () => {
    if (!mounted) return
    mounted = false
    session.names.set(name, (session.names.get(name) ?? 1) - 1)
    Effect.runFork(Scope.close(scope, Exit.void))
    if (current === session) run(session)
  }
  try {
    drain()
  } catch (error) {
    unmount()
    throw error
  }
  return { root, unmount }
}

export const closeSession = (): void => {
  const session = current
  if (session === undefined) return
  current = undefined
  realTimer("clearInterval")(session.watch)
  run(session)
  collect(session)
  for (const problem of session.host.problems()) {
    session.host.expectProblem(problem._tag)
    session.failures.push(problem)
  }
  Effect.runFork(Scope.close(session.scope, Exit.void))
  if (session.failures.length > 0) throw session.failures[0]
}
