import { registerHooks } from "node:module"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { parseArgs } from "node:util"
import { JSDOM, VirtualConsole } from "jsdom"
import * as specificsOfThisPackage from "./shows.ts"
import { isRelative, writeUsageExample } from "./usage.ts"
import type { Page, Specifics } from "./usage.ts"

const specifics: Specifics = specificsOfThisPackage

function fail(message: string): never {
  console.error(`readme-example: FAIL; ${message}`)
  process.exit(1)
}

const text = (error: unknown): string => (error instanceof Error ? (error.stack ?? error.message) : String(error))

const { values } = parseArgs({
  options: { readme: { type: "string" }, package: { type: "string" }, folder: { type: "string" } }
})
const readmeFile = values.readme
const packageName = values.package
const folder = values.folder
if (readmeFile === undefined || packageName === undefined || folder === undefined) {
  fail("usage: node run.ts --readme <README.md> --package <package name> --folder <folder the example is written to>")
}

process.on("uncaughtException", (error) => fail(`uncaught: ${text(error)}`))
process.on("unhandledRejection", (reason) => fail(`unhandled rejection: ${text(reason)}`))
setTimeout(() => fail("no result within 30 s"), 30_000)

const exampleUrl = pathToFileURL(writeUsageExample(path.resolve(readmeFile), path.resolve(folder))).href
const imported = new Map<string, string>()

registerHooks({
  resolve(specifier, context, nextResolve) {
    const result = nextResolve(specifier, context)
    if (context.parentURL === exampleUrl) {
      imported.set(specifier, result.url)
    }
    return result
  },
  load(url, context, nextLoad) {
    return url.endsWith(".css") ? { format: "module", shortCircuit: true, source: "" } : nextLoad(url, context)
  }
})

const pageErrors: Array<string> = []
const virtualConsole = new VirtualConsole()
virtualConsole.on("jsdomError", (error) => {
  if (error.type !== "not-implemented") {
    pageErrors.push(error.type === "unhandled-exception" ? text(error.cause) : error.message)
  }
})

const dom = new JSDOM('<!doctype html><html><head></head><body><div id="root"></div></body></html>', {
  url: "http://localhost/",
  pretendToBeVisual: true,
  virtualConsole
})

const takenFromThePage = [
  "Event",
  "EventTarget",
  "CustomEvent",
  "MessageEvent",
  "CloseEvent",
  "ErrorEvent",
  "AbortController",
  "AbortSignal",
  "DOMException",
  "Navigator",
  "navigator",
  "Storage",
  "localStorage",
  "sessionStorage",
  "addEventListener",
  "removeEventListener",
  "dispatchEvent"
]

for (const key of new Set([...takenFromThePage, ...Object.getOwnPropertyNames(dom.window)])) {
  if (key.startsWith("_") || !(key in dom.window) || (key in globalThis && !takenFromThePage.includes(key))) {
    continue
  }
  const value: unknown = Reflect.get(dom.window, key)
  const initial = key.charAt(0)
  const bound: unknown = typeof value === "function" && initial !== initial.toUpperCase() ? value.bind(dom.window) : undefined
  Object.defineProperty(globalThis, key, {
    configurable: true,
    get: () => bound ?? Reflect.get(dom.window, key),
    set: (next: unknown) => {
      Object.defineProperty(globalThis, key, { configurable: true, writable: true, value: next })
    }
  })
}

const until: Page["until"] = async (what, read) => {
  const deadline = Date.now() + 5_000
  for (;;) {
    const value = read()
    if (value !== null && value !== undefined) {
      return value
    }
    if (Date.now() > deadline) {
      throw new Error(`the example did not show ${what} within 5 s`)
    }
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
}

const page: Page = { document: dom.window.document, window: dom.window, until }

try {
  await specifics.prepare?.(page)
  await import(exampleUrl)
} catch (error) {
  fail(`the example could not be imported: ${text(error)}`)
}

const specifiers = [...imported.keys()]
if (!specifiers.includes(packageName)) {
  fail(`the example does not import "${packageName}"; it imports ${specifiers.join(", ")}`)
}
const relative = specifiers.filter(isRelative)
if (relative.length > 0) {
  fail(`the example imports files instead of packages: ${relative.join(", ")}`)
}

let seen = ""
try {
  seen = await specifics.shows(page)
} catch (error) {
  fail(`the example ran, and what it shows is not what the README says: ${text(error)}`)
}
if (pageErrors.length > 0) {
  fail(`the page reported ${pageErrors.length} error(s): ${pageErrors.join("; ")}`)
}

for (const [specifier, url] of imported) {
  if (specifier === packageName || specifier.startsWith(`${packageName}/`)) {
    console.log(`readme-example: "${specifier}" is ${fileURLToPath(url)}`)
  }
}
console.log(`readme-example: PASS; the example showed ${seen}`)
process.exit(0)
