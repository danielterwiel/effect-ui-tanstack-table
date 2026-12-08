import path from "node:path"
import { callAgentBrowser } from "./screens/agent-browser.ts"
import { renderScreensMarkdown, screensPass } from "./screens/report.ts"
import { runScreens } from "./screens/run.ts"
import type { DemoState } from "./screens/types.ts"
import { loadKitConfig, repositoryRoot } from "./shared/config.ts"

const widen: ReadonlyArray<ReadonlyArray<string>> = [["click", "[data-testid=widen]"]]
const states: ReadonlyArray<DemoState> = [
  { name: "same before the click", steps: [] },
  { name: "wider after the click", steps: widen },
  { name: "wider, allowed", steps: widen, allow: { percent: 0.1, reason: "self-test: 500 pixels of 921600 are allowed" } }
]

const version = await callAgentBrowser("version-check", ["--version"])
const result = await runScreens({
  root: repositoryRoot,
  pagesDir: path.join(repositoryRoot, "demo"),
  original: path.join(repositoryRoot, "scripts/screens/selftest/original.ts"),
  port: path.join(repositoryRoot, "scripts/screens/selftest/port.ts"),
  states,
  serverPort: loadKitConfig().ports.screens,
  outDir: path.join(repositoryRoot, ".cache/screens-selftest/pages"),
  evidenceDir: path.join(repositoryRoot, ".cache/screens-selftest/evidence"),
  sessionPrefix: "screens-selftest"
})

const failures: Array<string> = [...result.problems]
const [same, wider, allowed] = result.pairs
if (same === undefined || wider === undefined || allowed === undefined) {
  failures.push(`expected 3 pairs, got ${result.pairs.length}`)
} else {
  if (same.differentPixels !== 0 || !same.withinAllowance) {
    failures.push(`"${same.state}": expected 0 differing pixels, got ${same.differentPixels}`)
  }
  if (wider.differentPixels !== 500 || wider.withinAllowance) {
    failures.push(`"${wider.state}": expected exactly 500 differing pixels (10 wide, 50 high) over the allowance, got ${wider.differentPixels}`)
  }
  if (allowed.differentPixels !== 500 || !allowed.withinAllowance) {
    failures.push(`"${allowed.state}": expected 500 differing pixels within the allowance, got ${allowed.differentPixels}`)
  }
  if (result.worst?.state !== wider.state) {
    failures.push(`expected the worst pair to be "${wider.state}", got "${result.worst?.state}"`)
  }
  if (screensPass(result)) {
    failures.push("the kit reported PASS although one pair differs beyond its allowance")
  }
  const markdown = renderScreensMarkdown(result, "bun run screens:selftest", version.output)
  if (!markdown.includes("Result: **FAIL**") || !markdown.includes("| Pairs over their allowance | 1 |")) {
    failures.push("the report does not say FAIL with one pair over its allowance")
  }
}

console.log(
  `screens self-test: ${result.pairs.map((pair) => `"${pair.state}" ${pair.differentPixels} px`).join(", ")}; ${version.output}`
)
if (failures.length > 0) {
  for (const failure of failures) {
    console.error(`  FAIL: ${failure}`)
  }
  console.error("screens self-test: FAIL; images in .cache/screens-selftest/evidence/")
  process.exit(1)
}
console.log("screens self-test: PASS; images in .cache/screens-selftest/evidence/")
