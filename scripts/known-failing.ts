import { existsSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { parseArgs } from "node:util"
import { ledgerFileName } from "./ledger/model.ts"
import { readmeHeading, readmeProblem, withReadmeSection } from "./ledger/readme.ts"
import { renderLedger, renderLedgerProblems } from "./ledger/report.ts"
import { readLedger } from "./ledger/run.ts"
import { repositoryRoot } from "./shared/config.ts"

const values = ((): { root?: string; write?: boolean } => {
  try {
    return parseArgs({ options: { root: { type: "string" }, write: { type: "boolean" } } }).values
  } catch {
    console.error("usage: bun run known-failing [--write]")
    process.exit(2)
  }
})()

const root = values.root ?? repositoryRoot
const ledger = readLedger(root)
if (ledger.problems.length > 0) {
  console.error(`known-failing: FAIL; ${ledgerFileName} is not valid\n${renderLedgerProblems(ledger.problems)}`)
  process.exit(1)
}
console.log(renderLedger(ledger.entries))

const readmeFile = path.join(root, "README.md")
const readme = existsSync(readmeFile) ? readFileSync(readmeFile, "utf8") : undefined

if (values.write === true) {
  const written = readme === undefined ? undefined : withReadmeSection(readme, ledger.entries)
  if (written === undefined) {
    console.error(`known-failing: FAIL; README.md has no heading "${readmeHeading}" to write under; add it first`)
    process.exit(1)
  }
  writeFileSync(readmeFile, written)
  console.log(`known-failing: wrote the section "${readmeHeading.slice(3)}" of README.md`)
  process.exit(0)
}

const problem = readmeProblem(readme, ledger.entries)
if (problem !== undefined) {
  console.error(`known-failing: FAIL; ${problem}`)
  process.exit(1)
}
console.log("known-failing: README.md names the same tests")
