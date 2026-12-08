import { beforeEach, describe, expect, it } from "vitest"
import { normalizeDom, serializeSvg } from "./normalize.ts"
import type { NormalizeOptions } from "./normalize.ts"
import { builtInIgnores, defaultCompareOptions } from "./types.ts"

const options = (overrides: Partial<NormalizeOptions> = {}): NormalizeOptions => ({
  ...defaultCompareOptions,
  ignore: [],
  ...overrides
})

const render = (html: string): HTMLElement => {
  document.body.innerHTML = `<div id="root">${html}</div>`
  const root = document.getElementById("root")
  if (root === null) {
    throw new Error("no root")
  }
  return root
}

const linesOf = (html: string, overrides: Partial<NormalizeOptions> = {}): Array<string> =>
  normalizeDom(render(html), options(overrides)).lines.slice(1)

beforeEach(() => {
  document.body.innerHTML = ""
})

describe("what the normalized DOM holds", () => {
  it("keeps tags, roles, aria and data attributes and text, with attributes sorted by name", () => {
    expect(linesOf('<button type="button" role="switch" data-state="on" aria-checked="true">On</button>')).toEqual([
      '  <button aria-checked="true" data-state="on" role="switch" type="button">',
      '    "On"'
    ])
  })

  it("leaves class and style out by default", () => {
    expect(linesOf('<p class="b a" style="color: red; margin: 0">x</p>')).toEqual(["  <p>", '    "x"'])
  })

  it("includes class and style on request, in an order that does not depend on how they were written", () => {
    const included = { includeClass: true, includeStyle: true }
    expect(linesOf('<p class="b  a b" style="margin:0;color: red;">x</p>', included)).toEqual(
      linesOf('<p style="color: red; margin: 0" class="a b">x</p>', included)
    )
    expect(linesOf('<p class="b a" style="margin:0;color: red;">x</p>', included)[0]).toBe('  <p class="a b" style="color: red; margin: 0">')
  })

  it("joins neighbouring text nodes, keeps white space and skips comments", () => {
    const root = render("<p></p>")
    const paragraph = root.querySelector("p")
    paragraph?.append("a", document.createComment("gap"), " ", "b")
    expect(normalizeDom(root, options()).lines.slice(1)).toEqual(["  <p>", '    "a b"'])
  })

  it("reads the live value and checked state of form controls", () => {
    const root = render('<input data-a><input type="checkbox" data-b><textarea></textarea><select><option>x</option><option>y</option></select>')
    const [text, box] = Array.from(root.querySelectorAll("input"))
    if (text === undefined || box === undefined) {
      throw new Error("inputs missing")
    }
    text.value = "typed"
    box.checked = true
    box.indeterminate = true
    const area = root.querySelector("textarea")
    const select = root.querySelector("select")
    if (area === null || select === null) {
      throw new Error("controls missing")
    }
    area.value = "long"
    select.value = "y"
    expect(normalizeDom(root, options()).lines.slice(1)).toEqual([
      '  <input data-a="" .value="typed">',
      '  <input data-b="" type="checkbox" .checked="true" .indeterminate="true">',
      '  <textarea .value="long">',
      '  <select .value="y">',
      '    <option .selected="false">',
      '      "x"',
      '    <option .selected="true">',
      '      "y"'
    ])
  })

  it("walks into open shadow roots", () => {
    const root = render("<section></section>")
    const shadow = root.querySelector("section")?.attachShadow({ mode: "open" })
    if (shadow === undefined) {
      throw new Error("no shadow root")
    }
    shadow.innerHTML = "<b>inside</b>"
    expect(normalizeDom(root, options()).lines.slice(1)).toEqual(["  <section>", "    #shadow-root", "      <b>", '        "inside"'])
  })
})

