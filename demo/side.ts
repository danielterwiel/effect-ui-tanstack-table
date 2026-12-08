declare global {
  interface Window {
    __demoReady?: boolean
  }
}

const query = new URLSearchParams(window.location.search)
const side = query.get("side")
const root = document.getElementById("root")

if (root === null || (side !== "original" && side !== "port")) {
  throw new Error("side.html needs ?side=original or ?side=port")
}

if (query.get("freeze") !== "0") {
  const style = document.createElement("style")
  style.textContent =
    "*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; scroll-behavior: auto !important; }"
  document.head.append(style)
}

const loaded: { readonly mount: (root: HTMLElement) => void | Promise<void> } =
  side === "original" ? await import("demo-sides/original") : await import("demo-sides/port")

await loaded.mount(root)
window.__demoReady = true

export {}
