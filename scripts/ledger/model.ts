export const ledgerFileName = "known-failing.json"

export const knownFailingClasses = ["not-yet-ported", "no-equivalent-in-effect-ui", "timing-differs", "other"] as const

export type KnownFailingClass = (typeof knownFailingClasses)[number]

export interface LedgerEntry {
  readonly index: number
  readonly file: string
  readonly titles: ReadonlyArray<string>
  readonly occurrence: number
  readonly class: KnownFailingClass
  readonly reason: string
}

export interface LedgerProblem {
  readonly entry: number | null
  readonly detail: string
}

export const problemPlace = (problem: LedgerProblem): string => (problem.entry === null ? "" : `tests[${problem.entry}]`)

export interface Ledger {
  readonly entries: ReadonlyArray<LedgerEntry>
  readonly problems: ReadonlyArray<LedgerProblem>
}

export type TestState = "passed" | "failed" | "skipped" | "pending"

export interface RecordedTest {
  readonly titles: ReadonlyArray<string>
  readonly state: TestState
  readonly message: string | null
  readonly hookFailure: string | null
}

export interface RecordedModule {
  readonly file: string
  readonly project: string
  readonly errors: ReadonlyArray<string>
  readonly tests: ReadonlyArray<RecordedTest>
}

export interface RunRecord {
  readonly reason: "passed" | "failed" | "interrupted"
  readonly unhandledErrors: ReadonlyArray<string>
  readonly modules: ReadonlyArray<RecordedModule>
}

export const separator = " › "

export const entryName = (entry: Pick<LedgerEntry, "file" | "titles" | "occurrence">): string =>
  `${entry.file}${separator}${chainName(entry)}`

export const chainName = (entry: Pick<LedgerEntry, "titles" | "occurrence">): string =>
  `${entry.titles.join(separator)}${entry.occurrence > 1 ? ` (#${entry.occurrence})` : ""}`
