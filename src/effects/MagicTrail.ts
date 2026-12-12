import type { MagicColor } from '../utils/colors'
import { colorToRgba, getCyclingColor } from '../utils/colors'
import type { TimedPoint } from '../utils/smoothing'

export interface TrailPoint extends TimedPoint {
  color: MagicColor
}

const MAX_TRAIL_POINTS = 200
const TRAIL_LIFETIME_MS = 1200

export class MagicTrail {
  points: TrailPoint[] = []
  frozen = false

  addPoint(x: number, y: number, time: number) {
    if (this.frozen) return

    const color = getCyclingColor(time)
    const last = this.points[this.points.length - 1]

    if (last) {
      const dx = x - last.x
      const dy = y - last.y
      if (dx * dx + dy * dy < 9) return
    }

    this.points.push({ x, y, t: time, color })

    if (this.points.length > MAX_TRAIL_POINTS) {
      this.points.shift()
    }
  }

  clear() {
    this.points = []
  }

  freeze() {
    this.frozen = true
  }

  unfreeze() {
    this.frozen = false
  }

  getActivePoints(now: number): TrailPoint[] {
    return this.points.filter((p) => now - p.t < TRAIL_LIFETIME_MS)
  }

  getPathForRecognition(): { x: number; y: number }[] {
    return this.points.map(({ x, y }) => ({ x, y }))
  }

  draw(ctx: CanvasRenderingContext2D, now: number) {
    const active = this.getActivePoints(now)
    if (active.length < 2) return

    ctx.save()
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'

    for (let i = 1; i < active.length; i++) {
      const prev = active[i - 1]
      const curr = active[i]
      const age = now - curr.t
      const alpha = Math.max(0, 1 - age / TRAIL_LIFETIME_MS)
      const width = 2 + alpha * 10

      const gradient = ctx.createLinearGradient(prev.x, prev.y, curr.x, curr.y)
      gradient.addColorStop(0, colorToRgba(prev.color, alpha * 0.3))
      gradient.addColorStop(0.5, colorToRgba(curr.color, alpha * 0.8))
      gradient.addColorStop(1, colorToRgba(curr.color, alpha * 0.2))

      ctx.strokeStyle = gradient
      ctx.lineWidth = width
      ctx.shadowBlur = 20 * alpha
      ctx.shadowColor = colorToRgba(curr.color, alpha * 0.9)

      ctx.beginPath()
      ctx.moveTo(prev.x, prev.y)
      ctx.lineTo(curr.x, curr.y)
      ctx.stroke()
    }

    ctx.restore()
  }

  prune(now: number) {
    this.points = this.getActivePoints(now)
  }
}
