import { readFileSync } from "node:fs"
import path from "node:path"

interface TestTsconfig {
  readonly compilerOptions?: {
    readonly paths?: Record<string, ReadonlyArray<string>>
    readonly jsxImportSource?: string
  }
}

export interface TestAlias {
  readonly find: RegExp
  readonly replacement: string
}

const readTestTsconfig = (root: string): TestTsconfig => JSON.parse(readFileSync(path.join(root, "tsconfig.test.json"), "utf8"))

const escapeForRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

export const aliasesFromPaths = (root: string, paths: Record<string, ReadonlyArray<string>>): Array<TestAlias> =>
  Object.entries(paths).flatMap(([pattern, targets]) => {
    const target = targets[0]
    if (target === undefined) {
      return []
    }
    if (pattern.endsWith("/*") && target.endsWith("/*")) {
      return [
        {
          find: new RegExp(`^${escapeForRegExp(pattern.slice(0, -2))}/(.*)$`),
          replacement: `${path.resolve(root, target.slice(0, -2))}/$1`
        }
      ]
    }
    return [{ find: new RegExp(`^${escapeForRegExp(pattern)}$`), replacement: path.resolve(root, target) }]
  })

export const testAliases = (root: string): Array<TestAlias> => aliasesFromPaths(root, readTestTsconfig(root).compilerOptions?.paths ?? {})

export const testSettings = (root: string) => {
  const importSource = readTestTsconfig(root).compilerOptions?.jsxImportSource
  return {
    resolve: { alias: testAliases(root) },
    ...(importSource === undefined ? {} : { oxc: { jsx: { runtime: "automatic" as const, importSource } } })
  }
}
