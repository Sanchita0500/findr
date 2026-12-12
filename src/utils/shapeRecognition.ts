import type { Point } from './smoothing'
import { distance } from './smoothing'

export type SpellShape = 'circle' | 'heart' | 'star' | 'lightning' | 'spiral' | null

const MIN_POINTS = 20
const PAUSE_MS = 400

export interface ShapeAnalysis {
  shape: SpellShape
  points: Point[]
}

function centroid(points: Point[]): Point {
  const sum = points.reduce(
    (acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }),
    { x: 0, y: 0 },
  )
  return { x: sum.x / points.length, y: sum.y / points.length }
}

function isClosedLoop(points: Point[]): boolean {
  if (points.length < MIN_POINTS) return false
  const start = points[0]
  const end = points[points.length - 1]
  const span = distance(start, end)
  const pathLen = pathLength(points)
  return span < pathLen * 0.15
}

function pathLength(points: Point[]): number {
  let len = 0
  for (let i = 1; i < points.length; i++) {
    len += distance(points[i - 1], points[i])
  }
  return len
}

function detectCircle(points: Point[]): boolean {
  if (!isClosedLoop(points)) return false
  const c = centroid(points)
  const radii = points.map((p) => distance(p, c))
  const avg = radii.reduce((a, b) => a + b, 0) / radii.length
  if (avg < 30) return false
  const variance =
    radii.reduce((acc, r) => acc + (r - avg) ** 2, 0) / radii.length
  const cv = Math.sqrt(variance) / avg
  return cv < 0.25
}

function detectHeart(points: Point[]): boolean {
  if (points.length < MIN_POINTS) return false
  const c = centroid(points)
  const topPoints = points.filter((p) => p.y < c.y - 20)
  const bottomPoints = points.filter((p) => p.y > c.y + 20)
  if (topPoints.length < 5 || bottomPoints.length < 3) return false

  const leftTop = topPoints.filter((p) => p.x < c.x).length
  const rightTop = topPoints.filter((p) => p.x > c.x).length
  const bottomTip = bottomPoints.reduce(
    (best, p) => (p.y > best.y ? p : best),
    bottomPoints[0],
  )

  const hasTwoLobes = leftTop > 3 && rightTop > 3
  const hasPoint = bottomTip.y > c.y + 30
  const startEndClose = distance(points[0], points[points.length - 1]) < 80

  return hasTwoLobes && hasPoint && (startEndClose || isClosedLoop(points))
}

function countSharpTurns(points: Point[], angleThreshold = 2.2): number {
  let turns = 0
  for (let i = 2; i < points.length; i++) {
    const a = points[i - 2]
    const b = points[i - 1]
    const c = points[i]
    const v1 = { x: b.x - a.x, y: b.y - a.y }
    const v2 = { x: c.x - b.x, y: c.y - b.y }
    const dot = v1.x * v2.x + v1.y * v2.y
    const m1 = Math.sqrt(v1.x ** 2 + v1.y ** 2)
    const m2 = Math.sqrt(v2.x ** 2 + v2.y ** 2)
    if (m1 < 5 || m2 < 5) continue
    const angle = Math.acos(Math.max(-1, Math.min(1, dot / (m1 * m2))))
    if (angle > angleThreshold) turns++
  }
  return turns
}

function detectStar(points: Point[]): boolean {
  if (points.length < MIN_POINTS) return false
  const turns = countSharpTurns(points, 1.8)
  return turns >= 4 && turns <= 8
}

function detectLightning(points: Point[]): boolean {
  if (points.length < MIN_POINTS) return false
  let directionChanges = 0
  let lastDx = 0
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x
    if (Math.abs(dx) > 8) {
      if (lastDx !== 0 && Math.sign(dx) !== Math.sign(lastDx)) {
        directionChanges++
      }
      lastDx = dx
    }
  }
  const verticalSpan =
    Math.max(...points.map((p) => p.y)) - Math.min(...points.map((p) => p.y))
  return directionChanges >= 3 && verticalSpan > 60
}

function detectSpiral(points: Point[]): boolean {
  if (points.length < MIN_POINTS + 10) return false
  const c = centroid(points)
  const radii = points.map((p) => distance(p, c))
  let increasing = 0
  let decreasing = 0
  for (let i = 5; i < radii.length; i++) {
    const delta = radii[i] - radii[i - 5]
    if (delta > 3) increasing++
    if (delta < -3) decreasing++
  }
  const total = radii.length - 5
  const monoRatio = Math.max(increasing, decreasing) / total
  const avgRadius = radii.reduce((a, b) => a + b, 0) / radii.length
  return monoRatio > 0.55 && avgRadius > 25 && !isClosedLoop(points)
}

export function recognizeShape(points: Point[]): SpellShape {
  if (points.length < MIN_POINTS) return null

  if (detectCircle(points)) return 'circle'
  if (detectHeart(points)) return 'heart'
  if (detectStar(points)) return 'star'
  if (detectLightning(points)) return 'lightning'
  if (detectSpiral(points)) return 'spiral'

  return null
}

export function shouldAnalyzePath(
  lastMoveTime: number,
  now: number,
): boolean {
  return now - lastMoveTime > PAUSE_MS
}

export function simplifyPath(points: Point[], tolerance = 3): Point[] {
  if (points.length <= 2) return points
  const result: Point[] = [points[0]]
  for (let i = 1; i < points.length - 1; i++) {
    const prev = result[result.length - 1]
    if (distance(prev, points[i]) >= tolerance) {
      result.push(points[i])
    }
  }
  result.push(points[points.length - 1])
  return result
}
