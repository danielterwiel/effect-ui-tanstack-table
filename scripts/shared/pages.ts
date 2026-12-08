import path from "node:path"
import { build } from "vite"

export interface PageBuild {
  readonly root: string
  readonly pagesDir: string
  readonly pages: ReadonlyArray<string>
  readonly outDir: string
  readonly alias?: Readonly<Record<string, string>>
  readonly minify?: boolean
}

export const buildPages = async (options: PageBuild): Promise<void> => {
  await build({
    configFile: false,
    root: options.pagesDir,
    base: "./",
    logLevel: "warn",
    publicDir: false,
    resolve: {
      alias: Object.entries(options.alias ?? {}).map(([find, replacement]) => ({ find, replacement })),
      dedupe: ["react", "react-dom", "effect"]
    },
    oxc: { jsx: { runtime: "automatic", importSource: "react" } },
    build: {
      outDir: options.outDir,
      emptyOutDir: true,
      minify: options.minify ?? false,
      sourcemap: false,
      target: "es2023",
      modulePreload: false,
      reportCompressedSize: false,
      rollupOptions: { input: options.pages.map((page) => path.join(options.pagesDir, page)) }
    }
  })
}
