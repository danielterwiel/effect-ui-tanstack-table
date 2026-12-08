import { writeFileSync } from "node:fs"
import path from "node:path"
import { states } from "../demo/states.ts"
import { callAgentBrowser } from "./screens/agent-browser.ts"
import { formatPercent, renderScreensMarkdown, screensPass } from "./screens/report.ts"
import { runScreens } from "./screens/run.ts"
import { loadKitConfig, repositoryRoot } from "./shared/config.ts"

const evidenceDir = path.join(repositoryRoot, "evidence")
const version = await callAgentBrowser("version-check", ["--version"])
if (!version.ok) {
  console.error(`screens: agent-browser is not available: ${version.output}`)
  process.exit(1)
}

const result = await runScreens({
  root: repositoryRoot,
  pagesDir: path.join(repositoryRoot, "demo"),
  original: path.join(repositoryRoot, "demo/original.tsx"),
  port: path.join(repositoryRoot, "demo/port.ts"),
  states,
  serverPort: loadKitConfig().ports.screens,
  outDir: path.join(repositoryRoot, ".cache/demo"),
  evidenceDir,
  sessionPrefix: "screens"
})

writeFileSync(path.join(evidenceDir, "SCREENS.md"), renderScreensMarkdown(result, "bun run screens", version.output))
writeFileSync(path.join(evidenceDir, "screens.json"), `${JSON.stringify(result, null, 2)}\n`)

console.log(
  `screens: ${result.pairs.length} pair(s), worst difference ${result.worst === null ? "n/a" : `${formatPercent(result.worst.percent)} (${result.worst.state})`}`
)
for (const problem of result.problems) {
  console.error(`  problem: ${problem}`)
}
if (!screensPass(result)) {
  console.error("screens: FAIL; see evidence/SCREENS.md")
  process.exit(1)
}
console.log("screens: PASS; wrote evidence/SCREENS.md")
