export interface Point {
  x: number
  y: number
}

export interface TimedPoint extends Point {
  t: number
}

export class SmoothedPoint {
  private x = 0
  private y = 0
  private initialized = false
  private readonly alpha: number

  constructor(smoothing = 0.35) {
    this.alpha = smoothing
  }

  update(point: Point | null): Point | null {
    if (!point) {
      this.initialized = false
      return null
    }

    if (!this.initialized) {
      this.x = point.x
      this.y = point.y
      this.initialized = true
      return { x: this.x, y: this.y }
    }

    this.x += (point.x - this.x) * this.alpha
    this.y += (point.y - this.y) * this.alpha
    return { x: this.x, y: this.y }
  }

  reset() {
    this.initialized = false
  }
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

export function distance(a: Point, b: Point): number {
  const dx = a.x - b.x
  const dy = a.y - b.y
  return Math.sqrt(dx * dx + dy * dy)
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}
