import { code, fence, table } from "../../scripts/shared/markdown.ts"
import type { GeneratedResult, OracleResult, ScenarioResult } from "./run.ts"
import type { IgnoreRule, Mismatch } from "./types.ts"

const describeRule = (rule: IgnoreRule): string => {
  switch (rule.kind) {
    case "element":
      return `elements matching ${code(rule.selector)}`
    case "attribute":
      return `attribute ${code(rule.name)}${rule.selector === undefined ? "" : ` on ${code(rule.selector)}`}`
    case "text":
      return `text inside ${code(rule.selector)}`
    case "callback":
      return `callback ${code(rule.callback)}`
    case "callback-argument":
      return `argument ${rule.index} of callback ${code(rule.callback)}`
    case "command-result":
      return `return value of command ${code(rule.command)}`
  }
}

const resultCell = (mismatch: Mismatch | null): string =>
  mismatch === null ? "equal" : `MISMATCH at step ${mismatch.step} (${mismatch.kinds.join(", ")})`

const mismatchSection = (title: string, mismatch: Mismatch, sequence: ReadonlyArray<string> | null): string =>
  [
    `### ${title}`,
    "",
    `Step ${mismatch.step}: ${code(mismatch.action)}. Differs in: ${mismatch.kinds.join(", ")}.`,
    ...(sequence === null ? [] : ["", `Shrunk sequence: ${sequence.map((step) => code(step)).join(", ")}`]),
    "",
    fence("diff", mismatch.diff)
  ].join("\n")

export const isPass = (result: OracleResult): boolean => result.problems.length === 0 && result.totals.mismatches === 0

export const renderOracleMarkdown = (result: OracleResult, command: string): string => {
  const sections: Array<string> = []
  sections.push(
    [
      "# Oracle: the React original against the port",
      "",
      `Written by ${code(command)}. Both sides run in Chromium ${result.chromium}, each in its own page, and are compared after mount and after every step.`,
      "",
      `Result: **${isPass(result) ? "PASS" : "FAIL"}**`,
      "",
      table(
        ["Measure", "Count"],
        [
          ["Scenarios hand-written", String(result.totals.handWritten)],
          ["Scenarios generated (sequences run, shrinking included)", String(result.totals.generatedSequences)],
          ["Steps compared", String(result.totals.stepsCompared)],
          ["Mismatches", String(result.totals.mismatches)]
        ]
      )
    ].join("\n")
  )

  if (result.problems.length > 0) {
    sections.push(["## Problems", "", ...result.problems.map((problem) => `- ${problem}`)].join("\n"))
  }

  sections.push(
    [
      "## What is compared",
      "",
      "Tags, every attribute (`role`, `aria-*`, `data-*` and the rest), text, the value and checked state of form controls, which element has focus, every callback with its arguments in order, the return value of every command, and uncaught errors.",
      "",
      `- ${code("class")}: ${result.options.includeClass ? "compared" : "not compared"}`,
      `- ${code("style")}: ${result.options.includeStyle ? "compared" : "not compared"}`,
      `- Generated ids are numbered by first appearance when they match: ${
        result.options.generatedIds.length === 0 ? "nothing" : result.options.generatedIds.map((pattern) => code(pattern)).join(", ")
      }`,
      "",
      "### Not compared",
      "",
      table(
        ["What", "Reason", "Set by"],
        [
          ...result.builtInIgnore.map((rule) => [describeRule(rule), rule.reason, "the kit"]),
          ...result.ignore.map((rule) => [describeRule(rule), rule.reason, "this repository"])
        ]
      )
    ].join("\n")
  )

  if (result.scenarios.length > 0) {
    sections.push(
      [
        "## Hand-written scenarios",
        "",
        table(
          ["Scenario", "Subject", "Clock", "Steps", "Steps compared", "Result"],
          result.scenarios.map((scenario: ScenarioResult) => [
            scenario.name,
            code(scenario.subject),
            scenario.clock,
            String(scenario.steps),
            String(scenario.stepsCompared),
            resultCell(scenario.mismatch)
          ])
        )
      ].join("\n")
    )
  }

  if (result.generated.length > 0) {
    sections.push(
      [
        "## Generated scenarios",
        "",
        "Sequences are drawn with fast-check from the steps the repository lists. A failing sequence is shrunk to the shortest one that still differs.",
        "",
        table(
          ["Scenario", "Subject", "Clock", "Seed", "Sequences asked", "Sequences run", "Longest", "Steps compared", "Shrinks", "Result"],
          result.generated.map((scenario: GeneratedResult) => [
            scenario.name,
            code(scenario.subject),
            scenario.clock,
            String(scenario.seed),
            String(scenario.sequencesRequested),
            String(scenario.sequencesRun),
            String(scenario.longestSequence),
            String(scenario.stepsCompared),
            String(scenario.shrinks),
            resultCell(scenario.mismatch)
          ])
        )
      ].join("\n")
    )
  }

  const mismatches = [
    ...result.scenarios.flatMap((scenario) =>
      scenario.mismatch === null ? [] : [mismatchSection(scenario.name, scenario.mismatch, null)]
    ),
    ...result.generated.flatMap((scenario) =>
      scenario.mismatch === null
        ? []
        : [
            mismatchSection(
              `${scenario.name} (seed ${scenario.seed}${scenario.path === null ? "" : `, path ${scenario.path}`})`,
              scenario.mismatch,
              scenario.counterexample
            )
          ]
    )
  ]
  if (mismatches.length > 0) {
    sections.push(["## Mismatches", "", mismatches.join("\n\n")].join("\n"))
  }

  return `${sections.join("\n\n")}\n`
}

export const renderOracleJson = (result: OracleResult): string => `${JSON.stringify(result, null, 2)}\n`
