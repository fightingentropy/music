import { pianoSlot, startPianoSample } from './pianoSamples.ts'

const tuning = [40, 45, 50, 55, 59, 64]
const positions = [0, 2, 5, 8, 11]
const slotSeconds = 6 // Each MP3 holds one note per string, low E first.
const recordings = new Map<number, AudioBuffer>()
const pianoRelease = 0.48
const pianoBanks = new Map<string, AudioBuffer>()

// Prepare the instrument without opening an output device before a user gesture.
if (typeof OfflineAudioContext !== 'undefined') {
  const decoder = new OfflineAudioContext(1, 1, 44100)
  for (const fret of positions) {
    fetch(`${import.meta.env.BASE_URL}guitar/position-${fret}.mp3`)
      .then(response => response.arrayBuffer())
      .then(bytes => decoder.decodeAudioData(bytes))
      .then(buffer => recordings.set(fret, buffer))
      .catch(() => { /* Missing recordings use the plucked-string model. */ })
  }
}

// Fractional-delay Karplus–Strong loop for instant playback during loading.
function synthesize(context: AudioContext, midi: number) {
  const rate = 22050
  const frequency = 440 * 2 ** ((midi - 69) / 12)
  const buffer = context.createBuffer(1, rate * 3, rate)
  const data = buffer.getChannelData(0)
  const delay = rate / frequency - 0.5
  const lag = Math.floor(delay)
  const fraction = delay - lag
  const damping = Math.exp(-1.9 / frequency)

  for (let i = 0; i <= lag; i++) {
    const phase = 2 * Math.PI * i * frequency / rate
    data[i] = 0.2 * Math.sin(phase) + 0.12 * Math.sin(2 * phase) + (Math.random() - 0.5) * 0.27
  }
  for (let i = lag + 1; i < data.length; i++) {
    const j = i - lag
    const a = data[j]
    const b = data[j - 1]
    const c = data[j - 2] ?? 0
    data[i] = damping * 0.5 * (a + b + fraction * (c - a))
  }
  return buffer
}

// Fallback piano. The paired fundamental beats gently as the brighter partials decay.
function struckString(context: AudioContext, midi: number, seconds: number) {
  const rate = 22050
  const buffer = context.createBuffer(1, Math.ceil(rate * seconds), rate)
  const data = buffer.getChannelData(0)
  const frequency = 440 * 2 ** ((midi - 69) / 12)
  for (const [ratio, level] of [[1, 0.14], [1.0019, 0.064], [2.001, 0.092], [3.004, 0.06], [4.011, 0.03], [6.033, 0.014]]) {
    const phase = 2 * Math.PI * frequency * ratio / rate
    // A two-sample resonator avoids evaluating a sine for every sample of a chord.
    const damping = (1.1 + ratio ** 2 * 0.23) * Math.min(1, 4 / seconds)
    const decay = Math.exp(-damping / rate)
    const coefficient = 2 * Math.cos(phase) * decay
    const length = Math.min(data.length, rate * Math.log(level / 0.0001) / damping)
    let previous = 0
    let current = level * Math.sin(phase)
    for (let i = 0; i < length; i++) {
      data[i] += current
      const next = coefficient * current - decay * decay * previous
      previous = current
      current = next
    }
  }
  for (let i = 0; i < 64; i++) data[i] *= i / 64
  return buffer
}

type Voice = {
  source: AudioBufferSourceNode
  gain: GainNode
  key?: string
  start: number
  sequenced: boolean
  release: number
  pedal?: { up: number; down: number }
  cut?: number
}

// A piano key has a natural release. A later attack on the same key or
// string can cut it short, but that attack may still be cancelled by Loop.
function scheduleEnd(voice: Voice, now = voice.source.context.currentTime) {
  const { source, gain, start, release, cut = Infinity } = voice
  if (cut <= start) {
    source.stop(cut)
    return
  }
  gain.gain.cancelScheduledValues(now)
  if (release >= now && release < cut) gain.gain.setTargetAtTime(0, release, pianoRelease / 6)
  if (cut < release + pianoRelease) gain.gain.setTargetAtTime(0, cut, 0.045 / 6)
  const end = Math.min(release + pianoRelease, cut + 0.045)
  // Replacing a queued stop on a guitar string restores its full sample.
  source.stop(Number.isFinite(end) ? end : start + slotSeconds / source.playbackRate.value)
}

