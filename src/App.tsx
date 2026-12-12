import { useCallback, useEffect, useRef, useState } from 'react'
import type { Detection, ObjectDetector } from '@mediapipe/tasks-vision'

type Box = {
  id: string
  label: string
  score: number
  left: number
  top: number
  width: number
  height: number
  color: string
  isTarget?: boolean
}

const TARGET_COLOR = '#c7ff4a'
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float32/1/efficientdet_lite0.tflite'
const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.0.1/wasm'
const GEMINI_HOLD_MS = 4200
const GEMINI_JUMP_DISTANCE = 0.22
const GEMINI_CANDIDATE_DISTANCE = 0.14

const DEMO_BOXES: Box[] = [
  { id: 'demo-laptop', label: 'laptop', score: 0.98, left: 12, top: 25, width: 29, height: 25, color: '#ffb45f' },
  { id: 'demo-bottle', label: 'bottle', score: 0.94, left: 51, top: 17, width: 12, height: 32, color: '#68d8ff' },
  { id: 'demo-backpack', label: 'backpack', score: 0.91, left: 73, top: 18, width: 20, height: 39, color: '#d7a6ff' },
  { id: 'demo-glasses', label: 'glasses', score: 0.97, left: 42, top: 59, width: 19, height: 12, color: TARGET_COLOR },
]

const ALIASES: Record<string, string[]> = {
  glasses: ['glasses', 'eyeglasses', 'sunglasses', 'spectacles', 'specs'],
  bottle: ['bottle', 'flask', 'thermos'],
  laptop: ['laptop', 'computer'],
  backpack: ['backpack', 'rucksack', 'handbag', 'bag'],
  racket: ['racket', 'racquet'],
  mug: ['mug', 'cup'],
  phone: ['phone', 'cell phone', 'mobile'],
  book: ['book', 'notebook'],
}

function matchesTarget(label: string, targetText: string) {
  const normalizedLabel = label.toLowerCase()
  const normalizedTarget = targetText.trim().toLowerCase()
  if (!normalizedTarget) return false
  const words = normalizedTarget.split(/\s+/).filter((word) => word.length > 2)
  const synonyms = Object.entries(ALIASES).find(([key]) => normalizedTarget.includes(key))?.[1] ?? []
  return [normalizedTarget, ...words, ...synonyms].some((term) => normalizedLabel.includes(term))
}

function detectionToBox(detection: Detection, index: number, targetText: string): Box | null {
  const bounds = detection.boundingBox
  const category = detection.categories[0]
  if (!bounds || !category) return null
  const isTarget = matchesTarget(category.categoryName, targetText)
  return {
    id: `${category.categoryName}-${index}`,
    label: category.categoryName || 'object',
    score: category.score,
    left: bounds.originX,
    top: bounds.originY,
    width: bounds.width,
    height: bounds.height,
    color: isTarget ? TARGET_COLOR : '#ffffff',
    isTarget,
  }
}

function boxCenterDistance(first: Box, second: Box, videoWidth: number, videoHeight: number) {
  const firstCenterX = first.left + first.width / 2
  const firstCenterY = first.top + first.height / 2
  const secondCenterX = second.left + second.width / 2
  const secondCenterY = second.top + second.height / 2
  const dx = (firstCenterX - secondCenterX) / videoWidth
  const dy = (firstCenterY - secondCenterY) / videoHeight
  return Math.hypot(dx, dy)
}

