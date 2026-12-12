import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FilesetResolver, ObjectDetector, type Detection } from '@mediapipe/tasks-vision'

type TargetKey = 'glasses' | 'bottle' | 'laptop' | 'backpack' | 'racket'

type Target = {
  key: TargetKey
  label: string
  icon: string
  aliases: string[]
  color: string
}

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

const TARGETS: Target[] = [
  { key: 'glasses', label: 'Glasses', icon: '◌', aliases: ['glasses', 'eyeglasses', 'sunglasses'], color: '#c7ff4a' },
  { key: 'bottle', label: 'Water bottle', icon: '♧', aliases: ['bottle'], color: '#68d8ff' },
  { key: 'laptop', label: 'Laptop', icon: '▣', aliases: ['laptop'], color: '#ffb45f' },
  { key: 'backpack', label: 'Backpack', icon: '▱', aliases: ['backpack', 'handbag'], color: '#d7a6ff' },
  { key: 'racket', label: 'Badminton racket', icon: '◎', aliases: ['tennis racket', 'racket'], color: '#ff8fa3' },
]

const DEMO_BOXES: Box[] = [
  { id: 'demo-laptop', label: 'laptop', score: 0.98, left: 12, top: 25, width: 29, height: 25, color: '#ffb45f' },
  { id: 'demo-bottle', label: 'bottle', score: 0.94, left: 51, top: 17, width: 12, height: 32, color: '#68d8ff' },
  { id: 'demo-backpack', label: 'backpack', score: 0.91, left: 73, top: 18, width: 20, height: 39, color: '#d7a6ff' },
  { id: 'demo-glasses', label: 'glasses', score: 0.97, left: 42, top: 59, width: 19, height: 12, color: '#c7ff4a', isTarget: true },
]

const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float32/1/efficientdet_lite0.tflite'
const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.0.1/wasm'

function findTarget(label: string, target: Target) {
  const normalized = label.toLowerCase()
  return target.aliases.some((alias) => normalized.includes(alias))
}

function detectionToBox(detection: Detection, index: number, target: Target): Box | null {
  const bounds = detection.boundingBox
  const category = detection.categories[0]
  if (!bounds || !category) return null
  const isTarget = findTarget(category.categoryName, target)
  return {
    id: `${category.categoryName}-${index}`,
    label: category.categoryName || 'object',
    score: category.score,
    left: bounds.originX,
    top: bounds.originY,
    width: bounds.width,
    height: bounds.height,
    color: isTarget ? target.color : '#ffffff',
    isTarget,
  }
}

