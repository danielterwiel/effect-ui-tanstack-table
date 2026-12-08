import { writeFileSync } from "node:fs"
import path from "node:path"
import { plan } from "../bench/cases.ts"
import { renderBenchMarkdown, slowerOrLarger } from "./bench/report.ts"
import { runBench } from "./bench/run.ts"
import { loadKitConfig, repositoryRoot } from "./shared/config.ts"

const result = await runBench({
  root: repositoryRoot,
  pagesDir: path.join(repositoryRoot, "bench/page"),
  original: path.join(repositoryRoot, "bench/original.tsx"),
  port: path.join(repositoryRoot, "bench/port.ts"),
  consumerOriginal: path.join(repositoryRoot, "bench/consumer.original.tsx"),
  consumerPort: path.join(repositoryRoot, "bench/consumer.port.ts"),
  plan,
  serverPort: loadKitConfig().ports.bench,
  outDir: path.join(repositoryRoot, ".cache/bench")
})

writeFileSync(path.join(repositoryRoot, "BENCH.md"), renderBenchMarkdown(result, "bun run bench"))
writeFileSync(path.join(repositoryRoot, "bench.json"), `${JSON.stringify(result, null, 2)}\n`)

console.log(`bench: ${result.cases.length} case(s), ${result.runs} runs for each side, Chromium ${result.chromium}`)
for (const line of slowerOrLarger(result)) {
  console.log(`  ${line}`)
}
for (const problem of result.problems) {
  console.error(`  problem: ${problem}`)
}
if (result.problems.length > 0) {
  console.error("bench: FAIL; see BENCH.md")
  process.exit(1)
}
console.log("bench: wrote BENCH.md and bench.json")
