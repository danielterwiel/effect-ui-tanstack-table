import { PNG } from "pngjs"
import { describe, expect, it } from "vitest"
import { alarmSeconds, callAgentBrowser, freshSessionName, refusal, wrappedCommand } from "./screens/agent-browser.ts"
import { diffImages } from "./screens/diff.ts"
import { formatPercent, renderScreensMarkdown, screensPass } from "./screens/report.ts"
import { invalidStates, slug } from "./screens/types.ts"
import type { PairResult, ScreensResult } from "./screens/types.ts"

const image = (width: number, height: number, paint: (x: number, y: number) => number): PNG => {
  const png = new PNG({ width, height })
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4
      const shade = paint(x, y)
      png.data[offset] = shade
      png.data[offset + 1] = shade
      png.data[offset + 2] = shade
      png.data[offset + 3] = 255
    }
  }
  return png
}

const pair = (overrides: Partial<PairResult>): PairResult => ({
  state: "initial",
  original: "initial.original.png",
  port: "initial.port.png",
  diff: "initial.diff.png",
  width: 100,
  height: 50,
  differentPixels: 0,
  percent: 0,
  sizeMismatch: false,
  allowedPercent: 0,
  allowedReason: null,
  withinAllowance: true,
  ...overrides
})

const resultOf = (pairs: ReadonlyArray<PairResult>, problems: ReadonlyArray<string> = []): ScreensResult => ({
  pairs,
  problems,
  worst: pairs.reduce<PairResult | null>((worst, each) => (worst === null || each.percent > worst.percent ? each : worst), null)
})

describe("the agent-browser call", () => {
  it("is wrapped in a 45 second alarm and names its session", () => {
    expect(alarmSeconds).toBe(45)
    expect(wrappedCommand("screens-1a2b3c4d", ["click", "#go"])).toEqual([
      "perl",
      "-e",
      "alarm 45; exec @ARGV",
      "agent-browser",
      "--session",
      "screens-1a2b3c4d",
      "click",
      "#go"
    ])
  })

  it("gets a new session name on every use", () => {
    const names = new Set(Array.from({ length: 50 }, () => freshSessionName("screens")))
    expect(names.size).toBe(50)
    for (const name of names) {
      expect(name).toMatch(/^screens-[0-9a-f]{8}$/)
    }
    expect(freshSessionName("my repo/demo")).toMatch(/^my-repo-demo-[0-9a-f]{8}$/)
  })

  it("refuses --all and a second --session before anything is started", async () => {
    expect(refusal(["close", "--all"])).toMatch(/--all/)
    expect(refusal(["--session", "other", "close"])).toMatch(/session/)
    expect(refusal(["--session=other", "close"])).toMatch(/session/)
    expect(refusal(["close"])).toBeNull()
    await expect(callAgentBrowser("screens-test", ["close", "--all"])).resolves.toEqual({
      ok: false,
      output: "refused: --all would touch other sessions on this machine"
    })
  })
})

describe("the states file", () => {
  it("accepts steps made of allowed commands", () => {
    expect(
      invalidStates([
        { name: "initial", steps: [] },
        {
          name: "Menu open (dark)",
          steps: [
            ["set", "media", "dark"],
            ["click", "[data-testid=trigger]"],
            ["press", "ArrowDown"],
            ["wait", "200"]
          ],
          allow: { percent: 0.5, reason: "font hinting on the arrow glyph" }
        }
      ])
    ).toEqual([])
  })

  it("turns a state name into a file name", () => {
    expect(slug("Menu open (dark)")).toBe("menu-open-dark")
    expect(slug("  after 2 clicks  ")).toBe("after-2-clicks")
  })

  it("rejects an empty list, since nothing would be compared", () => {
    expect(invalidStates([])).toEqual(["demo/states.ts lists no state, so nothing was compared"])
  })

  it.each([
    ["close", ["close"]],
    ["open", ["open", "https://example.com"]],
    ["screenshot", ["screenshot", "x.png"]],
    ["batch", ["batch", "close --all"]],
    ["an empty step", []]
  ])("rejects the command %s", (_label, step) => {
    const problems = invalidStates([{ name: "state", steps: [step] }])
    expect(problems).toHaveLength(1)
    expect(problems[0]).toContain("is not a step the screenshot kit runs")
  })

  it.each([
    ["--all", ["click", "#a", "--all"]],
    ["--session", ["click", "--session", "other", "#a"]],
    ["--session=", ["click", "--session=other", "#a"]]
  ])("rejects a step that passes %s", (_label, step) => {
    expect(invalidStates([{ name: "state", steps: [step] }])).toEqual([`state: "${step.join(" ")}" may not pass --all or --session`])
  })

  it("allows set only for the viewport and media", () => {
    expect(invalidStates([{ name: "state", steps: [["set", "viewport", "800", "600"]] }])).toEqual([])
    expect(invalidStates([{ name: "state", steps: [["set", "credentials", "a", "b"]] }])).toEqual([
      'state: "set credentials a b": only set viewport and set media are allowed'
    ])
  })

  it("rejects two states that would write the same files", () => {
    expect(
      invalidStates([
        { name: "Menu open", steps: [] },
        { name: "menu-open", steps: [] }
      ])
    ).toEqual(['two states are named "menu-open" once reduced to a file name'])
  })

  it("rejects a name without letters or digits", () => {
    expect(invalidStates([{ name: "!!", steps: [] }])).toEqual(["state 1 needs a name with letters or digits"])
  })

  it.each([
    ["no reason", { percent: 1, reason: " " }],
    ["zero percent", { percent: 0, reason: "why" }],
    ["over one hundred percent", { percent: 101, reason: "why" }]
  ])("rejects an allowance with %s", (_label, allow) => {
    expect(invalidStates([{ name: "state", steps: [], allow }])).toEqual(["state: allow needs a percent above 0 and a reason"])
  })
})

