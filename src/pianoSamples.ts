// Each bank contains consecutive stereo recordings, one per major third.
export const pianoSlot = 7

/** The caller schedules the gain release and includes it in seconds. */
export function startPianoSample(
  source: AudioBufferSourceNode, recording: AudioBuffer, start: number,
  offset: number, rate: number, seconds: number,
) {
  source.playbackRate.value = rate
  const length = seconds * rate
  if (length <= pianoSlot) {
    source.buffer = recording
    source.start(start, offset, length)
    return
  }

  // Loop the decay before the recording fades to silence. Only long notes
  // need a private copy, so other voices can still play the unmodified bank.
  const { sampleRate, numberOfChannels } = recording
  const end = 5 * sampleRate
  const begin = Math.round(3.5 * sampleRate)
  const overlap = Math.round(0.25 * sampleRate)
  const buffer = source.context.createBuffer(numberOfChannels, end, sampleRate)
  for (let channel = 0; channel < numberOfChannels; channel++) {
    const data = buffer.getChannelData(channel)
    recording.copyFromChannel(data, channel, Math.round(offset * sampleRate))
    // Blend into the samples immediately preceding the loop start, so both
    // channels cross the seam at the same point in the original waveform.
    for (let i = 0; i < overlap; i++) {
      const t = i / (overlap - 1)
      const blend = t * t * (3 - 2 * t)
      const tail = end - overlap + i
      data[tail] += (data[begin - overlap + i] - data[tail]) * blend
    }
  }
  source.buffer = buffer
  source.loop = true
  source.loopStart = begin / sampleRate
  source.loopEnd = end / sampleRate
  source.start(start, 0, length)
}
