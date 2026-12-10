import { constructTable } from "@tanstack/table-core";
import { Component, Subscription, UiSchema, View } from "effect/ui";
import { FlexRender as FlexRender$1, flexRender as flexRender$1 } from "@tanstack/table-core/flex-render";
import { Cause, Equal, Schema } from "effect";
import { shallow } from "@tanstack/store";
import { renderPhaseReactivity } from "@tanstack/table-core/reactivity";
import { table_publishExternalState, table_setOptions } from "@tanstack/table-core/static-functions";
import { storeReactivityBindings } from "@tanstack/table-core/store-reactivity-bindings";
export * from "@tanstack/table-core";
// src/FlexRender.ts
var content = (h, rendered) => {
	if (typeof rendered === "function" && !View.isElementBuilder(rendered)) return content(h, rendered(h));
	if (typeof rendered === "number" || typeof rendered === "bigint") return String(rendered);
	if (typeof rendered === "boolean") return null;
	return rendered;
};
var flexRender = (h, template, props) => content(h, flexRender$1(template, props));
var FlexRender = (h, props) => content(h, FlexRender$1(props));
// src/binding.ts
var Message$1 = UiSchema.TaggedEnum({ Notified: {} });
var anyOf = () => Schema.declare((_input) => true);
var byReference = (value) => Equal.byReferenceUnsafe(value);
var rethrow = (failure) => {
	throw Cause.squash(failure.cause);
};
var identities = /* @__PURE__ */ new WeakMap();
var identityCount = 0;
var identityOf = (value) => {
	const known = identities.get(value);
	if (known !== void 0) return known;
	identityCount++;
	identities.set(value, identityCount);
	return identityCount;
};
var read = (selection) => {
	const value = selection.source.get();
	return selection.selector === void 0 ? value : selection.selector(value);
};
var select = (selection) => {
	const next = read(selection);
	if (!selection.rendered || !shallow(selection.selected, next)) selection.selected = next;
	selection.rendered = true;
	return selection.selected;
};
var watching = (selection, source = selection.source) => Subscription.direct("source", identityOf(source), null, (_context, controls) => {
	const check = () => controls.enter(() => {
		if (!shallow(selection.selected, read(selection))) controls.emit(Message$1.Notified());
	});
	const subscription = source.subscribe(check);
	return {
		close: () => subscription.unsubscribe(),
		start: check
	};
});
// src/Subscribe.ts
var Selecting = Component.define({
	name: "Subscribe",
	props: anyOf(),
	model: Schema.Struct({
		selection: anyOf(),
		tick: Schema.Number
	}),
	message: Message$1
}).make({
	init: ($) => ({
		selection: byReference({
			...$.props.input,
			selected: void 0,
			rendered: false
		}),
		tick: 0
	}),
	update: { Notified: ($) => $.evolve({ tick: (tick) => tick + 1 }) },
	subscriptions: ({ model, props }) => [watching(model.selection, props.input.source)],
	parts: (p, model) => {
		model.selection.source = p.props.input.source;
		model.selection.selector = p.props.input.selector;
		return select(model.selection);
	}
});
function Subscribe(h, call, view) {
	return Selecting(h, {
		key: call.key,
		view,
		fallback: call.fallback ?? rethrow,
		props: { input: byReference({
			source: call.source,
			selector: call.selector
		}) }
	});
}
// src/UseTable.ts
var Message = UiSchema.TaggedEnum({
	Notified: {},
	Changed: {
		key: Schema.String,
		updater: anyOf()
	}
});
var Event = UiSchema.TaggedEnum({ StateChanged: {
	key: Schema.String,
	updater: anyOf()
} });
var callbacksOf = (handle, changes) => Object.fromEntries(Object.keys(changes).map((key) => [`on${key.charAt(0).toUpperCase()}${key.slice(1)}Change`, handle.callbacks[key] ??= (updater) => {
	const message = Message.Changed({
		key,
		updater
	});
	if (handle.send === void 0) handle.pending.push(message);
	else handle.send(message);
}]));
var reporting = (handle) => Subscription.direct("changes", identityOf(handle), null, (_context, controls) => {
	handle.send = (message) => controls.enter(() => controls.emit(message));
	return {
		close: () => {
			handle.send = void 0;
		},
		start: () => handle.pending.splice(0).forEach((message) => controls.emit(message))
	};
});
var coreStore = storeReactivityBindings();
var createAtomOfTheCore = ((value, options) => typeof value === "function" ? coreStore.createReadonlyAtom(value, options) : coreStore.createWritableAtom(value, options));
var makeHandle = ({ options, selector }) => {
	const table = constructTable({
		...options,
		features: {
			coreReactivityFeature: renderPhaseReactivity({
				createAtom: createAtomOfTheCore,
				batch: coreStore.batch
			}),
			...options.features
		}
	});
	Object.assign(table, {
		FlexRender,
		Subscribe: (h, call, view) => Subscribe(h, {
			...call,
			source: call.source ?? table.store
		}, view)
	});
	return byReference({
		table,
		source: table.store,
		selector,
		selected: void 0,
		rendered: false,
		callbacks: {},
		pending: [],
		send: void 0,
		options: void 0,
		parts: void 0
	});
};
var Binding = Component.define({
	name: "UseTable",
	props: anyOf(),
	model: Schema.Struct({
		handle: anyOf(),
		tick: Schema.Number
	}),
	message: Message,
	events: Event
}).make({
	init: ($) => ({
		handle: makeHandle($.props.input),
		tick: 0
	}),
	update: {
		Notified: ($) => $.evolve({ tick: (tick) => tick + 1 }),
		Changed: ($, { key, updater }) => $.emit(Event.StateChanged({
			key,
			updater
		}))
	},
	subscriptions: ({ model }) => [watching(model.handle), reporting(model.handle)],
	parts: (p, { handle }) => {
		const { changes, options, selector } = p.props.input;
		const callbacks = changes === void 0 ? void 0 : callbacksOf(handle, changes);
		table_setOptions(handle.table, (previous) => ({
			...previous,
			...options,
			...callbacks
		}), { syncExternalState: false });
		const controlled = handle.table.options.state;
		const before = handle.selected;
		handle.selector = selector;
		const state = select(handle);
		table_publishExternalState(handle.table, controlled ?? null, shallow);
		if (handle.options !== options || before !== state || handle.parts === void 0) {
			handle.options = options;
			handle.parts = byReference({
				...handle.table,
				options,
				state
			});
		}
		return handle.parts;
	}
});
var UseTable = (h, call, view) => Binding(h, {
	key: call.key,
	view,
	fallback: call.fallback ?? rethrow,
	onEmit: (event) => call.changes?.[event.key]?.(event.updater),
	props: { input: byReference({
		options: call.props,
		selector: call.selector,
		changes: call.changes
	}) }
});
export { FlexRender, Subscribe, UseTable, flexRender };
