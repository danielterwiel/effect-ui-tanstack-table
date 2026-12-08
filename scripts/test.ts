import { parseArgs } from "node:util"
import { runLedgeredTests } from "./ledger/run.ts"
import { repositoryRoot } from "./shared/config.ts"

const usage =
  "bun run test takes no argument: it runs every test and compares the failing ones with known-failing.json. To run a part while you work: bunx vitest run <file>"

const root = ((): string => {
  try {
    return parseArgs({ options: { root: { type: "string" } } }).values.root ?? repositoryRoot
  } catch {
    console.error(usage)
    process.exit(2)
  }
})()

const result = runLedgeredTests({ root, showVitest: true })
if (result.passed) {
  console.log(result.text)
} else {
  console.error(result.text)
  process.exit(1)
}
