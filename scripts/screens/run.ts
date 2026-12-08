import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs"
import path from "node:path"
import { buildPages } from "../shared/pages.ts"
import { serveStatic } from "../shared/serve.ts"
import { callAgentBrowser, freshSessionName } from "./agent-browser.ts"
import { diffFiles } from "./diff.ts"
import { invalidStates, maxEvidenceBytes, slug } from "./types.ts"
import type { DemoState, PairResult, ScreensResult } from "./types.ts"

export interface ScreensRunOptions {
  readonly root: string
  readonly pagesDir: string
  readonly original: string
  readonly port: string
  readonly states: ReadonlyArray<DemoState>
  readonly serverPort: number
  readonly outDir: string
  readonly evidenceDir: string
  readonly sessionPrefix: string
}

export const defaultViewport = { width: 1280, height: 720 }

const evidenceFile = /\.(original|port|diff)\.png$/

const twoFrames = "new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))"

const capture = async (origin: string, state: DemoState, side: "original" | "port", file: string, sessionPrefix: string): Promise<void> => {
  const session = freshSessionName(sessionPrefix)
  const call = async (...args: ReadonlyArray<string>): Promise<void> => {
    const result = await callAgentBrowser(session, args)
    if (!result.ok) {
      throw new Error(`agent-browser ${args.join(" ")} failed on the ${side} side: ${result.output}`)
    }
  }
  const viewport = state.viewport ?? defaultViewport
  try {
    await call("open")
    await call("set", "viewport", String(viewport.width), String(viewport.height), "1")
    await call("open", `${origin}/side.html?side=${side}&freeze=${state.freeze === false ? "0" : "1"}`)
    await call("wait", "--fn", "window.__demoReady === true")
    for (const step of state.steps) {
      await call(...step)
    }
    await call("eval", twoFrames)
    await call("screenshot", ...(state.fullPage === true ? ["--full"] : []), file)
  } finally {
    await callAgentBrowser(session, ["close"])
  }
}

export const runScreens = async (options: ScreensRunOptions): Promise<ScreensResult> => {
  const problems = invalidStates(options.states)
  const pairs: Array<PairResult> = []
  if (problems.length > 0) {
    return { pairs, problems, worst: null }
  }
  mkdirSync(options.evidenceDir, { recursive: true })
  for (const entry of readdirSync(options.evidenceDir)) {
    if (evidenceFile.test(entry)) {
      rmSync(path.join(options.evidenceDir, entry))
    }
  }
  await buildPages({
    root: options.root,
    pagesDir: options.pagesDir,
    pages: ["index.html", "side.html"],
    outDir: options.outDir,
    alias: { "demo-sides/original": options.original, "demo-sides/port": options.port }
  })
  const server = await serveStatic(options.outDir, options.serverPort)
  try {
    for (const state of options.states) {
      const name = slug(state.name)
      const files = {
        original: path.join(options.evidenceDir, `${name}.original.png`),
        port: path.join(options.evidenceDir, `${name}.port.png`),
        diff: path.join(options.evidenceDir, `${name}.diff.png`)
      }
      try {
        await capture(server.origin, state, "original", files.original, options.sessionPrefix)
        await capture(server.origin, state, "port", files.port, options.sessionPrefix)
        if (!existsSync(files.original) || !existsSync(files.port)) {
          throw new Error("agent-browser reported success but wrote no screenshot")
        }
        const diff = diffFiles(files.original, files.port, files.diff)
        for (const file of Object.values(files)) {
          if (statSync(file).size > maxEvidenceBytes) {
            problems.push(`${state.name}: ${path.basename(file)} is larger than 2 MB; use a smaller viewport`)
          }
        }
        const allowedPercent = state.allow?.percent ?? 0
        pairs.push({
          state: state.name,
          original: path.basename(files.original),
          port: path.basename(files.port),
          diff: path.basename(files.diff),
          width: diff.width,
          height: diff.height,
          differentPixels: diff.differentPixels,
          percent: diff.percent,
          sizeMismatch: diff.sizeMismatch,
          allowedPercent,
          allowedReason: state.allow?.reason ?? null,
          withinAllowance: !diff.sizeMismatch && diff.percent <= allowedPercent
        })
      } catch (error) {
        problems.push(`${state.name}: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
  } finally {
    await server.close()
  }
  const worst = pairs.reduce<PairResult | null>((current, pair) => (current === null || pair.percent > current.percent ? pair : current), null)
  return { pairs, problems, worst }
}
