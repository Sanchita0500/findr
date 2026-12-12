import type { MagicColor } from '../utils/colors'
import { colorToRgba, getCyclingColor } from '../utils/colors'
import type { Point } from '../utils/smoothing'
import type { ParticleSystem } from '../effects/ParticleSystem'

export interface ActiveEffect {
  id: string
  type: string
  x: number
  y: number
  startTime: number
  duration: number
  data?: Record<string, unknown>
}

export interface SpellCallbacks {
  onSpellActivated: (name: string) => void
  playSound: (name: string) => void
}

export class SpellEffectManager {
  effects: ActiveEffect[] = []
  lumosOrb: { x: number; y: number; intensity: number } | null = null
  patronumPhase = 0
  leviosaActive = false
  leviosaEndTime = 0

  triggerShapeSpell(
    shape: string,
    center: Point,
    particles: ParticleSystem,
    callbacks: SpellCallbacks,
  ) {
    const spellNames: Record<string, string> = {
      circle: 'Portal',
      heart: 'Amorous Charm',
      star: 'Stellar Burst',
      lightning: 'Fulminous Strike',
      spiral: 'Vortex',
    }

    const name = spellNames[shape] ?? shape
    callbacks.onSpellActivated(name)

    switch (shape) {
      case 'circle':
        callbacks.playSound('portal')
        this.effects.push({
          id: crypto.randomUUID(),
          type: 'portal',
          x: center.x,
          y: center.y,
          startTime: performance.now(),
          duration: 4000,
        })
        break
      case 'heart':
        callbacks.playSound('sparkle')
        particles.emitHearts(center.x, center.y, 60)
        break
      case 'star':
        callbacks.playSound('sparkle')
        particles.emitStarBurst(center.x, center.y, 80)
        this.effects.push({
          id: crypto.randomUUID(),
          type: 'fireworks',
          x: center.x,
          y: center.y,
          startTime: performance.now(),
          duration: 3000,
        })
        break
      case 'lightning':
        callbacks.playSound('magic')
        this.effects.push({
          id: crypto.randomUUID(),
          type: 'lightning',
          x: center.x,
          y: center.y,
          startTime: performance.now(),
          duration: 1500,
        })
        break
      case 'spiral':
        callbacks.playSound('portal')
        this.effects.push({
          id: crypto.randomUUID(),
          type: 'vortex',
          x: center.x,
          y: center.y,
          startTime: performance.now(),
          duration: 3500,
        })
        break
    }
  }

  triggerVoiceSpell(
    spell: string,
    center: Point,
    particles: ParticleSystem,
    callbacks: SpellCallbacks,
  ) {
    callbacks.onSpellActivated(spell)

    switch (spell.toLowerCase()) {
      case 'lumos':
        callbacks.playSound('light')
        this.lumosOrb = { x: center.x, y: center.y, intensity: 1 }
        break
      case 'nox':
        this.clearAll()
        break
      case 'incendio':
        callbacks.playSound('fire')
        particles.emitFire(center.x, center.y, 50)
        break
      case 'aguamenti':
        callbacks.playSound('water')
        particles.emitWater(center.x, center.y, 60)
        break
      case 'wingardium leviosa':
        callbacks.playSound('magic')
        this.leviosaActive = true
        this.leviosaEndTime = performance.now() + 3000
        break
      case 'expecto patronum':
        callbacks.playSound('light')
        this.effects.push({
          id: crypto.randomUUID(),
          type: 'patronum',
          x: center.x,
          y: center.y,
          startTime: performance.now(),
          duration: 5000,
        })
        break
    }
  }

  clearAll() {
    this.effects = []
    this.lumosOrb = null
    this.leviosaActive = false
    this.patronumPhase = 0
  }

  update(now: number, particles: ParticleSystem) {
    this.effects = this.effects.filter(
      (e) => now - e.startTime < e.duration,
    )

    if (this.leviosaActive && now > this.leviosaEndTime) {
      this.leviosaActive = false
    }

    if (this.leviosaActive) {
      particles.applyLeviosa()
    }

    this.patronumPhase += 0.02
  }

