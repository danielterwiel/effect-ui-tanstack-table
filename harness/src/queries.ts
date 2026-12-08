import {
  type BoundFunctions,
  getQueriesForElement,
  queries as domQueries,
  type Screen as DomScreen,
  screen as domScreen
} from "@testing-library/dom"
import { waitFor, type WaitForOptions } from "./wait.ts"

type DomQueries = typeof domQueries

const finders = Object.fromEntries(
  Object.keys(domQueries)
    .filter((name) => name.startsWith("find"))
    .map((name) => {
      const getter = (domQueries as Record<string, (...args: Array<any>) => unknown>)[name.replace(/^find/, "get")]!
      return [
        name,
        (container: HTMLElement, matcher: unknown, options?: unknown, waitForOptions?: WaitForOptions) =>
          waitFor(() => getter(container, matcher, options), waitForOptions)
      ]
    })
)

export const queries: DomQueries = { ...domQueries, ...finders } as DomQueries

export type Queries = BoundFunctions<DomQueries>

export const within = (element: HTMLElement): Queries => getQueriesForElement(element, queries)

export interface Screen extends Queries {
  readonly debug: DomScreen["debug"]
  readonly logTestingPlaygroundURL: DomScreen["logTestingPlaygroundURL"]
}

const bound = new Map<string, unknown>()

export const screen: Screen = new Proxy({} as Screen, {
  get: (_target, name: string) => {
    if (name === "debug") return domScreen.debug
    if (name === "logTestingPlaygroundURL") return domScreen.logTestingPlaygroundURL
    const query = (queries as Record<string, unknown>)[name]
    if (typeof query !== "function") return undefined
    const known = bound.get(name)
    if (known !== undefined) return known
    const next = (...args: Array<unknown>) => (query as (...args: Array<unknown>) => unknown)(document.body, ...args)
    bound.set(name, next)
    return next
  },
  has: (_target, name: string) => name === "debug" || name === "logTestingPlaygroundURL" || name in queries,
  ownKeys: () => [...Object.keys(queries), "debug", "logTestingPlaygroundURL"],
  getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true })
})
