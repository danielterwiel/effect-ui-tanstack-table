import * as harness from "../harness/src/index.ts"
import { disposeRoot, enter, installDom, leave, makeRoot, resetShim, resolveRoot, scoped } from "./runtime.ts"
import type { Root } from "./runtime.ts"

export * from "../harness/src/index.ts"

installDom({ drain: harness.drain })

const roots = new Set<Root>()

const isThenable = (value: unknown): value is PromiseLike<unknown> =>
  typeof value === "object" && value !== null && typeof (value as { then?: unknown }).then === "function"

export const act = (callback: () => unknown): any => {
  enter()
  let result: unknown
  try {
    result = callback()
  } catch (error) {
    leave()
    throw error
  }
  if (isThenable(result)) {
    return (async () => {
      try {
        return await harness.act(() => result as PromiseLike<unknown>)
      } finally {
        leave()
      }
    })()
  }
  try {
    harness.drain()
  } finally {
    leave()
  }
  return { then: (onFulfilled: any, onRejected: any) => Promise.resolve(result).then(onFulfilled, onRejected) }
}

const wrapped = <F extends (...args: Array<any>) => any>(run: F): F =>
  ((...args: Array<any>) => scoped(() => run(...args))) as F

export const fireEvent: typeof harness.fireEvent = Object.assign(
  wrapped(harness.fireEvent as never),
  Object.fromEntries(
    Object.entries(harness.fireEvent).map(([name, run]) => [name, typeof run === "function" ? wrapped(run as never) : run])
  )
) as never

export const render = (ui: any, options?: any): any => {
  const root = makeRoot()
  roots.add(root)
  const rendered: any = scoped(() => (harness.render as any)(resolveRoot(root, ui), options))
  return {
    ...rendered,
    rerender: (next: any) => scoped(() => rendered.rerender(resolveRoot(root, next))),
    unmount: () =>
      scoped(() => {
        rendered.unmount()
        roots.delete(root)
        disposeRoot(root)
      })
  }
}

export const cleanup = (): void => {
  try {
    for (const root of roots) disposeRoot(root)
  } finally {
    roots.clear()
    resetShim()
    harness.cleanup()
  }
}
