import { spawn } from "node:child_process"
import { randomUUID } from "node:crypto"

export const alarmSeconds = 45

export interface BrowserCall {
  readonly ok: boolean
  readonly output: string
}

export const freshSessionName = (prefix: string): string =>
  `${prefix.replace(/[^\p{L}\p{N}_-]+/gu, "-")}-${randomUUID().slice(0, 8)}`

export const wrappedCommand = (session: string, args: ReadonlyArray<string>): Array<string> => [
  "perl",
  "-e",
  `alarm ${alarmSeconds}; exec @ARGV`,
  "agent-browser",
  "--session",
  session,
  ...args
]

export const refusal = (args: ReadonlyArray<string>): string | null => {
  if (args.includes("--all")) {
    return "refused: --all would touch other sessions on this machine"
  }
  if (args.some((argument) => argument === "--session" || argument.startsWith("--session="))) {
    return "refused: the kit names the session itself"
  }
  return null
}

export const callAgentBrowser = (session: string, args: ReadonlyArray<string>): Promise<BrowserCall> =>
  new Promise((resolve) => {
    const refused = refusal(args)
    if (refused !== null) {
      resolve({ ok: false, output: refused })
      return
    }
    const [program = "perl", ...rest] = wrappedCommand(session, args)
    const child = spawn(program, rest, { stdio: ["ignore", "pipe", "pipe"] })
    let output = ""
    child.stdout.on("data", (chunk: Buffer) => {
      output += chunk.toString("utf8")
    })
    child.stderr.on("data", (chunk: Buffer) => {
      output += chunk.toString("utf8")
    })
    child.on("error", (error) => {
      resolve({ ok: false, output: error.message })
    })
    child.on("close", (status, signal) => {
      resolve(
        signal === "SIGALRM"
          ? { ok: false, output: `agent-browser ${args.join(" ")} did not finish in ${alarmSeconds} seconds` }
          : { ok: status === 0, output: output.trim() }
      )
    })
  })
