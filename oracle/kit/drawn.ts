import pixelmatch from "pixelmatch"
import { PNG } from "pngjs"

export interface PixelComparison {
  readonly width: number
  readonly height: number
  readonly different: number
  readonly sizeMismatch: boolean
}

const dataUrlPrefix = "data:image/png;base64,"

export const decodePng = (source: string | Uint8Array): PNG =>
  PNG.sync.read(
    typeof source === "string"
      ? Buffer.from(source.startsWith(dataUrlPrefix) ? source.slice(dataUrlPrefix.length) : source, "base64")
      : Buffer.from(source)
  )

export const comparePixels = (original: PNG, port: PNG, threshold = 0): PixelComparison & { readonly diff: PNG } => {
  const width = Math.max(original.width, port.width)
  const height = Math.max(original.height, port.height)
  const sizeMismatch = original.width !== port.width || original.height !== port.height
  const pad = (image: PNG): PNG => {
    if (image.width === width && image.height === height) {
      return image
    }
    const padded = new PNG({ width, height })
    PNG.bitblt(image, padded, 0, 0, image.width, image.height, 0, 0)
    return padded
  }
  const diff = new PNG({ width, height })
  const different = pixelmatch(pad(original).data, pad(port).data, diff.data, width, height, {
    threshold,
    includeAA: true
  })
  const outside = sizeMismatch ? width * height - Math.min(original.width, port.width) * Math.min(original.height, port.height) : 0
  return { width, height, different: sizeMismatch ? Math.max(different, outside) : different, sizeMismatch, diff }
}

export const comparePngSources = (original: string, port: string, threshold = 0): PixelComparison | { readonly error: string } => {
  try {
    const { diff: _diff, ...comparison } = comparePixels(decodePng(original), decodePng(port), threshold)
    return comparison
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) }
  }
}
