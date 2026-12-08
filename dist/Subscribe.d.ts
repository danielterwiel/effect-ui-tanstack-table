import type { AsyncResult } from "effect/reactivity";
import type { View } from "effect/ui";
import type { Atom, ReadonlyAtom, ReadonlyStore, Store } from "@tanstack/store";
export type SubscribeSource<TValue> = Atom<TValue> | ReadonlyAtom<TValue> | Store<TValue> | ReadonlyStore<TValue>;
interface Call<TSelected, Msg, RV, RF> {
    readonly key?: string | undefined;
    readonly view: (state: TSelected) => View.Content<NoInfer<Msg>, RV>;
    readonly fallback?: ((failure: AsyncResult.Failure<never, unknown>) => View.Content<NoInfer<Msg>, RF>) | undefined;
}
export interface SubscribeCallWithSourceIdentity<TSourceValue, Msg, RV = never, RF = never> extends Call<TSourceValue, Msg, RV, RF> {
    readonly source: SubscribeSource<TSourceValue>;
    readonly selector?: undefined;
}
export interface SubscribeCallWithSourceWithSelector<TSourceValue, TSelected, Msg, RV = never, RF = never> extends Call<TSelected, Msg, RV, RF> {
    readonly source: SubscribeSource<TSourceValue>;
    readonly selector: (state: TSourceValue) => TSelected;
}
export declare function Subscribe<TSourceValue, Msg = never, RV = never, RF = never>(h: View.HelperBase<Msg, unknown>, call: SubscribeCallWithSourceIdentity<TSourceValue, Msg, RV, RF>): View.Child<Msg, RV | RF>;
export declare function Subscribe<TSourceValue, TSelected, Msg = never, RV = never, RF = never>(h: View.HelperBase<Msg, unknown>, call: SubscribeCallWithSourceWithSelector<TSourceValue, TSelected, Msg, RV, RF>): View.Child<Msg, RV | RF>;
export {};
