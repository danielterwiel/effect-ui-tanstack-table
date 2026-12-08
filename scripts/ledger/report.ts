import type { RanTest, RunCounts, Verdict } from "./compare.ts"
import { verdictPasses } from "./compare.ts"
import { chainName, entryName, ledgerFileName, problemPlace, separator } from "./model.ts"
import type { LedgerEntry, LedgerProblem } from "./model.ts"

export const renderLedger = (entries: ReadonlyArray<LedgerEntry>): string =>
  [
    `${ledgerFileName}: ${entries.length} known-failing test(s)${entries.length === 0 ? "" : ". Each is a debt, not a pass:"}`,
    ...entries.flatMap((entry, position) => [
      `  ${position + 1}. ${entryName(entry)}`,
      `     ${entry.class}: ${entry.reason}`
    ])
  ].join("\n")

export const renderLedgerProblems = (problems: ReadonlyArray<LedgerProblem>): string =>
  problems.map((problem) => `  ${[ledgerFileName, problemPlace(problem)].filter((part) => part !== "").join(" ")}: ${problem.detail}`).join("\n")

const group = (title: string, lines: ReadonlyArray<string>): Array<string> =>
  lines.length === 0 ? [] : [`  ${title} (${lines.length}):`, ...lines.map((line) => `    ${line}`)]

const tally = (counts: RunCounts): string =>
  `${counts.tests} tests: ${counts.passed} passed, ${counts.failing} failing, ${counts.skipped} skipped`

export const countsLines = (verdict: Verdict): Array<string> => [
  `test: ${tally(verdict.counts)}`,
  ...(verdict.projects.length < 2
    ? []
    : verdict.projects.map((counts) => `  ${counts.project === "" ? "(no project)" : counts.project}: ${tally(counts)}`))
]

export const entryToPaste = (test: RanTest): string =>
  JSON.stringify({
    file: test.file,
    titles: test.titles,
    ...(test.occurrence > 1 ? { occurrence: test.occurrence } : {}),
    class: "REPLACE",
    reason: "REPLACE"
  })

export const renderVerdict = (verdict: Verdict, entries: ReadonlyArray<LedgerEntry>, readmeProblem: string | undefined): string => {
  const lines = [renderLedger(entries), ...countsLines(verdict)]
  if (verdictPasses(verdict) && readmeProblem === undefined) {
    lines.push(
      entries.length === 0
        ? `test: PASS; no test fails and ${ledgerFileName} is empty`
        : `test: PASS; the ${verdict.counts.failing} failing test(s) are exactly the ${entries.length} listed in ${ledgerFileName}`
    )
    return lines.join("\n")
  }
  lines.push(
    "test: FAIL",
    ...group(
      `failing and not listed in ${ledgerFileName}`,
      verdict.unlisted.map(
        (test) =>
          `${test.file}${separator}${chainName(test)}${test.message === null || test.message === "" ? "" : `: ${test.message}`}`
      )
    ),
    ...(verdict.unlisted.length === 0
      ? []
      : [
          `  to keep one failing, add its entry to ${ledgerFileName} with a class and a reason of your own:`,
          ...verdict.unlisted.map((test) => `    ${entryToPaste(test)}`)
        ]),
    ...group(
      `listed in ${ledgerFileName} but not failing: a stale entry, remove it`,
      verdict.stale.map((stale) => `tests[${stale.entry.index}] ${entryName(stale.entry)}: the test ${stale.state === "passed" ? "passed" : "was skipped"}`)
    ),
    ...group(
      `listed in ${ledgerFileName} but no such test ran`,
      verdict.gone.map(
        (gone) =>
          `tests[${gone.entry.index}] ${entryName(gone.entry)}${
            gone.sameTitles === 0 ? "" : `: ${gone.sameTitles} test(s) with these titles ran in that file`
          }`
      )
    ),
    ...group(
      "failed outside a test, which no entry can cover",
      verdict.otherFailures.map((failure) => `${failure.file === "" ? "" : `${failure.file}: `}${failure.where}: ${failure.message}`)
    ),
    ...(readmeProblem === undefined ? [] : group("README", [readmeProblem]))
  )
  return lines.join("\n")
}
