import type { LedgerEntry } from "../ledger/model.ts"

const anything = "[\\s\\S]*"

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

const substitutionEnd = (title: string, start: number): number => {
  let depth = 0
  for (let index = start; index < title.length; index += 1) {
    const character = title[index]
    if (character === "{") {
      depth += 1
    } else if (character === "}") {
      depth -= 1
      if (depth === 0) {
        return index + 1
      }
    }
  }
  return title.length
}

export const titlePattern = (title: string): RegExp => {
  if (title.startsWith("{") && title.endsWith("}")) {
    return new RegExp(`^${anything}$`)
  }
  let source = ""
  let index = 0
  while (index < title.length) {
    const rest = title.slice(index)
    if (rest.startsWith("${")) {
      source += anything
      index = substitutionEnd(title, index + 1)
      continue
    }
    if (rest.startsWith("%%")) {
      source += "%"
      index += 2
      continue
    }
    const placeholder = /^(%[sdifjoO#$]|\$[A-Za-z_][\w.]*)/.exec(rest)
    if (placeholder !== null) {
      source += anything
      index += placeholder[0].length
      continue
    }
    source += escaped(title[index] ?? "")
    index += 1
  }
  return new RegExp(`^${source}$`)
}

interface Titled {
  readonly describes: ReadonlyArray<string>
  readonly title: string
}

const chainOf = (test: Titled): Array<string> => [...test.describes, test.title]

const sameChain = (written: ReadonlyArray<string>, ran: ReadonlyArray<string>): boolean =>
  written.length === ran.length && written.every((title, index) => title === ran[index])

export const chainMatches = (written: ReadonlyArray<string>, ran: ReadonlyArray<string>): boolean =>
  written.length === ran.length && written.every((title, index) => title === ran[index] || titlePattern(title).test(ran[index] ?? ""))

export interface Assignment {
  readonly byTest: ReadonlyMap<number, ReadonlyArray<LedgerEntry>>
  readonly unmatched: ReadonlyArray<LedgerEntry>
}

export const assignEntries = (entries: ReadonlyArray<LedgerEntry>, tests: ReadonlyArray<Titled>): Assignment => {
  const byTest = new Map<number, Array<LedgerEntry>>()
  const unmatched: Array<LedgerEntry> = []
  const chains = tests.map(chainOf)
  const indexesWhere = (matches: (chain: ReadonlyArray<string>) => boolean): Array<number> =>
    chains.flatMap((chain, index) => (matches(chain) ? [index] : []))
  for (const entry of entries) {
    const exact = indexesWhere((chain) => sameChain(chain, entry.titles))
    const candidates = exact.length > 0 ? exact : indexesWhere((chain) => chainMatches(chain, entry.titles))
    const chosen = candidates[Math.min(entry.occurrence, candidates.length) - 1]
    if (chosen === undefined) {
      unmatched.push(entry)
      continue
    }
    const listed = byTest.get(chosen)
    if (listed === undefined) {
      byTest.set(chosen, [entry])
    } else {
      listed.push(entry)
    }
  }
  return { byTest, unmatched }
}