  draw(ctx: CanvasRenderingContext2D, now: number) {
    for (const effect of this.effects) {
      const progress = (now - effect.startTime) / effect.duration
      const fade = progress < 0.8 ? 1 : 1 - (progress - 0.8) / 0.2

      switch (effect.type) {
        case 'portal':
          drawPortal(ctx, effect.x, effect.y, progress, fade, now)
          break
        case 'fireworks':
          drawFireworks(ctx, effect.x, effect.y, progress, fade, now)
          break
        case 'lightning':
          drawLightning(ctx, effect.x, effect.y, progress, fade)
          break
        case 'vortex':
          drawVortex(ctx, effect.x, effect.y, progress, fade, now)
          break
        case 'patronum':
          drawPatronum(ctx, effect.x, effect.y, progress, fade, this.patronumPhase)
          break
      }
    }

    if (this.lumosOrb) {
      drawLumos(ctx, this.lumosOrb.x, this.lumosOrb.y, now)
    }
  }
}

function drawPortal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  progress: number,
  fade: number,
  now: number,
) {
  const maxRadius = 120
  const radius = maxRadius * Math.min(1, progress * 2)
  const color = getCyclingColor(now)

  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(now * 0.001)

  for (let ring = 0; ring < 3; ring++) {
    const r = radius * (0.6 + ring * 0.2)
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, Math.PI * 2)
    ctx.strokeStyle = colorToRgba(color, fade * (0.4 - ring * 0.1))
    ctx.lineWidth = 3 + ring
    ctx.shadowBlur = 30
    ctx.shadowColor = colorToRgba(color, fade * 0.8)
    ctx.stroke()
  }

  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, radius)
  gradient.addColorStop(0, colorToRgba({ r: 255, g: 255, b: 255 }, fade * 0.6))
  gradient.addColorStop(0.3, colorToRgba(color, fade * 0.4))
  gradient.addColorStop(1, 'rgba(0,0,0,0)')

  ctx.beginPath()
  ctx.arc(0, 0, radius, 0, Math.PI * 2)
  ctx.fillStyle = gradient
  ctx.fill()

  ctx.restore()
}

function drawFireworks(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  progress: number,
  fade: number,
  now: number,
) {
  const bursts = 5
  for (let i = 0; i < bursts; i++) {
    const angle = (i / bursts) * Math.PI * 2 + progress * 2
    const dist = progress * 150
    const px = x + Math.cos(angle) * dist
    const py = y + Math.sin(angle) * dist
    const color = getCyclingColor(now + i * 500)

    ctx.beginPath()
    ctx.arc(px, py, 4 * fade, 0, Math.PI * 2)
    ctx.fillStyle = colorToRgba(color, fade * 0.8)
    ctx.shadowBlur = 20
    ctx.shadowColor = colorToRgba(color, fade)
    ctx.fill()
  }
}

function drawLightning(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  progress: number,
  fade: number,
) {
  if (progress > 0.6) return

  const color: MagicColor = { r: 200, g: 220, b: 255 }
  const segments = 8
  const height = 300 * (1 - progress)

  ctx.save()
  ctx.strokeStyle = colorToRgba(color, fade)
  ctx.lineWidth = 3
  ctx.shadowBlur = 25
  ctx.shadowColor = colorToRgba({ r: 150, g: 200, b: 255 }, fade)

  ctx.beginPath()
  ctx.moveTo(x, y - height)

  let cx = x
  let cy = y - height
  for (let i = 0; i < segments; i++) {
    cx += (Math.random() - 0.5) * 60
    cy += height / segments
    ctx.lineTo(cx, cy)
  }

  ctx.stroke()

  ctx.globalAlpha = fade * 0.3
  ctx.lineWidth = 8
  ctx.stroke()
  ctx.restore()
}

