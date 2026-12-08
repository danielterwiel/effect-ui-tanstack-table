import path from "node:path"
import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"
import { testSettings } from "./scripts/shared/test-aliases.ts"

const root = path.dirname(fileURLToPath(import.meta.url))

const portTests = ["test/**/*.{test,spec}.{ts,tsx,js,jsx,mts,mjs}", "test/**/__tests__/**/*.{ts,tsx,js,jsx}"]
const endToEndSpecs: Array<string> = []
const kitTests = ["scripts/**/*.test.ts", "oracle/kit/**/*.test.ts"]
const kitDomTests = ["scripts/**/*.dom.test.ts", "oracle/kit/**/*.dom.test.ts"]

const harnessSettings = testSettings(root)

const exact = (name: string, target: string) => ({
  find: new RegExp(`^${name}$`),
  replacement: path.resolve(root, target)
})

const portSettings = {
  resolve: {
    alias: [
      exact("react", "test-support/react.ts"),
      exact("react/jsx-runtime", "test-support/jsx-runtime.ts"),
      exact("react/jsx-dev-runtime", "test-support/jsx-dev-runtime.ts"),
      exact("react-dom/server", "test-support/react-dom-server.ts"),
      exact("@testing-library/react", "test-support/testing-library.ts"),
      exact("@tanstack/react-store", "test-support/react-store.ts"),
      exact("effect-ui-harness", "harness/src/index.ts"),
      { find: /^effect-ui-harness\/(.*)$/, replacement: `${path.resolve(root, "harness/src")}/$1` }
    ]
  },
  oxc: { jsx: { runtime: "automatic" as const, importSource: "react" } }
}

export default defineConfig({
  test: {
    projects: [
      {
        ...portSettings,
        test: {
          name: "port",
          root,
          environment: "jsdom",
          globals: true,
          include: portTests,
          exclude: ["**/node_modules/**", ...endToEndSpecs],
          restoreMocks: true,
          setupFiles: ["./vitest.setup.ts"]
        }
      },
      {
        ...harnessSettings,
        test: {
          name: "harness",
          root,
          environment: "jsdom",
          include: ["harness/test/**/*.test.{ts,tsx}"],
          exclude: ["**/node_modules/**"]
        }
      },
      {
        test: {
          name: "kit",
          root,
          environment: "node",
          include: kitTests,
          exclude: ["**/node_modules/**", ...kitDomTests],
          testTimeout: 30_000
        }
      },
      {
        test: {
          name: "kit-dom",
          root,
          environment: "jsdom",
          include: kitDomTests,
          exclude: ["**/node_modules/**"]
        }
      }
    ]
  }
})
