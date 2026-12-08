import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { loadKitConfig, parseKitConfig, relativeToRoot } from "./config.ts"
import { code, fence, table } from "./markdown.ts"
import { host, resolveRequest, serveStatic } from "./serve.ts"
import { quantile, summarize } from "./stats.ts"

const site = mkdtempSync(path.join(tmpdir(), "serve-fixture-"))
mkdirSync(path.join(site, "nested"))
writeFileSync(path.join(site, "index.html"), "<p>home</p>")
writeFileSync(path.join(site, "nested/index.html"), "<p>nested</p>")
writeFileSync(path.join(site, "app.js"), "export {}")
writeFileSync(path.join(path.dirname(site), `${path.basename(site)}-secret.txt`), "secret")

afterAll(() => {
  rmSync(site, { recursive: true, force: true })
  rmSync(path.join(path.dirname(site), `${path.basename(site)}-secret.txt`), { force: true })
})

describe("kit.json", () => {
  it("reads three ports", () => {
    expect(parseKitConfig('{"ports":{"oracle":4605,"screens":4606,"bench":4607}}').ports).toEqual({ oracle: 4605, screens: 4606, bench: 4607 })
  })

  it.each([
    ["no ports", "{}"],
    ["a missing port", '{"ports":{"oracle":4605,"screens":4606}}'],
    ["a port that is text", '{"ports":{"oracle":"4605","screens":4606,"bench":4607}}'],
    ["a privileged port", '{"ports":{"oracle":80,"screens":4606,"bench":4607}}']
  ])("rejects %s", (_name, source) => {
    expect(() => parseKitConfig(source)).toThrow(/kit\.json/)
  })

  it("is present and valid in this repository", () => {
    const ports = Object.values(loadKitConfig().ports)
    expect(new Set(ports).size).toBe(3)
  })

  it("turns a path into one relative to the repository root", () => {
    expect(relativeToRoot(path.join(site, "evidence", "a.png"), site)).toBe("evidence/a.png")
  })
})

describe("the static server", () => {
  it("maps a URL to a file inside the folder and nothing outside it", () => {
    expect(resolveRequest(site, "/")).toBe(path.join(site, "index.html"))
    expect(resolveRequest(site, "/nested/")).toBe(path.join(site, "nested/index.html"))
    expect(resolveRequest(site, "/app.js?v=1")).toBe(path.join(site, "app.js"))
    expect(resolveRequest(site, "/missing.js")).toBeUndefined()
    expect(resolveRequest(site, "/../outside.txt")).toBeUndefined()
    expect(resolveRequest(site, `/..%2F${path.basename(site)}-secret.txt`)).toBeUndefined()
    expect(resolveRequest(site, "/%E0%A4%A")).toBeUndefined()
  })

  it("listens on 127.0.0.1 only, serves files with a content type, and stops", async () => {
    const port = loadKitConfig().ports.oracle
    const server = await serveStatic(site, port)
    try {
      expect(server.origin).toBe(`http://${host}:${port}`)
      const page = await fetch(`${server.origin}/nested/`)
      expect(page.status).toBe(200)
      expect(page.headers.get("content-type")).toBe("text/html; charset=utf-8")
      expect(await page.text()).toBe("<p>nested</p>")
      expect((await fetch(`${server.origin}/app.js`)).headers.get("content-type")).toBe("text/javascript; charset=utf-8")
      expect((await fetch(`${server.origin}/nope`)).status).toBe(404)
      await expect(serveStatic(site, port)).rejects.toThrow(`port ${port} on 127.0.0.1 is in use`)
    } finally {
      await server.close()
    }
    await expect(fetch(`${server.origin}/`)).rejects.toThrow()
  })
})

describe("median and spread", () => {
  it("computes quartiles by linear interpolation", () => {
    expect(summarize([5, 1, 3, 2, 4])).toEqual({ runs: 5, median: 3, min: 1, max: 5, q1: 2, q3: 4 })
    expect(summarize([4, 1, 3, 2])).toEqual({ runs: 4, median: 2.5, min: 1, max: 4, q1: 1.75, q3: 3.25 })
    expect(summarize([7])).toEqual({ runs: 1, median: 7, min: 7, max: 7, q1: 7, q3: 7 })
  })

  it("does not change the list it is given, and gives NaN for an empty one", () => {
    const values = [3, 1, 2]
    summarize(values)
    expect(values).toEqual([3, 1, 2])
    expect(Number.isNaN(quantile([], 0.5))).toBe(true)
  })
})

describe("markdown helpers", () => {
  it("escapes pipes and line breaks in table cells", () => {
    expect(table(["A", "B"], [["a|b", "line\nbreak"]])).toBe("| A | B |\n| --- | --- |\n| a\\|b | line break |")
  })

  it("keeps inline code and fenced blocks intact", () => {
    expect(code("a`b")).toBe("`a'b`")
    expect(fence("diff", "x")).toBe("```diff\nx\n```")
    expect(fence("diff", "```\ninner\n```")).toBe("````diff\n```\ninner\n```\n````")
  })
})
