import { createReadStream, existsSync, statSync } from "node:fs"
import { createServer } from "node:http"
import path from "node:path"

export const host = "127.0.0.1"

const contentTypes: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
  ".map": "application/json; charset=utf-8"
}

export interface StaticServer {
  readonly origin: string
  readonly close: () => Promise<void>
}

export const resolveRequest = (directory: string, url: string): string | undefined => {
  let pathname: string
  try {
    pathname = decodeURIComponent(new URL(url, `http://${host}`).pathname)
  } catch {
    return undefined
  }
  const base = path.resolve(directory)
  const candidate = path.resolve(base, `.${pathname}`)
  if (candidate !== base && !candidate.startsWith(base + path.sep)) {
    return undefined
  }
  const file = existsSync(candidate) && statSync(candidate).isDirectory() ? path.join(candidate, "index.html") : candidate
  return existsSync(file) && statSync(file).isFile() ? file : undefined
}

export const serveStatic = (directory: string, port: number): Promise<StaticServer> =>
  new Promise((resolve, reject) => {
    const server = createServer((request, response) => {
      const file = resolveRequest(directory, request.url ?? "/")
      if (file === undefined) {
        response.writeHead(404, { "content-type": "text/plain; charset=utf-8" })
        response.end("not found")
        return
      }
      response.writeHead(200, {
        "content-type": contentTypes[path.extname(file)] ?? "application/octet-stream",
        "cache-control": "no-store"
      })
      createReadStream(file).pipe(response)
    })
    server.once("error", (error: NodeJS.ErrnoException) => {
      reject(
        error.code === "EADDRINUSE"
          ? new Error(`port ${port} on ${host} is in use; free it or change kit.json (do not stop a process you did not start)`)
          : error
      )
    })
    server.listen(port, host, () => {
      resolve({
        origin: `http://${host}:${port}`,
        close: () =>
          new Promise((done) => {
            server.closeAllConnections()
            server.close(() => done())
          })
      })
    })
  })
