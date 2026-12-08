import { spawnSync } from "node:child_process"
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import path from "node:path"

export interface LocFile {
  readonly file: string
  readonly lines: number
}

export interface LocReport {
  readonly files: ReadonlyArray<LocFile>
  readonly total: number
}

const sourceFile = /\.(tsx?|mts|cts|jsx?|mjs|cjs)$/
const declarationFile = /\.d\.(ts|mts|cts)$/

const emittedName = (file: string): string =>
  file
    .replace(/\.tsx$/, ".jsx")
    .replace(/\.mts$/, ".mjs")
    .replace(/\.cts$/, ".cjs")
    .replace(/\.ts$/, ".js")

const listSources = (directory: string, prefix = ""): Array<string> => {
  if (!existsSync(directory)) {
    return []
  }
  return readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) => {
      const relative = prefix === "" ? entry.name : `${prefix}/${entry.name}`
      if (entry.isDirectory()) {
        return listSources(path.join(directory, entry.name), relative)
      }
      return sourceFile.test(entry.name) && !declarationFile.test(entry.name) ? [relative] : []
    })
    .sort()
}

export const countCodeLines = (javascript: string): number =>
  javascript
    .replace(/^\s*\/\*![\s\S]*?\*\//, "")
    .split("\n")
    .filter((line) => line.trim().length > 0 && line.trim() !== "export {};").length

export const countLoc = (root: string, directory = "src"): LocReport => {
  const sourceDir = path.join(root, directory)
  const sources = listSources(sourceDir)
  if (sources.length === 0) {
    return { files: [], total: 0 }
  }
  const compiler = path.join(path.dirname(createRequire(import.meta.url).resolve("typescript/package.json")), "bin/tsc")
  const outDir = mkdtempSync(path.join(tmpdir(), "loc-"))
  try {
    const result = spawnSync(
      process.execPath,
      [
        compiler,
        "--ignoreConfig",
        "--noCheck",
        "--removeComments",
        "--allowJs",
        "--target",
        "esnext",
        "--module",
        "esnext",
        "--moduleResolution",
        "bundler",
        "--verbatimModuleSyntax",
        "--jsx",
        "preserve",
        "--newLine",
        "lf",
        "--rootDir",
        sourceDir,
        "--outDir",
        outDir,
        ...sources.map((file) => path.join(sourceDir, file))
      ],
      { encoding: "utf8" }
    )
    const files = sources.map((file) => {
      const emitted = path.join(outDir, emittedName(file))
      if (!existsSync(emitted)) {
        throw new Error(`loc: the compiler wrote nothing for ${directory}/${file}\n${result.stdout}${result.stderr}`)
      }
      return { file: `${directory}/${file}`, lines: countCodeLines(readFileSync(emitted, "utf8")) }
    })
    return { files, total: files.reduce((sum, file) => sum + file.lines, 0) }
  } finally {
    rmSync(outDir, { recursive: true, force: true })
  }
}

export const renderLoc = (report: LocReport): string => {
  const width = String(report.total).length
  return [
    "loc: lines of source with types and comments erased, blank lines not counted",
    ...report.files.map((file) => `${String(file.lines).padStart(width)}  ${file.file}`),
    `${String(report.total).padStart(width)}  total`
  ].join("\n")
}
