import path from "node:path"
import fc from "fast-check"
import type { Browser, BrowserContext, Page } from "playwright"
import { launchChromium } from "../../scripts/shared/chromium.ts"
import { buildPages } from "../../scripts/shared/pages.ts"
import { serveStatic } from "../../scripts/shared/serve.ts"
import { compareObservations } from "./compare.ts"
import type { Observation } from "./compare.ts"
import type { NormalizeOptions } from "./normalize.ts"
import { applyStep, invalidSteps } from "./steps.ts"
import type { PointerPosition } from "./steps.ts"
import { builtInIgnores, defaultCompareOptions, describeStep } from "./types.ts"
import type {
  ClockMode,
  CompareOptions,
  GeneratedScenario,
  IgnoreRule,
  Mismatch,
  OracleSuite,
  Probe,
  ScenarioBase,
  Snapshot,
  Step,
  StepStatus
} from "./types.ts"

export const defaultSeed = 20261208
const frozenStart = new Date("2026-01-01T00:00:00.000Z")
const frozenPause = new Date("2026-01-01T00:01:00.000Z")
const quietRounds = 20

export interface OracleRunOptions {
  readonly root: string
  readonly original: string
  readonly port: string
  readonly suite: OracleSuite
  readonly serverPort: number
  readonly outDir: string
  readonly seed?: number
}

export interface ScenarioResult {
  readonly name: string
  readonly subject: string
  readonly clock: ClockMode
  readonly steps: number
  readonly stepsCompared: number
  readonly mismatch: Mismatch | null
}

export interface GeneratedResult {
  readonly name: string
  readonly subject: string
  readonly clock: ClockMode
  readonly seed: number
  readonly path: string | null
  readonly sequencesRequested: number
  readonly sequencesRun: number
  readonly longestSequence: number
  readonly stepsCompared: number
  readonly shrinks: number
  readonly counterexample: ReadonlyArray<string> | null
  readonly mismatch: Mismatch | null
}

export interface OracleResult {
  readonly chromium: string
  readonly options: CompareOptions
  readonly ignore: ReadonlyArray<IgnoreRule>
  readonly builtInIgnore: ReadonlyArray<IgnoreRule>
  readonly scenarios: ReadonlyArray<ScenarioResult>
  readonly generated: ReadonlyArray<GeneratedResult>
  readonly problems: ReadonlyArray<string>
  readonly totals: {
    readonly handWritten: number
    readonly generatedSequences: number
    readonly stepsCompared: number
    readonly mismatches: number
  }
}

interface Side {
  readonly name: "original" | "port"
  readonly context: BrowserContext
  readonly page: Page
  readonly pointer: PointerPosition
}

interface SequenceOutcome {
  readonly stepsCompared: number
  readonly mismatch: Mismatch | null
}

class OracleProblem extends Error {}

const observe = async (
  side: Side,
  status: StepStatus,
  mode: ClockMode,
  options: NormalizeOptions,
  probes: ReadonlyArray<Probe>
): Promise<Observation> => {
  const encoded = [JSON.stringify(options), JSON.stringify(probes)] as const
  const read = async (): Promise<Snapshot | undefined> => {
    const taken = await side.page.evaluate(([normalize, wanted]) => window.__oracle?.snapshotEncoded(normalize, wanted), encoded)
    return taken === undefined ? undefined : (JSON.parse(taken) as Snapshot)
  }
  const settle = (): Promise<void> => side.page.evaluate((clock) => window.__oracle?.settle(clock), mode)
  await settle()
  let snapshot = await read()
  for (let round = 0; round < quietRounds && snapshot !== undefined; round += 1) {
    await settle()
    const next = await read()
    if (next === undefined) {
      break
    }
    const quiet = next.log.length === 0 && next.dom.length === snapshot.dom.length && next.dom.every((line, index) => line === snapshot?.dom[index])
    snapshot = { dom: next.dom, focus: next.focus, log: [...snapshot.log, ...next.log], probes: next.probes }
    if (quiet) {
      break
    }
  }
  if (snapshot === undefined) {
    throw new OracleProblem(`the ${side.name} page lost its runtime`)
  }
  const screenshots = await Promise.all(
    probes.map(async (probe, index) => {
      const reading = snapshot.probes[index]
      if (probe.kind !== "screenshot" || reading === undefined) {
        return reading
      }
      const locators = await side.page.locator(probe.selector).all()
      const items = await Promise.all(
        locators.map(async (locator) => (await locator.screenshot({ animations: "disabled", caret: "hide" })).toString("base64"))
      )
      return { ...reading, items }
    })
  )
  return { status, snapshot: { ...snapshot, probes: screenshots.flatMap((reading) => (reading === undefined ? [] : [reading])) } }
}

