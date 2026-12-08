import path from "node:path"
import { build } from "vite"
import { launchChromium } from "../shared/chromium.ts"
import { buildPages } from "../shared/pages.ts"
import { serveStatic } from "../shared/serve.ts"
import { summarize } from "../shared/stats.ts"
import { bundleSize } from "./size.ts"
import { invalidPlan } from "./types.ts"
import type { BenchPlan, BenchResult, BundleSize, CaseResult, RunSample, SideMeasure } from "./types.ts"

export interface BenchRunOptions {
  readonly root: string
  readonly pagesDir: string
  readonly original: string
  readonly port: string
  readonly consumerOriginal: string
  readonly consumerPort: string
  readonly plan: BenchPlan
  readonly serverPort: number
  readonly outDir: string
}

type SideName = "original" | "port"

const emptyBundle: BundleSize = { files: 0, bytes: 0, gzipBytes: 0 }

const buildConsumer = async (root: string, entry: string, outDir: string): Promise<BundleSize> => {
  await build({
    configFile: false,
    root,
    logLevel: "warn",
    publicDir: false,
    resolve: { dedupe: ["react", "react-dom", "effect"] },
    oxc: { jsx: { runtime: "automatic", importSource: "react" } },
    build: {
      outDir,
      emptyOutDir: true,
      minify: true,
      sourcemap: false,
      target: "es2023",
      modulePreload: false,
      reportCompressedSize: false,
      rollupOptions: { input: entry }
    }
  })
  return bundleSize(outDir)
}

const firstLine = (message: string): string => message.split("\n")[0] ?? message

export const measureOf = (samples: ReadonlyArray<RunSample>): SideMeasure => ({
  samples,
  time: summarize(samples.map((sample) => sample.ms)),
  longTasks: samples.reduce((sum, sample) => sum + sample.longTasks, 0),
  runsWithLongTasks: samples.filter((sample) => sample.longTasks > 0).length,
  longestTaskMs: samples.reduce((longest, sample) => Math.max(longest, sample.longTaskMs), 0)
})

export const runBench = async (options: BenchRunOptions): Promise<BenchResult> => {
  const problems = invalidPlan(options.plan)
  if (problems.length > 0) {
    return { chromium: "not started", runs: options.plan.runs, bundles: { original: emptyBundle, port: emptyBundle }, cases: [], problems }
  }
  const bundles = {
    original: await buildConsumer(options.root, options.consumerOriginal, path.join(options.outDir, "consumer-original")),
    port: await buildConsumer(options.root, options.consumerPort, path.join(options.outDir, "consumer-port"))
  }
  const pagesOut = path.join(options.outDir, "pages")
  await buildPages({
    root: options.root,
    pagesDir: options.pagesDir,
    pages: ["bench.html"],
    outDir: pagesOut,
    minify: true,
    alias: { "bench-sides/original": options.original, "bench-sides/port": options.port }
  })
  const server = await serveStatic(pagesOut, options.serverPort)
  const cases: Array<CaseResult> = []
  let chromiumVersion = "not started"
  try {
    const browser = await launchChromium()
    try {
      chromiumVersion = browser.version()
      const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
      const runOnce = async (side: SideName, name: string): Promise<RunSample> => {
        const page = await context.newPage()
        try {
          await page.goto(`${server.origin}/bench.html?side=${side}`)
          await page.waitForFunction(() => window.__bench !== undefined)
          const sample = await page.evaluate((caseName) => window.__bench?.run(caseName), name)
          if (sample === undefined || "error" in sample) {
            throw new Error(sample === undefined ? "the bench page has no runtime" : sample.error)
          }
          return sample
        } finally {
          await page.close()
        }
      }
      for (const entry of options.plan.cases) {
        const samples: Record<SideName, Array<RunSample>> = { original: [], port: [] }
        try {
          for (let run = 0; run < options.plan.runs; run += 1) {
            const order: ReadonlyArray<SideName> = run % 2 === 0 ? ["original", "port"] : ["port", "original"]
            for (const side of order) {
              samples[side].push(await runOnce(side, entry.name))
            }
          }
          cases.push({
            name: entry.name,
            note: entry.note ?? null,
            original: measureOf(samples.original),
            port: measureOf(samples.port)
          })
        } catch (error) {
          problems.push(`${entry.name}: ${firstLine(error instanceof Error ? error.message : String(error))}`)
        }
      }
      await context.close()
    } finally {
      await browser.close()
    }
  } finally {
    await server.close()
  }
  return { chromium: chromiumVersion, runs: options.plan.runs, bundles, cases, problems }
}
