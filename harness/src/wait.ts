import { getConfig } from "@testing-library/dom"
import { vi } from "vitest"
import { drain, realMacrotask, realSleep } from "./session.ts"

export interface WaitForOptions {
  readonly timeout?: number | undefined
  readonly interval?: number | undefined
  readonly onTimeout?: ((error: Error) => Error) | undefined
  readonly container?: unknown
  readonly mutationObserverOptions?: unknown
}

const hrtime = (globalThis as { readonly process?: { readonly hrtime?: { readonly bigint?: () => bigint } } }).process
  ?.hrtime?.bigint

const realNow = (): number => (hrtime === undefined ? performance.now() : Number(hrtime() / 1_000_000n))

export const waitFor = async <T>(callback: () => T | Promise<T>, options: WaitForOptions = {}): Promise<T> => {
  const timeout = options.timeout ?? getConfig().asyncUtilTimeout
  const interval = options.interval ?? 50
  const started = realNow()
  let advanced = 0
  let attempts = 0
  for (;;) {
    drain()
    let failure: unknown
    try {
      const value = await callback()
      drain()
      return value
    } catch (error) {
      failure = error
    }
    const fake = vi.isFakeTimers()
    if ((fake ? advanced : realNow() - started) >= timeout) {
      if (failure instanceof Error && options.onTimeout !== undefined) throw options.onTimeout(failure)
      throw failure
    }
    attempts++
    if (fake) {
      vi.advanceTimersByTime(interval)
      advanced += interval
      await realMacrotask()
    } else if (attempts === 1) {
      await realMacrotask()
    } else {
      await realSleep(Math.min(interval, Math.max(1, timeout - (realNow() - started))))
    }
  }
}

type Removable = Element | ReadonlyArray<Element> | null

const present = (value: Removable): boolean =>
  value === null
    ? false
    : Array.isArray(value)
    ? value.some((element: Element) => element.isConnected)
    : (value as Element).isConnected

export const waitForElementToBeRemoved = async (
  target: Removable | (() => Removable),
  options?: WaitForOptions
): Promise<void> => {
  const read = (): Removable => {
    if (typeof target !== "function") return target
    try {
      return target()
    } catch (error) {
      if (error instanceof Error && error.name === "TestingLibraryElementError") return null
      throw error
    }
  }
  if (!present(read())) {
    throw new Error(
      "The element(s) given to waitForElementToBeRemoved are already removed. waitForElementToBeRemoved requires that the element(s) exist(s) before waiting for removal."
    )
  }
  await waitFor(() => {
    if (present(read())) throw new Error("Timed out in waitForElementToBeRemoved.")
  }, options)
}
