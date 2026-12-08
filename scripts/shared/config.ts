import { readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

export const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")

export type PortName = "oracle" | "screens" | "bench"

export interface KitConfig {
  readonly ports: Readonly<Record<PortName, number>>
}

export const parseKitConfig = (source: string): KitConfig => {
  const parsed: unknown = JSON.parse(source)
  const ports = typeof parsed === "object" && parsed !== null ? (parsed as { ports?: unknown }).ports : undefined
  if (typeof ports !== "object" || ports === null) {
    throw new Error('kit.json: expected { "ports": { "oracle": n, "screens": n, "bench": n } }')
  }
  const read = (name: PortName): number => {
    const value = (ports as Record<string, unknown>)[name]
    if (typeof value !== "number" || !Number.isInteger(value) || value < 1024 || value > 65535) {
      throw new Error(`kit.json: ports.${name} must be a whole number from 1024 to 65535`)
    }
    return value
  }
  return { ports: { oracle: read("oracle"), screens: read("screens"), bench: read("bench") } }
}

export const loadKitConfig = (root: string = repositoryRoot): KitConfig =>
  parseKitConfig(readFileSync(path.join(root, "kit.json"), "utf8"))

export const relativeToRoot = (file: string, root: string = repositoryRoot): string =>
  path.relative(root, file).split(path.sep).join("/")
