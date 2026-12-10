import { cpSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"
import type * as Store from "@tanstack/store"
import type * as EffectModule from "effect"
import type * as HtmlModule from "effect/ui/html"
import { afterEach, describe, expect, it, vi } from "vitest"
import type * as Port from "../../src/index.ts"
import { columns, people } from "./fixture.ts"

interface Consumer {
  readonly effect: typeof EffectModule
  readonly html: typeof HtmlModule
  readonly port: typeof Port
  readonly store: typeof Store
  readonly nestedStore: typeof Store
}

interface Manifest {
  readonly name: string
  readonly dependencies: Record<string, string>
}

const root = process.cwd()

const manifestOf = (folder: string): Manifest => JSON.parse(readFileSync(path.join(root, folder, "package.json"), "utf8"))

const manifest = manifestOf(".")

const consumerWithTwoStores = async (): Promise<Consumer> => {
  const modules = path.join(root, ".cache/consumer-store/node_modules")
  const installed = path.join(modules, manifest.name)
  rmSync(modules, { recursive: true, force: true })
  for (const name of ["@tanstack/store", "@tanstack/table-core"]) {
    cpSync(realpathSync(path.join(root, "node_modules", name)), path.join(modules, name), { recursive: true })
  }
  mkdirSync(installed, { recursive: true })
  cpSync(path.join(root, "package.json"), path.join(installed, "package.json"))
  cpSync(path.join(root, "dist"), path.join(installed, "dist"), { recursive: true })
  cpSync(path.join(modules, "@tanstack/store"), path.join(installed, "node_modules/@tanstack/store"), { recursive: true })
  const entry = path.join(modules, "consumer/index.mjs")
  mkdirSync(path.dirname(entry), { recursive: true })
  writeFileSync(
    entry,
    [
      'export * as effect from "effect"',
      'export * as html from "effect/ui/html"',
      `export * as port from "${manifest.name}"`,
      'export * as store from "@tanstack/store"',
      `export * as nestedStore from "../${manifest.name}/node_modules/@tanstack/store/dist/index.js"`
    ].join("\n")
  )
  return import(/* @vite-ignore */ pathToFileURL(entry).href)
}

afterEach(() => {
  document.body.replaceChildren()
})

describe("a consumer who installs @tanstack/store themselves", () => {
  it("gets the copy the core uses: the range of this package is the core's", () => {
    expect(manifest.dependencies["@tanstack/store"]).toBe(
      manifestOf("node_modules/@tanstack/table-core").dependencies["@tanstack/store"]
    )
  })

  it("has a table that follows their atoms, also when this package was given a copy of its own", async () => {
    const { effect, html, nestedStore, port, store } = await consumerWithTwoStores()
    expect(nestedStore.createAtom).not.toBe(store.createAtom)

    const { Effect, Fiber, Layer, Schema } = effect
    const features = port.tableFeatures({
      rowSortingFeature: port.rowSortingFeature,
      sortedRowModel: port.createSortedRowModel(),
      sortFns: port.sortFns
    })
    const sorting = store.createAtom<Port.SortingState>([])
    const tables: Array<Port.Table<typeof features, (typeof people)[number]>> = []
    const App = html.Html.component({ name: "App", model: Schema.Null, message: Schema.Never }).make({
      init: () => null,
      update: ($) => $.model,
      view: (h) =>
        port.UseTable(h, { props: { features, columns: columns as never, data: people, atoms: { sorting } } }, (table) => {
          tables.push(table)
          return h.div.children(
            h.output.children(table.getRowModel().rows.map((row) => row.original.name).join(",")),
            table.Subscribe(h, { selector: (state) => state.sorting }, (selected) =>
              h.p.children(selected.map(({ id, desc }) => `${id} ${desc ? "down" : "up"}`).join(",")))
          )
        })
    })
    const container = document.body.appendChild(document.createElement("div"))
    const shown = () => [container.querySelector("output")?.textContent, container.querySelector("p")?.textContent]
    const names = people.map((person) => person.name)
    const fiber = Effect.runFork(Layer.launch(html.BrowserHost.mount(App, {}, container)))
    await vi.waitFor(() => expect(shown()).toEqual([names.join(","), ""]))

    sorting.set([{ id: "name", desc: true }])
    await vi.waitFor(() => expect(shown()).toEqual([names.toSorted().toReversed().join(","), "name down"]))

    tables[0]?.setSorting([{ id: "name", desc: false }])
    await vi.waitFor(() => expect(shown()).toEqual([names.toSorted().join(","), "name up"]))
    expect(sorting.get()).toEqual([{ id: "name", desc: false }])

    await Effect.runPromise(Fiber.interrupt(fiber))
  })
})
