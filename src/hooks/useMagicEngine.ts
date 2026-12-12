import { useEffect, useRef } from 'react'
import { MagicTrail, type TrailPoint } from '../effects/MagicTrail'
import { ParticleSystem } from '../effects/ParticleSystem'
import {
  drawWandOrb,
  SpellEffectManager,
} from '../animations/spellEffects'
import { getCyclingColor } from '../utils/colors'
import {
  recognizeShape,
  shouldAnalyzePath,
  simplifyPath,
} from '../utils/shapeRecognition'
import { soundManager } from '../audio/soundManager'
import type { useHandTracking } from './useHandTracking'

type HandTrackingReturn = ReturnType<typeof useHandTracking>

interface HistoryEntry {
  trail: TrailPoint[]
}

export interface MagicEngineCallbacks {
  onSpellActivated: (name: string) => void
}

export function useMagicEngine(
  canvasRef: React.RefObject<HTMLCanvasElement | null>,
  handTracking: HandTrackingReturn,
  active: boolean,
  callbacks: MagicEngineCallbacks,
) {
  const trailRef = useRef(new MagicTrail())
  const particlesRef = useRef(new ParticleSystem())
  const effectsRef = useRef(new SpellEffectManager())
  const historyRef = useRef<HistoryEntry[]>([])
  const redoStackRef = useRef<HistoryEntry[]>([])
  const lastMoveTimeRef = useRef(0)
  const lastGestureRef = useRef<string>('none')
  const lastShapeTimeRef = useRef(0)
  const rafRef = useRef<number>(0)
  const lastFrameRef = useRef(performance.now())
  const drawingRef = useRef(true)
  const callbacksRef = useRef(callbacks)
  const handTrackingRef = useRef(handTracking)

  handTrackingRef.current = handTracking
  callbacksRef.current = callbacks

  useEffect(() => {
    if (!active) return

    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const resize = () => {
      canvas.width = window.innerWidth
      canvas.height = window.innerHeight
    }
    resize()
    window.addEventListener('resize', resize)

    const render = (now: number) => {
      const dt = (now - lastFrameRef.current) / 1000
      lastFrameRef.current = now

      const { refs } = handTrackingRef.current
      const fingertip = refs.fingertip.current
      const isPinching = refs.isPinching.current

      ctx.clearRect(0, 0, canvas.width, canvas.height)

      const trail = trailRef.current
      const particles = particlesRef.current
      const effects = effectsRef.current

      trail.prune(now)
      trail.draw(ctx, now)
      particles.update(dt)
      particles.draw(ctx)
      effects.update(now, particles)
      effects.draw(ctx, now)

      if (fingertip && drawingRef.current && !isPinching) {
        trail.addPoint(fingertip.x, fingertip.y, now)
        lastMoveTimeRef.current = now

        const color = getCyclingColor(now)
        particles.emitTrail(fingertip.x, fingertip.y, color)
        drawWandOrb(ctx, fingertip.x, fingertip.y, now)
      }

      const shapeCooldown = now - lastShapeTimeRef.current > 2000
      if (
        fingertip &&
        shapeCooldown &&
        shouldAnalyzePath(lastMoveTimeRef.current, now) &&
        trail.points.length > 20
      ) {
        const path = simplifyPath(trail.getPathForRecognition(), 5)
        const shape = recognizeShape(path)
        if (shape) {
          lastShapeTimeRef.current = now
          effects.triggerShapeSpell(shape, fingertip, particles, {
            onSpellActivated: callbacksRef.current.onSpellActivated,
            playSound: (name) => soundManager.play(name as 'magic'),
          })
          trail.clear()
        }
      }

      rafRef.current = requestAnimationFrame(render)
    }

    rafRef.current = requestAnimationFrame(render)

    return () => {
      cancelAnimationFrame(rafRef.current)
      window.removeEventListener('resize', resize)
    }
  }, [active, canvasRef])

  useEffect(() => {
    const gesture = handTracking.gesture
    if (gesture === lastGestureRef.current) return
    lastGestureRef.current = gesture

    const trail = trailRef.current
    const particles = particlesRef.current
    const effects = effectsRef.current

    switch (gesture) {
      case 'pinch':
        trail.freeze()
        drawingRef.current = false
        soundManager.play('magic')
        break
      case 'open_palm':
        trail.clear()
        particles.clear()
        effects.clearAll()
        historyRef.current = []
        redoStackRef.current = []
        trail.unfreeze()
        drawingRef.current = true
        break
      case 'swipe_left': {
        if (historyRef.current.length > 0) {
          redoStackRef.current.push({ trail: [...trail.points] })
          const prev = historyRef.current.pop()
          trail.points = prev ? [...prev.trail] : []
        }
        trail.unfreeze()
        drawingRef.current = true
        break
      }
      case 'swipe_right': {
        if (redoStackRef.current.length > 0) {
          historyRef.current.push({ trail: [...trail.points] })
          const next = redoStackRef.current.pop()
          trail.points = next ? [...next.trail] : []
        }
        trail.unfreeze()
        drawingRef.current = true
        break
      }
      case 'none':
        if (!handTracking.isPinching) {
          trail.unfreeze()
          drawingRef.current = true
        }
        break
    }
  }, [handTracking.gesture, handTracking.isPinching])

  const triggerVoiceSpell = (spell: string) => {
    const center = handTrackingRef.current.refs.fingertip.current ?? {
      x: window.innerWidth / 2,
      y: window.innerHeight / 2,
    }
    effectsRef.current.triggerVoiceSpell(spell, center, particlesRef.current, {
      onSpellActivated: callbacksRef.current.onSpellActivated,
      playSound: (name) => soundManager.play(name as 'magic'),
    })
  }

  return { triggerVoiceSpell }
}
