export const all = { rows: 1000, children: 0, pageSize: 1000, wide: true }

export const paged = { rows: 1000, children: 0, pageSize: 50, wide: true }

const element = (root: HTMLElement, selector: string): HTMLElement => {
  const found = root.querySelector<HTMLElement>(selector)
  if (found === null) throw new Error(`the bench found no ${selector}`)
  return found
}

export const drawn = (root: HTMLElement, rows: number): void => {
  const count = root.querySelectorAll("tbody tr").length
  const cells = root.querySelectorAll("tbody tr:first-child td[data-cell]").length
  if (count !== rows || cells !== 10) throw new Error(`expected ${rows} rows of 10 cells, drew ${count} rows of ${cells}`)
}

export const sortToggles = async (root: HTMLElement, toggles: number): Promise<void> => {
  const button = element(root, "[data-testid=sort-score]")
  const header = element(root, "th[data-column=score]")
  for (let index = 0; index < toggles; index += 1) {
    const before = `${header.getAttribute("aria-sort")}:${root.querySelector("tbody tr")?.getAttribute("data-row")}`
    button.click()
    await Promise.resolve()
    const after = `${header.getAttribute("aria-sort")}:${root.querySelector("tbody tr")?.getAttribute("data-row")}`
    if (after === before) throw new Error(`toggle ${index + 1} left the header and the first row at ${before}`)
  }
}

export const pageChanges = async (root: HTMLElement, changes: number): Promise<void> => {
  const next = element(root, "[data-testid=next]")
  const first = element(root, "[data-testid=first]")
  const label = element(root, "[data-testid=page]")
  for (let index = 0; index < changes; index += 1) {
    const before = `${label.textContent}:${root.querySelector("tbody tr")?.getAttribute("data-row")}`
    ;(next.getAttribute("aria-disabled") === "true" ? first : next).click()
    await Promise.resolve()
    const after = `${label.textContent}:${root.querySelector("tbody tr")?.getAttribute("data-row")}`
    if (after === before) throw new Error(`page change ${index + 1} left the page at ${before}`)
  }
}
