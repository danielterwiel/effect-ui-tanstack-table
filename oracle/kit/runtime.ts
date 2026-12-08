import { normalizeDom, serializeSvg } from "./normalize.ts"
import type { NormalizeOptions } from "./normalize.ts"
import { serializeValue } from "./serialize.ts"
import type { ClockMode, Json, LogEntry, MountedSubject, Probe, ProbeReading, Snapshot, StepStatus, Subjects } from "./types.ts"

export interface OracleRuntime {
  readonly subjects: () => ReadonlyArray<string>
  readonly mount: (subject: string, params: Json) => Promise<"mounted" | "no-subject">
  readonly mountEncoded: (subject: string, encodedParams: string) => Promise<"mounted" | "no-subject">
  readonly snapshot: (options: NormalizeOptions, probes: ReadonlyArray<Probe>) => Snapshot
  readonly snapshotEncoded: (encodedOptions: string, encodedProbes: string) => string
  readonly call: (command: string, args: ReadonlyArray<Json>) => Promise<StepStatus>
  readonly callEncoded: (command: string, encodedArgs: string) => Promise<StepStatus>
  readonly settle: (mode: ClockMode) => Promise<void>
  readonly blur: () => void
  readonly unmount: () => Promise<void>
}

declare global {
  interface Window {
    __oracle?: OracleRuntime
  }
}

const macrotask = (): Promise<void> =>
  new Promise((resolve) => {
    const channel = new MessageChannel()
    channel.port1.onmessage = () => {
      channel.port1.close()
      resolve()
    }
    channel.port2.postMessage(0)
  })

const frame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()))

const messageOf = (reason: unknown): string => (reason instanceof Error ? `${reason.name}: ${reason.message}` : String(reason))

export const createRuntime = (subjects: Subjects, root: HTMLElement, view: Window & typeof globalThis): OracleRuntime => {
  let log: Array<LogEntry> = []
  let mounted: MountedSubject | undefined

  view.addEventListener("error", (event) => {
    log.push({ kind: "error", name: "uncaught", values: [messageOf(event.error ?? event.message)] })
  })
  view.addEventListener("unhandledrejection", (event) => {
    log.push({ kind: "error", name: "unhandled rejection", values: [messageOf(event.reason)] })
  })

  const readProbe = (probe: Probe, options: NormalizeOptions): ProbeReading => {
    const elements = Array.from(view.document.querySelectorAll(probe.selector))
    if (probe.kind === "svg") {
      return {
        kind: probe.kind,
        selector: probe.selector,
        items: elements.map((element) => serializeSvg(element, probe.precision, options.generatedIds))
      }
    }
    if (probe.kind === "canvas") {
      return {
        kind: probe.kind,
        selector: probe.selector,
        items: elements.map((element) => (element instanceof HTMLCanvasElement ? element.toDataURL("image/png") : "not a canvas"))
      }
    }
    return { kind: probe.kind, selector: probe.selector, items: [] }
  }

  const runtime: OracleRuntime = {
    subjects: () => Object.keys(subjects),
    mountEncoded: (name, encodedParams) => runtime.mount(name, JSON.parse(encodedParams)),
    snapshotEncoded: (encodedOptions, encodedProbes) =>
      JSON.stringify(runtime.snapshot(JSON.parse(encodedOptions), JSON.parse(encodedProbes))),
    callEncoded: (command, encodedArgs) => runtime.call(command, JSON.parse(encodedArgs)),
    mount: async (name, params) => {
      const subject = subjects[name]
      if (subject === undefined) {
        return "no-subject"
      }
      mounted =
        (await subject({
          root,
          params,
          callback:
            (callbackName) =>
            (...args) => {
              log.push({ kind: "callback", name: callbackName, values: args.map((value) => serializeValue(value)) })
            }
        })) ?? {}
      return "mounted"
    },
    snapshot: (options, probes) => {
      const normalized = normalizeDom(view.document.documentElement, options)
      const taken: Snapshot = {
        dom: normalized.lines,
        focus: normalized.focus,
        log,
        probes: probes.map((probe) => readProbe(probe, options))
      }
      log = []
      return taken
    },
    call: async (command, args) => {
      const run = mounted?.commands?.[command]
      if (run === undefined) {
        return "no-command"
      }
      const result = await run(...args)
      log.push({ kind: "result", name: command, values: [serializeValue(result)] })
      return "done"
    },
    settle: async (mode) => {
      if (mode === "real") {
        await frame()
      }
      await macrotask()
      await macrotask()
    },
    blur: () => {
      const active = view.document.activeElement
      if (active instanceof HTMLElement || active instanceof SVGElement) {
        active.blur()
      }
    },
    unmount: async () => {
      await mounted?.unmount?.()
      mounted = undefined
    }
  }
  return runtime
}
