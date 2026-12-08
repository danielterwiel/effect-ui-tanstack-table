import { createRuntime } from "../runtime.ts"
import type { Json, Subjects } from "../types.ts"

const query = new URLSearchParams(window.location.search)
const side = query.get("side")
const root = document.getElementById("root")

if (root === null || (side !== "original" && side !== "port")) {
  throw new Error("side.html needs ?side=original or ?side=port")
}

const loaded: { readonly subjects: Subjects } =
  side === "original" ? await import("oracle-subjects/original") : await import("oracle-subjects/port")

const runtime = createRuntime(loaded.subjects, root, window)
window.__oracle = runtime

const subject = query.get("subject")
if (subject !== null) {
  const params: Json = JSON.parse(query.get("params") ?? "null")
  await runtime.mount(subject, params)
}
