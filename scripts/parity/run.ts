import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { compareTrees } from "./compare.ts"
import type { Pair, TreeFile } from "./compare.ts"
import { loadLedger } from "../ledger/load.ts"
import { ledgerFileName } from "../ledger/model.ts"
import type { ParityReport } from "./model.ts"
import { loadOverrides } from "./overrides.ts"
import { parseSources } from "./parse.ts"
import { renderJson, renderMarkdown } from "./report.ts"

export interface ParityOptions {
  readonly root: string
  readonly pairs: ReadonlyArray<{ readonly upstream: string; readonly port: string }>
  readonly overrides: string
  readonly knownFailing: string
  readonly markdown: string
  readonly json: string
}

export const defaultOptions = (root: string): ParityOptions => ({
  root,
  pairs: [{ upstream: "upstream", port: "test" }],
  overrides: "parity.overrides.json",
  knownFailing: ledgerFileName,
  markdown: "PARITY.md",
  json: "parity.json"
})

const scriptFile = /\.(tsx?|jsx?|mts|cts|mjs|cjs)$/
const declarationFile = /\.d\.(ts|mts|cts)$/

const listScripts = (directory: string, prefix = ""): Array<string> => {
  if (!existsSync(directory)) {
    return []
  }
  const found: Array<string> = []
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const relative = prefix === "" ? entry.name : `${prefix}/${entry.name}`
    if (entry.isDirectory()) {
      if (entry.name !== "node_modules") {
        found.push(...listScripts(path.join(directory, entry.name), relative))
      }
    } else if (scriptFile.test(entry.name) && !declarationFile.test(entry.name)) {
      found.push(relative)
    }
  }
  return found.sort()
}

const posix = (value: string): string => value.split(path.sep).join("/").replace(/\/+$/, "")

export const computeParity = (options: ParityOptions): ParityReport => {
  const sources = new Map<string, string>()
  const trees = options.pairs.map((pair) => {
    const read = (directory: string): Array<string> => {
      const files = listScripts(path.join(options.root, directory))
      for (const file of files) {
        sources.set(`${posix(directory)}/${file}`, readFileSync(path.join(options.root, directory, file), "utf8"))
      }
      return files
    }
    return { pair, upstreamFiles: read(pair.upstream), portFiles: read(pair.port) }
  })
  const parsed = parseSources(sources)
  const tree = (directory: string, files: ReadonlyArray<string>): Map<string, TreeFile> => {
    const result = new Map<string, TreeFile>()
    for (const file of files) {
      const key = `${posix(directory)}/${file}`
      const text = sources.get(key)
      const parsedFile = parsed.get(key)
      if (text !== undefined && parsedFile !== undefined) {
        result.set(file, { text, parsed: parsedFile })
      }
    }
    return result
  }
  const pairs: Array<Pair> = trees.map(({ pair, upstreamFiles, portFiles }) => ({
    upstreamDir: posix(pair.upstream),
    portDir: posix(pair.port),
    upstream: tree(pair.upstream, upstreamFiles),
    port: tree(pair.port, portFiles)
  }))
  const overridesPath = path.join(options.root, options.overrides)
  const loaded = loadOverrides(existsSync(overridesPath) ? readFileSync(overridesPath, "utf8") : undefined, posix(options.overrides))
  const ledgerPath = path.join(options.root, options.knownFailing)
  const ledger = loadLedger(existsSync(ledgerPath) ? readFileSync(ledgerPath, "utf8") : undefined)
  return compareTrees({
    pairs,
    overrides: loaded.overrides,
    overrideProblems: loaded.problems,
    overridesFile: posix(options.overrides),
    knownFailing: ledger.entries,
    knownFailingProblems: ledger.problems,
    knownFailingFile: posix(options.knownFailing)
  })
}

export const runParity = (options: ParityOptions): ParityReport => {
  const report = computeParity(options)
  writeFileSync(path.join(options.root, options.markdown), renderMarkdown(report))
  writeFileSync(path.join(options.root, options.json), renderJson(report))
  return report
}
