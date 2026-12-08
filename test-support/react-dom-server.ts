import { Effect } from "effect"
import * as HtmlServer from "effect/ui/html/HtmlServer"
import { JsxRoot } from "../harness/src/jsx.ts"
import { isJsxElement } from "../harness/src/jsx-runtime.ts"
import { byReference, inlined } from "./runtime.ts"
import type { JsxNode } from "./runtime.ts"

const escaped = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

const boundary = /<!--[[\]]\/[^>]*-->/g

let versions = 0

const markup = (node: JsxNode): string => {
  if (Array.isArray(node)) return node.map(markup).join("")
  if (node === null || node === undefined || typeof node === "boolean") return ""
  if (!isJsxElement(node)) return escaped(String(node))
  const rendered = Effect.runSync(
    HtmlServer.renderToHtml(JsxRoot as never, { tree: byReference(node), version: ++versions } as never, {
      budget: 0,
      static: true
    })
  )
  return rendered.html.replace(boundary, "")
}

export const renderToStaticMarkup = (node: unknown): string => markup(inlined(node as JsxNode))

export const renderToString = renderToStaticMarkup
