import { existsSync, readdirSync } from "node:fs"
import path from "node:path"

const oracleFile = /\.oracle\.test\.tsx?$/

export const notesPointer =
  'TEMPLATE.md, "Gate 3: laws and the gap check", which sums up the "Oracles" section of the Effect UI notes'

export const lawFiles = (root: string): Array<string> => {
  const directory = path.join(root, "laws")
  if (!existsSync(directory)) {
    return []
  }
  return readdirSync(directory, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && oracleFile.test(entry.name))
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"))
    .sort()
}

export const noLawsMessage = (script: string): string =>
  `${script}: no law yet. Write laws/<name>.oracle.test.ts with oracleProperty from @tanstack/oracles: see ${notesPointer}.`

export const authoredMutants = (root: string): boolean => {
  const directory = path.join(root, "laws/mutants")
  return existsSync(directory) && readdirSync(directory).some((name) => name.endsWith(".json"))
}
