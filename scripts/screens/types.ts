export interface DemoState {
  readonly name: string
  readonly steps: ReadonlyArray<ReadonlyArray<string>>
  readonly viewport?: { readonly width: number; readonly height: number }
  readonly fullPage?: boolean
  readonly freeze?: boolean
  readonly allow?: { readonly percent: number; readonly reason: string }
}

export interface PairResult {
  readonly state: string
  readonly original: string
  readonly port: string
  readonly diff: string
  readonly width: number
  readonly height: number
  readonly differentPixels: number
  readonly percent: number
  readonly sizeMismatch: boolean
  readonly allowedPercent: number
  readonly allowedReason: string | null
  readonly withinAllowance: boolean
}

export interface ScreensResult {
  readonly pairs: ReadonlyArray<PairResult>
  readonly problems: ReadonlyArray<string>
  readonly worst: PairResult | null
}

export const allowedCommands: ReadonlyArray<string> = [
  "click",
  "dblclick",
  "hover",
  "focus",
  "press",
  "type",
  "fill",
  "keyboard",
  "check",
  "uncheck",
  "select",
  "scroll",
  "scrollintoview",
  "drag",
  "mouse",
  "wait",
  "eval",
  "set"
]

export const maxEvidenceBytes = 2 * 1024 * 1024

export const slug = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")

export const invalidStates = (states: ReadonlyArray<DemoState>): Array<string> => {
  const problems: Array<string> = []
  if (states.length === 0) {
    problems.push("demo/states.ts lists no state, so nothing was compared")
  }
  const slugs = states.map((state) => slug(state.name))
  for (const [index, state] of states.entries()) {
    const name = slugs[index] ?? ""
    if (name === "") {
      problems.push(`state ${index + 1} needs a name with letters or digits`)
    }
    if (slugs.indexOf(name) !== index) {
      problems.push(`two states are named "${state.name}" once reduced to a file name`)
    }
    if (state.allow !== undefined && (state.allow.reason.trim() === "" || !(state.allow.percent > 0 && state.allow.percent <= 100))) {
      problems.push(`${state.name}: allow needs a percent above 0 and a reason`)
    }
    for (const step of state.steps) {
      const command = step[0]
      if (command === undefined || !allowedCommands.includes(command)) {
        problems.push(`${state.name}: "${step.join(" ")}" is not a step the screenshot kit runs (allowed: ${allowedCommands.join(", ")})`)
      } else if (step.some((argument) => argument === "--all" || argument === "--session" || argument.startsWith("--session="))) {
        problems.push(`${state.name}: "${step.join(" ")}" may not pass --all or --session`)
      } else if (command === "set" && step[1] !== "viewport" && step[1] !== "media") {
        problems.push(`${state.name}: "${step.join(" ")}": only set viewport and set media are allowed`)
      }
    }
  }
  return problems
}
