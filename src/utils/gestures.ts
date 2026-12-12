import type { Point } from './smoothing'
import { distance } from './smoothing'

export type Gesture =
  | 'pinch'
  | 'open_palm'
  | 'swipe_left'
  | 'swipe_right'
  | 'none'

export interface HandLandmarks {
  wrist: Point
  thumbTip: Point
  indexTip: Point
  middleTip: Point
  ringTip: Point
  pinkyTip: Point
  indexMcp: Point
  middleMcp: Point
  ringMcp: Point
  pinkyMcp: Point
}

const PINCH_THRESHOLD = 0.05
const SWIPE_VELOCITY = 0.012
const SWIPE_MIN_DISTANCE = 0.08

export function landmarksFromNormalized(
  landmarks: { x: number; y: number; z?: number }[],
  width: number,
  height: number,
): HandLandmarks {
  const toScreen = (i: number): Point => ({
    x: landmarks[i].x * width,
    y: landmarks[i].y * height,
  })

  return {
    wrist: toScreen(0),
    thumbTip: toScreen(4),
    indexTip: toScreen(8),
    middleTip: toScreen(12),
    ringTip: toScreen(16),
    pinkyTip: toScreen(20),
    indexMcp: toScreen(5),
    middleMcp: toScreen(9),
    ringMcp: toScreen(13),
    pinkyMcp: toScreen(17),
  }
}

export function detectPinch(
  landmarks: { x: number; y: number }[],
): boolean {
  const thumb = landmarks[4]
  const index = landmarks[8]
  const d = Math.sqrt(
    (thumb.x - index.x) ** 2 + (thumb.y - index.y) ** 2,
  )
  return d < PINCH_THRESHOLD
}

function isFingerExtended(
  tip: Point,
  mcp: Point,
  wrist: Point,
): boolean {
  return distance(tip, wrist) > distance(mcp, wrist) * 1.1
}

export function detectOpenPalm(hand: HandLandmarks): boolean {
  const fingers = [
    isFingerExtended(hand.indexTip, hand.indexMcp, hand.wrist),
    isFingerExtended(hand.middleTip, hand.middleMcp, hand.wrist),
    isFingerExtended(hand.ringTip, hand.ringMcp, hand.wrist),
    isFingerExtended(hand.pinkyTip, hand.pinkyMcp, hand.wrist),
  ]
  return fingers.every(Boolean)
}

export class SwipeDetector {
  private history: { x: number; t: number }[] = []
  private cooldown = 0

  update(normalizedX: number, now: number): Gesture {
    if (now < this.cooldown) return 'none'

    this.history.push({ x: normalizedX, t: now })
    this.history = this.history.filter((h) => now - h.t < 300)

    if (this.history.length < 4) return 'none'

    const first = this.history[0]
    const last = this.history[this.history.length - 1]
    const dt = (last.t - first.t) / 1000
    if (dt <= 0) return 'none'

    const dx = last.x - first.x
    const velocity = Math.abs(dx) / dt

    if (velocity > SWIPE_VELOCITY && Math.abs(dx) > SWIPE_MIN_DISTANCE) {
      this.cooldown = now + 800
      this.history = []
      return dx < 0 ? 'swipe_left' : 'swipe_right'
    }

    return 'none'
  }

  reset() {
    this.history = []
  }
}
