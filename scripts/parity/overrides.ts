import { notApplicableConcepts } from "./model.ts"
import type { NotApplicableConcept, Override, OverrideKind, Problem, TestCase } from "./model.ts"

const kinds: ReadonlyArray<OverrideKind> = ["adapted", "not-applicable", "not-exposed", "fewer-expects"]

const allowedKeys: Readonly<Record<OverrideKind, ReadonlyArray<string>>> = {
  adapted: ["kind", "file", "describe", "test", "reason"],
  "not-applicable": ["kind", "file", "describe", "test", "concept", "reason"],
  "not-exposed": ["kind", "file", "describe", "test", "api"],
  "fewer-expects": ["kind", "file", "describe", "test", "reason"]
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const text = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim().length > 0 ? value : undefined

const isConcept = (value: unknown): value is NotApplicableConcept =>
  typeof value === "string" && (notApplicableConcepts as ReadonlyArray<string>).includes(value)

export interface LoadedOverrides {
  readonly overrides: ReadonlyArray<Override>
  readonly problems: ReadonlyArray<Problem>
}

export const loadOverrides = (source: string | undefined, fileName: string): LoadedOverrides => {
  if (source === undefined) {
    return { overrides: [], problems: [] }
  }
  const invalid = (detail: string, index?: number): Problem => ({
    kind: "invalid-override",
    file: fileName,
    test: index === undefined ? "" : `overrides[${index}]`,
    detail
  })
  let parsed: unknown
  try {
    parsed = JSON.parse(source)
  } catch (error) {
    return { overrides: [], problems: [invalid(`not valid JSON: ${error instanceof Error ? error.message : String(error)}`)] }
  }
  if (!isRecord(parsed) || !Array.isArray(parsed["overrides"])) {
    return { overrides: [], problems: [invalid('expected an object with an "overrides" array')] }
  }
  const overrides: Array<Override> = []
  const problems: Array<Problem> = []
  parsed["overrides"].forEach((entry: unknown, index: number) => {
    if (!isRecord(entry)) {
      problems.push(invalid("expected an object", index))
      return
    }
    const kind = kinds.find((candidate) => candidate === entry["kind"])
    if (kind === undefined) {
      problems.push(invalid(`"kind" must be one of ${kinds.join(", ")}`, index))
      return
    }
    const unknownKeys = Object.keys(entry).filter((key) => !allowedKeys[kind].includes(key))
    if (unknownKeys.length > 0) {
      problems.push(invalid(`unknown key for ${kind}: ${unknownKeys.join(", ")}`, index))
      return
    }
    const file = text(entry["file"])
    if (file === undefined || file.startsWith("/") || file.includes("\\") || file.split("/").includes("..")) {
      problems.push(invalid('"file" must be a path relative to the repository root, with forward slashes', index))
      return
    }
    const describe = entry["describe"]
    if (describe !== undefined && !(Array.isArray(describe) && describe.every((part) => typeof part === "string"))) {
      problems.push(invalid('"describe" must be an array of describe titles, outermost first', index))
      return
    }
    const test = entry["test"]
    if (test !== undefined && typeof test !== "string") {
      problems.push(invalid('"test" must be a test title', index))
      return
    }
    const reason = text(entry["reason"])
    const api = text(entry["api"])
    const concept = entry["concept"]
    if (kind !== "not-exposed" && reason === undefined) {
      problems.push(invalid(`${kind} needs a non-empty "reason"`, index))
      return
    }
    if (kind === "not-exposed" && api === undefined) {
      problems.push(invalid('not-exposed needs a non-empty "api": the name of the API the adapter does not expose', index))
      return
    }
    if (kind === "not-applicable" && !isConcept(concept)) {
      problems.push(invalid(`not-applicable needs a "concept", one of ${notApplicableConcepts.join(", ")}`, index))
      return
    }
    overrides.push({
      index,
      kind,
      file,
      describe: describe as ReadonlyArray<string> | undefined,
      test: test as string | undefined,
      reason,
      concept: isConcept(concept) ? concept : undefined,
      api
    })
  })
  return { overrides, problems }
}

const specificity = (override: Override, file: string): number =>
  (override.test === undefined ? 0 : 1_000_000) +
  (override.describe?.length ?? 0) * 10_000 +
  (override.file === file ? 5_000 : 0) +
  override.file.length

export const matches = (override: Override, file: string, test: Pick<TestCase, "describes" | "title">): boolean => {
  const fileMatches = override.file === file || (override.file.endsWith("/") && file.startsWith(override.file))
  if (!fileMatches) {
    return false
  }
  if (override.test !== undefined && override.test !== test.title) {
    return false
  }
  const describe = override.describe
  return describe === undefined || describe.every((part, index) => test.describes[index] === part)
}

export const mostSpecific = (candidates: ReadonlyArray<Override>, file: string): Override | undefined =>
  candidates.reduce<Override | undefined>(
    (best, candidate) => (best === undefined || specificity(candidate, file) > specificity(best, file) ? candidate : best),
    undefined
  )
