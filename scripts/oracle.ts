import { writeFileSync } from "node:fs"
import path from "node:path"
import { parseArgs } from "node:util"
import { isPass, renderOracleJson, renderOracleMarkdown } from "../oracle/kit/report.ts"
import { defaultSeed, runOracle } from "../oracle/kit/run.ts"
import { suite } from "../oracle/scenarios.ts"
import { loadKitConfig, repositoryRoot } from "./shared/config.ts"

const { values } = parseArgs({ options: { seed: { type: "string" } } })
const seed = values.seed === undefined ? defaultSeed : Number(values.seed)
if (!Number.isInteger(seed)) {
  console.error("oracle: --seed expects a whole number")
  process.exit(2)
}

const result = await runOracle({
  root: repositoryRoot,
  original: path.join(repositoryRoot, "oracle/original.tsx"),
  port: path.join(repositoryRoot, "oracle/port.ts"),
  suite,
  serverPort: loadKitConfig().ports.oracle,
  outDir: path.join(repositoryRoot, ".cache/oracle"),
  seed
})

const command = values.seed === undefined ? "bun run oracle" : `bun run oracle --seed ${seed}`
writeFileSync(path.join(repositoryRoot, "ORACLE.md"), renderOracleMarkdown(result, command))
writeFileSync(path.join(repositoryRoot, "oracle.json"), renderOracleJson(result))

const totals = result.totals
console.log(
  `oracle: ${totals.handWritten} hand-written scenario(s), ${totals.generatedSequences} generated sequence(s), ${totals.stepsCompared} step(s) compared, ${totals.mismatches} mismatch(es); seed ${seed}`
)
for (const problem of result.problems) {
  console.error(`  problem: ${problem}`)
}
if (!isPass(result)) {
  console.error("oracle: FAIL; see ORACLE.md")
  process.exit(1)
}
console.log("oracle: PASS; wrote ORACLE.md and oracle.json")
