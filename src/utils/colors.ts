export interface MagicColor {
  r: number
  g: number
  b: number
}

const PALETTE: MagicColor[] = [
  { r: 0, g: 240, b: 255 },   // cyan
  { r: 168, g: 85, b: 247 },  // purple
  { r: 59, g: 130, b: 246 },  // blue
  { r: 255, g: 255, b: 255 }, // white
]

export function getCyclingColor(time: number, speed = 0.0003): MagicColor {
  const cycle = (time * speed) % PALETTE.length
  const index = Math.floor(cycle)
  const next = (index + 1) % PALETTE.length
  const t = cycle - index

  const a = PALETTE[index]
  const b = PALETTE[next]

  return {
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  }
}

export function colorToRgba(color: MagicColor, alpha: number): string {
  return `rgba(${Math.round(color.r)}, ${Math.round(color.g)}, ${Math.round(color.b)}, ${alpha})`
}

export function colorToHex(color: MagicColor): string {
  const r = Math.round(color.r).toString(16).padStart(2, '0')
  const g = Math.round(color.g).toString(16).padStart(2, '0')
  const b = Math.round(color.b).toString(16).padStart(2, '0')
  return `#${r}${g}${b}`
}