function drawVortex(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  progress: number,
  fade: number,
  now: number,
) {
  const arms = 3
  const maxRadius = 100 + progress * 50

  ctx.save()
  ctx.translate(x, y)

  for (let arm = 0; arm < arms; arm++) {
    const color = getCyclingColor(now + arm * 1000)
    ctx.beginPath()

    for (let t = 0; t <= 1; t += 0.02) {
      const angle = t * Math.PI * 4 + arm * ((Math.PI * 2) / arms) + now * 0.003
      const r = maxRadius * t * (1 - progress * 0.3)
      const px = Math.cos(angle) * r
      const py = Math.sin(angle) * r
      if (t === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }

    ctx.strokeStyle = colorToRgba(color, fade * 0.7)
    ctx.lineWidth = 2
    ctx.shadowBlur = 15
    ctx.shadowColor = colorToRgba(color, fade * 0.5)
    ctx.stroke()
  }

  ctx.restore()
}

function drawPatronum(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  progress: number,
  fade: number,
  phase: number,
) {
  const color: MagicColor = { r: 180, g: 220, b: 255 }
  const scale = Math.min(1, progress * 2) * (1 + Math.sin(phase) * 0.05)

  ctx.save()
  ctx.translate(x, y - 50 * scale)
  ctx.scale(scale, scale)
  ctx.globalAlpha = fade * 0.8

  ctx.fillStyle = colorToRgba(color, 0.6)
  ctx.shadowBlur = 40
  ctx.shadowColor = colorToRgba(color, 0.9)

  ctx.beginPath()
  ctx.moveTo(0, -80)
  ctx.quadraticCurveTo(40, -60, 50, -20)
  ctx.quadraticCurveTo(70, 10, 40, 30)
  ctx.quadraticCurveTo(20, 50, 0, 40)
  ctx.quadraticCurveTo(-20, 50, -40, 30)
  ctx.quadraticCurveTo(-70, 10, -50, -20)
  ctx.quadraticCurveTo(-40, -60, 0, -80)
  ctx.fill()

  ctx.beginPath()
  ctx.moveTo(-30, -50)
  ctx.lineTo(-50, -70)
  ctx.lineTo(-35, -45)
  ctx.moveTo(30, -50)
  ctx.lineTo(50, -70)
  ctx.lineTo(35, -45)
  ctx.strokeStyle = colorToRgba(color, 0.8)
  ctx.lineWidth = 3
  ctx.stroke()

  ctx.restore()
}

function drawLumos(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  now: number,
) {
  const pulse = 1 + Math.sin(now * 0.005) * 0.1
  const color: MagicColor = { r: 255, g: 250, b: 200 }

  const gradient = ctx.createRadialGradient(x, y, 0, x, y, 80 * pulse)
  gradient.addColorStop(0, colorToRgba({ r: 255, g: 255, b: 255 }, 0.9))
  gradient.addColorStop(0.2, colorToRgba(color, 0.6))
  gradient.addColorStop(0.5, colorToRgba(color, 0.2))
  gradient.addColorStop(1, 'rgba(0,0,0,0)')

  ctx.save()
  ctx.fillStyle = gradient
  ctx.beginPath()
  ctx.arc(x, y, 80 * pulse, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

export function drawWandOrb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  now: number,
) {
  const color = getCyclingColor(now)
  const pulse = 1 + Math.sin(now * 0.008) * 0.15

  ctx.save()

  const outer = ctx.createRadialGradient(x, y, 0, x, y, 25 * pulse)
  outer.addColorStop(0, colorToRgba({ r: 255, g: 255, b: 255 }, 0.95))
  outer.addColorStop(0.3, colorToRgba(color, 0.7))
  outer.addColorStop(0.7, colorToRgba(color, 0.2))
  outer.addColorStop(1, 'rgba(0,0,0,0)')

  ctx.fillStyle = outer
  ctx.beginPath()
  ctx.arc(x, y, 25 * pulse, 0, Math.PI * 2)
  ctx.fill()

  ctx.shadowBlur = 30
  ctx.shadowColor = colorToRgba(color, 0.9)
  ctx.beginPath()
  ctx.arc(x, y, 6 * pulse, 0, Math.PI * 2)
  ctx.fillStyle = colorToRgba({ r: 255, g: 255, b: 255 }, 1)
  ctx.fill()

  ctx.restore()
}
