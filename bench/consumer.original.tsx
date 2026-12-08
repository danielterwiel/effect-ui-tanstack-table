import { cases } from "./original.tsx"

const root = document.getElementById("root")
if (root !== null) {
  void cases["first mount"]?.(root)
}
