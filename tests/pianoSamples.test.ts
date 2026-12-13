import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pianoSlot, startPianoSample } from '../src/pianoSamples.ts'

function makeBuffer(numberOfChannels: number, length: number, sampleRate: number) {
  const channels = Array.from({ length: numberOfChannels }, () => new Float32Array(length))
  return {
    numberOfChannels, length, sampleRate,
    getChannelData: (channel: number) => channels[channel],
    copyFromChannel(target: Float32Array, channel: number, offset = 0) {
      target.set(channels[channel].subarray(offset, offset + target.length))
    },
  } as AudioBuffer
}

function voice() {
  const starts: number[][] = []
  const source = {
    playbackRate: { value: 1 }, loop: false,
    context: { createBuffer: makeBuffer },
    start: (...args: number[]) => starts.push(args),
  } as unknown as AudioBufferSourceNode
  return { source, starts }
}

test('short or transposed-down notes play directly from the requested slot', () => {
  const bank = makeBuffer(2, 3 * pianoSlot * 32000, 32000)
  const { source, starts } = voice()
  startPianoSample(source, bank, 0.125, pianoSlot, 0.9, 7.5)
  assert.equal(source.buffer, bank)
  assert.equal(source.loop, false)
  assert.equal(source.playbackRate.value, 0.9)
  assert.deepEqual(starts, [[0.125, pianoSlot, 6.75]])
})

test('long notes keep the attack and loop seamlessly within a single stereo slot', () => {
  const sampleRate = 32000
  const slot = pianoSlot * sampleRate
  const bank = makeBuffer(2, 3 * slot, sampleRate)
  for (let channel = 0; channel < 2; channel++) {
    const data = bank.getChannelData(channel)
    data.fill(1)
    // Distinct signals between loud neighbors make bleed or swapped channels visible.
    for (let i = 0; i < slot; i++) data[slot + i] = 0.4 * Math.sin(i * 0.023 + channel)
  }
  const original = [0, 1].map(channel => bank.getChannelData(channel).slice())
  for (const [rate, seconds] of [[1, 8.57 + 0.48], [1.05, 6.9]]) {
    const { source, starts } = voice()
    startPianoSample(source, bank, 1.5, pianoSlot, rate, seconds)
    assert.equal(source.playbackRate.value, rate)
    assert.deepEqual(starts, [[1.5, 0, seconds * rate]])
    assert.ok(source.loop && source.loopStart > 0 && source.loopEnd > source.loopStart)
    const begin = Math.round(source.loopStart * sampleRate)
    const end = Math.round(source.loopEnd * sampleRate)
    for (let channel = 0; channel < 2; channel++) {
      const data = source.buffer!.getChannelData(channel)
      const input = original[channel]
      assert.deepEqual(bank.getChannelData(channel), input)
      assert.deepEqual(data.subarray(0, begin + 1), input.subarray(slot, slot + begin + 1))
      assert.equal(data[end - 1], input[slot + begin - 1])
      assert.ok(data.every(value => Math.abs(value) < 0.41))
      assert.ok(data.subarray(begin, end).some(value => Math.abs(value) > 0.3))
    }
  }
})
