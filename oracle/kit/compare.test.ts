import { PNG } from "pngjs"
import { describe, expect, it } from "vitest"
import { compareObservations, logLines } from "./compare.ts"
import type { Observation } from "./compare.ts"
import { comparePixels, comparePngSources } from "./drawn.ts"
import type { IgnoreRule, LogEntry, Probe, ProbeReading } from "./types.ts"

const observation = (overrides: Partial<Observation["snapshot"]> & { readonly status?: Observation["status"] } = {}): Observation => {
  const { status, ...snapshot } = overrides
  return {
    status: status ?? "done",
    snapshot: { dom: ["<div>", '  "0"'], focus: null, log: [], probes: [], ...snapshot }
  }
}

const callback = (name: string, ...values: LogEntry["values"]): LogEntry => ({ kind: "callback", name, values })

const png = (width: number, height: number, paint: (x: number, y: number) => [number, number, number]): string => {
  const image = new PNG({ width, height })
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [red, green, blue] = paint(x, y)
      const offset = (y * width + x) * 4
      image.data[offset] = red
      image.data[offset + 1] = green
      image.data[offset + 2] = blue
      image.data[offset + 3] = 255
    }
  }
  return `data:image/png;base64,${PNG.sync.write(image).toString("base64")}`
}

const reading = (kind: Probe["kind"], ...items: Array<string>): ProbeReading => ({ kind, selector: "canvas", items })

describe("comparing one step", () => {
  it("finds nothing when both sides are the same", () => {
    expect(compareObservations(observation(), observation(), [], [])).toBeUndefined()
  })

  it("reports a DOM difference with a diff of the two trees", () => {
    const difference = compareObservations(observation(), observation({ dom: ["<div>", '  "1"'] }), [], [])
    expect(difference?.kinds).toEqual(["dom"])
    expect(difference?.diff).toContain('-  "0"')
    expect(difference?.diff).toContain('+  "1"')
    expect(difference?.diff).toContain("--- original DOM")
  })

  it("reports focus on its own when the trees are otherwise equal", () => {
    const difference = compareObservations(
      observation({ dom: ["<div>", "  <button> [focus]"], focus: "div/button[0]" }),
      observation({ dom: ["<div>", "  <button>"], focus: null }),
      [],
      []
    )
    expect(difference?.kinds).toEqual(["focus"])
    expect(difference?.diff).toContain("focus: original div/button[0], port (nothing)")
  })

  it("does not report focus when the same element has focus but its attributes differ", () => {
    const difference = compareObservations(
      observation({ dom: ['<input aria-valuenow="4"> [focus]'], focus: "input" }),
      observation({ dom: ['<input aria-valuenow="2"> [focus]'], focus: "input" }),
      [],
      []
    )
    expect(difference?.kinds).toEqual(["dom"])
  })

  it("reports callbacks that differ in name, order, count or arguments", () => {
    const original = observation({ log: [callback("onOpenChange", true), callback("onClose")] })
    expect(compareObservations(original, observation({ log: [callback("onClose"), callback("onOpenChange", true)] }), [], [])?.kinds).toEqual(["callbacks"])
    expect(compareObservations(original, observation({ log: [callback("onOpenChange", true)] }), [], [])?.kinds).toEqual(["callbacks"])
    expect(compareObservations(original, observation({ log: [callback("onOpenChange", false), callback("onClose")] }), [], [])?.kinds).toEqual(["callbacks"])
    expect(compareObservations(original, observation({ log: [callback("onOpenChange", true), callback("onClose")] }), [], [])).toBeUndefined()
  })

  it("reports a step that worked on one side only", () => {
    const difference = compareObservations(observation(), observation({ status: "no-target" }), [], [])
    expect(difference?.kinds).toEqual(["target"])
    expect(difference?.diff).toContain("original done, port no-target")
  })

  it("reports an uncaught error on one side, whatever its message, and accepts one on both", () => {
    const thrown = (message: string): LogEntry => ({ kind: "error", name: "uncaught", values: [message] })
    const difference = compareObservations(observation(), observation({ log: [thrown("boom")] }), [], [])
    expect(difference?.kinds).toEqual(["callbacks"])
    expect(difference?.diff).toContain('port uncaught: "boom"')
    expect(compareObservations(observation({ log: [thrown("a")] }), observation({ log: [thrown("b")] }), [], [])).toBeUndefined()
  })
})

