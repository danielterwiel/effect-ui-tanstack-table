export type Json = null | boolean | number | string | ReadonlyArray<Json> | { readonly [key: string]: Json }

export const isJsonObject = (value: Json | undefined): value is { readonly [key: string]: Json } =>
  typeof value === "object" && value !== null && !Array.isArray(value)

export type Target = string | { readonly query: string; readonly index: number }

export type Step =
  | { readonly type: "click"; readonly target: Target; readonly button?: "left" | "right" | "middle" }
  | { readonly type: "dblclick"; readonly target: Target }
  | { readonly type: "hover"; readonly target: Target }
  | { readonly type: "focus"; readonly target: Target }
  | { readonly type: "blur" }
  | { readonly type: "key"; readonly key: string }
  | { readonly type: "type"; readonly text: string; readonly target?: Target }
  | { readonly type: "drag"; readonly target: Target; readonly by: { readonly x: number; readonly y: number }; readonly moves?: number }
  | { readonly type: "pointer"; readonly action: "down"; readonly target: Target }
  | { readonly type: "pointer"; readonly action: "move"; readonly by: { readonly x: number; readonly y: number } }
  | { readonly type: "pointer"; readonly action: "up" }
  | { readonly type: "resize"; readonly width: number; readonly height: number }
  | { readonly type: "clock"; readonly ms: number }
  | { readonly type: "wait"; readonly ms: number }
  | { readonly type: "call"; readonly command: string; readonly args?: ReadonlyArray<Json> }

export type Probe =
  | { readonly kind: "svg"; readonly selector: string; readonly precision?: number }
  | {
      readonly kind: "canvas" | "screenshot"
      readonly selector: string
      readonly threshold?: number
      readonly maxDifferentPixels?: number
    }

export type ClockMode = "real" | "frozen"

export interface ScenarioBase {
  readonly name: string
  readonly subject: string
  readonly params?: Json
  readonly clock?: ClockMode
  readonly viewport?: { readonly width: number; readonly height: number }
  readonly probes?: ReadonlyArray<Probe>
}

export interface Scenario extends ScenarioBase {
  readonly steps: ReadonlyArray<Step>
}

export interface GeneratedScenario extends ScenarioBase {
  readonly alphabet: ReadonlyArray<Step>
  readonly sequences: number
  readonly maxLength: number
  readonly seed?: number
}

export type IgnoreRule =
  | { readonly kind: "element"; readonly selector: string; readonly reason: string }
  | { readonly kind: "attribute"; readonly name: string; readonly selector?: string; readonly reason: string }
  | { readonly kind: "text"; readonly selector: string; readonly reason: string }
  | { readonly kind: "callback"; readonly callback: string; readonly reason: string }
  | { readonly kind: "callback-argument"; readonly callback: string; readonly index: number; readonly reason: string }
  | { readonly kind: "command-result"; readonly command: string; readonly reason: string }

export interface CompareOptions {
  readonly includeClass: boolean
  readonly includeStyle: boolean
  readonly generatedIds: ReadonlyArray<string>
}

export interface OracleSuite {
  readonly scenarios: ReadonlyArray<Scenario>
  readonly generated: ReadonlyArray<GeneratedScenario>
  readonly ignore: ReadonlyArray<IgnoreRule>
  readonly options?: Partial<CompareOptions>
}

export interface SubjectContext {
  readonly root: HTMLElement
  readonly params: Json
  readonly callback: (name: string) => (...args: ReadonlyArray<unknown>) => void
}

export interface MountedSubject {
  readonly commands?: Readonly<Record<string, (...args: ReadonlyArray<Json>) => unknown>>
  readonly unmount?: () => void | Promise<void>
}

export type Subject = (context: SubjectContext) => MountedSubject | void | Promise<MountedSubject | void>

export type Subjects = Readonly<Record<string, Subject>>

export interface LogEntry {
  readonly kind: "callback" | "result" | "error"
  readonly name: string
  readonly values: ReadonlyArray<Json>
}

export interface ProbeReading {
  readonly kind: Probe["kind"]
  readonly selector: string
  readonly items: ReadonlyArray<string>
}

export interface Snapshot {
  readonly dom: ReadonlyArray<string>
  readonly focus: string | null
  readonly log: ReadonlyArray<LogEntry>
  readonly probes: ReadonlyArray<ProbeReading>
}

export type StepStatus = "done" | "no-target" | "hidden" | "no-command"

export type MismatchKind = "dom" | "focus" | "callbacks" | "target" | "drawn"

export interface Mismatch {
  readonly step: number
  readonly action: string
  readonly kinds: ReadonlyArray<MismatchKind>
  readonly diff: string
}

export const builtInIgnores: ReadonlyArray<IgnoreRule> = [
  { kind: "element", selector: "head, script, style, link, template, noscript", reason: "not rendered content" }
]

export const defaultCompareOptions: CompareOptions = {
  includeClass: false,
  includeStyle: false,
  generatedIds: [":r[0-9a-z]+:", "«r[0-9a-z]+»", "_r_[0-9a-z]+_"]
}

export const describeTarget = (target: Target): string =>
  typeof target === "string" ? target : `${target.query} [${target.index}]`

export const describeStep = (step: Step): string => {
  switch (step.type) {
    case "click":
      return `click ${describeTarget(step.target)}${step.button === undefined || step.button === "left" ? "" : ` (${step.button})`}`
    case "dblclick":
    case "hover":
    case "focus":
      return `${step.type} ${describeTarget(step.target)}`
    case "blur":
      return "blur"
    case "key":
      return `key ${step.key}`
    case "type":
      return `type ${JSON.stringify(step.text)}${step.target === undefined ? "" : ` into ${describeTarget(step.target)}`}`
    case "drag":
      return `drag ${describeTarget(step.target)} by ${step.by.x},${step.by.y}`
    case "pointer":
      return step.action === "down"
        ? `pointer down on ${describeTarget(step.target)}`
        : step.action === "move"
          ? `pointer move by ${step.by.x},${step.by.y}`
          : "pointer up"
    case "resize":
      return `resize to ${step.width}x${step.height}`
    case "clock":
      return `clock +${step.ms} ms`
    case "wait":
      return `wait ${step.ms} ms`
    case "call":
      return `call ${step.command}(${(step.args ?? []).map((value) => JSON.stringify(value)).join(", ")})`
  }
}