const runSequence = async (
  browser: Browser,
  origin: string,
  base: ScenarioBase,
  steps: ReadonlyArray<Step>,
  options: NormalizeOptions
): Promise<SequenceOutcome> => {
  const mode = base.clock ?? "real"
  const probes = base.probes ?? []
  const open = async (name: Side["name"]): Promise<Side> => {
    const context = await browser.newContext({ viewport: base.viewport ?? { width: 1024, height: 768 } })
    const page = await context.newPage()
    if (mode === "frozen") {
      await page.clock.install({ time: frozenStart })
    }
    await page.goto(`${origin}/side.html?side=${name}`)
    await page.waitForFunction(() => window.__oracle !== undefined)
    if (mode === "frozen") {
      await page.clock.pauseAt(frozenPause)
    }
    const mounted = await page.evaluate(([subject, params]) => window.__oracle?.mountEncoded(subject, params), [
      base.subject,
      JSON.stringify(base.params ?? null)
    ] as const)
    if (mounted !== "mounted") {
      await context.close()
      throw new OracleProblem(`${base.name}: the ${name} side has no subject named "${base.subject}"`)
    }
    return { name, context, page, pointer: { x: 0, y: 0 } }
  }
  const sides = await Promise.all([open("original"), open("port")])
  const [original, port] = sides
  try {
    const compare = async (statuses: readonly [StepStatus, StepStatus], step: number, action: string): Promise<Mismatch | null> => {
      const [left, right] = await Promise.all([
        observe(original, statuses[0], mode, options, probes),
        observe(port, statuses[1], mode, options, probes)
      ])
      const difference = compareObservations(left, right, options.ignore, probes)
      return difference === undefined ? null : { step, action, kinds: difference.kinds, diff: difference.diff }
    }
    const afterMount = await compare(["done", "done"], 0, "mount")
    if (afterMount !== null) {
      return { stepsCompared: 0, mismatch: afterMount }
    }
    let stepsCompared = 0
    for (const [index, step] of steps.entries()) {
      const statuses = await Promise.all([applyStep(original.page, step, original.pointer), applyStep(port.page, step, port.pointer)])
      const mismatch = await compare(statuses, index + 1, describeStep(step))
      stepsCompared += 1
      if (mismatch !== null) {
        return { stepsCompared, mismatch }
      }
    }
    return { stepsCompared, mismatch: null }
  } finally {
    await Promise.all(
      sides.map(async (side) => {
        await side.page.evaluate(() => window.__oracle?.unmount()).catch(() => undefined)
        await side.context.close()
      })
    )
  }
}

const runGenerated = async (
  browser: Browser,
  origin: string,
  scenario: GeneratedScenario,
  options: NormalizeOptions,
  fallbackSeed: number
): Promise<GeneratedResult> => {
  const seed = scenario.seed ?? fallbackSeed
  let sequencesRun = 0
  let longestSequence = 0
  let stepsCompared = 0
  let lastFailure: { readonly steps: ReadonlyArray<Step>; readonly mismatch: Mismatch } | undefined
  const property = fc.asyncProperty(
    fc.array(fc.constantFrom(...scenario.alphabet), { minLength: 1, maxLength: scenario.maxLength }),
    async (steps) => {
      const outcome = await runSequence(browser, origin, scenario, steps, options)
      sequencesRun += 1
      longestSequence = Math.max(longestSequence, steps.length)
      stepsCompared += outcome.stepsCompared
      if (outcome.mismatch !== null) {
        lastFailure = { steps, mismatch: outcome.mismatch }
        return false
      }
      return true
    }
  )
  const details = await fc.check(property, { seed, numRuns: scenario.sequences, endOnFailure: false })
  const counterexample = details.failed ? (details.counterexample?.[0] ?? null) : null
  let mismatch: Mismatch | null = null
  if (counterexample !== null) {
    const same =
      lastFailure !== undefined && JSON.stringify(lastFailure.steps) === JSON.stringify(counterexample) ? lastFailure : undefined
    mismatch = same?.mismatch ?? (await runSequence(browser, origin, scenario, counterexample, options)).mismatch
  }
  return {
    name: scenario.name,
    subject: scenario.subject,
    clock: scenario.clock ?? "real",
    seed,
    path: details.failed ? details.counterexamplePath : null,
    sequencesRequested: scenario.sequences,
    sequencesRun,
    longestSequence,
    stepsCompared,
    shrinks: details.numShrinks,
    counterexample: counterexample === null ? null : counterexample.map(describeStep),
    mismatch
  }
}

