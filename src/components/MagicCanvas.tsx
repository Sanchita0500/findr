import { useCallback, useEffect, useRef, useState } from 'react'
import { Starfield } from './Starfield'
import { SpellNotification } from './SpellNotification'
import {
  startWebcam,
  stopWebcam,
  useHandTracking,
} from '../hooks/useHandTracking'
import { useMagicEngine } from '../hooks/useMagicEngine'
import {
  createSpeechRecognition,
  type VoiceSpell,
} from '../speech/spellRecognition'
import { soundManager } from '../audio/soundManager'

interface MagicCanvasProps {
  onError: (message: string) => void
}

export function MagicCanvas({ onError }: MagicCanvasProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [activeSpell, setActiveSpell] = useState<string | null>(null)
  const spellTimeoutRef = useRef<ReturnType<typeof setTimeout>>(null)

  const handTracking = useHandTracking(videoRef, true)

  const showSpell = useCallback((name: string) => {
    setActiveSpell(name)
    if (spellTimeoutRef.current) clearTimeout(spellTimeoutRef.current)
    spellTimeoutRef.current = setTimeout(() => setActiveSpell(null), 2500)
  }, [])

  const { triggerVoiceSpell } = useMagicEngine(canvasRef, handTracking, true, {
    onSpellActivated: showSpell,
  })

  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    startWebcam(video).catch((err) => {
      onError(err instanceof Error ? err.message : 'Camera access denied')
    })

    return () => stopWebcam(video)
  }, [onError])

  useEffect(() => {
    if (handTracking.error) onError(handTracking.error)
  }, [handTracking.error, onError])

  useEffect(() => {
    soundManager.resume()

    const speech = createSpeechRecognition((spell: VoiceSpell) => {
      triggerVoiceSpell(spell)
    })

    if (speech.isSupported) {
      speech.start()
    }

    return () => speech.stop()
  }, [triggerVoiceSpell])

  return (
    <div className="relative h-full w-full overflow-hidden">
      <Starfield />

      <video
        ref={videoRef}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-0"
        muted
        playsInline
      />

      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full"
      />

      <SpellNotification spellName={activeSpell} />

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-black/10" />
    </div>
  )
}
