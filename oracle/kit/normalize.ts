import type { CompareOptions, IgnoreRule } from "./types.ts"

export interface NormalizeOptions extends CompareOptions {
  readonly ignore: ReadonlyArray<IgnoreRule>
}

export const focusMarker = " [focus]"

const elementNode = 1
const textNode = 3

const deepActiveElement = (document: Document): Element | null => {
  let active = document.activeElement
  while (active?.shadowRoot?.activeElement !== undefined && active.shadowRoot.activeElement !== null) {
    active = active.shadowRoot.activeElement
  }
  return active
}

const attributeMatches = (pattern: string, name: string): boolean =>
  pattern.endsWith("*") ? name.startsWith(pattern.slice(0, -1)) : pattern === name

const sortedTokens = (value: string): string => [...new Set(value.split(/\s+/).filter((token) => token !== ""))].sort().join(" ")

const sortedDeclarations = (value: string): string =>
  value
    .split(";")
    .map((declaration) => declaration.trim().replace(/\s*:\s*/, ": "))
    .filter((declaration) => declaration !== "")
    .sort()
    .join("; ")

const stateOf = (element: Element): Array<[string, string]> => {
  const state: Array<[string, string]> = []
  const tag = element.localName
  if (tag === "input") {
    const input = element as HTMLInputElement
    if (input.type === "checkbox" || input.type === "radio") {
      state.push([".checked", String(input.checked)])
      if (input.indeterminate) {
        state.push([".indeterminate", "true"])
      }
    } else {
      state.push([".value", input.value])
    }
  } else if (tag === "textarea" || tag === "select") {
    state.push([".value", (element as HTMLTextAreaElement | HTMLSelectElement).value])
  } else if (tag === "option") {
    state.push([".selected", String((element as HTMLOptionElement).selected)])
  }
  for (const pseudo of [":popover-open", ":modal"]) {
    try {
      if (element.matches(pseudo)) {
        state.push([pseudo, "true"])
      }
    } catch {
      continue
    }
  }
  return state
}

export interface NormalizedDom {
  readonly lines: Array<string>
  readonly focus: string | null
}

export const normalizeDom = (root: Element, options: NormalizeOptions): NormalizedDom => {
  const active = deepActiveElement(root.ownerDocument)
  const focused = active === null || active.localName === "body" || active.localName === "html" ? null : active
  const elementRules = options.ignore.filter((rule) => rule.kind === "element")
  const attributeRules = options.ignore.filter((rule) => rule.kind === "attribute")
  const textRules = options.ignore.filter((rule) => rule.kind === "text")
  const generated =
    options.generatedIds.length === 0
      ? undefined
      : new RegExp(`[^\\s#()'"]*(?:${options.generatedIds.join("|")})[^\\s()'"]*`, "gu")
  const ids = new Map<string, string>()
  const lines: Array<string> = []
  let focus: string | null = null

  const withStableIds = (value: string): string =>
    generated === undefined
      ? value
      : value.replace(generated, (token) => {
          const known = ids.get(token)
          if (known !== undefined) {
            return known
          }
          const assigned = `id-${ids.size + 1}`
          ids.set(token, assigned)
          return assigned
        })

  const attributesOf = (element: Element): Array<[string, string]> => {
    const attributes: Array<[string, string]> = []
    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name
      if ((name === "class" && !options.includeClass) || (name === "style" && !options.includeStyle)) {
        continue
      }
      if (
        attributeRules.some(
          (rule) => attributeMatches(rule.name, name) && (rule.selector === undefined || element.matches(rule.selector))
        )
      ) {
        continue
      }
      const value =
        name === "class" ? sortedTokens(attribute.value) : name === "style" ? sortedDeclarations(attribute.value) : attribute.value
      attributes.push([name, value])
    }
    attributes.sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    return [...attributes.map(([name, value]): [string, string] => [name, withStableIds(value)]), ...stateOf(element)]
  }

  const visitChildren = (parent: Element | ShadowRoot, depth: number, hideText: boolean, path: string): void => {
    let text = ""
    let position = 0
    const flush = (): void => {
      if (text !== "") {
        lines.push(`${"  ".repeat(depth)}${hideText ? '"(ignored text)"' : JSON.stringify(text)}`)
        text = ""
      }
    }
    for (const child of Array.from(parent.childNodes)) {
      if (child.nodeType === textNode) {
        text += child.nodeValue ?? ""
      } else if (child.nodeType === elementNode) {
        const element = child as Element
        if (elementRules.some((rule) => element.matches(rule.selector))) {
          continue
        }
        flush()
        visitElement(element, depth, hideText, `${path}/${element.localName}[${position}]`)
        position += 1
      }
    }
    flush()
  }

  const visitElement = (element: Element, depth: number, inheritedHideText: boolean, path: string): void => {
    if (element === focused) {
      focus = path
    }
    const hideText = inheritedHideText || textRules.some((rule) => element.matches(rule.selector))
    const attributes = attributesOf(element)
      .map(([name, value]) => ` ${name}=${JSON.stringify(value)}`)
      .join("")
    lines.push(`${"  ".repeat(depth)}<${element.localName}${attributes}>${element === focused ? focusMarker : ""}`)
    if (element.shadowRoot !== null) {
      lines.push(`${"  ".repeat(depth + 1)}#shadow-root`)
      visitChildren(element.shadowRoot, depth + 2, hideText, `${path}/#shadow-root`)
    }
    visitChildren(element, depth + 1, hideText, path)
  }

  if (!elementRules.some((rule) => root.matches(rule.selector))) {
    visitElement(root, 0, false, root.localName)
  }
  return { lines, focus }
}

const roundNumbers = (value: string, precision: number): string =>
  value.replace(/-?\d*\.\d+(?:e[-+]?\d+)?/gi, (match) => String(Number(Number(match).toFixed(precision))))

export const serializeSvg = (element: Element, precision: number | undefined, generatedIds: ReadonlyArray<string>): string => {
  const lines = normalizeDom(element, { includeClass: true, includeStyle: true, generatedIds, ignore: [] }).lines.map((line) =>
    line.endsWith(focusMarker) ? line.slice(0, -focusMarker.length) : line
  )
  return (precision === undefined ? lines : lines.map((line) => roundNumbers(line, precision))).join("\n")
}
