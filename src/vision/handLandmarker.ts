import {
  HandLandmarker,
  FilesetResolver,
  type HandLandmarkerResult,
} from '@mediapipe/tasks-vision'

const WASM_CDN =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'

let landmarkerInstance: HandLandmarker | null = null

export async function createHandLandmarker(): Promise<HandLandmarker> {
  if (landmarkerInstance) return landmarkerInstance

  const vision = await FilesetResolver.forVisionTasks(WASM_CDN)
  landmarkerInstance = await HandLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: MODEL_URL,
      delegate: 'GPU',
    },
    runningMode: 'VIDEO',
    numHands: 1,
  })

  return landmarkerInstance
}

export function detectHands(
  landmarker: HandLandmarker,
  video: HTMLVideoElement,
  timestamp: number,
): HandLandmarkerResult {
  return landmarker.detectForVideo(video, timestamp)
}

export function disposeHandLandmarker() {
  landmarkerInstance?.close()
  landmarkerInstance = null
}

export const INDEX_FINGER_TIP = 8
