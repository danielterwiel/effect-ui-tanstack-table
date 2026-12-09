import { spawnSync } from "node:child_process"
import { readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import { exampleFileName, importSpecifiers, isRelative, tsBlocks, usageExample, writeUsageExample } from "./readme-example/usage.ts"

interface Manifest {
  readonly name: string
  readonly exports: Record<string, string | { readonly types?: string; readonly import?: string }>
}

const root = realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."))
const readmeFile = path.join(root, "README.md")
const manifest: Manifest = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"))
const entry = manifest.exports["."]
const built = (condition: "types" | "import"): string =>
  path.join(root, (typeof entry === "string" ? undefined : entry?.[condition]) ?? "the main export has no such condition")

const readme = (): string => readFileSync(readmeFile, "utf8")

const scratch = (name: string): string => {
  const folder = path.join(root, ".cache/readme-example", name)
  rmSync(folder, { recursive: true, force: true })
  return folder
}

const node = (...args: ReadonlyArray<string>): { readonly status: number | null; readonly output: string } => {
  const result = spawnSync(process.execPath, args, { cwd: root, encoding: "utf8", timeout: 100_000 })
  return { status: result.status, output: `${result.stdout}${result.stderr}` }
}

const slow = { timeout: 120_000 }

describe("the usage example of README.md", () => {
  it("is the first ts block under the usage heading, and imports the package by its name and no file", () => {
    const specifiers = importSpecifiers(usageExample(readme()))
    expect(specifiers).toContain(manifest.name)
    expect(specifiers.filter(isRelative)).toEqual([])
  })

  it("compiles, as every ts block of the README does, against the declarations the package ships", slow, () => {
    const folder = scratch("compile")
    const example = writeUsageExample(readmeFile, folder)
    const blocks = tsBlocks(readme())
    const others = blocks.filter((block) => block !== blocks.find((candidate) => candidate.underUsage))
    const otherFiles = others.map((block) => `line-${block.line}.ts`)
    others.forEach((block, index) => writeFileSync(path.join(folder, otherFiles[index] ?? ""), block.code))
    expect(others.flatMap((block) => importSpecifiers(block.code)).filter(isRelative)).toEqual([])
    writeFileSync(path.join(folder, "css.d.ts"), 'declare module "*.css" {}\n')
    writeFileSync(
      path.join(folder, "tsconfig.json"),
      JSON.stringify({
        extends: path.join(root, "tsconfig.base.json"),
        compilerOptions: { types: [], moduleDetection: "force", listFiles: true },
        files: [exampleFileName, ...otherFiles, "css.d.ts"]
      })
    )
    const result = node(path.join(root, "node_modules/typescript/bin/tsc"), "-p", folder)
    const files = result.output.split("\n")
    expect(result.output).not.toContain("error TS")
    expect(result.status).toBe(0)
    expect(files).toContain(example)
    expect(files).toContain(built("types"))
    expect(files.filter((file) => file.startsWith(path.join(root, "src") + path.sep))).toEqual([])
    expect(readFileSync(example, "utf8")).toBe(usageExample(readme()))
  })

  it("runs against the built package, imported by its name, and shows what the README says", slow, () => {
    const folder = scratch("run")
    const result = node(
      path.join(root, "scripts/readme-example/run.ts"),
      "--readme",
      readmeFile,
      "--package",
      manifest.name,
      "--folder",
      folder
    )
    expect(result.output).toContain(`readme-example: "${manifest.name}" is ${built("import")}\n`)
    expect(result.output).toContain("readme-example: PASS; the example showed ")
    expect(result.output).not.toContain("FAIL")
    expect(result.status).toBe(0)
    expect(readFileSync(path.join(folder, exampleFileName), "utf8")).toBe(usageExample(readme()))
  })
})
