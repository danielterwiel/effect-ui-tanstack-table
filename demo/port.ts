import { mountGrid } from "../oracle/port.ts"
import { applyStyle, demoParams } from "./style.ts"

export const mount = async (root: HTMLElement): Promise<void> => {
  applyStyle()
  await mountGrid(root, demoParams)
}
