import { Effect, Schema, Stream } from "effect"
import { Command, Component, Mount, Subscription, UiSchema } from "effect/ui"
import { Html, HtmlCommand, HtmlSubscription } from "effect/ui/html"

export const CounterMessage = UiSchema.TaggedEnum({ ClickedAdd: {} })

export const Counter = Html.component({
  name: "Counter",
  props: Schema.Struct({ step: Schema.Number, label: Schema.String }),
  model: Schema.Struct({ count: Schema.Number }),
  message: CounterMessage
}).make({
  init: () => ({ count: 0 }),
  update: { ClickedAdd: ($) => $.evolve({ count: (count) => count + $.props.step }) },
  view: (h, model) =>
    h.div.children(
      h.button.on("click", CounterMessage.ClickedAdd()).children(h.props.label),
      h.output.attr("aria-label", "count").children(String(model.count))
    )
})

export const LoaderMessage = UiSchema.TaggedEnum({
  ClickedFetch: {},
  ClickedSlow: {},
  Loaded: { value: Schema.String }
})

export const api = {
  fetchUser: (): Promise<string> => Promise.resolve("Ada")
}

const Fetch = Command.make("Fetch", {}, () =>
  Effect.promise(() => api.fetchUser()).pipe(Effect.map((value) => LoaderMessage.Loaded({ value }))))

const Slow = Command.make("Slow", { args: { ms: Schema.Number } }, ({ ms }) =>
  Effect.sleep(ms).pipe(Effect.as(LoaderMessage.Loaded({ value: `after ${ms}ms` }))))

export const Loader = Html.component({
  name: "Loader",
  model: Schema.Struct({ value: Schema.String }),
  message: LoaderMessage
}).make({
  init: () => ({ value: "idle" }),
  update: {
    ClickedFetch: ($) => $.run(Fetch.make()),
    ClickedSlow: ($) => $.run(Slow.make({ ms: 2000 })),
    Loaded: ($, { value }) => $.evolve({ value })
  },
  view: (h, model) =>
    h.div.children(
      h.button.on("click", LoaderMessage.ClickedFetch()).children("fetch"),
      h.button.on("click", LoaderMessage.ClickedSlow()).children("slow"),
      h.p.attr("role", "status").children(h.isRunning(Fetch) || h.isRunning(Slow) ? "loading" : model.value)
    )
})

export const TickerMessage = UiSchema.TaggedEnum({ Ticked: {} })

export const Ticker = Html.component({
  name: "Ticker",
  props: Schema.Struct({ everyMs: Schema.Number }),
  model: Schema.Struct({ ticks: Schema.Number }),
  message: TickerMessage
}).make({
  init: () => ({ ticks: 0 }),
  update: { Ticked: ($) => $.evolve({ ticks: (ticks) => ticks + 1 }) },
  view: (h, model) => h.p.attr("role", "timer").children(String(model.ticks)),
  subscriptions: ({ props }) => [
    Subscription.make("tick", props.everyMs, (everyMs) =>
      Stream.tick(everyMs).pipe(Stream.drop(1), Stream.as(TickerMessage.Ticked())))
  ]
})

export const resources = { open: 0, log: [] as Array<string> }

const Acquire = Mount.make("Acquire", {}, (node: HTMLElement) =>
  Effect.gen(function*() {
    yield* Effect.acquireRelease(
      Effect.sync(() => {
        resources.open++
        resources.log.push(`acquire ${node.tagName.toLowerCase()}`)
      }),
      () =>
        Effect.sync(() => {
          resources.open--
          resources.log.push("release")
        })
    )
    return yield* Effect.never
  }).pipe(Effect.as(Component.noop)))

export const ResourceMessage = UiSchema.TaggedEnum({ Resized: {}, PressedKey: { key: Schema.String } })

export const Resource = Html.component({
  name: "Resource",
  model: Schema.Struct({ resizes: Schema.Number, keys: Schema.Array(Schema.String) }),
  message: ResourceMessage
}).make({
  init: () => ({ resizes: 0, keys: [] }),
  update: {
    Resized: ($) => $.evolve({ resizes: (n) => n + 1 }),
    PressedKey: ($, { key }) => $.evolve({ keys: (keys) => [...keys, key] })
  },
  view: (h, model) => h.section.onMount(Acquire()).children(`${model.resizes} ${model.keys.join("")}`),
  subscriptions: () => [
    HtmlSubscription.onWindow("resize", ResourceMessage.Resized()),
    HtmlSubscription.onDocument("keydown", ({ key }) => ResourceMessage.PressedKey({ key }))
  ]
})

const Name = Html.ref("Name", "input")

export const FormMessage = UiSchema.TaggedEnum({
  Typed: { value: Schema.String },
  PressedKey: { key: Schema.String },
  ClickedEdit: {},
  Focused: {},
  ChangedFocus: { focused: Schema.Boolean }
})

export const Form = Html.component({
  name: "Form",
  model: Schema.Struct({
    name: Schema.String,
    submitted: Schema.String,
    cancelled: Schema.Boolean,
    focused: Schema.Boolean
  }),
  message: FormMessage
}).make({
  init: () => ({ name: "", submitted: "", cancelled: false, focused: false }),
  update: {
    Typed: ($, { value }) => $.evolve({ name: value }),
    PressedKey: ($, { key }) =>
      key === "Enter"
        ? $.evolve({ submitted: $.model.name })
        : key === "Escape"
        ? $.evolve({ name: "", cancelled: true })
        : $.model,
    ClickedEdit: ($) => $.run(HtmlCommand.focus(Name, () => FormMessage.Focused())),
    Focused: ($) => $.model,
    ChangedFocus: ($, { focused }) => $.evolve({ focused })
  },
  view: (h, model) =>
    h.div.children(
      h.button.on("click", FormMessage.ClickedEdit()).children("edit"),
      h.label.attr("for", "name").children("Name"),
      h.input.id("name").ref(Name).value(model.name)
        .on("input", ({ value }) => FormMessage.Typed({ value }))
        .on("keydown", ({ key }) => FormMessage.PressedKey({ key }))
        .on("focus", FormMessage.ChangedFocus({ focused: true }))
        .on("blur", FormMessage.ChangedFocus({ focused: false })),
      h.button.children("other"),
      h.p.attr("role", "status").children(
        `${model.focused ? "focused" : "blurred"} submitted=${model.submitted} cancelled=${model.cancelled}`
      )
    )
})

export const Broken = Html.component({
  name: "Broken",
  props: Schema.Struct({ when: Schema.Literals(["view", "update", "never"]) }),
  model: Schema.Number,
  message: Schema.Literal("clicked")
}).make({
  init: () => 0,
  update: ($) => {
    if ($.props.when === "update") throw new Error("update exploded")
    return $.model + 1
  },
  view: (h, count) => {
    if (h.props.when === "view") throw new Error("view exploded")
    return h.button.on("click", "clicked").children(`clicked ${count}`)
  }
})
