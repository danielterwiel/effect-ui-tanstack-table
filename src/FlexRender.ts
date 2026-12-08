import { View } from "effect/ui"
import { FlexRender as renderTemplateOf, flexRender as renderTemplate } from "@tanstack/table-core/flex-render"
import type { FlexRenderProps } from "@tanstack/table-core/flex-render"
import type { CellData, RowData, TableFeatures } from "@tanstack/table-core"

export type { FlexRenderProps }

export type Rendered<Msg> = View.Input<Msg, never>

export type Renderable<TProps, Msg = any> =
  | Rendered<Msg>
  | number
  | bigint
  | boolean
  | ((props: TProps) => Rendered<Msg> | number | bigint | boolean | ((h: View.HelperBase<Msg, unknown>) => Rendered<Msg>))

const content = <Msg>(h: View.HelperBase<Msg, unknown>, rendered: unknown): Rendered<Msg> => {
  if (typeof rendered === "function" && !View.isElementBuilder(rendered)) {
    return content(h, (rendered as (h: View.HelperBase<Msg, unknown>) => unknown)(h))
  }
  if (typeof rendered === "number" || typeof rendered === "bigint") return String(rendered)
  if (typeof rendered === "boolean") return null
  return rendered as Rendered<Msg>
}

export const flexRender = <Msg, TProps extends object>(
  h: View.HelperBase<Msg, unknown>,
  template: Renderable<TProps, Msg>,
  props: TProps
): Rendered<Msg> => content(h, renderTemplate(template, props))

export const FlexRender = <
  Msg,
  TFeatures extends TableFeatures,
  TData extends RowData,
  TValue extends CellData = CellData
>(
  h: View.HelperBase<Msg, unknown>,
  props: FlexRenderProps<TFeatures, TData, TValue>
): Rendered<Msg> => content(h, renderTemplateOf(props))
