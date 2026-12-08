import type { LedgerEntry } from "../ledger/model.ts"

export interface TestCase {
  readonly describes: ReadonlyArray<string>
  readonly title: string
  readonly line: number
  readonly skips: ReadonlyArray<string>
  readonly only: boolean
  readonly expects: number
  readonly cases: number
  readonly dynamicCases: boolean
  readonly runtimeSkips: number
  readonly body: string
}

export interface ParsedFile {
  readonly tests: ReadonlyArray<TestCase>
  readonly syntaxErrors: number
  readonly outside: string
}

export type OverrideKind = "adapted" | "not-applicable" | "not-exposed" | "fewer-expects"

export const notApplicableConcepts = [
  "strict-mode",
  "rules-of-hooks",
  "forward-ref",
  "react-version",
  "server-components",
  "nextjs",
  "react-only"
] as const

export type NotApplicableConcept = (typeof notApplicableConcepts)[number]

export interface Override {
  readonly index: number
  readonly kind: OverrideKind
  readonly file: string
  readonly describe: ReadonlyArray<string> | undefined
  readonly test: string | undefined
  readonly reason: string | undefined
  readonly concept: NotApplicableConcept | undefined
  readonly api: string | undefined
}

export type Status = "ported" | "adapted" | "not-applicable" | "not-exposed" | "missing"

export type ProblemKind =
  | "missing"
  | "skipped"
  | "only"
  | "fewer-expects"
  | "adapted-without-reason"
  | "stale-override"
  | "contradicted-override"
  | "invalid-override"
  | "syntax-error"
  | "no-originals"
  | "invalid-known-failing"
  | "known-failing-conflict"

export interface Problem {
  readonly kind: ProblemKind
  readonly file: string
  readonly test: string
  readonly detail: string
}

export interface TestResult {
  readonly describes: ReadonlyArray<string>
  readonly title: string
  readonly occurrence: number
  readonly upstreamLine: number
  readonly portLine: number | null
  readonly status: Status
  readonly reason: string | null
  readonly concept: string | null
  readonly api: string | null
  readonly bodyChanged: boolean | null
  readonly upstreamExpects: number
  readonly portExpects: number | null
  readonly fewerExpectsReason: string | null
  readonly skippedUpstream: boolean
  readonly knownFailing: ReadonlyArray<LedgerEntry>
}

export interface FileResult {
  readonly file: string
  readonly portFile: string | null
  readonly tests: ReadonlyArray<TestResult>
  readonly counts: Readonly<Record<Status, number>>
  readonly knownFailing: number
  readonly extraPortTests: number
  readonly upstreamLines: number
  readonly unchangedLines: number | null
  readonly outsideChanged: boolean | null
}

export interface SupportFileResult {
  readonly file: string
  readonly upstreamLines: number
  readonly unchangedLines: number
}

export interface PortOnlyFile {
  readonly file: string
  readonly tests: number
}

export interface Totals {
  readonly upstreamFiles: number
  readonly upstreamTests: number
  readonly ported: number
  readonly adapted: number
  readonly notApplicable: number
  readonly notExposed: number
  readonly missing: number
  readonly knownFailing: number
  readonly knownFailingEntries: number
  readonly knownFailingOutsideOriginals: number
  readonly skippedUpstream: number
  readonly fewerExpectsWithReason: number
  readonly extraPortTests: number
  readonly pairedUpstreamLines: number
  readonly pairedUnchangedLines: number
  readonly problems: number
}

export interface ParityReport {
  readonly upstreamDir: string
  readonly portDir: string
  readonly overridesFile: string
  readonly knownFailingFile: string
  readonly totals: Totals
  readonly problems: ReadonlyArray<Problem>
  readonly files: ReadonlyArray<FileResult>
  readonly supportFiles: ReadonlyArray<SupportFileResult>
  readonly portOnlyFiles: ReadonlyArray<PortOnlyFile>
  readonly knownFailingOutsideOriginals: ReadonlyArray<LedgerEntry>
}
