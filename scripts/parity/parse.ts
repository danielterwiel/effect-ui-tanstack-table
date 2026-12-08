import * as ast from "typescript/unstable/ast"
import { createVirtualFileSystem } from "typescript/unstable/fs"
import { API } from "typescript/unstable/sync"
import type { ParsedFile, TestCase } from "./model.ts"

const virtualRoot = "/parity-virtual"

const testBases = new Set(["it", "test", "xit", "fit", "xtest", "specify"])
const suiteBases = new Set(["describe", "suite", "context", "xdescribe", "fdescribe"])
const skippedBases = new Set(["xit", "xtest", "xdescribe"])
const focusedBases = new Set(["fit", "fdescribe"])
const plainModifiers = new Set([
  "skip",
  "todo",
  "only",
  "fixme",
  "fails",
  "fail",
  "concurrent",
  "sequential",
  "serial",
  "parallel",
  "shuffle",
  "describe"
])
const callModifiers = new Set(["each", "for", "skipIf", "runIf"])
const skipLike = new Set(["skip", "fixme", "fails", "fail"])
const countedExpectMembers = new Set(["soft", "poll", "element"])
const assertionBases = new Set(["expectTypeOf", "assertType", "assert"])

interface Segment {
  readonly name: string
  readonly call: ast.CallExpression | undefined
  readonly tagged: ast.TaggedTemplateExpression | undefined
}

interface Callee {
  readonly base: string
  readonly segments: ReadonlyArray<Segment>
}

interface Counter {
  count: number
}

interface Context {
  readonly describes: ReadonlyArray<string>
  readonly skips: ReadonlyArray<string>
  readonly only: boolean
  readonly cases: number
  readonly dynamicCases: boolean
  readonly counters: ReadonlyArray<Counter>
}

interface Pending {
  readonly test: Omit<TestCase, "runtimeSkips">
  readonly ownRuntimeSkips: number
  readonly counters: ReadonlyArray<Counter>
}

interface Range {
  readonly pos: number
  readonly end: number
}

const collapse = (text: string): string => text.replace(/\s+/g, " ").trim()

const unwrap = (expression: ast.Expression): ast.Expression => {
  let current = expression
  while (
    ast.isParenthesizedExpression(current) ||
    ast.isNonNullExpression(current) ||
    ast.isAsExpression(current) ||
    ast.isSatisfiesExpression(current)
  ) {
    current = current.expression
  }
  return current
}

const flatten = (input: ast.Expression): Callee | undefined => {
  const expression = unwrap(input)
  if (ast.isIdentifier(expression)) {
    return { base: expression.text, segments: [] }
  }
  if (ast.isPropertyAccessExpression(expression)) {
    const inner = flatten(expression.expression)
    if (inner === undefined || !ast.isIdentifier(expression.name)) {
      return undefined
    }
    return {
      base: inner.base,
      segments: [...inner.segments, { name: expression.name.text, call: undefined, tagged: undefined }]
    }
  }
  if (ast.isCallExpression(expression) || ast.isTaggedTemplateExpression(expression)) {
    const inner = flatten(ast.isCallExpression(expression) ? expression.expression : expression.tag)
    const last = inner?.segments.at(-1)
    if (inner === undefined || last === undefined || last.call !== undefined || last.tagged !== undefined) {
      return undefined
    }
    const applied: Segment = ast.isCallExpression(expression)
      ? { name: last.name, call: expression, tagged: undefined }
      : { name: last.name, call: undefined, tagged: expression }
    return { base: inner.base, segments: [...inner.segments.slice(0, -1), applied] }
  }
  return undefined
}

const isFunctionLike = (node: ast.Node): boolean => ast.isArrowFunction(node) || ast.isFunctionExpression(node)

