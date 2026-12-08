import { knownFailingClasses } from "./model.ts"
import type { KnownFailingClass, Ledger, LedgerEntry, LedgerProblem } from "./model.ts"

export const minimumReasonWords = 5

export const emptyLedgerText = '{ "tests": [] }'

const entryKeys = new Set(["file", "titles", "occurrence", "class", "reason"])

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

export const reasonProblem = (reason: string): string | undefined => {
  const text = reason.trim()
  const words = text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word))
  if (words.length < minimumReasonWords) {
    return `the reason has ${words.length} word(s); write at least one full sentence of ${minimumReasonWords} words or more that says why the test fails`
  }
  if (!/^[\p{Lu}\p{N}`"'(]/u.test(text)) {
    return "the reason must be a full sentence: start it with a capital letter"
  }
  if (!/[.!?][)"'`]?$/.test(text)) {
    return "the reason must be a full sentence: end it with a full stop"
  }
  return undefined
}

export const fileProblem = (file: string): string | undefined => {
  if (file === "") {
    return "file is empty"
  }
  if (file.includes("\\")) {
    return "file must use forward slashes"
  }
  if (file.startsWith("/") || /^[A-Za-z]:/.test(file)) {
    return "file must be relative to the repository root, not an absolute path"
  }
  if (file.split("/").some((segment) => segment === "." || segment === ".." || segment === "")) {
    return "file must be a plain path from the repository root, such as test/dialog.test.tsx"
  }
  return undefined
}

const isClass = (value: unknown): value is KnownFailingClass =>
  typeof value === "string" && (knownFailingClasses as ReadonlyArray<string>).includes(value)

const entryProblems = (value: unknown): Array<string> => {
  if (!isRecord(value)) {
    return ["an entry is an object with file, titles, class and reason"]
  }
  const found: Array<string> = []
  for (const key of Object.keys(value)) {
    if (!entryKeys.has(key)) {
      found.push(`unknown field ${JSON.stringify(key)}; the fields are file, titles, occurrence, class and reason`)
    }
  }
  if (typeof value.file !== "string") {
    found.push("file must be the path of the test file from the repository root")
  } else {
    const problem = fileProblem(value.file)
    if (problem !== undefined) {
      found.push(problem)
    }
  }
  if (
    !Array.isArray(value.titles) ||
    value.titles.length === 0 ||
    !value.titles.every((title) => typeof title === "string" && title !== "")
  ) {
    found.push("titles must be the full title chain: every describe title from the outside in, then the test title")
  }
  if (value.occurrence !== undefined && (typeof value.occurrence !== "number" || !Number.isInteger(value.occurrence) || value.occurrence < 1)) {
    found.push("occurrence must be a whole number from 1: which of the tests with this title chain, in the order they run")
  }
  if (!isClass(value.class)) {
    found.push(`class must be one of ${knownFailingClasses.join(", ")}`)
  }
  if (typeof value.reason !== "string") {
    found.push("reason must say in at least one full sentence why the test fails")
  } else {
    const problem = reasonProblem(value.reason)
    if (problem !== undefined) {
      found.push(problem)
    }
  }
  return found
}

export const entryKey = (file: string, titles: ReadonlyArray<string>, occurrence: number): string =>
  JSON.stringify([file, titles, occurrence])

export const loadLedger = (source: string | undefined): Ledger => {
  const problems: Array<LedgerProblem> = []
  if (source === undefined) {
    return { entries: [], problems: [{ entry: null, detail: `the file is missing; a ledger without entries is ${emptyLedgerText}` }] }
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(source)
  } catch (error) {
    return { entries: [], problems: [{ entry: null, detail: `not valid JSON: ${error instanceof Error ? error.message : String(error)}` }] }
  }
  if (!isRecord(parsed) || !Array.isArray(parsed.tests) || Object.keys(parsed).some((key) => key !== "tests")) {
    return { entries: [], problems: [{ entry: null, detail: `expected ${emptyLedgerText} with one entry per known-failing test and no other field` }] }
  }
  const entries: Array<LedgerEntry> = []
  const seen = new Map<string, number>()
  parsed.tests.forEach((value: unknown, index: number) => {
    const found = entryProblems(value)
    for (const detail of found) {
      problems.push({ entry: index, detail })
    }
    if (found.length > 0 || !isRecord(value)) {
      return
    }
    const entry: LedgerEntry = {
      index,
      file: value.file as string,
      titles: value.titles as ReadonlyArray<string>,
      occurrence: (value.occurrence as number | undefined) ?? 1,
      class: value.class as KnownFailingClass,
      reason: (value.reason as string).trim()
    }
    const key = entryKey(entry.file, entry.titles, entry.occurrence)
    const earlier = seen.get(key)
    if (earlier !== undefined) {
      problems.push({ entry: index, detail: `lists the same test as tests[${earlier}]` })
      return
    }
    seen.set(key, index)
    entries.push(entry)
  })
  return { entries, problems }
}