function cutAt(voice: Voice, when: number) {
  if (when >= (voice.cut ?? Infinity) || when >= voice.release + pianoRelease) return
  voice.cut = when
  scheduleEnd(voice)
}

class InstrumentAudio {
  private context?: AudioContext
  private master?: GainNode
  private volume = 0.85
  private strings: StereoPannerNode[] = []
  private voices = new Set<Voice>()
  private pianoRequested = false
  private pedalDown = false

  preparePiano() {
    if (this.pianoRequested || typeof OfflineAudioContext === 'undefined') return
    this.pianoRequested = true
    const decoder = new OfflineAudioContext(2, 1, 32000)
    for (const name of ['medium-36', 'medium-64', 'soft-36', 'soft-64']) {
      fetch(`${import.meta.env.BASE_URL}piano/${name}.mp3`)
        .then(response => response.arrayBuffer())
        .then(bytes => decoder.decodeAudioData(bytes))
        .then(buffer => pianoBanks.set(name, buffer))
        .catch(() => { /* Another dynamic layer or the fallback can still play. */ })
    }
  }

  private getContext() {
    if (this.context) return this.context
    const context = new AudioContext({ latencyHint: 'interactive' })
    this.context = context
    const master = context.createGain()
    this.master = master
    master.gain.value = this.volume
    // Give hard chord attacks a soft ceiling without affecting quiet notes.
    const limiter = context.createWaveShaper()
    limiter.curve = Float32Array.from({ length: 2049 }, (_, i) => {
      const x = i / 1024 - 1
      const excess = Math.abs(x) - 0.7
      return excess <= 0 ? x : Math.sign(x) * (0.7 + 0.3 * Math.tanh(excess / 0.3))
    })
    master.connect(limiter).connect(context.destination)
    this.strings = tuning.map((_, index) => {
      const panner = context.createStereoPanner()
      panner.pan.value = (index - 2.5) * 0.065
      panner.connect(master)
      return panner
    })
    return context
  }

  async unlock() {
    const context = this.getContext()
    if (context.state !== 'running') await context.resume()
  }

  now() {
    return this.context?.currentTime ?? 0
  }

  setVolume(value: number) {
    this.volume = Math.min(1, Math.max(0, value))
    this.master?.gain.setTargetAtTime(this.volume, this.now(), 0.012)
  }

  private track(voice: Voice) {
    // A live note can land between two scheduled notes on the same string or key.
    if (voice.key) {
      for (const other of this.voices) {
        if (other.key !== voice.key) continue
        if (other.start <= voice.start) cutAt(other, voice.start)
        else cutAt(voice, other.start)
      }
    }
    voice.source.onended = () => this.voices.delete(voice)
    this.voices.add(voice)
  }

  // Adjust a scheduled damper without attacking the key again. Never revive
  // a released key or change a manually played note.
  setPedal(down: boolean) {
    if (down === this.pedalDown) return
    this.pedalDown = down
    const now = this.now()
    for (const voice of this.voices) {
      const pedal = voice.pedal
      if (!pedal || voice.release <= now || (voice.cut ?? Infinity) <= now) continue
      voice.release = Math.max(now, down ? pedal.down : pedal.up)
      scheduleEnd(voice, now)
    }
  }

