export const build = (root: HTMLElement, extraWidth: number): void => {
  const box = document.createElement("div")
  box.setAttribute("data-testid", "box")
  box.style.cssText = "width: 100px; height: 50px; background: rgb(20, 90, 200);"
  const button = document.createElement("button")
  button.setAttribute("data-testid", "widen")
  button.textContent = "widen"
  button.style.cssText = "display: block; margin-top: 20px;"
  button.addEventListener("click", () => {
    box.style.width = `${150 + extraWidth}px`
  })
  root.append(box, button)
}

export const mount = (root: HTMLElement): void => build(root, 0)
