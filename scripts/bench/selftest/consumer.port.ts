import { cases } from "./port.ts"

const root = document.getElementById("root")
if (root !== null) {
  void cases["first mount"]?.(root)
}
