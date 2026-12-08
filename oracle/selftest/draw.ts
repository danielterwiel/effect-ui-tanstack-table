export const sparkPath = (count: number, noise: number): string => `M0 20 L${(count * 3.3333 + noise).toFixed(6)} ${20 - Math.min(count, 20)}`

export const drawBars = (canvas: HTMLCanvasElement, count: number, shiftHue: boolean): void => {
  const context = canvas.getContext("2d")
  if (context === null) {
    return
  }
  const hue = (Math.floor(performance.now() / 100) + (shiftHue ? 40 : 0)) % 360
  context.clearRect(0, 0, canvas.width, canvas.height)
  context.fillStyle = `hsl(${hue} 80% 40%)`
  for (let index = 0; index < Math.min(count, 20); index += 1) {
    context.fillRect(index * 5, 0, 4, canvas.height)
  }
}

export const stepSizeOf = (text: string): number => {
  const parsed = Number.parseInt(text, 10)
  return Number.isNaN(parsed) ? 1 : parsed
}
