const minHz = 60
const maxHz = 520

/** YIN pitch estimate for one plucked string. Returns null for quiet or aperiodic input. */
export function detectPitch(samples: Float32Array, sampleRate: number): number | null {
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) return null

  // Average down to roughly 12 kHz to keep the lag search inexpensive on phones.
  const step = Math.max(1, Math.round(sampleRate / 12000))
  const rate = sampleRate / step
  const signal = new Float32Array(Math.floor(samples.length / step))
  const first = Math.max(2, Math.floor(rate / maxHz))
  const last = Math.ceil(rate / minHz)
  const windowSize = signal.length - last - 1
  if (windowSize < last) return null

  let sum = 0
  let energy = 0
  for (let i = 0; i < signal.length; i++) {
    let value = 0
    for (let j = 0; j < step; j++) value += samples[i * step + j]
    value /= step
    signal[i] = value
    sum += value
    energy += value * value
  }
  const variance = energy / signal.length - (sum / signal.length) ** 2
  if (variance < 0.002 ** 2) return null

  // Cumulative mean normalized difference. A repeat of the signal produces a dip.
  const difference = new Float32Array(last + 2)
  let total = 0
  for (let lag = 1; lag <= last + 1; lag++) {
    let error = 0
    for (let i = 0; i < windowSize; i++) {
      const delta = signal[i] - signal[i + lag]
      error += delta * delta
    }
    total += error
    difference[lag] = total ? (error * lag) / total : 1
  }

  // Prefer the shortest clear period. A dominant overtone can create an earlier,
  // weaker dip, so accept a later one if it is substantially more periodic.
  let period = 0
  let best = 0.16
  for (let lag = first; lag <= last; lag++) {
    const left = difference[lag - 1]
    const center = difference[lag]
    const right = difference[lag + 1]
    if (center >= left || center > right) continue

    // Interpolate both location and depth so high notes between integer lags
    // aren't penalized relative to their lower octaves.
    const offset = (left - right) / (2 * (left - 2 * center + right))
    const depth = center + offset * (right - left) / 4
    if (depth >= best * (period ? 0.3 : 1)) continue
    period = lag + offset
    best = depth

    // A loud second harmonic can produce a very deep dip at half the period.
    // Check the waveform at the original resolution before ending the search.
    const delay = period * step
    const whole = Math.floor(delay)
    const fraction = delay - whole
    let residual = 0
    for (let i = 0; i < windowSize * step; i += step) {
      const j = i + whole
      const repeated = samples[j] + fraction * (samples[j + 1] - samples[j])
      residual += (samples[i] - repeated) ** 2
    }
    // Stop only when the residual has less than 0.8% of the signal's power.
    if (residual < 0.008 * variance * windowSize) break
  }
  if (!period) return null
  const hz = rate / period
  return hz >= minHz && hz <= maxHz ? hz : null
}

/** Call from a user gesture. The returned function also cancels a pending start. */
export function listenForPitch(
  onPitch: (hz: number | null) => void,
  onError: (message: string) => void,
): () => void {
  let closed = false
  let context: AudioContext | undefined
  let stream: MediaStream | undefined
  let timer: number | undefined

  function stop() {
    if (closed) return
    closed = true
    window.clearInterval(timer)
    stream?.getTracks().forEach(track => track.stop())
    void context?.close().catch(() => {})
  }

  function fail(message: string) {
    if (closed) return
    stop()
    onError(message)
  }

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext) {
      fail('Microphone tuning needs a compatible browser on HTTPS or localhost.')
      return
    }
    try {
      context = new AudioContext()
      const { sampleRate } = context
      void context.resume().catch(() => fail('Audio could not start. Try opening the tuner again.'))
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      })
      if (closed) {
        stream.getTracks().forEach(track => track.stop())
        return
      }
      stream.getAudioTracks()[0].onended = () => fail('Microphone disconnected. Please reconnect it and try again.')
      const analyser = context.createAnalyser()
      analyser.fftSize = sampleRate > 96000 ? 8192 : 4096
      context.createMediaStreamSource(stream).connect(analyser)
      const samples = new Float32Array(analyser.fftSize)
      const recent: number[] = []
      timer = window.setInterval(() => {
        analyser.getFloatTimeDomainData(samples)
        const hz = detectPitch(samples, sampleRate)
        if (hz === null) {
          recent.length = 0
          onPitch(null)
          return
        }
        recent.push(hz)
        // Suppress the noisy attack of a freshly plucked string.
        if (recent.length < 3) return
        if (recent.length > 3) recent.shift()
        onPitch([...recent].sort((a, b) => a - b)[1])
      }, 50)
    } catch (error) {
      const name = error instanceof Error ? error.name : ''
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        fail('Allow microphone access in your browser settings, then try again.')
      } else if (name === 'NotFoundError') {
        fail('No microphone found. Connect one and try again.')
      } else {
        fail('Could not start the microphone. Check your input device and try again.')
      }
    }
  }

  void start()
  return stop
}
