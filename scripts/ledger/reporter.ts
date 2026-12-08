import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"
import { stripVTControlCharacters } from "node:util"
import type { Reporter, SerializedError, TestCase, TestModule, TestRunEndReason, Vitest } from "vitest/node"
import type { RecordedModule, RecordedTest, RunRecord } from "./model.ts"

export const runFileVariable = "KNOWN_FAILING_RUN_FILE"

const firstLine = (error: { readonly message?: unknown }): string => {
  const message = typeof error.message === "string" ? error.message : String(error.message)
  return stripVTControlCharacters(message).split("\n")[0] ?? ""
}

const recorded = (test: TestCase): RecordedTest => {
  const titles = [test.name]
  let hookFailure: string | null = null
  let parent = test.parent
  while (parent.type === "suite") {
    titles.unshift(parent.name)
    hookFailure ??= parent.errors().map(firstLine)[0] ?? null
    parent = parent.parent
  }
  hookFailure ??= parent.errors().map(firstLine)[0] ?? null
  const result = test.result()
  return {
    titles,
    state: result.state,
    message: result.state === "failed" ? (result.errors.map(firstLine)[0] ?? "") : null,
    hookFailure
  }
}

export default class LedgerReporter implements Reporter {
  private root = process.cwd()

  onInit(vitest: Vitest): void {
    this.root = vitest.config.root
  }

  onTestRunEnd(
    testModules: ReadonlyArray<TestModule>,
    unhandledErrors: ReadonlyArray<SerializedError>,
    reason: TestRunEndReason
  ): void {
    const target = process.env[runFileVariable]
    if (target === undefined || target === "") {
      return
    }
    const modules: Array<RecordedModule> = testModules.map((testModule) => ({
      file: path.relative(this.root, testModule.moduleId).split(path.sep).join("/"),
      project: testModule.project.name,
      errors: testModule.errors().map(firstLine),
      tests: [...testModule.children.allTests()].map(recorded)
    }))
    const record: RunRecord = { reason, unhandledErrors: unhandledErrors.map(firstLine), modules }
    mkdirSync(path.dirname(target), { recursive: true })
    writeFileSync(target, `${JSON.stringify(record, null, 2)}\n`)
  }
}
