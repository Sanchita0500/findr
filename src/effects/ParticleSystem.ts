import type { MagicColor } from '../utils/colors'
import { colorToRgba, getCyclingColor } from '../utils/colors'
import { lerp } from '../utils/smoothing'

export interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  size: number
  color: MagicColor
  type: 'spark' | 'fire' | 'water' | 'heart' | 'star' | 'default'
}

export class ParticleSystem {
  particles: Particle[] = []
  private maxParticles = 800

  emit(
    x: number,
    y: number,
    count: number,
    type: Particle['type'] = 'spark',
    color?: MagicColor,
  ) {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= this.maxParticles) break

      const angle = Math.random() * Math.PI * 2
      const speed = 0.5 + Math.random() * 3
      const c = color ?? getCyclingColor(Date.now() + i * 100)

      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        maxLife: 0.6 + Math.random() * 0.8,
        size: 1 + Math.random() * 3,
        color: c,
        type,
      })
    }
  }

  emitTrail(x: number, y: number, color: MagicColor) {
    if (Math.random() > 0.4) return
    this.emit(x, y, 1, 'spark', color)
  }

  emitFire(x: number, y: number, count = 30) {
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.2
      const speed = 1 + Math.random() * 4
      this.particles.push({
        x: x + (Math.random() - 0.5) * 20,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2,
        life: 1,
        maxLife: 0.8 + Math.random() * 0.6,
        size: 2 + Math.random() * 4,
        color: {
          r: 255,
          g: lerp(80, 200, Math.random()),
          b: lerp(0, 60, Math.random()),
        },
        type: 'fire',
      })
    }
  }

  emitWater(x: number, y: number, count = 40) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 30,
        y,
        vx: (Math.random() - 0.5) * 2,
        vy: 2 + Math.random() * 4,
        life: 1,
        maxLife: 1 + Math.random(),
        size: 2 + Math.random() * 3,
        color: { r: 80, g: 180, b: 255 },
        type: 'water',
      })
    }
  }

  emitHearts(x: number, y: number, count = 50) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2
      const speed = 1 + Math.random() * 5
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1,
        life: 1,
        maxLife: 1.2 + Math.random() * 0.8,
        size: 4 + Math.random() * 6,
        color: { r: 255, g: 80, b: 120 },
        type: 'heart',
      })
    }
  }

  emitStarBurst(x: number, y: number, count = 60) {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2
      const speed = 2 + Math.random() * 6
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        maxLife: 0.8 + Math.random() * 0.6,
        size: 2 + Math.random() * 4,
        color: getCyclingColor(i * 200),
        type: 'star',
      })
    }
  }

  applyLeviosa() {
    for (const p of this.particles) {
      p.vy -= 0.15
    }
  }

  update(dt: number) {
    for (const p of this.particles) {
      p.x += p.vx
      p.y += p.vy
      p.life -= dt / p.maxLife

      if (p.type === 'fire') {
        p.vy -= 0.05
        p.vx *= 0.98
      } else if (p.type === 'water') {
        p.vy += 0.08
        p.vx *= 0.99
      } else if (p.type === 'spark') {
        p.vy += 0.02
        p.vx *= 0.97
      } else {
        p.vy += 0.04
        p.vx *= 0.98
      }
    }

    this.particles = this.particles.filter((p) => p.life > 0)
  }

  clear() {
    this.particles = []
  }

  draw(ctx: CanvasRenderingContext2D) {
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life)
      ctx.save()

      if (p.type === 'heart') {
        this.drawHeart(ctx, p.x, p.y, p.size * alpha, p.color, alpha)
      } else if (p.type === 'star') {
        this.drawStar(ctx, p.x, p.y, p.size * alpha, p.color, alpha)
      } else {
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2)
        ctx.fillStyle = colorToRgba(p.color, alpha)
        ctx.shadowBlur = 12 * alpha
        ctx.shadowColor = colorToRgba(p.color, alpha * 0.8)
        ctx.fill()
      }

      ctx.restore()
    }
  }

  private drawHeart(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    size: number,
    color: MagicColor,
    alpha: number,
  ) {
    ctx.fillStyle = colorToRgba(color, alpha)
    ctx.shadowBlur = 15 * alpha
    ctx.shadowColor = colorToRgba(color, alpha)
    ctx.beginPath()
    const s = size
    ctx.moveTo(x, y + s * 0.3)
    ctx.bezierCurveTo(x, y, x - s, y, x - s, y + s * 0.3)
    ctx.bezierCurveTo(x - s, y + s * 0.7, x, y + s, x, y + s * 1.2)
    ctx.bezierCurveTo(x, y + s, x + s, y + s * 0.7, x + s, y + s * 0.3)
    ctx.bezierCurveTo(x + s, y, x, y, x, y + s * 0.3)
    ctx.fill()
  }

  private drawStar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    size: number,
    color: MagicColor,
    alpha: number,
  ) {
    ctx.fillStyle = colorToRgba(color, alpha)
    ctx.shadowBlur = 15 * alpha
    ctx.shadowColor = colorToRgba(color, alpha)
    ctx.beginPath()
    for (let i = 0; i < 5; i++) {
      const angle = (i * 4 * Math.PI) / 5 - Math.PI / 2
      const px = x + Math.cos(angle) * size
      const py = y + Math.sin(angle) * size
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.closePath()
    ctx.fill()
  }
}