const literalText = (input: ast.Expression): string | undefined => {
  const expression = unwrap(input)
  if (ast.isStringLiteral(expression) || ast.isNoSubstitutionTemplateLiteral(expression)) {
    return expression.text
  }
  if (ast.isBinaryExpression(expression) && expression.operatorToken.kind === ast.SyntaxKind.PlusToken) {
    const left = literalText(expression.left)
    const right = literalText(expression.right)
    return left === undefined || right === undefined ? undefined : left + right
  }
  return undefined
}

const isStringLike = (input: ast.Expression): boolean => {
  const expression = unwrap(input)
  return literalText(expression) !== undefined || ast.isTemplateExpression(expression)
}

const titleOf = (input: ast.Expression, sourceFile: ast.SourceFile): string => {
  const expression = unwrap(input)
  const literal = literalText(expression)
  if (literal !== undefined) {
    return literal
  }
  const text = expression.getText(sourceFile)
  if (ast.isTemplateExpression(expression)) {
    return text.slice(1, -1)
  }
  return `{${collapse(text)}}`
}

const tableRows = (segment: Segment): number | undefined => {
  if (segment.call !== undefined) {
    const first = segment.call.arguments[0]
    const table = first === undefined ? undefined : unwrap(first)
    if (table === undefined || !ast.isArrayLiteralExpression(table)) {
      return undefined
    }
    return table.elements.some((element) => ast.isSpreadElement(element)) ? undefined : table.elements.length
  }
  const template = segment.tagged?.template
  if (template === undefined || !ast.isTemplateExpression(template)) {
    return undefined
  }
  const columns = template.head.text.split("|").length
  const values = template.templateSpans.length
  return values % columns === 0 ? values / columns : undefined
}

type Classified =
  | { readonly type: "suite" | "test"; readonly callee: Callee }
  | { readonly type: "runtime-skip" }
  | undefined

const classify = (node: ast.CallExpression): Classified => {
  const callee = flatten(node.expression)
  if (callee === undefined) {
    return undefined
  }
  const isTestBase = testBases.has(callee.base)
  if (!isTestBase && !suiteBases.has(callee.base)) {
    return undefined
  }
  for (const segment of callee.segments) {
    const applied = segment.call !== undefined || segment.tagged !== undefined
    if (applied ? !callModifiers.has(segment.name) : !plainModifiers.has(segment.name)) {
      return undefined
    }
  }
  const last = callee.segments.at(-1)
  const first = node.arguments[0]
  if (last !== undefined && skipLike.has(last.name) && last.call === undefined) {
    const declares =
      (first !== undefined && isStringLike(first)) || node.arguments.slice(1).some((argument) => isFunctionLike(unwrap(argument)))
    if (!declares) {
      return { type: "runtime-skip" }
    }
  }
  if (first === undefined) {
    return undefined
  }
  const suite = !isTestBase || callee.segments.some((segment) => segment.name === "describe")
  return { type: suite ? "suite" : "test", callee }
}

const isRuntimeSkipCall = (node: ast.CallExpression): boolean => {
  const callee = flatten(node.expression)
  if (callee === undefined) {
    return false
  }
  const last = callee.segments.at(-1)
  if (last === undefined) {
    return callee.base === "skip"
  }
  if (last.call !== undefined || last.tagged !== undefined) {
    return false
  }
  if (last.name === "skip" || last.name === "fixme") {
    return true
  }
  return (last.name === "fail" || last.name === "fails") && testBases.has(callee.base)
}

const isExpectCall = (node: ast.CallExpression): boolean => {
  const callee = flatten(node.expression)
  if (callee === undefined) {
    return false
  }
  if (assertionBases.has(callee.base)) {
    return callee.segments.every((segment) => segment.call === undefined && segment.tagged === undefined)
  }
  if (callee.base !== "expect") {
    return false
  }
  const only = callee.segments[0]
  return (
    callee.segments.length === 0 ||
    (callee.segments.length === 1 && only !== undefined && only.call === undefined && countedExpectMembers.has(only.name))
  )
}

