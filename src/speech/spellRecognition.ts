export type VoiceSpell =
  | 'lumos'
  | 'nox'
  | 'incendio'
  | 'aguamenti'
  | 'wingardium leviosa'
  | 'expecto patronum'

const SPELL_PATTERNS: { spell: VoiceSpell; patterns: string[] }[] = [
  { spell: 'lumos', patterns: ['lumos', 'lumo', 'loom os', 'lu mos'] },
  { spell: 'nox', patterns: ['nox', 'knocks', 'no'] },
  { spell: 'incendio', patterns: ['incendio', 'in sendio', 'incendi', 'in cendio'] },
  { spell: 'aguamenti', patterns: ['aguamenti', 'aqua menti', 'agua menti', 'a gwah menti'] },
  {
    spell: 'wingardium leviosa',
    patterns: ['wingardium leviosa', 'wingardium', 'leviosa', 'when guardium leviosa'],
  },
  {
    spell: 'expecto patronum',
    patterns: ['expecto patronum', 'expecto', 'patronum', 'expecto patron'],
  },
]

function normalize(text: string): string {
  return text.toLowerCase().trim().replace(/[^\w\s]/g, '')
}

export function matchVoiceSpell(transcript: string): VoiceSpell | null {
  const normalized = normalize(transcript)

  for (const { spell, patterns } of SPELL_PATTERNS) {
    for (const pattern of patterns) {
      if (normalized.includes(pattern)) {
        return spell
      }
    }
  }

  return null
}

export interface SpeechRecognitionController {
  start: () => void
  stop: () => void
  isSupported: boolean
}

type BrowserSpeechRecognition = {
  continuous: boolean
  interimResults: boolean
  lang: string
  onresult: ((event: { results: { isFinal: boolean; [i: number]: { transcript: string } }[]; resultIndex: number }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

export function createSpeechRecognition(
  onSpell: (spell: VoiceSpell) => void,
): SpeechRecognitionController {
  const win = window as Window & {
    SpeechRecognition?: new () => BrowserSpeechRecognition
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition
  }

  const SpeechRecognitionCtor =
    win.SpeechRecognition ?? win.webkitSpeechRecognition

  if (!SpeechRecognitionCtor) {
    return { start: () => {}, stop: () => {}, isSupported: false }
  }

  const recognition = new SpeechRecognitionCtor()
  recognition.continuous = true
  recognition.interimResults = false
  recognition.lang = 'en-US'

  let running = false

  recognition.onresult = (event) => {
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i]
      if (result.isFinal) {
        const transcript = result[0].transcript
        const spell = matchVoiceSpell(transcript)
        if (spell) onSpell(spell)
      }
    }
  }

  recognition.onend = () => {
    if (running) {
      try {
        recognition.start()
      } catch {
        // Already started
      }
    }
  }

  return {
    isSupported: true,
    start: () => {
      running = true
      try {
        recognition.start()
      } catch {
        // Already started
      }
    },
    stop: () => {
      running = false
      recognition.stop()
    },
  }
}
