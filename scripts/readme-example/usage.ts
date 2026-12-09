import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"

export const usageHeading = "## Usage"

export const exampleFileName = "example.ts"

export interface Page {
  readonly document: Document
  readonly window: Window & typeof globalThis
  readonly until: <T>(what: string, read: () => T | null | undefined) => Promise<T>
}

export interface Specifics {
  readonly shows: (page: Page) => Promise<string>
  readonly prepare?: (page: Page) => void | Promise<void>
}

export interface TsBlock {
  readonly code: string
  readonly underUsage: boolean
  readonly line: number
}

const fence = /^(`{3,})\s*([A-Za-z]*)\s*$/

export const tsBlocks = (readme: string): Array<TsBlock> => {
  const lines = readme.replace(/\r\n/g, "\n").split("\n")
  const blocks: Array<TsBlock> = []
  let underUsage = false
  let open: { readonly at: number; readonly ticks: string; readonly language: string } | undefined
  lines.forEach((line, index) => {
    const match = fence.exec(line)
    if (open === undefined) {
      if (/^#{1,2} /.test(line)) {
        underUsage = line.trimEnd() === usageHeading
      } else if (match !== null) {
        open = { at: index, ticks: match[1] ?? "", language: match[2] ?? "" }
      }
    } else if (match !== null && match[1] === open.ticks && match[2] === "") {
      if (open.language === "ts") {
        blocks.push({ code: `${lines.slice(open.at + 1, index).join("\n")}\n`, underUsage, line: open.at + 1 })
      }
      open = undefined
    }
  })
  return blocks
}

export const usageExample = (readme: string): string => {
  const example = tsBlocks(readme).find((block) => block.underUsage)
  if (example === undefined) {
    throw new Error(`the README has no closed \`\`\`ts block under the heading "${usageHeading}"`)
  }
  return example.code
}

export const importSpecifiers = (code: string): Array<string> =>
  [...code.matchAll(/\b(?:from|import)\s*\(?\s*["']([^"']+)["']/g)].map((match) => match[1] ?? "")

export const isRelative = (specifier: string): boolean => specifier.startsWith(".") || specifier.startsWith("/")

export const writeUsageExample = (readmeFile: string, folder: string): string => {
  const file = path.join(folder, exampleFileName)
  mkdirSync(folder, { recursive: true })
  writeFileSync(file, usageExample(readFileSync(readmeFile, "utf8")))
  return file
}