  piano(midi: number, when = this.now(), velocity = 0.78, duration = 3, toBarEnd?: number): () => void {
    if (!Number.isInteger(midi) || midi < 36 || midi > 84 || velocity <= 0) return () => {}
    this.preparePiano()
    const context = this.getContext()
    const start = Math.max(when, context.currentTime)
    const root = Math.round(midi / 4) * 4
    const base = root < 64 ? 36 : 64
    const soft = velocity < 0.64
    const recording = pianoBanks.get(`${soft ? 'soft' : 'medium'}-${base}`)
      ?? pianoBanks.get(`${soft ? 'medium' : 'soft'}-${base}`)
    const source = context.createBufferSource()
    const gain = context.createGain()
    gain.gain.value = Math.min(1, velocity) * (recording ? 1.22 : 1)
    source.connect(gain).connect(this.master!)
    // Give even a quick tap time for the hammer attack before lowering the damper.
    const length = Math.max(0.085, duration)
    const maximum = Math.max(length, toBarEnd ?? 0)
    const seconds = maximum + pianoRelease
    if (recording) {
      startPianoSample(source, recording, start, (root - base) / 4 * pianoSlot, 2 ** ((midi - root) / 12), seconds)
    } else {
      source.buffer = struckString(context, midi, seconds)
      source.start(start)
    }
    const voice: Voice = {
      source, gain, key: `piano-${midi}`, start, sequenced: toBarEnd !== undefined,
      release: start + (this.pedalDown ? maximum : length),
    }
    if (toBarEnd !== undefined) voice.pedal = { up: start + length, down: start + maximum }
    scheduleEnd(voice)
    this.track(voice)
    return () => {
      const now = context.currentTime
      const release = Math.max(start + 0.085, now)
      if (release >= voice.release || !this.voices.has(voice)) return
      voice.release = release
      scheduleEnd(voice, now)
    }
  }

  pluck(stringIndex: number, fret: number, when = this.now(), velocity = 0.8, sequenced = false) {
    if (fret < 0 || tuning[stringIndex] === undefined || velocity <= 0) return
    const context = this.getContext()
    const start = Math.max(when, context.currentTime)
    const position = positions.reduce((a, b) => Math.abs(b - fret) < Math.abs(a - fret) ? b : a)
    const recording = recordings.get(position)
    const source = context.createBufferSource()
    source.buffer = recording ?? synthesize(context, tuning[stringIndex] + fret)
    if (recording) source.playbackRate.value = 2 ** ((fret - position) / 12)

    const gain = context.createGain()
    gain.gain.value = Math.min(velocity, 1) * (recording ? 1.3 + 0.08 * Math.random() : 0.94)
    source.connect(gain).connect(this.strings[stringIndex])
    source.start(start, recording ? stringIndex * slotSeconds : 0, slotSeconds)
    this.track({ source, gain, key: `guitar-${stringIndex}`, start, sequenced, release: Infinity })
  }

  click(accent: boolean, when = this.now()) {
    const context = this.getContext()
    const start = Math.max(when, context.currentTime)
    const buffer = context.createBuffer(1, 2400, 48000)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) {
      const t = i / buffer.sampleRate
      const phase = t * 2 * Math.PI * (accent ? 1280 : 880)
      data[i] = (Math.sin(phase) + 0.35 * Math.sin(phase * 1.57)) * Math.exp(-140 * t)
    }
    const source = context.createBufferSource()
    source.buffer = buffer
    const gain = context.createGain()
    gain.gain.value = accent ? 0.145 : 0.096
    source.connect(gain).connect(this.master!)
    source.start(start)
    this.track({ source, gain, start, sequenced: true, release: Infinity })
  }

  cancelFrom(when: number, clicksOnly = false) {
    for (const voice of this.voices) {
      if (!voice.sequenced || voice.start < when || (clicksOnly && voice.key)) continue
      voice.source.stop(when)
      this.voices.delete(voice)
    }
    if (clicksOnly) return
    // A pending manual strum can still replace a cancelled chart note.
    for (const voice of this.voices) {
      if (voice.cut === undefined || voice.cut < when) continue
      voice.cut = undefined
      for (const other of this.voices) {
        if (other.key === voice.key && other.start > voice.start && other.start >= when) {
          voice.cut = Math.min(voice.cut ?? Infinity, other.start)
        }
      }
      scheduleEnd(voice)
    }
  }

  stop() {
    const now = this.now()
    for (const voice of this.voices) cutAt(voice, now)
    this.voices.clear()
  }
}

export const audio = new InstrumentAudio()
