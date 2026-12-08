import { parseArgs } from "node:util"
import { percent, resultLine } from "./parity/report.ts"
import { defaultOptions, runParity } from "./parity/run.ts"

const { values } = parseArgs({
  options: {
    root: { type: "string" },
    pair: { type: "string", multiple: true },
    overrides: { type: "string" },
    "known-failing": { type: "string" },
    markdown: { type: "string" },
    json: { type: "string" }
  }
})

const defaults = defaultOptions(values.root ?? process.cwd())
const pairs = (values.pair ?? []).map((value) => {
  const [upstream, port] = value.split(":")
  if (upstream === undefined || port === undefined || upstream === "" || port === "") {
    console.error(`--pair expects <folder of the originals>:<folder of the port>, got ${value}`)
    process.exit(2)
  }
  return { upstream, port }
})

const report = runParity({
  ...defaults,
  pairs: pairs.length === 0 ? defaults.pairs : pairs,
  overrides: values.overrides ?? defaults.overrides,
  knownFailing: values["known-failing"] ?? defaults.knownFailing,
  markdown: values.markdown ?? defaults.markdown,
  json: values.json ?? defaults.json
})

const totals = report.totals
console.log(
  `parity: ${totals.upstreamTests} original tests in ${totals.upstreamFiles} files: ported ${totals.ported}, adapted ${totals.adapted}, not-applicable ${totals.notApplicable}, not-exposed ${totals.notExposed}, missing ${totals.missing}; failing (listed in ${report.knownFailingFile}) ${totals.knownFailing}; lines unchanged ${percent(totals.pairedUnchangedLines, totals.pairedUpstreamLines)}`
)
for (const problem of report.problems) {
  console.error(`  ${problem.kind}: ${problem.file}${problem.test === "" ? "" : ` › ${problem.test}`}: ${problem.detail}`)
}
if (report.problems.length > 0) {
  console.error(`parity: FAIL, ${report.problems.length} problem(s); see ${values.markdown ?? defaults.markdown}`)
  process.exit(1)
}
console.log(`parity: ${resultLine(report)}; wrote ${values.markdown ?? defaults.markdown} and ${values.json ?? defaults.json}`)
