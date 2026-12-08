import { spawnSync } from "node:child_process"
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { parseArgs } from "node:util"
import { build } from "vite"
import type { Plugin } from "vite"

const { values } = parseArgs({ options: { root: { type: "string" } } })
const root = path.resolve(values.root ?? path.join(path.dirname(fileURLToPath(import.meta.url)), ".."))
const sourceDir = path.join(root, "src")
const outDir = path.join(root, "dist")

interface PackageJson {
  readonly name: string
  readonly exports?: Record<string, string | { readonly types?: string; readonly import?: string }>
  readonly dependencies?: Record<string, string>
  readonly peerDependencies?: Record<string, string>
}

const fail = (message: string): never => {
  console.error(`build: ${message}`)
  process.exit(1)
}

const packageJson: PackageJson = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"))
const runtimePackages = [...Object.keys(packageJson.dependencies ?? {}), ...Object.keys(packageJson.peerDependencies ?? {})]

for (const forbidden of ["react", "react-dom"]) {
  if (runtimePackages.includes(forbidden)) {
    fail(`${forbidden} is in dependencies or peerDependencies; it may only be a devDependency`)
  }
}

const exported = Object.entries(packageJson.exports ?? {}).filter(([subpath]) => subpath !== "./package.json")
const scriptEntries: Record<string, string> = {}
const requiredFiles: Array<string> = []

for (const [subpath, target] of exported) {
  const file = typeof target === "string" ? target : target.import
  if (file === undefined || !file.startsWith("./dist/")) {
    fail(`exports["${subpath}"] must point into ./dist/`)
    continue
  }
  requiredFiles.push(file)
  if (typeof target !== "string" && target.types !== undefined) {
    requiredFiles.push(target.types)
  }
  if (file.endsWith(".js")) {
    const name = file.slice("./dist/".length, -".js".length)
    const source = path.join(sourceDir, `${name}.ts`)
    if (!existsSync(source)) {
      fail(`exports["${subpath}"] needs src/${name}.ts`)
    }
    scriptEntries[name] = source
  }
}

if (Object.keys(scriptEntries).length === 0) {
  fail('package.json "exports" names no ./dist/*.js entry')
}

const isRuntimePackage = (id: string): boolean => runtimePackages.some((name) => id === name || id.startsWith(`${name}/`))

const isBare = (id: string): boolean => !id.startsWith(".") && !id.startsWith("/") && !id.startsWith("\0") && !/^[a-z]+:/i.test(id)

const onlyDeclaredPackages: Plugin = {
  name: "only-declared-packages",
  enforce: "pre",
  resolveId(id, importer) {
    if (isBare(id) && !isRuntimePackage(id)) {
      this.error(
        `${importer === undefined ? "an entry" : path.relative(root, importer)} imports "${id}", which is not in dependencies or peerDependencies`
      )
    }
    return null
  }
}

rmSync(outDir, { recursive: true, force: true })

await build({
  configFile: false,
  root,
  logLevel: "warn",
  plugins: [onlyDeclaredPackages],
  build: {
    outDir,
    emptyOutDir: true,
    minify: false,
    sourcemap: false,
    target: "es2023",
    copyPublicDir: false,
    lib: { entry: scriptEntries, formats: ["es"] },
    rollupOptions: {
      external: (id) => isBare(id) && isRuntimePackage(id),
      output: { entryFileNames: "[name].js", chunkFileNames: "chunks/[name]-[hash].js" }
    }
  }
})

const typescript = spawnSync(
  process.execPath,
  [path.join(root, "node_modules/typescript/bin/tsc"), "-p", path.join(root, "tsconfig.build.json")],
  { stdio: "inherit" }
)
if (typescript.status !== 0) {
  fail("declaration emit failed")
}

const javascriptExtension: Record<string, string> = { ts: "js", tsx: "js", mts: "mjs", cts: "cjs" }

const withJavascriptSpecifiers = (declaration: string): string =>
  declaration.replace(
    /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(["'])(\.{1,2}\/[^"']*?)\.(ts|tsx|mts|cts)\2/g,
    (match, lead: string, quote: string, specifier: string, extension: string) =>
      specifier.endsWith(".d") ? match : `${lead}${quote}${specifier}.${javascriptExtension[extension] ?? "js"}${quote}`
  )

const rewriteDeclarations = (directory: string): void => {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      rewriteDeclarations(file)
    } else if (/\.d\.(ts|mts|cts)$/.test(entry.name)) {
      const before = readFileSync(file, "utf8")
      const after = withJavascriptSpecifiers(before)
      if (after !== before) {
        writeFileSync(file, after)
      }
    }
  }
}
rewriteDeclarations(outDir)

const copyStyles = (directory: string): void => {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const from = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      copyStyles(from)
    } else if (entry.name.endsWith(".css")) {
      const to = path.join(outDir, path.relative(sourceDir, from))
      mkdirSync(path.dirname(to), { recursive: true })
      cpSync(from, to)
    }
  }
}
copyStyles(sourceDir)

for (const file of requiredFiles) {
  if (!existsSync(path.join(root, file))) {
    fail(`package.json "exports" names ${file}, which the build did not write`)
  }
}

const listFiles = (directory: string): Array<string> =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? listFiles(path.join(directory, entry.name)) : [path.join(directory, entry.name)]
  )

const written = listFiles(outDir).sort()
const bytes = written.reduce((sum, file) => sum + statSync(file).size, 0)
console.log(`build: wrote ${written.length} file(s), ${bytes} bytes, to dist/`)
