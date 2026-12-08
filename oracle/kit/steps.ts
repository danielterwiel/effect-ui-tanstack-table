import type { Locator, Page } from "playwright"
import type { ClockMode, Scenario, Step, StepStatus, Target } from "./types.ts"
import { describeStep } from "./types.ts"

export interface PointerPosition {
  x: number
  y: number
}

const actionTimeout = 5_000

const locate = async (page: Page, target: Target): Promise<Locator | StepStatus> => {
  const all = page.locator(typeof target === "string" ? target : target.query)
  const count = await all.count()
  if (count === 0) {
    return "no-target"
  }
  const one = typeof target === "string" ? all.first() : all.nth(target.index % count)
  return (await one.isVisible()) ? one : "hidden"
}

const centerOf = async (locator: Locator): Promise<PointerPosition | undefined> => {
  await locator.scrollIntoViewIfNeeded({ timeout: actionTimeout })
  const box = await locator.boundingBox()
  return box === null ? undefined : { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

export const invalidSteps = (scenario: Pick<Scenario, "name" | "clock">, steps: ReadonlyArray<Step>): Array<string> => {
  const mode: ClockMode = scenario.clock ?? "real"
  return steps.flatMap((step) => {
    if (step.type === "clock" && mode === "real") {
      return [`${scenario.name}: "${describeStep(step)}" needs clock: "frozen"`]
    }
    if (step.type === "wait" && mode === "frozen") {
      return [`${scenario.name}: "${describeStep(step)}" waits in real time; with clock: "frozen" use a clock step`]
    }
    return []
  })
}

export const applyStep = async (page: Page, step: Step, pointer: PointerPosition): Promise<StepStatus> => {
  switch (step.type) {
    case "click":
    case "dblclick":
    case "hover":
    case "focus": {
      const located = await locate(page, step.target)
      if (typeof located === "string") {
        return located
      }
      if (step.type === "click") {
        await located.click({ force: true, timeout: actionTimeout, button: step.button ?? "left" })
      } else if (step.type === "dblclick") {
        await located.dblclick({ force: true, timeout: actionTimeout })
      } else if (step.type === "hover") {
        await located.hover({ force: true, timeout: actionTimeout })
      } else {
        await located.focus({ timeout: actionTimeout })
      }
      return "done"
    }
    case "blur":
      await page.evaluate(() => window.__oracle?.blur())
      return "done"
    case "key":
      await page.keyboard.press(step.key)
      return "done"
    case "type": {
      if (step.target !== undefined) {
        const located = await locate(page, step.target)
        if (typeof located === "string") {
          return located
        }
        await located.focus({ timeout: actionTimeout })
      }
      await page.keyboard.type(step.text)
      return "done"
    }
    case "drag": {
      const located = await locate(page, step.target)
      if (typeof located === "string") {
        return located
      }
      const start = await centerOf(located)
      if (start === undefined) {
        return "hidden"
      }
      const moves = Math.max(1, step.moves ?? 4)
      await page.mouse.move(start.x, start.y)
      await page.mouse.down()
      for (let index = 1; index <= moves; index += 1) {
        await page.mouse.move(start.x + (step.by.x * index) / moves, start.y + (step.by.y * index) / moves)
      }
      await page.mouse.up()
      pointer.x = start.x + step.by.x
      pointer.y = start.y + step.by.y
      return "done"
    }
    case "pointer": {
      if (step.action === "down") {
        const located = await locate(page, step.target)
        if (typeof located === "string") {
          return located
        }
        const start = await centerOf(located)
        if (start === undefined) {
          return "hidden"
        }
        await page.mouse.move(start.x, start.y)
        await page.mouse.down()
        pointer.x = start.x
        pointer.y = start.y
        return "done"
      }
      if (step.action === "move") {
        pointer.x += step.by.x
        pointer.y += step.by.y
        await page.mouse.move(pointer.x, pointer.y)
        return "done"
      }
      await page.mouse.up()
      return "done"
    }
    case "resize":
      await page.setViewportSize({ width: step.width, height: step.height })
      return "done"
    case "clock":
      await page.clock.runFor(step.ms)
      return "done"
    case "wait":
      await page.waitForTimeout(step.ms)
      return "done"
    case "call":
      return await page.evaluate(
        ([command, encodedArgs]) => window.__oracle?.callEncoded(command, encodedArgs) ?? "no-command",
        [step.command, JSON.stringify(step.args ?? [])] as const
      )
  }
}