const scanBody = (declaration: ast.CallExpression): { expects: number; runtimeSkips: number } => {
  const found = { expects: 0, runtimeSkips: 0 }
  const visit = (current: ast.Node): void => {
    if (ast.isCallExpression(current)) {
      if (isExpectCall(current)) {
        found.expects += 1
      } else if (isRuntimeSkipCall(current)) {
        found.runtimeSkips += 1
      }
    }
    current.forEachChild(visit)
  }
  declaration.arguments.slice(1).forEach(visit)
  return found
}

const statementRange = (node: ast.CallExpression, sourceFile: ast.SourceFile): Range => {
  const parent = node.parent
  const outer = ast.isExpressionStatement(parent) && parent.expression === node ? parent : node
  return { pos: outer.getStart(sourceFile), end: outer.getEnd() }
}

const callbackOf = (node: ast.CallExpression): ast.Expression | undefined =>
  node.arguments.map(unwrap).findLast((argument) => isFunctionLike(argument))

const parseSourceFile = (sourceFile: ast.SourceFile, syntaxErrors: number): ParsedFile => {
  const pending: Array<Pending> = []
  const cuts: Array<Range> = []

  const modifiersOf = (callee: Callee, context: Context): Context => {
    const skips = [...context.skips]
    let only = context.only || focusedBases.has(callee.base)
    let cases = context.cases
    let dynamicCases = context.dynamicCases
    if (skippedBases.has(callee.base)) {
      skips.push("skip")
    }
    for (const segment of callee.segments) {
      if (segment.name === "skip" || segment.name === "fixme") {
        skips.push("skip")
      } else if (segment.name === "todo") {
        skips.push("todo")
      } else if (segment.name === "fails" || segment.name === "fail") {
        skips.push("fails")
      } else if (segment.name === "only") {
        only = true
      } else if (segment.name === "skipIf" || segment.name === "runIf") {
        const condition = segment.call?.arguments.map((argument) => collapse(argument.getText(sourceFile))).join(", ") ?? ""
        skips.push(`${segment.name}(${condition})`)
      } else if (segment.name === "each" || segment.name === "for") {
        const rows = tableRows(segment)
        if (rows === undefined) {
          dynamicCases = true
        } else {
          cases *= rows
        }
      }
    }
    return { ...context, skips, only, cases, dynamicCases }
  }

  const optionsOf = (node: ast.CallExpression, context: Context): Context => {
    const second = node.arguments[1]
    const options = second === undefined ? undefined : unwrap(second)
    if (options === undefined || !ast.isObjectLiteralExpression(options)) {
      return context
    }
    const skips = [...context.skips]
    let only = context.only
    for (const property of options.properties) {
      const shorthand = ast.isShorthandPropertyAssignment(property)
      if (!shorthand && !ast.isPropertyAssignment(property)) {
        continue
      }
      const name = ast.isIdentifier(property.name) || ast.isStringLiteral(property.name) ? property.name.text : undefined
      if (name !== "skip" && name !== "todo" && name !== "fails" && name !== "only") {
        continue
      }
      const value = shorthand ? undefined : unwrap(property.initializer)
      if (value !== undefined && value.kind === ast.SyntaxKind.FalseKeyword) {
        continue
      }
      const constant = value !== undefined && value.kind === ast.SyntaxKind.TrueKeyword
      if (name === "only") {
        only = true
      } else {
        skips.push(constant ? name : `${name}(${collapse(property.getText(sourceFile))})`)
      }
    }
    return { ...context, skips, only }
  }

  const walk = (node: ast.Node, context: Context): boolean => {
    if (ast.isImportDeclaration(node)) {
      cuts.push({ pos: node.getStart(sourceFile), end: node.getEnd() })
      return true
    }
    if (!ast.isCallExpression(node)) {
      return walkChildren(node, context)
    }
    const classified = classify(node)
    if (classified === undefined) {
      return walkChildren(node, context)
    }
    if (classified.type === "runtime-skip") {
      const counter = context.counters.at(-1)
      if (counter !== undefined) {
        counter.count += 1
      }
      return false
    }
    const first = node.arguments[0]
    if (first === undefined) {
      return false
    }
    const untitled = isFunctionLike(unwrap(first))
    const title = untitled ? "(anonymous)" : titleOf(first, sourceFile)
    const inherited = optionsOf(node, modifiersOf(classified.callee, context))
    const range = statementRange(node, sourceFile)
    if (classified.type === "test") {
      const scanned = scanBody(node)
      pending.push({
        test: {
          describes: context.describes,
          title,
          line: sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1,
          skips: inherited.skips,
          only: inherited.only,
          expects: scanned.expects,
          cases: inherited.cases,
          dynamicCases: inherited.dynamicCases,
          body: collapse(node.getText(sourceFile))
        },
        ownRuntimeSkips: scanned.runtimeSkips,
        counters: context.counters
      })
      cuts.push(range)
      return true
    }
    const callback = callbackOf(node)
    if (callback === undefined) {
      return false
    }
    const counter: Counter = { count: 0 }
    const child: Context = {
      ...inherited,
      describes: [...context.describes, title],
      counters: [...context.counters, counter]
    }
    const body = ast.isArrowFunction(callback) || ast.isFunctionExpression(callback) ? callback.body : undefined
    if (body === undefined) {
      return false
    }
    const before = cuts.length
    const statements = ast.isBlock(body) ? [...body.statements] : [body]
    let pure = ast.isBlock(body)
    for (const statement of statements) {
      const inner = ast.isExpressionStatement(statement) ? statement.expression : statement
      if (!walk(inner, child)) {
        pure = false
      }
    }
    if (pure && counter.count === 0) {
      cuts.length = before
      cuts.push(range)
      return true
    }
    return false
  }

  const walkChildren = (node: ast.Node, context: Context): boolean => {
    node.forEachChild((child) => {
      walk(child, context)
    })
    return false
  }

  const root: Context = { describes: [], skips: [], only: false, cases: 1, dynamicCases: false, counters: [{ count: 0 }] }
  for (const statement of sourceFile.statements) {
    walk(ast.isExpressionStatement(statement) ? statement.expression : statement, root)
  }

  const text = sourceFile.text
  const ordered = [...cuts].sort((left, right) => left.pos - right.pos)
  let outside = ""
  let cursor = 0
  for (const cut of ordered) {
    if (cut.pos < cursor) {
      continue
    }
    outside += text.slice(cursor, cut.pos)
    cursor = cut.end
  }
  outside += text.slice(cursor)

  return {
    tests: pending.map((entry) => ({
      ...entry.test,
      runtimeSkips: entry.ownRuntimeSkips + entry.counters.reduce((sum, counter) => sum + counter.count, 0)
    })),
    syntaxErrors,
    outside: collapse(outside)
  }
}

const virtualName = (key: string): string => `${virtualRoot}/${key.replace(/\.(c|m)?js$/, ".jsx")}`

export const parseSources = (sources: ReadonlyMap<string, string>): Map<string, ParsedFile> => {
  const parsed = new Map<string, ParsedFile>()
  if (sources.size === 0) {
    return parsed
  }
  const files: Record<string, string> = {}
  for (const [key, text] of sources) {
    files[virtualName(key)] = text
  }
  const api = new API({ cwd: virtualRoot, fs: createVirtualFileSystem(files) })
  try {
    const snapshot = api.updateSnapshot({ openFiles: Object.keys(files) })
    for (const key of sources.keys()) {
      const name = virtualName(key)
      const project = snapshot.getDefaultProjectForFile(name)
      const sourceFile = project?.program.getSourceFile(name)
      if (project === undefined || sourceFile === undefined) {
        parsed.set(key, { tests: [], syntaxErrors: 1, outside: "" })
        continue
      }
      parsed.set(key, parseSourceFile(sourceFile, project.program.getSyntacticDiagnostics(name).length))
    }
  } finally {
    api.close()
  }
  return parsed
}
