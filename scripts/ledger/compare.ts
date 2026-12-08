import { entryKey } from "./load.ts"
import type { LedgerEntry, RunRecord, TestState } from "./model.ts"

export interface RanTest {
  readonly file: string
  readonly project: string
  readonly titles: ReadonlyArray<string>
  readonly occurrence: number
  readonly state: TestState
  readonly failing: boolean
  readonly message: string | null
}

export interface StaleEntry {
  readonly entry: LedgerEntry
  readonly state: "passed" | "skipped"
}

export interface GoneEntry {
  readonly entry: LedgerEntry
  readonly sameTitles: number
}

export interface OtherFailure {
  readonly file: string
  readonly where: string
  readonly message: string
}

export interface RunCounts {
  readonly tests: number
  readonly passed: number
  readonly failing: number
  readonly skipped: number
}

export interface ProjectCounts extends RunCounts {
  readonly project: string
}

export interface Verdict {
  readonly counts: RunCounts
  readonly projects: ReadonlyArray<ProjectCounts>
  readonly listedAndFailing: ReadonlyArray<LedgerEntry>
  readonly unlisted: ReadonlyArray<RanTest>
  readonly stale: ReadonlyArray<StaleEntry>
  readonly gone: ReadonlyArray<GoneEntry>
  readonly otherFailures: ReadonlyArray<OtherFailure>
}

const onlyMarker = "Unexpected .only modifier"

const chainKey = (file: string, titles: ReadonlyArray<string>): string => JSON.stringify([file, titles])

export const ranTests = (record: RunRecord): Array<RanTest> => {
  const seen = new Map<string, number>()
  return record.modules.flatMap((module) =>
    module.tests.map((test) => {
      const key = chainKey(module.file, test.titles)
      const occurrence = (seen.get(key) ?? 0) + 1
      seen.set(key, occurrence)
      const failing = test.state === "failed" || test.hookFailure !== null
      return {
        file: module.file,
        project: module.project,
        titles: test.titles,
        occurrence,
        state: test.state,
        failing,
        message: test.state === "failed" ? test.message : test.hookFailure === null ? null : `a hook around it failed: ${test.hookFailure}`
      }
    })
  )
}

const countsOf = (tests: ReadonlyArray<RanTest>): RunCounts => ({
  tests: tests.length,
  passed: tests.filter((test) => !test.failing && test.state === "passed").length,
  failing: tests.filter((test) => test.failing).length,
  skipped: tests.filter((test) => !test.failing && test.state === "skipped").length
})

export const compareRun = (record: RunRecord, entries: ReadonlyArray<LedgerEntry>): Verdict => {
  const tests = ranTests(record)
  const otherFailures: Array<OtherFailure> = []

  if (record.reason === "interrupted") {
    otherFailures.push({ file: "", where: "the run", message: "it was interrupted before every test had run" })
  }
  for (const message of record.unhandledErrors) {
    otherFailures.push({ file: "", where: "outside any test", message: `unhandled error: ${message}` })
  }
  for (const module of record.modules) {
    if (module.tests.length === 0) {
      for (const message of module.errors) {
        otherFailures.push({ file: module.file, where: "the file did not load, so none of its tests ran", message })
      }
      if (module.errors.length === 0) {
        otherFailures.push({ file: module.file, where: "the file", message: "it holds no test" })
      }
    }
  }
  if (tests.length === 0 && record.modules.length === 0) {
    otherFailures.push({ file: "", where: "the run", message: "no test file was found" })
  }

  const byKey = new Map<string, RanTest>()
  const sameTitles = new Map<string, number>()
  for (const test of tests) {
    byKey.set(entryKey(test.file, test.titles, test.occurrence), test)
    sameTitles.set(chainKey(test.file, test.titles), test.occurrence)
    if (test.state === "pending") {
      otherFailures.push({ file: test.file, where: test.titles.join(" › "), message: "the test did not finish" })
    }
    if (test.state === "failed" && test.message !== null && test.message.includes(onlyMarker)) {
      otherFailures.push({
        file: test.file,
        where: test.titles.join(" › "),
        message: "the test is marked only, which stops every other test in its file from running; remove the mark"
      })
    }
  }

  const listed = new Set<string>()
  const listedAndFailing: Array<LedgerEntry> = []
  const stale: Array<StaleEntry> = []
  const gone: Array<GoneEntry> = []
  for (const entry of entries) {
    const key = entryKey(entry.file, entry.titles, entry.occurrence)
    listed.add(key)
    const test = byKey.get(key)
    if (test === undefined) {
      gone.push({ entry, sameTitles: sameTitles.get(chainKey(entry.file, entry.titles)) ?? 0 })
    } else if (test.failing) {
      listedAndFailing.push(entry)
    } else if (test.state === "passed" || test.state === "skipped") {
      stale.push({ entry, state: test.state })
    }
  }

  const failing = tests.filter((test) => test.failing)
  const projects = [...new Set(tests.map((test) => test.project))]
  return {
    counts: countsOf(tests),
    projects: projects.map((project) => ({ project, ...countsOf(tests.filter((test) => test.project === project)) })),
    listedAndFailing,
    unlisted: failing.filter((test) => !listed.has(entryKey(test.file, test.titles, test.occurrence))),
    stale,
    gone,
    otherFailures
  }
}

export const verdictPasses = (verdict: Verdict): boolean =>
  verdict.unlisted.length === 0 && verdict.stale.length === 0 && verdict.gone.length === 0 && verdict.otherFailures.length === 0
