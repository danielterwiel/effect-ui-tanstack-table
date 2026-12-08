import { readFileSync, writeFileSync } from "node:fs"
import { PNG } from "pngjs"
import { comparePixels } from "../../oracle/kit/drawn.ts"

export interface ScreenDiff {
  readonly width: number
  readonly height: number
  readonly differentPixels: number
  readonly percent: number
  readonly sizeMismatch: boolean
}

export const diffImages = (original: PNG, port: PNG): ScreenDiff & { readonly image: PNG } => {
  const compared = comparePixels(original, port, 0)
  const total = compared.width * compared.height
  return {
    width: compared.width,
    height: compared.height,
    differentPixels: compared.different,
    percent: total === 0 ? 0 : (compared.different / total) * 100,
    sizeMismatch: compared.sizeMismatch,
    image: compared.diff
  }
}

export const diffFiles = (originalFile: string, portFile: string, diffFile: string): ScreenDiff => {
  const { image, ...diff } = diffImages(PNG.sync.read(readFileSync(originalFile)), PNG.sync.read(readFileSync(portFile)))
  writeFileSync(diffFile, PNG.sync.write(image))
  return diff
}
