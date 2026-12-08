import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { lawFiles, noLawsMessage } from "./laws/files.ts"
import { lawsPass, renderLawsMarkdown, summarizeLaws } from "./laws/report.ts"
import { repositoryRoot } from "./shared/config.ts"

if (lawFiles(repositoryRoot).length === 0) {
  console.error(noLawsMessage("laws"))
  process.exit(1)
}

const output = path.join(repositoryRoot, ".cache/laws/vitest.json")
mkdirSync(path.dirname(output), { recursive: true })
rmSync(output, { force: true })

const run = spawnSync(
  process.execPath,
  [
    path.join(repositoryRoot, "node_modules/vitest/vitest.mjs"),
    "run",
    "--config",
    "laws/vitest.config.ts",
    "--reporter=default",
    "--reporter=json",
    `--outputFile.json=${output}`
  ],
  { cwd: repositoryRoot, stdio: "inherit" }
)

if (!existsSync(output)) {
  console.error("laws: vitest wrote no result, see its output above")
  process.exit(1)
}

const summary = summarizeLaws(readFileSync(output, "utf8"), repositoryRoot)
writeFileSync(path.join(repositoryRoot, "LAWS.md"), renderLawsMarkdown(summary, "bun run laws"))
writeFileSync(path.join(repositoryRoot, "laws.json"), `${JSON.stringify(summary, null, 2)}\n`)

console.log(`laws: ${summary.properties.length} law(s), ${summary.properties.length} model(s), ${summary.passed} of ${summary.tests} tests passed`)
if (!lawsPass(summary) || run.status !== 0) {
  for (const failure of summary.failures) {
    console.error(`  ${failure}`)
  }
  console.error("laws: FAIL; see LAWS.md")
  process.exit(1)
}
console.log("laws: PASS; wrote LAWS.md and laws.json")
