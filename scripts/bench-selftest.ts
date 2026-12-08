import path from "node:path"
import { renderBenchMarkdown, slowerOrLarger } from "./bench/report.ts"
import { runBench } from "./bench/run.ts"
import { loadKitConfig, repositoryRoot } from "./shared/config.ts"

const fixture = (name: string): string => path.join(repositoryRoot, "scripts/bench/selftest", name)
const runs = 10

const result = await runBench({
  root: repositoryRoot,
  pagesDir: path.join(repositoryRoot, "bench/page"),
  original: fixture("original.ts"),
  port: fixture("port.ts"),
  consumerOriginal: fixture("consumer.original.ts"),
  consumerPort: fixture("consumer.port.ts"),
  plan: { runs, cases: [{ name: "first mount" }, { name: "quick on both sides" }] },
  serverPort: loadKitConfig().ports.bench,
  outDir: path.join(repositoryRoot, ".cache/bench-selftest")
})

const failures: Array<string> = [...result.problems]
const [slow, quick] = result.cases
const findings = slowerOrLarger(result)
if (slow === undefined || quick === undefined) {
  failures.push(`expected 2 measured cases, got ${result.cases.length}`)
} else {
  for (const entry of result.cases) {
    if (entry.original.samples.length !== runs || entry.port.samples.length !== runs) {
      failures.push(`${entry.name}: expected ${runs} runs for each side`)
    }
  }
  if (slow.port.time.median < 80 || slow.original.time.median >= 50) {
    failures.push(`first mount: expected the port (80 ms of busy work) at 80 ms or more and the original under 50 ms, got ${slow.port.time.median} and ${slow.original.time.median}`)
  }
  if (slow.port.runsWithLongTasks !== runs || slow.port.longestTaskMs < 80) {
    failures.push(`first mount: expected a long task of 80 ms or more in every port run, got ${slow.port.runsWithLongTasks} runs, longest ${slow.port.longestTaskMs} ms`)
  }
  if (slow.original.longTasks !== 0 || quick.original.longTasks !== 0 || quick.port.longTasks !== 0) {
    failures.push("a long task was counted where no case does 50 ms of work")
  }
  if (!findings.some((line) => line.startsWith("SLOWER: first mount"))) {
    failures.push("no SLOWER line for first mount")
  }
  if (!findings.some((line) => line.startsWith("MORE LONG TASKS: first mount"))) {
    failures.push("no MORE LONG TASKS line for first mount")
  }
  if (findings.some((line) => line.startsWith("MORE LONG TASKS: quick"))) {
    failures.push("a MORE LONG TASKS line for the case that is quick on both sides")
  }
}
const extra = result.bundles.port.gzipBytes - result.bundles.original.gzipBytes
if (extra < 10000 || !findings.some((line) => line.startsWith("LARGER:"))) {
  failures.push(`expected the port bundle (20,000 random characters more) to be at least 10,000 gzip bytes larger with a LARGER line, got ${extra}`)
}
const markdown = renderBenchMarkdown(result, "bun run bench:selftest")
if (!markdown.includes("- SLOWER: first mount") || !markdown.includes("- LARGER:")) {
  failures.push("the report does not carry the SLOWER and LARGER lines")
}

console.log(
  `bench self-test: ${result.cases.length} cases x ${runs} runs per side; first mount original ${slow?.original.time.median.toFixed(1)} ms, port ${slow?.port.time.median.toFixed(1)} ms, long tasks ${slow?.original.longTasks} against ${slow?.port.longTasks}; bundle gzip ${result.bundles.original.gzipBytes} against ${result.bundles.port.gzipBytes}`
)
if (failures.length > 0) {
  for (const failure of failures) {
    console.error(`  FAIL: ${failure}`)
  }
  console.error("bench self-test: FAIL")
  process.exit(1)
}
console.log("bench self-test: PASS")
