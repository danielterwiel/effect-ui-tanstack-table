export const find = (container: HTMLElement, testId: string): HTMLElement => {
  const found = container.querySelector<HTMLElement>(`[data-testid="${testId}"]`)
  if (found === null) {
    throw new Error(`no element with data-testid ${testId}`)
  }
  return found
}

export const observeOrThrown = (observe: (checkpoint: string, value: unknown) => void, checkpoint: string, run: () => unknown): void => {
  let value: unknown
  try {
    value = run()
  } catch (error) {
    value = `threw ${error instanceof Error ? error.message : String(error)}`
  }
  observe(checkpoint, value)
}