export default function App() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const viewfinderRef = useRef<HTMLDivElement>(null)
  const detectorRef = useRef<ObjectDetector | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const frameRef = useRef<number | null>(null)
  const cancelledRef = useRef(false)
  const lastDetectionRef = useRef(0)
  const geminiBusyRef = useRef(false)
  const geminiMatchRef = useRef<Box | null>(null)
  const geminiLastSeenRef = useRef(0)
  const geminiCandidateRef = useRef<Box | null>(null)
  const geminiCandidateCountRef = useRef(0)
  const [query, setQuery] = useState('')
  const [boxes, setBoxes] = useState<Box[]>([])
  const [loading, setLoading] = useState(false)
  const [demoMode, setDemoMode] = useState(false)
  const [cameraReady, setCameraReady] = useState(false)
  const [modelReady, setModelReady] = useState(false)
  const [geminiReady, setGeminiReady] = useState(false)
  const [error, setError] = useState('')
  const [elapsed, setElapsed] = useState(0)
  const [lastSeen, setLastSeen] = useState('Type an object to begin')

  const stopScan = useCallback(() => {
    cancelledRef.current = true
    if (frameRef.current) cancelAnimationFrame(frameRef.current)
    frameRef.current = null
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    setCameraReady(false)
    setLoading(false)
    geminiMatchRef.current = null
    geminiLastSeenRef.current = 0
    geminiCandidateRef.current = null
    geminiCandidateCountRef.current = 0
    setBoxes([])
    setLastSeen(query.trim() ? `Scan paused for “${query.trim()}”` : 'Scan paused')
  }, [query])

  const detect = useCallback((now: number) => {
    const video = videoRef.current
    const detector = detectorRef.current
    if (cancelledRef.current || !video || !detector || video.readyState < 2 || demoMode) return
    if (now - lastDetectionRef.current < 220) {
      frameRef.current = requestAnimationFrame(detect)
      return
    }
    lastDetectionRef.current = now
    try {
      const result = detector.detectForVideo(video, now)
      const next = result.detections
        .map((item, index) => detectionToBox(item, index, query))
        .filter((item): item is Box => item !== null && item.score > 0.35)
      const heldGemini = geminiMatchRef.current && Date.now() - geminiLastSeenRef.current < GEMINI_HOLD_MS
        ? [geminiMatchRef.current]
        : []
      if (!heldGemini.length) geminiMatchRef.current = null
      setBoxes([...next, ...heldGemini])
      const found = next.find((box) => box.isTarget) ?? heldGemini[0]
      setLastSeen(found ? `Yes — ${found.label} is here` : `Looking for “${query.trim()}”…`)
    } catch {
      setError('The local vision model paused. Stop and restart the scan.')
    }
    frameRef.current = requestAnimationFrame(detect)
  }, [demoMode, query])

  const loadModel = useCallback(async () => {
    if (detectorRef.current) return true
    try {
      const { FilesetResolver, ObjectDetector } = await import('@mediapipe/tasks-vision')
      const vision = await FilesetResolver.forVisionTasks(WASM_URL)
      detectorRef.current = await ObjectDetector.createFromOptions(vision, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
        runningMode: 'VIDEO',
        maxResults: 12,
        scoreThreshold: 0.32,
      })
      setModelReady(true)
      return true
    } catch {
      setError('The on-device model could not load. Try the demo or retry the scan.')
      return false
    }
  }, [])

  const startScan = useCallback(async () => {
    if (!query.trim()) {
      setError('Type what you are looking for first.')
      return
    }
    cancelledRef.current = false
    setError('')
    setDemoMode(false)
    setLoading(true)
    const modelLoaded = await loadModel()
    if (cancelledRef.current) return
    if (!modelLoaded) {
      setLoading(false)
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      if (cancelledRef.current) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      streamRef.current = stream
      if (!videoRef.current) return
      videoRef.current.srcObject = stream
      await videoRef.current.play()
      setCameraReady(true)
      setLoading(false)
      frameRef.current = requestAnimationFrame(detect)
    } catch {
      setLoading(false)
      setError('Camera access is unavailable here. Check browser permissions and retry.')
    }
  }, [detect, loadModel, query])

  const enterDemo = useCallback(() => {
    stopScan()
    cancelledRef.current = false
    setDemoMode(true)
    setBoxes(DEMO_BOXES.map((box) => ({ ...box, isTarget: matchesTarget(box.label, query), color: matchesTarget(box.label, query) ? TARGET_COLOR : '#ffffff' })))
    setLastSeen(query.trim() ? (matchesTarget('glasses', query) ? 'Yes — glasses is here' : `Demo search for “${query.trim()}”`) : 'Type an object to highlight it')
  }, [query, stopScan])

  const askGemini = useCallback(async () => {
    const video = videoRef.current
    if (!video || !cameraReady || !query.trim() || geminiBusyRef.current || video.readyState < 2) return
    geminiBusyRef.current = true
    try {
      const canvas = document.createElement('canvas')
      const maxWidth = 640
      const scale = Math.min(1, maxWidth / video.videoWidth)
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale))
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale))
      const context = canvas.getContext('2d')
      if (!context) return
      context.drawImage(video, 0, 0, canvas.width, canvas.height)
      const image = canvas.toDataURL('image/jpeg', 0.62)
      const response = await fetch('/api/locate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image, target: query.trim() }),
      })
      if (!response.ok) throw new Error('Gemini vision is not configured')
      const result = await response.json() as { matches?: Box[] }
      setGeminiReady(true)
      const matches = (result.matches ?? []).map((box) => ({
        ...box,
        left: box.left * video.videoWidth,
        top: box.top * video.videoHeight,
        width: box.width * video.videoWidth,
        height: box.height * video.videoHeight,
      }))
      const found = matches[0]
      if (found) {
        const now = Date.now()
        const current = geminiMatchRef.current && now - geminiLastSeenRef.current < GEMINI_HOLD_MS
          ? geminiMatchRef.current
          : null

        if (!current || boxCenterDistance(current, found, video.videoWidth, video.videoHeight) < GEMINI_JUMP_DISTANCE) {
          geminiMatchRef.current = found
          geminiLastSeenRef.current = now
          geminiCandidateRef.current = null
          geminiCandidateCountRef.current = 0
        } else {
          const candidate = geminiCandidateRef.current
          if (candidate && boxCenterDistance(candidate, found, video.videoWidth, video.videoHeight) < GEMINI_CANDIDATE_DISTANCE) {
            geminiCandidateCountRef.current += 1
          } else {
            geminiCandidateRef.current = found
            geminiCandidateCountRef.current = 1
          }
          if (geminiCandidateCountRef.current >= 2) {
            geminiMatchRef.current = found
            geminiLastSeenRef.current = now
            geminiCandidateRef.current = null
            geminiCandidateCountRef.current = 0
          }
        }
      }
      const heldGemini = geminiMatchRef.current && Date.now() - geminiLastSeenRef.current < GEMINI_HOLD_MS
        ? geminiMatchRef.current
        : null
      if (!heldGemini) geminiMatchRef.current = null
      setBoxes((current) => [heldGemini, ...current.filter((box) => !box.id.startsWith('gemini-'))].filter((box): box is Box => Boolean(box)))
      setLastSeen(heldGemini ? `Yes — ${heldGemini.label} is here` : `Looking for “${query.trim()}”…`)
    } catch {
      setGeminiReady(false)
    } finally {
      geminiBusyRef.current = false
    }
  }, [cameraReady, query])

  useEffect(() => {
    geminiMatchRef.current = null
    geminiLastSeenRef.current = 0
    geminiCandidateRef.current = null
    geminiCandidateCountRef.current = 0
  }, [query])

  useEffect(() => {
    if (!cameraReady || !query.trim()) return
    void askGemini()
    const timer = window.setInterval(() => void askGemini(), 1100)
    return () => window.clearInterval(timer)
  }, [askGemini, cameraReady, query])

  useEffect(() => {
    if (!demoMode) return
    setBoxes(DEMO_BOXES.map((box) => ({ ...box, isTarget: matchesTarget(box.label, query), color: matchesTarget(box.label, query) ? TARGET_COLOR : '#ffffff' })))
    setLastSeen(query.trim() ? (matchesTarget('glasses', query) ? 'Yes — glasses is here' : `Demo search for “${query.trim()}”`) : 'Type an object to highlight it')
  }, [demoMode, query])

  useEffect(() => () => {
    cancelledRef.current = true
    if (frameRef.current) cancelAnimationFrame(frameRef.current)
    streamRef.current?.getTracks().forEach((track) => track.stop())
    detectorRef.current?.close()
  }, [])

  useEffect(() => {
    if (!loading && !cameraReady) return
    const started = Date.now()
    const timer = window.setInterval(() => setElapsed((Date.now() - started) / 1000), 100)
    return () => window.clearInterval(timer)
  }, [loading, cameraReady])

  const displayBoxes = (demoMode ? boxes : boxes.filter((box) => box.isTarget)).map((box) => {
    if (demoMode) return box
    const video = videoRef.current
    const viewfinder = viewfinderRef.current
    if (!video?.videoWidth || !video.videoHeight || !viewfinder?.clientWidth || !viewfinder.clientHeight) {
      return { ...box, left: 0, top: 0, width: 0, height: 0 }
    }

    // The phone viewfinder is portrait, while the camera stream is usually
    // landscape. CSS object-fit: cover crops the stream, so raw video
    // percentages cannot be placed directly on the visible preview.
    const scale = Math.max(viewfinder.clientWidth / video.videoWidth, viewfinder.clientHeight / video.videoHeight)
    const renderedWidth = video.videoWidth * scale
    const renderedHeight = video.videoHeight * scale
    const cropX = (renderedWidth - viewfinder.clientWidth) / 2
    const cropY = (renderedHeight - viewfinder.clientHeight) / 2
    const left = (box.left * scale - cropX) / viewfinder.clientWidth * 100
    const top = (box.top * scale - cropY) / viewfinder.clientHeight * 100
    const width = box.width * scale / viewfinder.clientWidth * 100
    const height = box.height * scale / viewfinder.clientHeight * 100
    return { ...box, left, top, width, height }
  })
  const highlightedBox = displayBoxes.find((box) => box.isTarget)

  const hasTarget = Boolean(query.trim())

  return (
    <main className="app-shell">
      <header className="topbar"><div className="brand"><span className="brand-mark" aria-hidden="true" /><span>findr</span><span className="beta">BETA</span></div><div className="privacy-pill"><span className="status-dot" /> On-device vision <span className="lock">⌑</span></div></header>
      <section className="hero-copy"><div className="eyebrow">LIVE OBJECT SEARCH</div><h1>Search the room.<br /><em>Find what matters.</em></h1><p>Describe anything you are looking for, then point your camera around. Findr highlights matching objects as you move.</p></section>
      <section className="workspace">
        <div className="scanner-card">
          <div className="scanner-header"><div className="live-label"><span className="live-pulse" /> {demoMode ? 'DEMO SCENE' : cameraReady ? 'LIVE CAMERA' : loading ? 'LOADING VISION' : 'READY TO SCAN'}</div><div className="scan-meta"><span>{geminiReady ? 'GEMINI VISION ON' : modelReady ? 'LOCAL MODEL ON' : 'VISION STANDBY'}</span><span className="battery">◒ 86%</span></div></div>
          <div className="scan-search"><span aria-hidden="true">⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="What do you want to find?" aria-label="What do you want to find" /><span className="search-hint">name, colour, or description</span></div>
          <div ref={viewfinderRef} className={`viewfinder ${demoMode ? 'is-demo' : ''} ${cameraReady ? 'is-live' : ''}`}>
            <video ref={videoRef} className="camera-feed" muted playsInline />
            {demoMode && <div className="demo-room" aria-label="Demo room with laptop, bottle, backpack and glasses"><div className="demo-window" /><div className="demo-table" /><div className="demo-laptop-shape" /><div className="demo-bottle-shape" /><div className="demo-backpack-shape" /><div className="demo-glasses-shape"><i /><i /></div><span className="demo-caption">A sample desk — type a target to highlight it</span></div>}
            <div className="corner corner-tl" /><div className="corner corner-tr" /><div className="corner corner-bl" /><div className="corner corner-br" />
            {displayBoxes.map((box) => box.width > 0 && <div key={box.id} className={`object-box ${box.isTarget ? 'target-box' : ''}`} style={{ left: `${box.left}%`, top: `${box.top}%`, width: `${box.width}%`, height: `${box.height}%`, '--box-color': box.color } as React.CSSProperties}>{box.isTarget && <><span className="box-tag">Found {box.label} <b>{Math.round(box.score * 100)}%</b></span><span className="target-crosshair">+</span><span className="target-arrow" aria-hidden="true">↗</span></>}</div>)}
            {highlightedBox && <div className="target-callout" style={{ left: `${Math.min(78, Math.max(22, highlightedBox.left + highlightedBox.width / 2))}%`, top: `${Math.max(8, highlightedBox.top - 2)}%` }}><span className="callout-arrow" aria-hidden="true">↘</span><div><strong>Yes — {highlightedBox.label} is here</strong><small>Keep moving the camera slowly</small></div></div>}
            {(loading || cameraReady) && <div className="scan-line" />}<div className="scan-status"><span className="scan-icon">⌕</span><span>{lastSeen}</span></div><div className="frame-counter">FRAME {String(Math.floor(elapsed * 12)).padStart(4, '0')} <span>•</span> 30 FPS</div>
          </div>
          <div className="scanner-footer"><p className="scan-help">{cameraReady ? 'Move the camera slowly until Findr points to your object.' : hasTarget ? 'Ready when you are.' : 'Enter something above, then start the camera.'}</p><div className="footer-actions"><button className="secondary-btn" onClick={enterDemo}>Try sample</button><button className={`scan-btn ${cameraReady || loading ? 'stop-btn' : ''}`} onClick={cameraReady || loading ? stopScan : startScan}>{loading ? 'Stop loading' : cameraReady ? 'Stop scan' : 'Start scanning'} <span>{cameraReady || loading ? '■' : '↗'}</span></button></div></div>
          {error && <div className="notice">{error}</div>}
        </div>
      </section>
      <footer className="bottom-note"><span>FINDR / 2026</span><span>Make the physical world searchable</span><span>Built for humans who misplace things <span className="heart">♥</span></span></footer>
    </main>
  )
}
