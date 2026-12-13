import { after, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { audio } from '../src/audio.ts'

// Observe actual stop times and gain automation, including changes to an
// already queued note. The scheduler tests alone only see note starts.
class TestGain {
  value = 1
  targets: number[] = []
  setTargetAtTime(_value: number, when: number) { this.targets.push(when) }
  cancelScheduledValues(when: number) { this.targets = this.targets.filter(t => t < when) }
}

class TestSource {
  context = context
  playbackRate = { value: 1 }
  stopAt = Infinity
  gain!: TestGain
  connect(node: { gain: TestGain }) { this.gain = node.gain; return node }
  start() {}
  stop(when: number) { this.stopAt = when }
}

const sources: TestSource[] = []
const context = {
  currentTime: 0,
  createBuffer: (_channels: number, size: number) => ({ getChannelData: () => new Float32Array(size) }),
  createGain: () => ({ gain: new TestGain(), connect: (node: unknown) => node }),
  createWaveShaper: () => ({ connect() {} }),
  createStereoPanner: () => ({ pan: { value: 0 }, connect() {} }),
  createBufferSource() {
    const source = new TestSource()
    sources.push(source)
    return source
  },
}
const original = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext')
Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: class {
  constructor() { return context }
} })
after(() => {
  if (original) Object.defineProperty(globalThis, 'AudioContext', original)
  else Reflect.deleteProperty(globalThis, 'AudioContext')
})
beforeEach(() => {
  audio.stop()
  audio.setPedal(false)
  context.currentTime = 0
  sources.length = 0
})

test('cancelling a scheduled pluck restores the ringing string and preserves a live strum', () => {
  audio.pluck(0, 3, 0, .8, true)
  context.currentTime = .95
  audio.pluck(0, 3, 1, .8, true)
  audio.pluck(1, 2, 1.02)
  const [ringing, queued, manual] = sources
  assert.deepEqual(ringing.gain.targets, [1])
  audio.cancelFrom(1)
  assert.equal(queued.stopAt, 1)
  assert.deepEqual(ringing.gain.targets, [])
  assert.ok(ringing.stopAt > 2)
  assert.equal(manual.stopAt, Infinity)
})

test('pedal changes retime the same voice, respecting a scheduled re-strike and key release', () => {
  audio.piano(60, 0, .8, 1, 3)
  context.currentTime = .5
  audio.setPedal(true)
  audio.piano(60, 2, .8, 1, 1)
  const [held] = sources
  assert.deepEqual(held.gain.targets, [2])
  audio.cancelFrom(2)
  assert.deepEqual(held.gain.targets, [3])
  context.currentTime = 1.5
  audio.setPedal(false)
  assert.deepEqual(held.gain.targets, [1.5])
  context.currentTime = 1.6
  audio.setPedal(true)
  assert.deepEqual(held.gain.targets, [1.5])
  assert.equal(sources.length, 2)
})
