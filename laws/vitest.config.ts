import path from "node:path"
import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"
import { testSettings } from "../scripts/shared/test-aliases.ts"

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))

export default defineConfig({
  root,
  ...testSettings(root),
  test: {
    environment: "jsdom",
    include: ["laws/**/*.oracle.test.{ts,tsx}"],
    exclude: ["**/node_modules/**"]
  }
})
