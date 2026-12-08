import { constructTable } from "@tanstack/table-core";
import { Component, Subscription, UiSchema, View } from "effect/ui";
import { FlexRender as FlexRender$1, flexRender as flexRender$1 } from "@tanstack/table-core/flex-render";
import { Cause, Equal, Schema } from "effect";
import { batch, createAtom, shallow } from "@tanstack/store";
import { createRenderPhaseSource, renderPhaseReactivity } from "@tanstack/table-core/reactivity";
import { table_publishExternalState, table_setOptions } from "@tanstack/table-core/static-functions";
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
var Message = UiSchema.TaggedEnum({ Notified: {} });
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
		if (!shallow(selection.selected, read(selection))) controls.emit(Message.Notified());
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
	message: Message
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
function Subscribe(h, call) {
	return Selecting(h, {
		key: call.key,
		view: call.view,
		fallback: call.fallback ?? rethrow,
		props: { input: byReference({
			source: call.source,
			selector: call.selector
		}) }
	});
}
// src/UseTable.ts
var makeHandle = ({ options, selector }) => {
	const table = constructTable({
		...options,
		features: {
			coreReactivityFeature: renderPhaseReactivity({
				createAtom,
				batch
			}),
			...options.features
		}
	});
	Object.assign(table, {
		FlexRender,
		Subscribe: (h, call) => Subscribe(h, {
			...call,
			source: call.source ?? table.store
		})
	});
	return byReference({
		table,
		source: createRenderPhaseSource(table.store, shallow),
		selector,
		selected: void 0,
		rendered: false,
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
	message: Message
}).make({
	init: ($) => ({
		handle: makeHandle($.props.input),
		tick: 0
	}),
	update: { Notified: ($) => $.evolve({ tick: (tick) => tick + 1 }) },
	subscriptions: ({ model }) => [watching(model.handle)],
	parts: (p, { handle }) => {
		const { options, selector } = p.props.input;
		table_setOptions(handle.table, (previous) => ({
			...previous,
			...options
		}), { syncExternalState: false });
		const controlled = handle.table.options.state;
		const snapshot = handle.source.get();
		const before = handle.selected;
		handle.selector = selector;
		const state = select(handle);
		handle.source.markCommitted(snapshot);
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
var UseTable = (h, call) => Binding(h, {
	key: call.key,
	view: call.view,
	fallback: call.fallback ?? rethrow,
	props: { input: byReference({
		options: call.props,
		selector: call.selector
	}) }
});
export { FlexRender, Subscribe, UseTable, flexRender };
