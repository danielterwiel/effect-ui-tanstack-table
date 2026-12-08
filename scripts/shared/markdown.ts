export const escapeCell = (value: string): string => value.replace(/\|/g, "\\|").replace(/\r?\n/g, " ")

export const table = (header: ReadonlyArray<string>, rows: ReadonlyArray<ReadonlyArray<string>>): string =>
  [
    `| ${header.join(" | ")} |`,
    `| ${header.map(() => "---").join(" | ")} |`,
    ...rows.map((row) => `| ${row.map(escapeCell).join(" | ")} |`)
  ].join("\n")

export const code = (value: string): string => `\`${value.replace(/`/g, "'")}\``

export const fence = (language: string, body: string): string => {
  const longest = Math.max(2, ...[...body.matchAll(/`+/g)].map((match) => match[0].length))
  const ticks = "`".repeat(longest + 1)
  return `${ticks}${language}\n${body}\n${ticks}`
}
