import { mountGrid } from "../oracle/original.tsx"
import { applyStyle, demoParams } from "./style.ts"

export const mount = (root: HTMLElement): void => {
  applyStyle()
  mountGrid(root, demoParams)
}
