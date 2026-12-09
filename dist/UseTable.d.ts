import type { AsyncResult } from "effect/reactivity";
import type { View } from "effect/ui";
import type { CellData, RowData, Table, TableFeatures, TableOptions, TableState, Updater } from "@tanstack/table-core";
import type { Shown } from "./binding.js";
import type { FlexRenderProps, Rendered } from "./FlexRender.js";
import type { SubscribeCallWithSourceIdentity, SubscribeCallWithSourceWithSelector } from "./Subscribe.js";
export interface SubscribeCallWithStore<TFeatures extends TableFeatures, TSelected, Msg, RF = never> {
    readonly key?: string | undefined;
    readonly source?: undefined;
    readonly selector: (state: TableState<TFeatures>) => TSelected;
    readonly fallback?: ((failure: AsyncResult.Failure<never, unknown>) => View.Content<NoInfer<Msg>, RF>) | undefined;
}
export type EffectTable<TFeatures extends TableFeatures, TData extends RowData, TSelected = TableState<TFeatures>> = Table<TFeatures, TData> & {
    readonly Subscribe: {
        <TSourceValue, TSubSelected, Msg = never, RV = never, RF = never>(h: View.HelperBase<Msg, unknown>, call: SubscribeCallWithSourceWithSelector<TSourceValue, TSubSelected, Msg, RF>, view: Shown<TSubSelected, Msg, RV>): View.Child<Msg, RV | RF>;
        <TSubSelected, Msg = never, RV = never, RF = never>(h: View.HelperBase<Msg, unknown>, call: SubscribeCallWithStore<TFeatures, TSubSelected, Msg, RF>, view: Shown<TSubSelected, Msg, RV>): View.Child<Msg, RV | RF>;
        <TSourceValue, Msg = never, RV = never, RF = never>(h: View.HelperBase<Msg, unknown>, call: SubscribeCallWithSourceIdentity<TSourceValue, Msg, RF>, view: Shown<TSourceValue, Msg, RV>): View.Child<Msg, RV | RF>;
    };
    readonly FlexRender: <Msg, TValue extends CellData = CellData>(h: View.HelperBase<Msg, unknown>, props: FlexRenderProps<TFeatures, TData, TValue>) => Rendered<Msg>;
    readonly state: Readonly<TSelected>;
};
export type StateChanges<TFeatures extends TableFeatures, Msg> = {
    readonly [K in keyof TableState<TFeatures>]?: ((updater: Updater<TableState<TFeatures>[K]>) => Msg | undefined) | undefined;
};
export interface UseTableCall<TFeatures extends TableFeatures, TData extends RowData, TSelected, Msg, RF = never> {
    readonly key?: string | undefined;
    readonly props: TableOptions<TFeatures, TData>;
    readonly selector?: ((state: TableState<TFeatures>) => TSelected) | undefined;
    readonly changes?: StateChanges<TFeatures, NoInfer<Msg>> | undefined;
    readonly fallback?: ((failure: AsyncResult.Failure<never, unknown>) => View.Content<NoInfer<Msg>, RF>) | undefined;
}
export declare const UseTable: <TFeatures extends TableFeatures, TData extends RowData, TSelected = TableState<TFeatures>, Msg = never, RV = never, RF = never>(h: View.HelperBase<Msg, unknown>, call: UseTableCall<TFeatures, TData, TSelected, Msg, RF>, view: Shown<EffectTable<TFeatures, TData, TSelected>, Msg, RV>) => View.Child<Msg, RV | RF>;
