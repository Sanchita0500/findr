type SoundName = 'magic' | 'sparkle' | 'portal' | 'fire' | 'water' | 'light'

class SoundManager {
  private ctx: AudioContext | null = null
  private enabled = true

  private getContext(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext()
    }
    return this.ctx
  }

  async resume() {
    const ctx = this.getContext()
    if (ctx.state === 'suspended') {
      await ctx.resume()
    }
  }

  play(name: SoundName) {
    if (!this.enabled) return

    try {
      const ctx = this.getContext()
      const now = ctx.currentTime

      switch (name) {
        case 'magic':
          this.playTone(ctx, 440, 0.15, 'sine', now, 0.08)
          this.playTone(ctx, 660, 0.2, 'sine', now + 0.05, 0.06)
          break
        case 'sparkle':
          this.playTone(ctx, 880, 0.1, 'sine', now, 0.05)
          this.playTone(ctx, 1100, 0.12, 'sine', now + 0.04, 0.04)
          this.playTone(ctx, 1320, 0.08, 'sine', now + 0.08, 0.03)
          break
        case 'portal':
          this.playSweep(ctx, 200, 600, 0.5, now, 0.1)
          break
        case 'fire':
          this.playNoise(ctx, 0.3, now, 0.12)
          this.playTone(ctx, 150, 0.25, 'sawtooth', now, 0.06)
          break
        case 'water':
          this.playSweep(ctx, 800, 400, 0.4, now, 0.08)
          this.playTone(ctx, 300, 0.3, 'sine', now, 0.05)
          break
        case 'light':
          this.playTone(ctx, 523, 0.4, 'sine', now, 0.1)
          this.playTone(ctx, 784, 0.5, 'sine', now + 0.1, 0.08)
          break
      }
    } catch {
      // Audio not available
    }
  }

  private playTone(
    ctx: AudioContext,
    freq: number,
    duration: number,
    type: OscillatorType,
    start: number,
    volume: number,
  ) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()

    osc.type = type
    osc.frequency.setValueAtTime(freq, start)
    gain.gain.setValueAtTime(volume, start)
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(start)
    osc.stop(start + duration)
  }

  private playSweep(
    ctx: AudioContext,
    from: number,
    to: number,
    duration: number,
    start: number,
    volume: number,
  ) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()

    osc.type = 'sine'
    osc.frequency.setValueAtTime(from, start)
    osc.frequency.exponentialRampToValueAtTime(to, start + duration)
    gain.gain.setValueAtTime(volume, start)
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(start)
    osc.stop(start + duration)
  }

  private playNoise(
    ctx: AudioContext,
    duration: number,
    start: number,
    volume: number,
  ) {
    const bufferSize = ctx.sampleRate * duration
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate)
    const data = buffer.getChannelData(0)

    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize)
    }

    const source = ctx.createBufferSource()
    const gain = ctx.createGain()
    source.buffer = buffer
    gain.gain.setValueAtTime(volume, start)
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration)

    source.connect(gain)
    gain.connect(ctx.destination)
    source.start(start)
  }
}

export const soundManager = new SoundManager()
