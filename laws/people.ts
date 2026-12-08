import fc from "fast-check"
import type { Person } from "../oracle/shared.ts"

export interface Seed {
  readonly firstName: string
  readonly age: number
  readonly status: string
  readonly kids: number
}

const seeds = fc.record({
  firstName: fc.constantFrom("Ada", "alan", "Barbara", "Dennis", "Edsger", "Frances", "grace", "Ken"),
  age: fc.integer({ min: 20, max: 26 }),
  status: fc.constantFrom("single", "relationship", "complicated"),
  kids: fc.integer({ min: 0, max: 2 })
})

export const seedLists = (maxLength: number): fc.Arbitrary<ReadonlyArray<Seed>> => fc.array(seeds, { maxLength })

const person = (id: string, seed: Seed): Person => ({
  id,
  firstName: seed.firstName,
  lastName: `of ${id}`,
  age: seed.age,
  status: seed.status,
  visits: 0,
  progress: 0,
  city: "Oslo",
  team: "red",
  score: 0
})

export const peopleOf = (list: ReadonlyArray<Seed>, withKids = false): Array<Person> =>
  list.map((seed, index) => {
    const base = person(`p${index}`, seed)
    return withKids && seed.kids > 0
      ? { ...base, subRows: Array.from({ length: seed.kids }, (_, kid) => person(`p${index}-${kid}`, { ...seed, kids: 0 })) }
      : base
  })

export const rowIds = (container: HTMLElement): Array<string> =>
  Array.from(container.querySelectorAll("tbody tr"), (row) => row.getAttribute("data-row") ?? "")

export const text = (container: HTMLElement, testId: string): string =>
  container.querySelector(`[data-testid="${testId}"]`)?.textContent ?? "(none)"

export const has = (container: HTMLElement, testId: string): boolean =>
  container.querySelector(`[data-testid="${testId}"]`) !== null

export const element = (container: HTMLElement, testId: string): HTMLElement | null =>
  container.querySelector<HTMLElement>(`[data-testid="${testId}"]`)
