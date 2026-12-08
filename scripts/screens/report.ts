import { code, table } from "../shared/markdown.ts"
import type { PairResult, ScreensResult } from "./types.ts"

export const formatPercent = (percent: number): string => `${percent.toFixed(percent > 0 && percent < 0.01 ? 4 : 2)}%`

export const screensPass = (result: ScreensResult): boolean =>
  result.problems.length === 0 && result.pairs.length > 0 && result.pairs.every((pair) => pair.withinAllowance)

const resultCell = (pair: PairResult): string => {
  if (pair.withinAllowance) {
    return pair.differentPixels === 0 ? "identical" : "within the allowance"
  }
  return pair.sizeMismatch ? "DIFFERENT SIZE" : "DIFFERS"
}

export const renderScreensMarkdown = (result: ScreensResult, command: string, tool: string): string => {
  const over = result.pairs.filter((pair) => !pair.withinAllowance)
  const sections: Array<string> = [
    [
      "# Screenshots: the React original against the port",
      "",
      `Written by ${code(command)}. Each state is opened in a fresh ${tool} session for each side, the steps are replayed, and the two screenshots are compared pixel by pixel.`,
      "",
      `Result: **${screensPass(result) ? "PASS" : "FAIL"}**`,
      "",
      table(
        ["Measure", "Value"],
        [
          ["Screenshot pairs", String(result.pairs.length)],
          ["Worst difference", result.worst === null ? "n/a" : `${formatPercent(result.worst.percent)} (${result.worst.state})`],
          ["Pairs over their allowance", String(over.length)]
        ]
      )
    ].join("\n")
  ]
  if (result.problems.length > 0) {
    sections.push(["## Problems", "", ...result.problems.map((problem) => `- ${problem}`)].join("\n"))
  }
  if (result.pairs.length > 0) {
    sections.push(
      [
        "## Pairs",
        "",
        table(
          ["State", "Size", "Pixels that differ", "Difference", "Allowed", "Result"],
          result.pairs.map((pair) => [
            pair.state,
            `${pair.width}x${pair.height}`,
            String(pair.differentPixels),
            formatPercent(pair.percent),
            pair.allowedReason === null ? "0%" : `${formatPercent(pair.allowedPercent)}: ${pair.allowedReason}`,
            resultCell(pair)
          ])
        )
      ].join("\n")
    )
    sections.push(
      [
        "## Images",
        "",
        table(
          ["State", "Original", "Port", "Difference"],
          result.pairs.map((pair) => [
            pair.state,
            `![original](${pair.original})`,
            `![port](${pair.port})`,
            `![difference](${pair.diff})`
          ])
        )
      ].join("\n")
    )
  }
  return `${sections.join("\n\n")}\n`
}
