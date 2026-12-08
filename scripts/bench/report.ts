import { code, table } from "../shared/markdown.ts"
import type { BenchResult, BundleSize, CaseResult, SideMeasure } from "./types.ts"

const milliseconds = (value: number): string => (Number.isNaN(value) ? "n/a" : value < 10 ? value.toFixed(2) : value.toFixed(1))

const kilobytes = (bytes: number): string => `${(bytes / 1000).toFixed(1)} kB`

const spread = (measure: SideMeasure): string =>
  `${milliseconds(measure.time.min)} to ${milliseconds(measure.time.max)}, middle half ${milliseconds(measure.time.q1)} to ${milliseconds(measure.time.q3)}`

const longTasks = (measure: SideMeasure): string =>
  measure.longTasks === 0
    ? "0"
    : `${measure.longTasks} in ${measure.runsWithLongTasks} of ${measure.samples.length} runs, longest ${milliseconds(measure.longestTaskMs)} ms`

const ratio = (port: number, original: number): string => (original === 0 ? "n/a" : `${(port / original).toFixed(2)}x`)

export const slowerOrLarger = (result: BenchResult): Array<string> => {
  const lines: Array<string> = []
  for (const entry of result.cases) {
    if (entry.port.time.median > entry.original.time.median) {
      lines.push(
        `SLOWER: ${entry.name}: port median ${milliseconds(entry.port.time.median)} ms against ${milliseconds(entry.original.time.median)} ms for the original (${ratio(entry.port.time.median, entry.original.time.median)}).`
      )
    }
    if (entry.port.longTasks > entry.original.longTasks) {
      lines.push(`MORE LONG TASKS: ${entry.name}: port ${entry.port.longTasks} against ${entry.original.longTasks} for the original, over ${result.runs} runs.`)
    }
  }
  const { original, port } = result.bundles
  if (port.gzipBytes > original.gzipBytes) {
    lines.push(
      `LARGER: the minimal consumer bundle of the port is ${kilobytes(port.gzipBytes)} gzip against ${kilobytes(original.gzipBytes)} for the original (${ratio(port.gzipBytes, original.gzipBytes)}).`
    )
  }
  return lines
}

const bundleRow = (side: string, size: BundleSize): Array<string> => [
  side,
  String(size.files),
  `${size.bytes} (${kilobytes(size.bytes)})`,
  `${size.gzipBytes} (${kilobytes(size.gzipBytes)})`
]

export const renderBenchMarkdown = (result: BenchResult, command: string): string => {
  const sections: Array<string> = [
    [
      "# Bench: the React original against the port",
      "",
      `Written by ${code(command)}. Chromium ${result.chromium}, headless, ${result.runs} runs for each side of each case, every run on a fresh page, the two sides taking turns. A time is the case's script plus a forced layout, in milliseconds. A long task is a main-thread task over 50 ms, counted with a PerformanceObserver.`
    ].join("\n")
  ]
  if (result.problems.length > 0) {
    sections.push(["## Problems", "", ...result.problems.map((problem) => `- ${problem}`)].join("\n"))
  }
  const findings = slowerOrLarger(result)
  sections.push(
    [
      "## Where the port is slower or larger",
      "",
      ...(findings.length === 0
        ? [result.cases.length === 0 ? "Nothing was measured." : "Nowhere: in every case the port's median is at or below the original's, and its bundle is not larger."]
        : findings.map((line) => `- ${line}`))
    ].join("\n")
  )
  sections.push(
    [
      "## Bundle size of a minimal consumer",
      "",
      "Each side is one entry file that imports the package and mounts it once, bundled and minified with everything it needs.",
      "",
      table(["Side", "Files", "Bytes", "Gzip bytes"], [bundleRow("original", result.bundles.original), bundleRow("port", result.bundles.port)])
    ].join("\n")
  )
  if (result.cases.length > 0) {
    sections.push(
      [
        "## Cases",
        "",
        table(
          ["Case", "Original median", "Original spread", "Port median", "Port spread", "Port against original", "Long tasks, original", "Long tasks, port"],
          result.cases.map((entry: CaseResult) => [
            entry.note === null ? entry.name : `${entry.name} (${entry.note})`,
            milliseconds(entry.original.time.median),
            spread(entry.original),
            milliseconds(entry.port.time.median),
            spread(entry.port),
            ratio(entry.port.time.median, entry.original.time.median),
            longTasks(entry.original),
            longTasks(entry.port)
          ])
        )
      ].join("\n")
    )
  }
  return `${sections.join("\n\n")}\n`
}