export default function App() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const detectorRef = useRef<ObjectDetector | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const frameRef = useRef<number | null>(null)
  const lastDetectionRef = useRef(0)
  const [targetKey, setTargetKey] = useState<TargetKey>('glasses')
  const [query, setQuery] = useState('')
  const [boxes, setBoxes] = useState<Box[]>([])
  const [scanning, setScanning] = useState(false)
  const [demoMode, setDemoMode] = useState(false)
  const [cameraReady, setCameraReady] = useState(false)
  const [modelReady, setModelReady] = useState(false)
  const [error, setError] = useState('')
  const [elapsed, setElapsed] = useState(0)
  const [lastSeen, setLastSeen] = useState('Waiting for a match')

  const target = useMemo(() => TARGETS.find((item) => item.key === targetKey) ?? TARGETS[0], [targetKey])

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    setCameraReady(false)
  }, [])

  const detect = useCallback((now: number) => {
    const video = videoRef.current
    const detector = detectorRef.current
    if (!video || !detector || video.readyState < 2 || demoMode) return
    if (now - lastDetectionRef.current < 220) {
      frameRef.current = requestAnimationFrame(detect)
      return
    }
    lastDetectionRef.current = now
    try {
      const result = detector.detectForVideo(video, now)
      const next = result.detections
        .map((item, index) => detectionToBox(item, index, target))
        .filter((item): item is Box => item !== null && item.score > 0.35)
      setBoxes(next)
      const found = next.find((box) => box.isTarget)
      setLastSeen(found ? `${found.label} found nearby` : 'Scanning the room…')
    } catch {
      setError('The vision model paused. Tap scan to retry.')
    }
    frameRef.current = requestAnimationFrame(detect)
  }, [demoMode, target])

  const loadModel = useCallback(async () => {
    if (detectorRef.current) return true
    try {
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
      setError('Model could not load. Demo mode is ready to use.')
      return false
    }
  }, [])

  const startScan = useCallback(async () => {
    setError('')
    setDemoMode(false)
    setScanning(true)
    const modelLoaded = await loadModel()
    if (!modelLoaded) {
      setDemoMode(true)
      setBoxes(DEMO_BOXES)
      setLastSeen('Glasses found nearby')
      setScanning(false)
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      streamRef.current = stream
      if (!videoRef.current) return
      videoRef.current.srcObject = stream
      await videoRef.current.play()
      setCameraReady(true)
      setScanning(false)
      frameRef.current = requestAnimationFrame(detect)
    } catch {
      setError('Camera access is unavailable here. Use the demo scene to try the experience.')
      setDemoMode(true)
      setBoxes(DEMO_BOXES)
      setLastSeen('Glasses found nearby')
      setScanning(false)
    }
  }, [detect, loadModel])

  const enterDemo = useCallback(() => {
    stopCamera()
    setDemoMode(true)
    setScanning(false)
    setBoxes(DEMO_BOXES.map((box) => ({ ...box, isTarget: findTarget(box.label, target) })))
    setLastSeen(`${target.label} found nearby`)
  }, [stopCamera, target])

  useEffect(() => {
    setBoxes((current) => demoMode
      ? DEMO_BOXES.map((box) => ({ ...box, isTarget: findTarget(box.label, target) }))
      : current.map((box) => ({ ...box, isTarget: findTarget(box.label, target), color: findTarget(box.label, target) ? target.color : '#ffffff' })))
    if (demoMode) setLastSeen(`${target.label} found nearby`)
  }, [target, demoMode])

  useEffect(() => () => {
    if (frameRef.current) cancelAnimationFrame(frameRef.current)
    stopCamera()
    detectorRef.current?.close()
  }, [stopCamera])

  useEffect(() => {
    if (!scanning && !cameraReady) return
    const started = Date.now()
    const timer = window.setInterval(() => setElapsed((Date.now() - started) / 1000), 100)
    return () => window.clearInterval(timer)
  }, [scanning, cameraReady])

  const displayBoxes = demoMode ? boxes : boxes.map((box) => {
    const video = videoRef.current
    if (!video?.videoWidth) return { ...box, left: 0, top: 0, width: 0, height: 0 }
    return { ...box, left: (box.left / video.videoWidth) * 100, top: (box.top / video.videoHeight) * 100, width: (box.width / video.videoWidth) * 100, height: (box.height / video.videoHeight) * 100 }
  })

  const chooseTarget = (key: TargetKey) => { setTargetKey(key); setQuery('') }
  const visibleTarget = query.trim() ? TARGETS.find((item) => item.label.toLowerCase().includes(query.toLowerCase())) ?? target : target

  return (
    <main className="app-shell">
      <header className="topbar"><div className="brand"><span className="brand-mark">⌁</span><span>findr</span><span className="beta">BETA</span></div><div className="privacy-pill"><span className="status-dot" /> On-device vision <span className="lock">⌑</span></div></header>
      <section className="hero-copy"><div className="eyebrow">PHYSICAL SEARCH ENGINE <span>01 / 03</span></div><h1>Search the room.<br /><em>Find what matters.</em></h1><p>Point your camera anywhere. Findr turns your surroundings into a searchable interface — in real time.</p></section>
      <section className="workspace">
        <div className="scanner-card">
          <div className="scanner-header"><div className="live-label"><span className="live-pulse" /> {demoMode ? 'DEMO SCENE' : cameraReady ? 'LIVE CAMERA' : 'READY TO SCAN'}</div><div className="scan-meta"><span>{modelReady ? 'AI MODEL ONLINE' : 'AI MODEL STANDBY'}</span><span className="battery">◒ 86%</span></div></div>
          <div className={`viewfinder ${demoMode ? 'is-demo' : ''}`}>
            <video ref={videoRef} className="camera-feed" muted playsInline />
            {demoMode && <div className="demo-room" aria-label="Demo room with laptop, bottle, backpack and glasses"><div className="demo-window" /><div className="demo-table" /><div className="demo-laptop-shape" /><div className="demo-bottle-shape" /><div className="demo-backpack-shape" /><div className="demo-glasses-shape"><i /><i /></div><span className="demo-caption">A sample desk, ready to search</span></div>}
            <div className="corner corner-tl" /><div className="corner corner-tr" /><div className="corner corner-bl" /><div className="corner corner-br" />
            {displayBoxes.map((box) => box.width > 0 && <div key={box.id} className={`object-box ${box.isTarget ? 'target-box' : ''}`} style={{ left: `${box.left}%`, top: `${box.top}%`, width: `${box.width}%`, height: `${box.height}%`, '--box-color': box.color } as React.CSSProperties}>{box.isTarget && <><span className="box-tag">{box.label} <b>{Math.round(box.score * 100)}%</b></span><span className="target-crosshair">+</span></>}</div>)}
            {(scanning || cameraReady) && <div className="scan-line" />}<div className="scan-status"><span className="scan-icon">⌕</span><span>{lastSeen}</span></div><div className="frame-counter">FRAME {String(Math.floor(elapsed * 12)).padStart(4, '0')} <span>•</span> 30 FPS</div>
          </div>
          <div className="scanner-footer"><div className="target-readout"><span className="target-icon" style={{ color: visibleTarget.color }}>{visibleTarget.icon}</span><div><small>LOOKING FOR</small><strong>{visibleTarget.label}</strong></div></div><div className="footer-actions"><button className="secondary-btn" onClick={enterDemo}>Try demo</button><button className="scan-btn" onClick={startScan} disabled={scanning}>{scanning ? 'Loading vision…' : cameraReady ? 'Scanning' : 'Start scanning'} <span>↗</span></button></div></div>
          {error && <div className="notice">{error}</div>}
        </div>
        <aside className="search-panel"><div className="panel-label">WHAT ARE YOU LOOKING FOR?</div><div className="search-input-wrap"><span>⌕</span><input value={query} onChange={(event) => { const value = event.target.value; setQuery(value); const match = TARGETS.find((item) => item.label.toLowerCase().includes(value.toLowerCase())); if (match) setTargetKey(match.key) }} placeholder="Type an object…" /><kbd>⌘ K</kbd></div><div className="suggestion-label">SUGGESTED SEARCHES</div><div className="target-list">{TARGETS.map((item) => <button key={item.key} className={`target-choice ${targetKey === item.key ? 'selected' : ''}`} onClick={() => chooseTarget(item.key)}><span className="choice-icon" style={{ color: item.color }}>{item.icon}</span><span>{item.label}</span>{targetKey === item.key && <span className="choice-check">✓</span>}</button>)}</div><div className="how-it-works"><div className="panel-label">HOW FINDR WORKS</div><div className="steps"><div><span>01</span><p>Choose what you lost</p></div><div><span>02</span><p>Point your camera around</p></div><div><span>03</span><p>Follow the highlight</p></div></div></div><div className="privacy-note"><span>◉</span><p><strong>Your space stays yours.</strong><br />Video is processed locally and never uploaded.</p></div></aside>
      </section>
      <footer className="bottom-note"><span>FINDR / 2026</span><span>Make the physical world searchable</span><span>Built for humans who misplace things <span className="heart">♥</span></span></footer>
    </main>
  )
}
