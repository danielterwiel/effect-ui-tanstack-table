import { Effect, Schema } from "effect"
import { Html } from "effect/ui/html"
import * as HtmlServer from "effect/ui/html/HtmlServer"
import type * as Original from "@tanstack/react-table"
import { adapt } from "../harness/src/jsx.ts"
import { drain, mountRoot } from "../harness/src/session.ts"
import type { MountedRoot } from "../harness/src/session.ts"
import * as port from "../src/index.ts"
import { byReference, content, invalidate, isInline, useCell } from "./runtime.ts"
import type { Fiber } from "./runtime.ts"

export * from "../src/index.ts"
export type { ReactTable } from "@tanstack/react-table"

interface Input {
  readonly options: any
  readonly selector: ((state: any) => unknown) | undefined
  readonly report: (table: any) => void
}

const anyOf = <A>() => Schema.declare((_input: unknown): _input is A => true)

const Probe: any = Html.component({
  name: "TableProbe",
  props: anyOf<{ readonly input: Input; readonly version: number }>(),
  model: Schema.Null,
  message: Schema.Never
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h: any): any =>
    port.UseTable(h, {
      key: "table",
      props: h.props.input.options,
      selector: h.props.input.selector,
      view: (table: any) => {
        h.props.input.report(table)
        return h.text("")
      }
    })
})

const makeProbe = (fiber: Fiber) => {
  let latest: any
  let own = false
  let mounted: MountedRoot | undefined
  let version = 0
  const shaped = new WeakMap<object, object>()
  const report = (table: any): void => {
    latest = table
    if (!own) invalidate(fiber)
  }
  const Subscribe = adapt<any>((h, props, context) =>
    latest.Subscribe(h, {
      key: context.key,
      source: props.source,
      selector: props.selector,
      view: (selected: unknown) => content(h, "selected", props.children(selected))
    })
  )
  const FlexRender = (props: any): any => latest.FlexRender(undefined, props)
  return {
    render: (options: unknown, selector: Input["selector"]): any => {
      const props = { version: ++version, input: byReference<Input>({ options, selector, report }) }
      own = true
      try {
        if (isInline()) Effect.runSync(HtmlServer.renderToHtml(Probe, props as never, { budget: 0 }))
        else if (mounted === undefined) mounted = mountRoot(Probe, props, document.createElement("div"))
        else {
          mounted.root.setProps(props)
          drain()
        }
      } finally {
        own = false
      }
      const known = shaped.get(latest)
      if (known !== undefined) return known
      const made = byReference({ ...latest, Subscribe, FlexRender })
      shaped.set(latest, made)
      return made
    },
    dispose: (): void => mounted?.unmount()
  }
}

export const useTable = ((options: unknown, selector?: Input["selector"]) =>
  useCell(makeProbe).render(options, selector)) as unknown as typeof Original.useTable

export const flexRender = ((template: unknown, props: object) =>
  port.flexRender(undefined as never, template as never, props)) as unknown as typeof Original.flexRender

export const FlexRender = ((props: never) => port.FlexRender(undefined as never, props)) as unknown as typeof Original.FlexRender

export const Subscribe = adapt<any>((h, props, context) =>
  (port.Subscribe as any)(h, {
    key: context.key,
    source: props.source,
    selector: props.selector,
    view: (selected: unknown) => content(h, "selected", props.children(selected))
  })
) as unknown as typeof Original.Subscribe
