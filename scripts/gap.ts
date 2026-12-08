import { spawnSync } from "node:child_process"
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { authoredMutants, lawFiles, noLawsMessage } from "./laws/files.ts"
import { gapProblems, gateLine, parseGapConfig, renderGapsMarkdown, scrub, summarizeGaps } from "./laws/report.ts"
import { repositoryRoot } from "./shared/config.ts"

if (lawFiles(repositoryRoot).length === 0) {
  console.error(noLawsMessage("gap"))
  process.exit(1)
}

const config = parseGapConfig(readFileSync(path.join(repositoryRoot, "laws/gap.json"), "utf8"))
for (const source of config.sources) {
  if (!existsSync(path.join(repositoryRoot, source))) {
    console.error(`gap: laws/gap.json names ${source}, which does not exist`)
    process.exit(1)
  }
}

const out = path.join(repositoryRoot, ".cache/gaps")
rmSync(out, { recursive: true, force: true })

const run = spawnSync(
  process.execPath,
  [
    path.join(repositoryRoot, "node_modules/@tanstack/oracles/oracle-gaps/index.mjs"),
    "--package",
    ".",
    "--source",
    config.sources.join(","),
    "--seed",
    String(config.seed),
    "--config",
    "laws/vitest.config.ts",
    "--out",
    ".cache/gaps",
    ...(authoredMutants(repositoryRoot) ? ["--mutants", "laws/mutants"] : [])
  ],
  { cwd: repositoryRoot, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 }
)

const lines = scrub(`${run.stdout ?? ""}${run.stderr ?? ""}`, repositoryRoot)
  .split("\n")
  .filter((line) => /^oracle-gaps: (baseline|summary|done|blocked)/.test(line))
console.log([...new Set(lines)].join("\n"))

const results = path.join(out, "results.json")
if (run.status !== 0 || !existsSync(results)) {
  console.error(scrub(run.stderr ?? "", repositoryRoot))
  console.error(`gap: oracle-gaps did not complete (exit ${run.status ?? "none"}); its log is in .cache/gaps/`)
  process.exit(1)
}

const lawsFile = path.join(repositoryRoot, "laws.json")
const laws: number | null = existsSync(lawsFile) ? (JSON.parse(readFileSync(lawsFile, "utf8")).properties?.length ?? null) : null
const summary = summarizeGaps(readFileSync(results, "utf8"), repositoryRoot, config)
const markdown = renderGapsMarkdown(summary, laws, "bun run gap")
const json = `${JSON.stringify(summary, null, 2)}\n`
if (markdown.includes(repositoryRoot) || json.includes(repositoryRoot)) {
  console.error("gap: the report would hold an absolute path; nothing was written")
  process.exit(1)
}
writeFileSync(path.join(repositoryRoot, "GAPS.md"), markdown)
writeFileSync(path.join(repositoryRoot, "gaps.json"), json)

console.log(gateLine(laws, summary, "bun run gap"))
const problems = gapProblems(summary)
if (problems.length > 0) {
  for (const problem of problems) {
    console.error(`  problem: ${problem}`)
  }
  console.error("gap: FAIL; see GAPS.md")
  process.exit(1)
}
console.log(`gap: ${summary.gaps.length} gap(s); wrote GAPS.md and gaps.json`)