export const validateSuite = (suite: OracleSuite): Array<string> => {
  const problems: Array<string> = []
  if (suite.scenarios.length === 0 && suite.generated.length === 0) {
    problems.push("the suite has no scenario, so nothing was compared")
  }
  for (const scenario of suite.scenarios) {
    problems.push(...invalidSteps(scenario, scenario.steps))
  }
  for (const scenario of suite.generated) {
    problems.push(...invalidSteps(scenario, scenario.alphabet))
    if (scenario.alphabet.length === 0) {
      problems.push(`${scenario.name}: the alphabet is empty`)
    }
    if (scenario.sequences < 1 || scenario.maxLength < 1) {
      problems.push(`${scenario.name}: sequences and maxLength must be at least 1`)
    }
  }
  for (const rule of suite.ignore) {
    if (rule.reason.trim() === "") {
      problems.push(`an ignore rule of kind ${rule.kind} has no reason`)
    }
  }
  const names = [...suite.scenarios, ...suite.generated].map((scenario) => scenario.name)
  for (const name of new Set(names.filter((candidate, index) => names.indexOf(candidate) !== index))) {
    problems.push(`two scenarios are named "${name}"`)
  }
  return problems
}

export const runOracle = async (run: OracleRunOptions): Promise<OracleResult> => {
  const compareOptions: CompareOptions = { ...defaultCompareOptions, ...run.suite.options }
  const options: NormalizeOptions = { ...compareOptions, ignore: [...builtInIgnores, ...run.suite.ignore] }
  const problems = validateSuite(run.suite)
  const scenarios: Array<ScenarioResult> = []
  const generated: Array<GeneratedResult> = []
  let chromiumVersion = "not started"

  if (problems.length === 0) {
    await buildPages({
      root: run.root,
      pagesDir: path.join(run.root, "oracle/kit/page"),
      pages: ["index.html", "side.html"],
      outDir: run.outDir,
      alias: { "oracle-subjects/original": run.original, "oracle-subjects/port": run.port }
    })
    const server = await serveStatic(run.outDir, run.serverPort)
    try {
      const browser = await launchChromium()
      try {
        chromiumVersion = browser.version()
        for (const scenario of run.suite.scenarios) {
          try {
            const outcome = await runSequence(browser, server.origin, scenario, scenario.steps, options)
            scenarios.push({
              name: scenario.name,
              subject: scenario.subject,
              clock: scenario.clock ?? "real",
              steps: scenario.steps.length,
              stepsCompared: outcome.stepsCompared,
              mismatch: outcome.mismatch
            })
          } catch (error) {
            problems.push(`${scenario.name}: ${error instanceof Error ? error.message : String(error)}`)
          }
        }
        for (const scenario of run.suite.generated) {
          try {
            generated.push(await runGenerated(browser, server.origin, scenario, options, run.seed ?? defaultSeed))
          } catch (error) {
            problems.push(`${scenario.name}: ${error instanceof Error ? error.message : String(error)}`)
          }
        }
      } finally {
        await browser.close()
      }
    } finally {
      await server.close()
    }
  }

  return {
    chromium: chromiumVersion,
    options: compareOptions,
    ignore: run.suite.ignore,
    builtInIgnore: builtInIgnores,
    scenarios,
    generated,
    problems,
    totals: {
      handWritten: scenarios.length,
      generatedSequences: generated.reduce((sum, result) => sum + result.sequencesRun, 0),
      stepsCompared:
        scenarios.reduce((sum, result) => sum + result.stepsCompared, 0) + generated.reduce((sum, result) => sum + result.stepsCompared, 0),
      mismatches:
        scenarios.filter((result) => result.mismatch !== null).length + generated.filter((result) => result.mismatch !== null).length
    }
  }
}
