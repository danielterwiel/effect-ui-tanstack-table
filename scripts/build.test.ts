import { spawnSync } from "node:child_process"
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll, describe, expect, it } from "vitest"

const template = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const roots: Array<string> = []

afterAll(() => {
  for (const root of roots) {
    rmSync(root, { recursive: true, force: true })
  }
})

const manifest = (changes: Record<string, unknown> = {}): string =>
  JSON.stringify({
    name: "fixture",
    private: true,
    type: "module",
    exports: { ".": { types: "./dist/index.d.ts", import: "./dist/index.js" } },
    peerDependencies: { effect: "4.2.1" },
    devDependencies: { react: "19.2.8" },
    ...changes
  })

const fixture = (files: Record<string, string>): string => {
  const root = mkdtempSync(path.join(tmpdir(), "build-fixture-"))
  roots.push(root)
  cpSync(path.join(template, "tsconfig.base.json"), path.join(root, "tsconfig.base.json"))
  cpSync(path.join(template, "tsconfig.build.json"), path.join(root, "tsconfig.build.json"))
  symlinkSync(path.join(template, "node_modules"), path.join(root, "node_modules"), "dir")
  for (const [name, content] of Object.entries({ "package.json": manifest(), ...files })) {
    const target = path.join(root, name)
    mkdirSync(path.dirname(target), { recursive: true })
    writeFileSync(target, content)
  }
  return root
}

const build = (root: string): { readonly status: number | null; readonly output: string } => {
  const result = spawnSync(process.execPath, [path.join(template, "scripts/build.ts"), "--root", root], { encoding: "utf8" })
  return { status: result.status, output: `${result.stdout}${result.stderr}` }
}

const read = (root: string, file: string): string => readFileSync(path.join(root, file), "utf8")

const twoEntries = {
  "package.json": manifest({
    exports: {
      ".": { types: "./dist/index.d.ts", import: "./dist/index.js" },
      "./extra": { types: "./dist/extra.d.ts", import: "./dist/extra.js" },
      "./styles.css": "./dist/styles.css",
      "./package.json": "./package.json"
    }
  }),
  "src/index.ts": [
    'import { Option } from "effect"',
    'import { double } from "./helper.ts"',
    'import type { Size } from "./helper.ts"',
    "",
    'export type { Size } from "./helper.ts"',
    'export * from "./nested/deep.ts"',
    "export const some = (value: number): Option.Option<number> => Option.some(double(value))",
    "export const unit: Size = { width: 1 }",
    'export const lazy = (): Promise<typeof import("./nested/deep.ts")> => import("./nested/deep.ts")',
    'export const fileName: "./helper.ts" = "./helper.ts"',
    ""
  ].join("\n"),
  "src/nested/deep.ts": 'import type { Size } from "../helper.ts"\n\nexport const deep: Size = { width: 2 }\n',
  "src/helper.ts": "export interface Size {\n  readonly width: number\n}\n\nexport const double = (value: number): number => value * 2\n",
  "src/extra.ts": 'import { double } from "./helper.ts"\n\nexport const four = double(2)\n',
  "src/styles.css": ".a { color: red }\n"
}

