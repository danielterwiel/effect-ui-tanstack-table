import type { AsyncResult } from "effect/reactivity";
import type { View } from "effect/ui";
import type { Atom, ReadonlyAtom, ReadonlyStore, Store } from "@tanstack/store";
import type { Shown } from "./binding.js";
export type SubscribeSource<TValue> = Atom<TValue> | ReadonlyAtom<TValue> | Store<TValue> | ReadonlyStore<TValue>;
interface Call<Msg, RF> {
    readonly key?: string | undefined;
    readonly fallback?: ((failure: AsyncResult.Failure<never, unknown>) => View.Content<NoInfer<Msg>, RF>) | undefined;
}
export interface SubscribeCallWithSourceIdentity<TSourceValue, Msg, RF = never> extends Call<Msg, RF> {
    readonly source: SubscribeSource<TSourceValue>;
    readonly selector?: undefined;
}
export interface SubscribeCallWithSourceWithSelector<TSourceValue, TSelected, Msg, RF = never> extends Call<Msg, RF> {
    readonly source: SubscribeSource<TSourceValue>;
    readonly selector: (state: TSourceValue) => TSelected;
}
export declare function Subscribe<TSourceValue, TSelected, Msg = never, RV = never, RF = never>(h: View.HelperBase<Msg, unknown>, call: SubscribeCallWithSourceWithSelector<TSourceValue, TSelected, Msg, RF>, view: Shown<TSelected, Msg, RV>): View.Child<Msg, RV | RF>;
export declare function Subscribe<TSourceValue, Msg = never, RV = never, RF = never>(h: View.HelperBase<Msg, unknown>, call: SubscribeCallWithSourceIdentity<TSourceValue, Msg, RF>, view: Shown<TSourceValue, Msg, RV>): View.Child<Msg, RV | RF>;
export {};