describe("the pixel difference", () => {
  it("is zero for the same picture", () => {
    const diff = diffImages(image(20, 10, (x) => x * 10), image(20, 10, (x) => x * 10))
    expect(diff).toMatchObject({ width: 20, height: 10, differentPixels: 0, percent: 0, sizeMismatch: false })
  })

  it("counts every pixel that differs and gives it as a share of the picture", () => {
    const diff = diffImages(image(20, 10, () => 255), image(20, 10, (x, y) => (x < 5 && y < 4 ? 0 : 255)))
    expect(diff.differentPixels).toBe(20)
    expect(diff.percent).toBe(10)
    expect(diff.image.width).toBe(20)
  })

  it("counts a one-step colour change, with no tolerance", () => {
    const diff = diffImages(image(4, 4, () => 200), image(4, 4, (x, y) => (x === 0 && y === 0 ? 201 : 200)))
    expect(diff.differentPixels).toBe(1)
  })

  it("flags pictures of different size and counts the missing area", () => {
    const diff = diffImages(image(20, 10, () => 255), image(20, 14, () => 255))
    expect(diff.sizeMismatch).toBe(true)
    expect(diff.height).toBe(14)
    expect(diff.differentPixels).toBeGreaterThanOrEqual(80)
  })
})

describe("SCREENS.md", () => {
  it("passes when every pair is identical", () => {
    const result = resultOf([pair({}), pair({ state: "open" })])
    const markdown = renderScreensMarkdown(result, "bun run screens", "agent-browser 0.45.0")
    expect(screensPass(result)).toBe(true)
    expect(markdown).toContain("Result: **PASS**")
    expect(markdown).toContain("| Screenshot pairs | 2 |")
    expect(markdown).toContain("| initial | 100x50 | 0 | 0.00% | 0% | identical |")
    expect(markdown).toContain("![original](initial.original.png)")
    expect(markdown).toContain("fresh agent-browser 0.45.0 session")
  })

  it("names the worst pair and fails when a pair is over its allowance", () => {
    const result = resultOf([
      pair({}),
      pair({ state: "open", differentPixels: 50, percent: 1, withinAllowance: false }),
      pair({ state: "hover", differentPixels: 250, percent: 5, withinAllowance: false })
    ])
    const markdown = renderScreensMarkdown(result, "bun run screens", "agent-browser 0.45.0")
    expect(screensPass(result)).toBe(false)
    expect(markdown).toContain("Result: **FAIL**")
    expect(markdown).toContain("| Worst difference | 5.00% (hover) |")
    expect(markdown).toContain("| Pairs over their allowance | 2 |")
    expect(markdown).toContain("| hover | 100x50 | 250 | 5.00% | 0% | DIFFERS |")
  })

  it("prints the allowance and its reason", () => {
    const result = resultOf([
      pair({ differentPixels: 5, percent: 0.1, allowedPercent: 0.5, allowedReason: "font hinting", withinAllowance: true })
    ])
    const markdown = renderScreensMarkdown(result, "bun run screens", "agent-browser 0.45.0")
    expect(screensPass(result)).toBe(true)
    expect(markdown).toContain("| initial | 100x50 | 5 | 0.10% | 0.50%: font hinting | within the allowance |")
  })

  it("says DIFFERENT SIZE for a size mismatch", () => {
    const markdown = renderScreensMarkdown(
      resultOf([pair({ sizeMismatch: true, differentPixels: 400, percent: 8, withinAllowance: false })]),
      "bun run screens",
      "agent-browser 0.45.0"
    )
    expect(markdown).toContain("DIFFERENT SIZE")
  })

  it("fails with no pairs and lists the problems", () => {
    const result = resultOf([], ["initial: agent-browser open failed on the port side: timeout"])
    const markdown = renderScreensMarkdown(result, "bun run screens", "agent-browser 0.45.0")
    expect(screensPass(result)).toBe(false)
    expect(markdown).toContain("Result: **FAIL**")
    expect(markdown).toContain("| Worst difference | n/a |")
    expect(markdown).toContain("- initial: agent-browser open failed on the port side: timeout")
  })

  it("shows a tiny difference instead of rounding it to zero", () => {
    expect(formatPercent(0.0001)).toBe("0.0001%")
    expect(formatPercent(0)).toBe("0.00%")
    expect(formatPercent(12.345)).toBe("12.35%")
  })
})
