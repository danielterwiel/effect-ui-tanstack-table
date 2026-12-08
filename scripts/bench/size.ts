import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { gzipSync } from "node:zlib"
import type { BundleSize } from "./types.ts"

const counted = /\.(js|mjs|css)$/

export const bundleSize = (directory: string): BundleSize => {
  const files = readdirSync(directory, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && counted.test(entry.name))
    .map((entry) => path.join(entry.parentPath, entry.name))
    .sort()
  return files.reduce<BundleSize>(
    (total, file) => {
      const content = readFileSync(file)
      return {
        files: total.files + 1,
        bytes: total.bytes + content.byteLength,
        gzipBytes: total.gzipBytes + gzipSync(content, { level: 9 }).byteLength
      }
    },
    { files: 0, bytes: 0, gzipBytes: 0 }
  )
}
