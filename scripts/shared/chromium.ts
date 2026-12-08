import { chromium } from "playwright"
import type { Browser } from "playwright"

export const launchChromium = async (args: ReadonlyArray<string> = []): Promise<Browser> => {
  try {
    return await chromium.launch({ headless: true, args: [...args] })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (message.includes("Executable doesn't exist")) {
      throw new Error("Chromium for this Playwright version is not installed; run `bunx playwright install chromium` once")
    }
    throw error
  }
}
