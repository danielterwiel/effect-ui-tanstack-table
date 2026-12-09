import assert from "node:assert/strict"
import type { Page } from "./usage.ts"

export const shows = async (page: Page): Promise<string> => {
  const table = await page.until("the table", () => page.document.querySelector<HTMLTableElement>("#root > table"))
  const headers = (): Array<string | null> => [...table.querySelectorAll("thead th")].map((header) => header.textContent)
  const names = (): Array<string | null> => [...table.querySelectorAll("tbody tr td:first-child")].map((cell) => cell.textContent)
  const ages = (): Array<string | null> => [...table.querySelectorAll("tbody tr td:last-child strong")].map((cell) => cell.textContent)
  assert.deepEqual(headers(), ["Name", "Age"])
  assert.deepEqual(names(), ["Grace", "Ada"])
  assert.deepEqual(ages(), ["45", "36"])

  table.querySelector<HTMLTableCellElement>("thead th")?.click()

  await page.until("the sorted rows", () => (names()[0] === "Ada" ? table : null))
  assert.deepEqual(names(), ["Ada", "Grace"])
  assert.deepEqual(ages(), ["36", "45"])
  return 'a table of two people, "Grace" before "Ada", each age in bold, and, after a click on the header "Name", the rows sorted by name with "Ada" first'
}
