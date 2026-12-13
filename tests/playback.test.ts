import assert from 'node:assert/strict'
import { test } from 'node:test'
import { songs, type Song } from '../src/music.ts'
import { scoreFor, type NoteEvent } from '../src/instruments.ts'
import { createPlayback } from '../src/playback.ts'

// One second per section. Each fret identifies its section, with a pickup
// 30 ms before the next downbeat that must survive changes to the loop.
const chart: Song = {
  ...songs[0], beats: 2, bpm: 120,
  sections: ['Intro', 'Verse', 'Chorus'].map((name, start) => ({ name, start })),
  bars: ['Am', 'C', 'G'].map((chord, fret) => ({
    chord, hits: [0, 1.94].map(beat => ({ beat, fret, string: 1, velocity: 1 })),
  })),
}

type Controls = { loop: boolean; metronome: boolean; sustain: boolean }

function playback(song: Song<NoteEvent>, start: number, initial: Partial<Controls> = {}) {
  let controls = { loop: false, metronome: false, sustain: false, ...initial }
  let clock = 0
  let pedal = false
  // Numbers are frets or MIDI pitches, booleans are metronome accents.
  let queue: { when: number; sound: number | boolean }[] = []
  const tick = createPlayback(song, start, 1, {
    now: () => clock / 1000,
    pluck(_string, fret, when = clock / 1000) { queue.push({ when, sound: fret }) },
    click(accent, when = clock / 1000) { queue.push({ when, sound: accent }) },
    piano(midi, when = clock / 1000) {
      queue.push({ when, sound: midi })
      return () => {}
    },
    cancelFrom(when, clicksOnly) {
      queue = queue.filter(event => event.when < when || (clicksOnly && typeof event.sound === 'number'))
    },
    setPedal(down) { pedal = down },
  })
  tick(controls)

  // Times in assertions and control changes are relative to the first attack.
  const origin = 25
  function at(ms: number, changes: Partial<Controls> = {}) {
    while (clock + 25 < ms + origin) {
      clock += 25
      tick(controls)
    }
    clock = ms + origin
    controls = { ...controls, ...changes }
    return tick(controls)
  }
  function events(kind: 'notes' | 'clicks') {
    return queue.filter(e => typeof e.sound === (kind === 'notes' ? 'number' : 'boolean'))
      .sort((a, b) => a.when - b.when)
      .map(e => [Math.round(e.when * 1000) - origin, e.sound])
  }
  return { at, events, get pedal() { return pedal } }
}

for (const loop of [true, false]) {
  test(`turning the loop ${loop ? 'off' : 'on'} replaces only the queued next section`, () => {
    const player = playback(chart, 1, { loop, metronome: true })
    player.at(950, { loop: !loop })
    const next = loop ? 2 : 1
    assert.ok(Math.abs(player.at(1100) - (next + 0.1)) < 1e-8)
    assert.deepEqual(player.events('notes'), [[0, 1], [970, 1], [1000, next]])
    assert.deepEqual(player.events('clicks'), [[0, true], [500, false], [1000, true]])
  })
}

test('rapid toggles after two wraps keep one pickup and one downbeat per bar', () => {
  const player = playback(chart, 1, { loop: true })
  player.at(2950, { loop: false })
  player.at(2960, { loop: true })
  player.at(2980, { loop: false })
  assert.ok(Math.abs(player.at(3100) - 2.1) < 1e-8)
  assert.deepEqual(player.events('notes'), [
    [0, 1], [970, 1], [1000, 1], [1970, 1], [2000, 1], [2970, 1], [3000, 2],
  ])
})

test('metronome changes add and cancel pending clicks without changing note timing', () => {
  const player = playback(chart, 1, { loop: true })
  player.at(450, { metronome: true })
  player.at(950, { metronome: false })
  player.at(1450, { metronome: true })
  player.at(1950, { metronome: false })
  player.at(1960, { metronome: true })
  player.at(2100)
  assert.deepEqual(player.events('clicks'), [[500, false], [1500, false], [2000, true]])
  assert.deepEqual(player.events('notes'), [[0, 1], [970, 1], [1000, 1], [1970, 1], [2000, 1]])
})

test('a held piano chord is not struck again when practice controls change', () => {
  const song = scoreFor(songs.find(s => s.id === 'amazing-grace')!, 'piano', 'both')
  const player = playback(song, song.bars.length - 1)
  player.at(150, { loop: true, metronome: true })
  player.at(350, { sustain: true })
  assert.equal(player.pedal, true)
  player.at(450, { metronome: false })
  player.at(620, { loop: false, sustain: false })
  assert.equal(player.pedal, false)
  assert.deepEqual(player.events('notes'), [[0, 55], [0, 67], [0, 71], [0, 74]])
})
