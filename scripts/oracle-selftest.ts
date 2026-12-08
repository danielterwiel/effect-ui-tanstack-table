import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"
import { renderOracleJson, renderOracleMarkdown } from "../oracle/kit/report.ts"
import { runOracle } from "../oracle/kit/run.ts"
import type { OracleResult } from "../oracle/kit/run.ts"
import { differingSuite, equalSuite, expectedDifferences, expectedShrunkSequence } from "../oracle/selftest/scenarios.ts"
import { loadKitConfig, repositoryRoot } from "./shared/config.ts"

const outDir = path.join(repositoryRoot, ".cache/oracle-selftest")
const failures: Array<string> = []

const check = (condition: boolean, message: string): void => {
  if (!condition) {
    failures.push(message)
  }
}

const run = (suite: typeof equalSuite): Promise<OracleResult> =>
  runOracle({
    root: repositoryRoot,
    original: path.join(repositoryRoot, "oracle/selftest/original.tsx"),
    port: path.join(repositoryRoot, "oracle/selftest/twin.ts"),
    suite,
    serverPort: loadKitConfig().ports.oracle,
    outDir: path.join(outDir, "pages")
  })

const save = (name: string, result: OracleResult): void => {
  mkdirSync(outDir, { recursive: true })
  writeFileSync(path.join(outDir, `${name}.md`), renderOracleMarkdown(result, "bun run oracle:selftest"))
  writeFileSync(path.join(outDir, `${name}.json`), renderOracleJson(result))
}

const equal = await run(equalSuite)
save("equal", equal)
check(equal.problems.length === 0, `equal twin: problems: ${equal.problems.join("; ")}`)
check(equal.totals.mismatches === 0, `equal twin: expected 0 mismatches, got ${equal.totals.mismatches}`)
check(equal.totals.handWritten === equalSuite.scenarios.length, "equal twin: not every hand-written scenario ran")
check(equal.totals.stepsCompared > 0, "equal twin: no step was compared")
for (const scenario of [...equal.scenarios, ...equal.generated]) {
  if (scenario.mismatch !== null) {
    failures.push(`equal twin: "${scenario.name}" differs at step ${scenario.mismatch.step} (${scenario.mismatch.action}):\n${scenario.mismatch.diff}`)
  }
}
for (const generated of equal.generated) {
  check(generated.sequencesRun >= generated.sequencesRequested, `equal twin: "${generated.name}" ran ${generated.sequencesRun} sequences`)
}

const differing = await run(differingSuite)
save("differing", differing)
check(differing.problems.length === 0, `differing twin: problems: ${differing.problems.join("; ")}`)
for (const expected of expectedDifferences) {
  const actual = differing.scenarios.find((scenario) => scenario.name === expected.scenario)
  if (actual === undefined) {
    failures.push(`differing twin: "${expected.scenario}" did not run`)
  } else if (expected.step === null) {
    check(actual.mismatch === null, `differing twin: "${expected.scenario}" should be equal, the kit reported step ${actual.mismatch?.step}`)
  } else if (actual.mismatch === null) {
    failures.push(`differing twin: "${expected.scenario}" has a deliberate difference the kit did not report`)
  } else {
    check(
      actual.mismatch.step === expected.step && JSON.stringify(actual.mismatch.kinds) === JSON.stringify(expected.kinds),
      `differing twin: "${expected.scenario}" expected step ${expected.step} (${expected.kinds.join(", ")}), got step ${actual.mismatch.step} (${actual.mismatch.kinds.join(", ")})`
    )
    check(actual.mismatch.diff.trim() !== "", `differing twin: "${expected.scenario}" has an empty diff`)
  }
}
const found = differing.generated[0]
if (found === undefined || found.mismatch === null || found.counterexample === null) {
  failures.push("differing twin: the generated sequences did not find the third-increment difference")
} else {
  check(
    JSON.stringify(found.counterexample) === JSON.stringify(expectedShrunkSequence),
    `differing twin: expected the counterexample to shrink to three increments, got ${JSON.stringify(found.counterexample)}`
  )
  check(found.shrinks > 0 || found.counterexample.length === 3, "differing twin: no shrinking happened")
}

const deliberate = expectedDifferences.filter((expected) => expected.step !== null).length
console.log(
  `oracle self-test: equal twin ${equal.totals.handWritten} hand-written + ${equal.totals.generatedSequences} generated sequences, ${equal.totals.stepsCompared} steps compared, ${equal.totals.mismatches} mismatches`
)
console.log(
  `oracle self-test: differing twin ${differing.scenarios.filter((scenario) => scenario.mismatch !== null).length} of ${deliberate} deliberate differences reported; generated counterexample ${JSON.stringify(found?.counterexample ?? null)} after ${found?.shrinks ?? 0} shrink(s), seed ${found?.seed}`
)
if (failures.length > 0) {
  for (const failure of failures) {
    console.error(`  FAIL: ${failure}`)
  }
  console.error(`oracle self-test: FAIL (${failures.length}); reports in .cache/oracle-selftest/`)
  process.exit(1)
}
console.log("oracle self-test: PASS; reports in .cache/oracle-selftest/")
