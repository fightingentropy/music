const tuning = [40, 45, 50, 55, 59, 64]
const positions = [0, 2, 5, 8, 11]
const slotSeconds = 6 // Each MP3 holds one note per string, low E first.
const recordings = new Map<number, AudioBuffer>()
const pianoSlot = 7 // One stereo recording per major third, ascending from the file's base note.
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
function struckString(context: AudioContext, midi: number) {
  const rate = 22050
  const buffer = context.createBuffer(1, rate * 4, rate)
  const data = buffer.getChannelData(0)
  const frequency = 440 * 2 ** ((midi - 69) / 12)
  for (const [ratio, level] of [[1, 0.14], [1.0019, 0.064], [2.001, 0.092], [3.004, 0.06], [4.011, 0.03], [6.033, 0.014]]) {
    const phase = 2 * Math.PI * frequency * ratio / rate
    // A two-sample resonator avoids evaluating a sine for every sample of a chord.
    const damping = 1.1 + ratio ** 2 * 0.23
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
  end: number
}

function damp(voice: Voice, when: number, fade = 0.045) {
  const end = when <= voice.start ? when : when + fade
  if (end >= voice.end) return
  voice.end = end
  if (when <= voice.start) {
    voice.source.stop(when)
    return
  }
  voice.gain.gain.cancelScheduledValues(when)
  voice.gain.gain.setTargetAtTime(0, when, fade / 6)
  voice.source.stop(end)
}

class InstrumentAudio {
  private context?: AudioContext
  private master?: GainNode
  private volume = 0.85
  private strings: StereoPannerNode[] = []
  private voices = new Set<Voice>()
  private pianoRequested = false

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
        if (other.start <= voice.start) damp(other, voice.start)
        else damp(voice, other.start)
      }
    }
    voice.source.onended = () => this.voices.delete(voice)
    this.voices.add(voice)
  }

  piano(midi: number, when = this.now(), velocity = 0.78, duration = 3): () => void {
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
    source.buffer = recording ?? struckString(context, midi)
    if (recording) source.playbackRate.value = 2 ** ((midi - root) / 12)
    const gain = context.createGain()
    gain.gain.value = Math.min(1, velocity) * (recording ? 1.22 : 1)
    source.connect(gain).connect(this.master!)
    const offset = recording ? (root - base) / 4 * pianoSlot : 0
    source.start(start, offset, pianoSlot)
    const voice = { source, gain, key: `piano-${midi}`, start, end: Infinity }
    this.track(voice)

    // Give even a quick tap time for the hammer attack before lowering the damper.
    const release = (at: number) => damp(voice, Math.max(start + 0.085, at), 0.48)
    release(start + duration)
    return () => release(context.currentTime)
  }

  pluck(stringIndex: number, fret: number, when = this.now(), velocity = 0.8) {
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
    this.track({ source, gain, key: `guitar-${stringIndex}`, start, end: Infinity })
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
    this.track({ source, gain, start, end: Infinity })
  }

  stop() {
    const now = this.now()
    for (const voice of this.voices) damp(voice, now)
    this.voices.clear()
  }
}

export const audio = new InstrumentAudio()
