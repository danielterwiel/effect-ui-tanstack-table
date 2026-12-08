import { View } from "effect/ui";
import type { FlexRenderProps } from "@tanstack/table-core/flex-render";
import type { CellData, RowData, TableFeatures } from "@tanstack/table-core";
export type { FlexRenderProps };
export type Rendered<Msg> = View.Input<Msg, never>;
export type Renderable<TProps, Msg = any> = Rendered<Msg> | number | bigint | boolean | ((props: TProps) => Rendered<Msg> | number | bigint | boolean | ((h: View.HelperBase<Msg, unknown>) => Rendered<Msg>));
export declare const flexRender: <Msg, TProps extends object>(h: View.HelperBase<Msg, unknown>, template: Renderable<TProps, Msg>, props: TProps) => Rendered<Msg>;
export declare const FlexRender: <Msg, TFeatures extends TableFeatures, TData extends RowData, TValue extends CellData = CellData>(h: View.HelperBase<Msg, unknown>, props: FlexRenderProps<TFeatures, TData, TValue>) => Rendered<Msg>;
