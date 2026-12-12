import { useCallback, useEffect, useRef, useState } from 'react'
import {
  createHandLandmarker,
  detectHands,
  disposeHandLandmarker,
  INDEX_FINGER_TIP,
} from '../vision/handLandmarker'
import { SmoothedPoint } from '../utils/smoothing'
import {
  detectOpenPalm,
  detectPinch,
  landmarksFromNormalized,
  SwipeDetector,
  type Gesture,
  type HandLandmarks,
} from '../utils/gestures'
import type { HandLandmarker } from '@mediapipe/tasks-vision'
import type { Point } from '../utils/smoothing'

export interface HandTrackingState {
  fingertip: Point | null
  gesture: Gesture
  isPinching: boolean
  isOpenPalm: boolean
  handLandmarks: HandLandmarks | null
  isReady: boolean
  error: string | null
}

export interface HandTrackingRefs {
  fingertip: React.RefObject<Point | null>
  isPinching: React.RefObject<boolean>
  isOpenPalm: React.RefObject<boolean>
}

export function useHandTracking(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  active: boolean,
) {
  const [state, setState] = useState<HandTrackingState>({
    fingertip: null,
    gesture: 'none',
    isPinching: false,
    isOpenPalm: false,
    handLandmarks: null,
    isReady: false,
    error: null,
  })

  const fingertipRef = useRef<Point | null>(null)
  const isPinchingRef = useRef(false)
  const isOpenPalmRef = useRef(false)
  const landmarkerRef = useRef<HandLandmarker | null>(null)
  const smootherRef = useRef(new SmoothedPoint(0.4))
  const swipeDetectorRef = useRef(new SwipeDetector())
  const rafRef = useRef<number>(0)
  const lastVideoTimeRef = useRef(-1)
  const pinchHeldRef = useRef(false)
  const openPalmHeldRef = useRef(false)
  const lastGestureRef = useRef<Gesture>('none')
  const handDetectedSinceRef = useRef(0)

  const initLandmarker = useCallback(async () => {
    try {
      landmarkerRef.current = await createHandLandmarker()
      setState((s) => ({ ...s, isReady: true, error: null }))
    } catch (err) {
      setState((s) => ({
        ...s,
        error: err instanceof Error ? err.message : 'Failed to load hand tracking',
      }))
    }
  }, [])

  useEffect(() => {
    if (active) initLandmarker()
    return () => {
      cancelAnimationFrame(rafRef.current)
      disposeHandLandmarker()
      landmarkerRef.current = null
    }
  }, [active, initLandmarker])

  useEffect(() => {
    if (!active || !state.isReady) return

    const video = videoRef.current
    if (!video) return

    const detect = () => {
      const landmarker = landmarkerRef.current
      if (!landmarker || video.readyState < 2) {
        rafRef.current = requestAnimationFrame(detect)
        return
      }

      const now = performance.now()
      if (video.currentTime !== lastVideoTimeRef.current) {
        lastVideoTimeRef.current = video.currentTime

        const results = detectHands(landmarker, video, now)

        if (results.landmarks.length > 0) {
          const raw = results.landmarks[0]
          const tip = raw[INDEX_FINGER_TIP]
          const screenX = (1 - tip.x) * window.innerWidth
          const screenY = tip.y * window.innerHeight
          const smoothed = smootherRef.current.update({ x: screenX, y: screenY })

          fingertipRef.current = smoothed

          const hand = landmarksFromNormalized(raw, window.innerWidth, window.innerHeight)
          const pinching = detectPinch(raw)
          const openPalm = detectOpenPalm(hand)
          const swipe = swipeDetectorRef.current.update(tip.x, now)

          isPinchingRef.current = pinching
          isOpenPalmRef.current = openPalm

          if (handDetectedSinceRef.current === 0) {
            handDetectedSinceRef.current = now
          }

          const gestureReady = now - handDetectedSinceRef.current > 800

          let gesture: Gesture = 'none'
          if (gestureReady && pinching && !pinchHeldRef.current) gesture = 'pinch'
          if (gestureReady && openPalm && !openPalmHeldRef.current) gesture = 'open_palm'
          if (gestureReady && swipe !== 'none') gesture = swipe

          pinchHeldRef.current = pinching
          openPalmHeldRef.current = openPalm

          if (gesture !== lastGestureRef.current) {
            lastGestureRef.current = gesture
            setState({
              fingertip: smoothed,
              gesture,
              isPinching: pinching,
              isOpenPalm: openPalm,
              handLandmarks: hand,
              isReady: true,
              error: null,
            })
          }
        } else {
          smootherRef.current.reset()
          fingertipRef.current = null
          pinchHeldRef.current = false
          openPalmHeldRef.current = false
          handDetectedSinceRef.current = 0
          isPinchingRef.current = false
          isOpenPalmRef.current = false

          if (lastGestureRef.current !== 'none') {
            lastGestureRef.current = 'none'
            setState((s) => ({
              ...s,
              fingertip: null,
              gesture: 'none',
              isPinching: false,
              isOpenPalm: false,
              handLandmarks: null,
            }))
          }
        }
      }

      rafRef.current = requestAnimationFrame(detect)
    }

    rafRef.current = requestAnimationFrame(detect)
    return () => cancelAnimationFrame(rafRef.current)
  }, [active, state.isReady, videoRef])

  return {
    ...state,
    refs: {
      fingertip: fingertipRef,
      isPinching: isPinchingRef,
      isOpenPalm: isOpenPalmRef,
    },
  }
}

export async function startWebcam(video: HTMLVideoElement): Promise<void> {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: {
      facingMode: 'user',
      width: { ideal: 1280 },
      height: { ideal: 720 },
    },
    audio: false,
  })

  video.srcObject = stream
  video.playsInline = true
  await video.play()
}

export function stopWebcam(video: HTMLVideoElement | null) {
  if (!video?.srcObject) return
  const stream = video.srcObject as MediaStream
  stream.getTracks().forEach((track) => track.stop())
  video.srcObject = null
}
