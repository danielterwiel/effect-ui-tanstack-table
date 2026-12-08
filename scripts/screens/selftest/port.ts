import { build } from "./original.ts"

export const mount = (root: HTMLElement): void => build(root, 10)