describe("the build", () => {
  it("writes one module and one declaration file for each export, and copies the CSS", () => {
    const root = fixture(twoEntries)
    const result = build(root)
    expect(result.output).toContain("build: wrote")
    expect(result.status).toBe(0)
    for (const file of ["dist/index.js", "dist/index.d.ts", "dist/extra.js", "dist/extra.d.ts", "dist/helper.d.ts", "dist/styles.css"]) {
      expect(existsSync(path.join(root, file)), file).toBe(true)
    }
    expect(read(root, "dist/styles.css")).toBe(".a { color: red }\n")
  })

  it("leaves the peer dependency as an import and bundles nothing of it", () => {
    const root = fixture(twoEntries)
    build(root)
    expect(read(root, "dist/index.js")).toMatch(/from "effect"/)
    expect(read(root, "dist/index.js").length).toBeLessThan(2000)
  })

  it("writes declarations that import siblings by their .js name", () => {
    const root = fixture(twoEntries)
    build(root)
    const index = read(root, "dist/index.d.ts")
    expect(index).toContain('import type { Size } from "./helper.js"')
    expect(index).toContain('export type { Size } from "./helper.js"')
    expect(index).toContain('export * from "./nested/deep.js"')
    expect(index).toContain('import("./nested/deep.js")')
    expect(index).toContain('fileName: "./helper.ts"')
    expect(index.replace('fileName: "./helper.ts"', "")).not.toMatch(/\.ts["']/)
    expect(read(root, "dist/nested/deep.d.ts")).toContain('from "../helper.js"')
  })

  it("writes declarations a consumer can typecheck without the sources", () => {
    const root = fixture(twoEntries)
    build(root)
    rmSync(path.join(root, "src"), { recursive: true })
    mkdirSync(path.join(root, "consumer"))
    writeFileSync(
      path.join(root, "consumer/use.ts"),
      'import { deep, some, unit, type Size } from "../dist/index.js"\n\nexport const sizes: ReadonlyArray<Size> = [deep, unit]\nexport const wrong: string = some(1)\n'
    )
    const result = spawnSync(
      process.execPath,
      [
        path.join(template, "node_modules/typescript/bin/tsc"),
        "--ignoreConfig",
        "--noEmit",
        "--strict",
        "--module",
        "esnext",
        "--moduleResolution",
        "bundler",
        "--target",
        "es2023",
        "--types",
        "",
        path.join(root, "consumer/use.ts")
      ],
      { encoding: "utf8", cwd: root }
    )
    const output = `${result.stdout}${result.stderr}`
    expect(output).toContain("consumer/use.ts(4,14): error TS2322")
    expect(output.match(/error TS/g)).toHaveLength(1)
  })

  it("writes the same bytes on a second run", () => {
    const root = fixture(twoEntries)
    build(root)
    const first = ["dist/index.js", "dist/index.d.ts", "dist/extra.js"].map((file) => read(root, file))
    build(root)
    expect(["dist/index.js", "dist/index.d.ts", "dist/extra.js"].map((file) => read(root, file))).toEqual(first)
  })

  it("removes what an earlier build left behind", () => {
    const root = fixture(twoEntries)
    mkdirSync(path.join(root, "dist"), { recursive: true })
    writeFileSync(path.join(root, "dist/old.js"), "export {}\n")
    build(root)
    expect(existsSync(path.join(root, "dist/old.js"))).toBe(false)
  })

  it.each(["dependencies", "peerDependencies"])("refuses react in %s", (field) => {
    const root = fixture({ "package.json": manifest({ [field]: { react: "19.2.8" } }), "src/index.ts": "export const a = 1\n" })
    const result = build(root)
    expect(result.status).toBe(1)
    expect(result.output).toContain("react is in dependencies or peerDependencies; it may only be a devDependency")
  })

  it("stops when src imports a package that is only a devDependency", () => {
    const root = fixture({ "src/index.ts": 'import { useState } from "react"\n\nexport const hook = useState\n' })
    const result = build(root)
    expect(result.status).not.toBe(0)
    expect(result.output).toContain('src/index.ts imports "react", which is not in dependencies or peerDependencies')
  })

  it("stops when an export points outside dist", () => {
    const root = fixture({ "package.json": manifest({ exports: { ".": "./src/index.ts" } }), "src/index.ts": "export const a = 1\n" })
    const result = build(root)
    expect(result.status).toBe(1)
    expect(result.output).toContain('exports["."] must point into ./dist/')
  })

  it("stops when an export has no source file", () => {
    const root = fixture({
      "package.json": manifest({ exports: { ".": "./dist/index.js", "./extra": "./dist/extra.js" } }),
      "src/index.ts": "export const a = 1\n"
    })
    const result = build(root)
    expect(result.status).toBe(1)
    expect(result.output).toContain('exports["./extra"] needs src/extra.ts')
  })

  it("stops when an export names a file the build does not write", () => {
    const root = fixture({
      "package.json": manifest({ exports: { ".": "./dist/index.js", "./styles.css": "./dist/styles.css" } }),
      "src/index.ts": "export const a = 1\n"
    })
    const result = build(root)
    expect(result.status).toBe(1)
    expect(result.output).toContain('names ./dist/styles.css, which the build did not write')
  })

  it("stops on a type error", () => {
    const root = fixture({ "src/index.ts": 'export const a: number = "one"\n' })
    const result = build(root)
    expect(result.status).toBe(1)
    expect(result.output).toContain("declaration emit failed")
  })

  it("stops on an index access that is not checked, as the strict flags stay on", () => {
    const root = fixture({ "src/index.ts": "export const first = (list: ReadonlyArray<number>): number => list[0]\n" })
    expect(build(root).status).toBe(1)
  })
})
