import { test } from 'node:test'
import assert from 'node:assert/strict'
import { songs } from '../src/music.ts'
import { black, boundMidi, chordKeys, heldAt, keyBindings, scoreFor } from '../src/instruments.ts'
import { adjacentNote, scheduledNotes } from '../src/timing.ts'
import { pianoLayout } from '../src/pianoLayout.ts'
import { pianoChords } from '../src/pianoMusic.ts'

test('C2 to C6 has continuous white keys with each black key spanning its correct gap', () => {
  assert.equal(pianoLayout.length, 49)
  let edge = 0
  for (const [index, { midi, sharp, bounds }] of pianoLayout.entries()) {
    assert.equal(midi, 36 + index)
    assert.equal(sharp, black(midi))
    const x = parseFloat(bounds.left)
    const end = x + parseFloat(bounds.width)
    assert.ok(x >= 0 && end > x && end <= 100 + 1e-6)
    if (sharp) {
      assert.ok(x < edge && edge < end)
    } else {
      assert.ok(Math.abs(x - edge) < 1e-6)
      edge = end
    }
  }
  assert.ok(Math.abs(edge - 100) < 1e-6)
})

test('both hands of each chord fit the narrowest visible piano range', () => {
  for (const [name, {keys}] of Object.entries(pianoChords)) {
    const bounds = keys.map(key => pianoLayout[key.midi - 36].bounds)
    const start = Math.min(...bounds.map(key => parseFloat(key.left)))
    const end = Math.max(...bounds.map(key => parseFloat(key.left) + parseFloat(key.width)))
    assert.ok(end - start <= 100 / 1.9, name)
  }
})

test('every keyboard shortcut is unique and all teaching shapes are covered', () => {
  assert.equal(boundMidi.size, keyBindings.size)
  for (const chord of Object.values(pianoChords)) {
    for (const key of chord.keys) assert.equal(boundMidi.get(keyBindings.get(key.midi)!), key.midi)
  }
})

test('switching instruments or isolating a hand preserves the chart and timing', () => {
  for (const song of songs) {
    assert.equal(scoreFor(song, 'guitar', 'left'), song)
    for (const hands of ['left', 'right', 'both'] as const) {
      const piano = scoreFor(song, 'piano', hands)
      assert.equal(piano.sections, song.sections)
      assert.equal(piano.bpm, song.bpm)
      assert.equal(piano.beats, song.beats)
      assert.equal(piano.bars.length, song.bars.length)
      for (const [i, bar] of piano.bars.entries()) {
        assert.equal(bar.chord, song.bars[i].chord)
        const keys = bar.hits.flatMap(hit => 'keys' in hit ? hit.keys : [])
        assert.deepEqual(new Set(keys), new Set(chordKeys(bar.chord, hands)))
        const next = adjacentNote(piano, i - .00001, 1)
        assert.equal(next?.hit, bar.hits[0])
        const cues = scheduledNotes(piano, i, i+1, null, false)
        assert.deepEqual(cues, bar.hits.map(hit => ({...hit, at: i + hit.beat / song.beats})))
      }
    }
  }
})

test('piano resumes held notes without doubling attacks, even with the pedal down', () => {
  const piano = scoreFor(songs[0], 'piano', 'both')
  const pitches = (position:number, sustain:boolean) => heldAt(piano, position, sustain).map(n => n.key.midi)
  assert.deepEqual(pitches(0, true), [])
  assert.deepEqual(pitches(1/6, true), [45])
  assert.deepEqual(pitches(0.5, false), [45,60])
  assert.deepEqual(pitches(0.5, true), [45,57,60])
  assert.deepEqual(pitches(2/3, true), [45,57,64])
  assert.deepEqual(pitches(1, true), [])
  assert.deepEqual(heldAt(songs[0], 0.5, false), [])
})
