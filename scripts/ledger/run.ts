import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { compareRun, verdictPasses } from "./compare.ts"
import type { Verdict } from "./compare.ts"
import { loadLedger } from "./load.ts"
import { ledgerFileName } from "./model.ts"
import type { Ledger, RunRecord } from "./model.ts"
import { readmeProblem } from "./readme.ts"
import { renderLedgerProblems, renderVerdict } from "./report.ts"
import { runFileVariable } from "./reporter.ts"

export interface LedgerRunOptions {
  readonly root: string
  readonly showVitest: boolean
}

export interface LedgerRunResult {
  readonly passed: boolean
  readonly text: string
  readonly ledger: Ledger
  readonly verdict: Verdict | undefined
  readonly vitestArguments: ReadonlyArray<string>
}

const reporterFile = path.join(path.dirname(fileURLToPath(import.meta.url)), "reporter.ts")

export const runFile = ".cache/test/run.json"

export const vitestArguments = (): Array<string> => ["run", "--reporter=default", `--reporter=${reporterFile}`, "--allowOnly=false"]

const readOptional = (file: string): string | undefined => (existsSync(file) ? readFileSync(file, "utf8") : undefined)

export const readLedger = (root: string): Ledger => loadLedger(readOptional(path.join(root, ledgerFileName)))

const withoutVitestVariables = (environment: NodeJS.ProcessEnv): NodeJS.ProcessEnv =>
  Object.fromEntries(Object.entries(environment).filter(([name]) => !name.startsWith("VITEST")))

export const runLedgeredTests = (options: LedgerRunOptions): LedgerRunResult => {
  const used = vitestArguments()
  const ledger = readLedger(options.root)
  if (ledger.problems.length > 0) {
    return {
      passed: false,
      text: `test: FAIL; ${ledgerFileName} is not valid, so no test was run\n${renderLedgerProblems(ledger.problems)}`,
      ledger,
      verdict: undefined,
      vitestArguments: used
    }
  }
  const output = path.join(options.root, runFile)
  mkdirSync(path.dirname(output), { recursive: true })
  rmSync(output, { force: true })
  spawnSync(process.execPath, [path.join(options.root, "node_modules/vitest/vitest.mjs"), ...used], {
    cwd: options.root,
    stdio: options.showVitest ? "inherit" : "ignore",
    env: { ...withoutVitestVariables(process.env), [runFileVariable]: output }
  })
  if (!existsSync(output)) {
    return {
      passed: false,
      text: "test: FAIL; vitest wrote no result, see its output above",
      ledger,
      verdict: undefined,
      vitestArguments: used
    }
  }
  const record = JSON.parse(readFileSync(output, "utf8")) as RunRecord
  const verdict = compareRun(record, ledger.entries)
  const readme = readmeProblem(readOptional(path.join(options.root, "README.md")), ledger.entries)
  return {
    passed: verdictPasses(verdict) && readme === undefined,
    text: renderVerdict(verdict, ledger.entries, readme),
    ledger,
    verdict,
    vitestArguments: used
  }
}
