import { Schema } from "effect";
import type { AsyncResult } from "effect/reactivity";
import { Subscription, UiSchema } from "effect/ui";
import type { View } from "effect/ui";
export interface Source<Value> {
    readonly get: () => Value;
    readonly subscribe: (listener: (value: Value) => void) => {
        readonly unsubscribe: () => void;
    };
}
export interface Selection {
    source: Source<any>;
    selector: ((value: any) => unknown) | undefined;
    selected: unknown;
    rendered: boolean;
}
export type Shown<Parts, Msg, RV = never> = (parts: Parts) => View.Content<NoInfer<Msg>, RV>;
export declare const Message: UiSchema.TaggedEnum<{
    readonly Notified: Schema.TaggedStruct<"Notified", {}>;
}>;
export declare const anyOf: <A>() => Schema.declare<A, A>;
export declare const byReference: <A extends object>(value: A) => A;
export declare const rethrow: (failure: AsyncResult.Failure<never, unknown>) => never;
export declare const identityOf: (value: object) => number;
export declare const select: (selection: Selection) => unknown;
export declare const watching: (selection: Selection, source?: Source<any>) => Subscription.Subscription<typeof Message.Type>;
