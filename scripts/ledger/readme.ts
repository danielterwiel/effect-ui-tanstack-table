import { code, table } from "../shared/markdown.ts"
import { chainName, ledgerFileName } from "./model.ts"
import type { LedgerEntry } from "./model.ts"

export const readmeHeading = "## Upstream tests that fail"

export const writeCommand = "bun run known-failing --write"

export const renderReadmeBody = (entries: ReadonlyArray<LedgerEntry>): string => {
  if (entries.length === 0) {
    return `None: every test that \`bun run test\` runs passes, and \`${ledgerFileName}\` is empty.`
  }
  return [
    `${entries.length === 1 ? "1 test fails" : `${entries.length} tests fail`} in this port. ${
      entries.length === 1 ? "It runs" : "They run"
    } on every \`bun run test\` and ${entries.length === 1 ? "stays" : "stay"} red: nothing is skipped and no test is changed to hide it. \`${ledgerFileName}\` holds the list, and \`bun run check\` fails when the list and the run differ. Each entry is a debt, not a pass.`,
    "",
    table(
      ["Test file", "Test", "Class", "Reason"],
      entries.map((entry) => [code(entry.file), chainName(entry), entry.class, entry.reason])
    )
  ].join("\n")
}

interface Section {
  readonly before: ReadonlyArray<string>
  readonly body: ReadonlyArray<string>
  readonly after: ReadonlyArray<string>
}

const sectionOf = (readme: string): Section | undefined => {
  const lines = readme.replace(/\r\n/g, "\n").split("\n")
  const start = lines.findIndex((line) => line.trimEnd() === readmeHeading)
  if (start === -1) {
    return undefined
  }
  const next = lines.findIndex((line, index) => index > start && /^#{1,2} /.test(line))
  const end = next === -1 ? lines.length : next
  return { before: lines.slice(0, start + 1), body: lines.slice(start + 1, end), after: lines.slice(end) }
}

export const readmeProblem = (readme: string | undefined, entries: ReadonlyArray<LedgerEntry>, fileName = "README.md"): string | undefined => {
  if (readme === undefined) {
    return `${fileName} is missing; it needs the section "${readmeHeading}"`
  }
  const section = sectionOf(readme)
  if (section === undefined) {
    return `${fileName} has no section "${readmeHeading}"; add that heading, then run ${writeCommand}`
  }
  if (section.body.join("\n").trim() !== renderReadmeBody(entries)) {
    return `${fileName}: the section "${readmeHeading.slice(3)}" does not name the ${entries.length} test(s) in ${ledgerFileName}; run ${writeCommand}`
  }
  return undefined
}

export const withReadmeSection = (readme: string, entries: ReadonlyArray<LedgerEntry>): string | undefined => {
  const section = sectionOf(readme)
  if (section === undefined) {
    return undefined
  }
  const after = section.after.length === 0 ? [] : ["", ...section.after]
  const text = [...section.before, "", renderReadmeBody(entries), ...after].join("\n")
  return text.endsWith("\n") ? text : `${text}\n`
}
