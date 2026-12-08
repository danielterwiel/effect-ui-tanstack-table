import { createTwoFilesPatch } from "diff"
import { comparePngSources } from "./drawn.ts"
import { focusMarker } from "./normalize.ts"
import type { IgnoreRule, Json, LogEntry, MismatchKind, Probe, Snapshot, StepStatus } from "./types.ts"

export interface Observation {
  readonly status: StepStatus
  readonly snapshot: Snapshot
}

export interface Difference {
  readonly kinds: ReadonlyArray<MismatchKind>
  readonly diff: string
}

const patch = (label: string, original: ReadonlyArray<string>, port: ReadonlyArray<string>): string =>
  createTwoFilesPatch(`original ${label}`, `port ${label}`, `${original.join("\n")}\n`, `${port.join("\n")}\n`, "", "", {
    context: 3
  })
    .split("\n")
    .filter((line) => !line.startsWith("Index:") && !line.startsWith("====="))
    .join("\n")
    .trimEnd()

const withoutFocus = (lines: ReadonlyArray<string>): Array<string> =>
  lines.map((line) => (line.endsWith(focusMarker) ? line.slice(0, -focusMarker.length) : line))

const sameLines = (left: ReadonlyArray<string>, right: ReadonlyArray<string>): boolean =>
  left.length === right.length && left.every((line, index) => line === right[index])

export const logLines = (log: ReadonlyArray<LogEntry>, ignore: ReadonlyArray<IgnoreRule>): Array<string> =>
  log.flatMap((entry) => {
    if (entry.kind === "error") {
      return [`${entry.name}`]
    }
    if (entry.kind === "result") {
      const hidden = ignore.some((rule) => rule.kind === "command-result" && rule.command === entry.name)
      return [`${entry.name} returned ${hidden ? "(ignored)" : JSON.stringify(entry.values[0] ?? null)}`]
    }
    if (ignore.some((rule) => rule.kind === "callback" && rule.callback === entry.name)) {
      return []
    }
    const values = entry.values.map((value: Json, index) =>
      ignore.some((rule) => rule.kind === "callback-argument" && rule.callback === entry.name && rule.index === index)
        ? "(ignored)"
        : JSON.stringify(value)
    )
    return [`${entry.name}(${values.join(", ")})`]
  })

const errorLines = (log: ReadonlyArray<LogEntry>): Array<string> =>
  log.filter((entry) => entry.kind === "error").map((entry) => `${entry.name}: ${JSON.stringify(entry.values[0] ?? null)}`)

export const compareObservations = (
  original: Observation,
  port: Observation,
  ignore: ReadonlyArray<IgnoreRule>,
  probes: ReadonlyArray<Probe>
): Difference | undefined => {
  const kinds: Array<MismatchKind> = []
  const parts: Array<string> = []

  if (original.status !== port.status) {
    kinds.push("target")
    parts.push(`step outcome: original ${original.status}, port ${port.status}`)
  }

  const structural = !sameLines(withoutFocus(original.snapshot.dom), withoutFocus(port.snapshot.dom))
  const focusDiffers = original.snapshot.focus !== port.snapshot.focus
  if (structural) {
    kinds.push("dom")
  }
  if (focusDiffers) {
    kinds.push("focus")
  }
  if (structural || focusDiffers) {
    parts.push(`focus: original ${original.snapshot.focus ?? "(nothing)"}, port ${port.snapshot.focus ?? "(nothing)"}`)
    if (!sameLines(original.snapshot.dom, port.snapshot.dom)) {
      parts.push(patch("DOM", original.snapshot.dom, port.snapshot.dom))
    }
  }

  const originalLog = logLines(original.snapshot.log, ignore)
  const portLog = logLines(port.snapshot.log, ignore)
  if (!sameLines(originalLog, portLog)) {
    kinds.push("callbacks")
    parts.push(patch("callbacks", originalLog, portLog))
    const errors = [
      ...errorLines(original.snapshot.log).map((line) => `original ${line}`),
      ...errorLines(port.snapshot.log).map((line) => `port ${line}`)
    ]
    if (errors.length > 0) {
      parts.push(errors.join("\n"))
    }
  }

  const drawn: Array<string> = []
  probes.forEach((probe, index) => {
    const left = original.snapshot.probes[index]?.items ?? []
    const right = port.snapshot.probes[index]?.items ?? []
    if (left.length !== right.length) {
      drawn.push(`${probe.kind} ${probe.selector}: original has ${left.length} element(s), port has ${right.length}`)
      return
    }
    left.forEach((item, position) => {
      const other = right[position] ?? ""
      if (probe.kind === "svg") {
        if (item !== other) {
          drawn.push(patch(`svg ${probe.selector} [${position}]`, item.split("\n"), other.split("\n")))
        }
        return
      }
      const compared = comparePngSources(item, other, probe.threshold ?? 0)
      if ("error" in compared) {
        drawn.push(`${probe.kind} ${probe.selector} [${position}]: cannot read the pixels: ${compared.error}`)
      } else if (compared.sizeMismatch || compared.different > (probe.maxDifferentPixels ?? 0)) {
        drawn.push(
          `${probe.kind} ${probe.selector} [${position}]: ${compared.different} of ${compared.width * compared.height} pixels differ${
            compared.sizeMismatch ? " (the sizes differ)" : ""
          }`
        )
      }
    })
  })
  if (drawn.length > 0) {
    kinds.push("drawn")
    parts.push(drawn.join("\n"))
  }

  return kinds.length === 0 ? undefined : { kinds, diff: parts.join("\n\n") }
}
