import assert from 'node:assert/strict'
import { test } from 'node:test'
import { detectPitch } from '../src/pitch.ts'

const sampleRates = [44100, 48000, 96000]
const openStrings = [82.407, 110, 146.832, 195.998, 246.942, 329.628]

function checkPitch(hz: number, rate: number, harmonics: number[]) {
  const samples = Float32Array.from({ length: 4096 }, (_, i) => {
    const phase = 2 * Math.PI * hz * i / rate
    return harmonics.reduce((sum, gain, k) => sum + gain * Math.sin((k + 1) * phase), 0)
  })
  const detected = detectPitch(samples, rate)
  assert.ok(detected && Math.abs(1200 * Math.log2(detected / hz)) < 5,
    `Expected ${hz} Hz at ${rate} Hz, got ${detected} Hz`)
}

test('a dominant second harmonic does not shift the string up an octave', () => {
  for (const rate of sampleRates) {
    for (const hz of openStrings) checkPitch(hz, rate, [0.02, 0.3])
  }
})

test('pure and harmonically rich notes keep their original octave', () => {
  for (const rate of sampleRates) {
    for (const hz of openStrings) {
      checkPitch(hz, rate, [0.5])
      checkPitch(hz, rate, [0.2, 0.18, 0.16, 0.14, 0.12, 0.1, 0.08, 0.06, 0.04, 0.02])
    }
  }
})

test('aperiodic noise produces no tuner reading', () => {
  let seed = 123
  const noise = Float32Array.from({ length: 4096 }, () => {
    seed = seed * 16807 % 2147483647
    return seed / 2147483647 - 0.5
  })
  for (const rate of sampleRates) assert.equal(detectPitch(noise, rate), null)
})
