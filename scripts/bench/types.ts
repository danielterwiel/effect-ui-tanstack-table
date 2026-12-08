import type { Summary } from "../shared/stats.ts"

export const minimumRuns = 10

export interface BenchCase {
  readonly name: string
  readonly note?: string
}

export interface BenchPlan {
  readonly runs: number
  readonly cases: ReadonlyArray<BenchCase>
}

export type BenchCases = Readonly<Record<string, (root: HTMLElement) => void | Promise<void>>>

export interface RunSample {
  readonly ms: number
  readonly longTasks: number
  readonly longTaskMs: number
}

export interface SideMeasure {
  readonly samples: ReadonlyArray<RunSample>
  readonly time: Summary
  readonly longTasks: number
  readonly runsWithLongTasks: number
  readonly longestTaskMs: number
}

export interface CaseResult {
  readonly name: string
  readonly note: string | null
  readonly original: SideMeasure
  readonly port: SideMeasure
}

export interface BundleSize {
  readonly files: number
  readonly bytes: number
  readonly gzipBytes: number
}

export interface BenchResult {
  readonly chromium: string
  readonly runs: number
  readonly bundles: { readonly original: BundleSize; readonly port: BundleSize }
  readonly cases: ReadonlyArray<CaseResult>
  readonly problems: ReadonlyArray<string>
}

export const invalidPlan = (plan: BenchPlan): Array<string> => {
  const problems: Array<string> = []
  if (!Number.isInteger(plan.runs) || plan.runs < minimumRuns) {
    problems.push(`bench/cases.ts: runs must be a whole number of at least ${minimumRuns}, got ${plan.runs}`)
  }
  if (plan.cases.length === 0) {
    problems.push("bench/cases.ts declares no case")
  }
  if (plan.cases[0] !== undefined && plan.cases[0].name !== "first mount") {
    problems.push('bench/cases.ts: the first case must be named "first mount"')
  }
  const names = plan.cases.map((entry) => entry.name)
  for (const name of new Set(names.filter((candidate, index) => names.indexOf(candidate) !== index))) {
    problems.push(`bench/cases.ts: two cases are named "${name}"`)
  }
  return problems
}
