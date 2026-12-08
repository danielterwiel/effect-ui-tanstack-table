import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll, describe, expect, it } from "vitest"
import { countCodeLines, countLoc, renderLoc } from "./loc/count.ts"

const roots: Array<string> = []

afterAll(() => {
  for (const root of roots) {
    rmSync(root, { recursive: true, force: true })
  }
})

const fixture = (files: Record<string, string>): string => {
  const root = mkdtempSync(path.join(tmpdir(), "loc-fixture-"))
  roots.push(root)
  for (const [name, content] of Object.entries(files)) {
    const target = path.join(root, name)
    mkdirSync(path.dirname(target), { recursive: true })
    writeFileSync(target, content)
  }
  return root
}

const typed = [
  "/*! licence header */",
  "import type { Options } from './options'",
  "import { helper } from './helper'",
  "",
  "// a line comment",
  "export interface Shape {",
  "  readonly size: number",
  "}",
  "",
  "/** a doc comment */",
  "export type Size = Shape['size']",
  "",
  "export const area = (shape: Shape, options?: Options): number => {",
  "  const side: number = shape.size /* inline */",
  "",
  "  return helper(side * side, options)",
  "}",
  ""
].join("\n")

describe("the line count of an adapter", () => {
  it("erases types and comments and skips blank lines", () => {
    const root = fixture({
      "src/index.ts": typed,
      "src/helper.ts": "export const helper = (value: number, _options?: unknown): number => value\n",
      "src/options.ts": "export interface Options {\n  readonly unit: string\n}\n",
      "src/nested/view.ts": "export const view = (): string =>\n  'view'\n",
      "src/styles.css": ".a { color: red }\n",
      "src/types.d.ts": "export declare const ignored: number\n"
    })
    const report = countLoc(root)
    expect(report.files).toEqual([
      { file: "src/helper.ts", lines: 1 },
      { file: "src/index.ts", lines: 5 },
      { file: "src/nested/view.ts", lines: 1 },
      { file: "src/options.ts", lines: 0 }
    ])
    expect(report.total).toBe(7)
  })

  it("counts a file that holds only types as zero lines", () => {
    const root = fixture({ "src/only-types.ts": "export interface A {\n  a: 1\n}\nexport type B = A\n" })
    expect(countLoc(root).files).toEqual([{ file: "src/only-types.ts", lines: 0 }])
  })

  it("returns zero without a src folder", () => {
    expect(countLoc(fixture({ "README.md": "x\n" }))).toEqual({ files: [], total: 0 })
  })

  it("does not count a kept licence header", () => {
    expect(countCodeLines("/*! MIT\n * Copyright\n */\nexport const a = 1;\n\nexport const b = 2;\n")).toBe(2)
  })

  it("prints one line per file and a total, and JSON on request", () => {
    const root = fixture({ "src/index.ts": "export const a: number = 1\nexport const b: number = 2\n" })
    expect(renderLoc(countLoc(root)).split("\n").slice(1)).toEqual(["2  src/index.ts", "2  total"])
    const script = fileURLToPath(new URL("loc.ts", import.meta.url))
    const result = spawnSync(process.execPath, [script, "--json"], { cwd: root, encoding: "utf8" })
    expect(result.status).toBe(0)
    expect(JSON.parse(result.stdout)).toEqual({ files: [{ file: "src/index.ts", lines: 2 }], total: 2 })
    expect(result.stdout).not.toContain(root)
  })
})