describe("the ignore list for callbacks", () => {
  const log = [callback("onChange", 1, { $event: "click" }), callback("onDebug", "x"), { kind: "result" as const, name: "toast", values: [7] }]

  it("prints everything without rules", () => {
    expect(logLines(log, [])).toEqual(['onChange(1, {"$event":"click"})', 'onDebug("x")', "toast returned 7"])
  })

  it("hides one argument, one callback and one return value, each by its own rule", () => {
    const ignore: Array<IgnoreRule> = [
      { kind: "callback-argument", callback: "onChange", index: 1, reason: "x" },
      { kind: "callback", callback: "onDebug", reason: "x" },
      { kind: "command-result", command: "toast", reason: "x" }
    ]
    expect(logLines(log, ignore)).toEqual(["onChange(1, (ignored))", "toast returned (ignored)"])
  })

  it("still reports an argument that is not ignored", () => {
    const ignore: Array<IgnoreRule> = [{ kind: "callback-argument", callback: "onChange", index: 1, reason: "x" }]
    const original = observation({ log: [callback("onChange", 1, "event")] })
    expect(compareObservations(original, observation({ log: [callback("onChange", 1, "payload")] }), ignore, [])).toBeUndefined()
    expect(compareObservations(original, observation({ log: [callback("onChange", 2, "payload")] }), ignore, [])?.kinds).toEqual(["callbacks"])
  })
})

describe("drawn output", () => {
  const svgProbe: Probe = { kind: "svg", selector: "svg" }
  const canvasProbe: Probe = { kind: "canvas", selector: "canvas" }
  const red = png(10, 10, () => [255, 0, 0])
  const redWithBlueCorner = png(10, 10, (x, y) => (x < 2 && y < 2 ? [0, 0, 255] : [255, 0, 0]))

  it("compares serialized SVG as text", () => {
    const original = observation({ probes: [reading("svg", '<svg>\n  <path d="M0 0">')] })
    expect(compareObservations(original, observation({ probes: [reading("svg", '<svg>\n  <path d="M0 0">')] }), [], [svgProbe])).toBeUndefined()
    const difference = compareObservations(original, observation({ probes: [reading("svg", '<svg>\n  <path d="M0 1">')] }), [], [svgProbe])
    expect(difference?.kinds).toEqual(["drawn"])
    expect(difference?.diff).toContain('+  <path d="M0 1">')
  })

  it("counts differing canvas pixels", () => {
    const original = observation({ probes: [reading("canvas", red)] })
    expect(compareObservations(original, observation({ probes: [reading("canvas", red)] }), [], [canvasProbe])).toBeUndefined()
    const difference = compareObservations(original, observation({ probes: [reading("canvas", redWithBlueCorner)] }), [], [canvasProbe])
    expect(difference?.kinds).toEqual(["drawn"])
    expect(difference?.diff).toContain("4 of 100 pixels differ")
  })

  it("accepts differing pixels up to the number the probe allows", () => {
    const original = observation({ probes: [reading("canvas", red)] })
    const port = observation({ probes: [reading("canvas", redWithBlueCorner)] })
    expect(compareObservations(original, port, [], [{ ...canvasProbe, maxDifferentPixels: 4 }])).toBeUndefined()
    expect(compareObservations(original, port, [], [{ ...canvasProbe, maxDifferentPixels: 3 }])?.kinds).toEqual(["drawn"])
  })

  it("reports a different number of drawn elements, a different size and unreadable pixels", () => {
    const original = observation({ probes: [reading("canvas", red)] })
    expect(compareObservations(original, observation({ probes: [reading("canvas")] }), [], [canvasProbe])?.diff).toContain(
      "original has 1 element(s), port has 0"
    )
    expect(compareObservations(original, observation({ probes: [reading("canvas", png(10, 12, () => [255, 0, 0]))] }), [], [canvasProbe])?.diff).toContain(
      "the sizes differ"
    )
    expect(compareObservations(original, observation({ probes: [reading("canvas", "not a canvas")] }), [], [canvasProbe])?.diff).toContain(
      "cannot read the pixels"
    )
  })

  it("counts the area one image lacks as different", () => {
    const small = PNG.sync.read(Buffer.from(red.split(",")[1] ?? "", "base64"))
    const tall = PNG.sync.read(Buffer.from(png(10, 12, () => [255, 0, 0]).split(",")[1] ?? "", "base64"))
    const compared = comparePixels(small, tall)
    expect(compared).toMatchObject({ width: 10, height: 12, sizeMismatch: true })
    expect(compared.different).toBeGreaterThanOrEqual(20)
    expect(comparePngSources(red, red)).toEqual({ width: 10, height: 10, different: 0, sizeMismatch: false })
  })
})