describe("generated ids", () => {
  it("numbers React ids by first appearance, in the id and in every attribute that refers to it", () => {
    const react = linesOf(
      '<label id=":r5:" for=":r6:">Name</label><input id=":r6:" aria-labelledby=":r5: :r7:" aria-describedby="base-ui-:r8:"><a href="#:r6:">go</a><p id="base-ui-:r8:" style="clip-path: url(#:r5:)">hint</p>',
      { includeStyle: true }
    )
    expect(react).toEqual([
      '  <label for="id-1" id="id-2">',
      '    "Name"',
      '  <input aria-describedby="id-3" aria-labelledby="id-2 id-4" id="id-1" .value="">',
      '  <a href="#id-1">',
      '    "go"',
      '  <p id="id-3" style="clip-path: url(#id-2)">',
      '    "hint"'
    ])
  })

  it("makes two renders with different raw ids equal", () => {
    const first = linesOf('<span id="«r1»">a</span><i aria-labelledby="«r1»"></i><b id="_r_9_"></b>')
    const second = linesOf('<span id="_r_4_">a</span><i aria-labelledby="_r_4_"></i><b id=":r2:"></b>')
    expect(first).toEqual(second)
  })

  it("keeps an id that was written by hand, so a dropped or renamed id shows", () => {
    expect(linesOf('<div id="panel-left"></div>')).toEqual(['  <div id="panel-left">'])
    expect(linesOf('<div id="panel-left"></div>')).not.toEqual(linesOf('<div id="panel-right"></div>'))
  })

  it("takes extra patterns from the repository", () => {
    const withPattern = { generatedIds: [...defaultCompareOptions.generatedIds, "port-\\d+"] }
    expect(linesOf('<div id="port-12" aria-controls="port-13"></div>', withPattern)).toEqual(['  <div aria-controls="id-1" id="id-2">'])
  })
})

describe("focus", () => {
  it("marks the element that has focus and reports its path", () => {
    const root = render('<button data-a>a</button><div><button data-b>b</button></div>')
    root.querySelector<HTMLElement>("[data-b]")?.focus()
    const normalized = normalizeDom(root, options())
    expect(normalized.lines).toContain('    <button data-b=""> [focus]')
    expect(normalized.lines.filter((line) => line.endsWith("[focus]"))).toHaveLength(1)
    expect(normalized.focus).toBe("div/div[1]/button[0]")
  })

  it("reports no focus when the body has it", () => {
    const normalized = normalizeDom(render("<button>a</button>"), options())
    expect(normalized.focus).toBeNull()
    expect(normalized.lines.some((line) => line.endsWith("[focus]"))).toBe(false)
  })

  it("keeps the same path when only the attributes of the focused element differ", () => {
    const first = render('<input aria-valuenow="1">')
    first.querySelector("input")?.focus()
    const left = normalizeDom(first, options()).focus
    const second = render('<input aria-valuenow="2">')
    second.querySelector("input")?.focus()
    expect(normalizeDom(second, options()).focus).toBe(left)
  })
})

describe("the ignore list", () => {
  it("drops matching elements with everything inside them", () => {
    expect(linesOf('<p>keep</p><div data-devtools><p>drop</p></div>', { ignore: [{ kind: "element", selector: "[data-devtools]", reason: "x" }] })).toEqual([
      "  <p>",
      '    "keep"'
    ])
  })

  it("drops an attribute by exact name, by prefix, and only where the selector matches", () => {
    const ignore = [
      { kind: "attribute" as const, name: "data-rand-*", reason: "x" },
      { kind: "attribute" as const, name: "title", selector: "button", reason: "x" }
    ]
    expect(linesOf('<button title="t" data-rand-a="1" data-keep="1">a</button><p title="t" data-rand-b="2">b</p>', { ignore })).toEqual([
      '  <button data-keep="1">',
      '    "a"',
      '  <p title="t">',
      '    "b"'
    ])
  })

  it("hides text inside matching elements but keeps the elements", () => {
    expect(linesOf("<time><b>12:01</b></time><p>kept</p>", { ignore: [{ kind: "text", selector: "time", reason: "x" }] })).toEqual([
      "  <time>",
      "    <b>",
      '      "(ignored text)"',
      "  <p>",
      '    "kept"'
    ])
  })

  it("has built-in rules that leave scripts and styles out", () => {
    expect(linesOf("<style>p{}</style><script>1</script><p>x</p>", { ignore: builtInIgnores })).toEqual(["  <p>", '    "x"'])
  })
})

describe("serialized SVG", () => {
  it("keeps class and style, and rounds numbers when a precision is given", () => {
    const root = render('<svg viewBox="0 0 24 24" class="icon"><path d="M0.123456 2.000004L10 3.5" style="fill: none"></path></svg>')
    const svg = root.querySelector("svg")
    if (svg === null) {
      throw new Error("no svg")
    }
    expect(serializeSvg(svg, undefined, [])).toBe(
      ['<svg class="icon" viewBox="0 0 24 24">', '  <path d="M0.123456 2.000004L10 3.5" style="fill: none">'].join("\n")
    )
    expect(serializeSvg(svg, 3, [])).toBe(['<svg class="icon" viewBox="0 0 24 24">', '  <path d="M0.123 2L10 3.5" style="fill: none">'].join("\n"))
  })
})
