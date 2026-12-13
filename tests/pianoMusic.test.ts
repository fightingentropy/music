import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chords, songs } from '../src/music.ts'
import { arrangePiano, pianoChords } from '../src/pianoMusic.ts'

test('every piano shape has a bass root and a playable, correctly spelled right-hand chord', () => {
  const natural: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
  const qualities: Record<string, number[]> = {
    '': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10],
    maj7: [0, 4, 7, 11], sus2: [0, 2, 7], sus4: [0, 5, 7], add9: [0, 2, 4, 7],
  }
  assert.deepEqual(new Set(Object.keys(pianoChords)), new Set(Object.keys(chords)))
  for (const [name, { keys, tip }] of Object.entries(pianoChords)) {
    const [bass, ...right] = keys
    assert.ok(tip.trim().length > 0)
    assert.equal(bass.hand, 'left', name)
    assert.equal(bass.name, name[0], name)
    assert.ok(bass.midi >= 45 && bass.midi <= 55, name)
    for (const key of keys) {
      assert.match(key.name, /^[A-G][♯♭]?$/)
      const accidental = key.name[1] === '♭' ? -1 : key.name[1] === '♯' ? 1 : 0
      assert.equal(key.midi % 12, natural[key.name[0]] + accidental, name)
      assert.ok(Number.isInteger(key.finger) && key.finger >= 1 && key.finger <= 5, name)
    }
    const intervals = right.map((key, i) => {
      assert.equal(key.hand, 'right', name)
      assert.ok(key.midi >= 57 && key.midi <= 76 && key.midi - right[0].midi < 12, name)
      if (i) assert.ok(key.midi > right[i - 1].midi && key.finger > right[i - 1].finger, name)
      return (key.midi - bass.midi) % 12
    })
    assert.deepEqual(intervals.sort((a, b) => a - b), qualities[name.slice(1)], name)
  }
})

test('piano notes match the chart, use both hands and release before each repeated key or bar change', () => {
  for (const song of songs) {
    const bars = arrangePiano(song)
    assert.equal(bars.length, song.bars.length)
    for (const [index, hits] of bars.entries()) {
      const label = song.title + ', bar ' + (index + 1)
      const shape = pianoChords[song.bars[index].chord]
      const releases = new Map<number, number>()
      assert.equal(hits[0].beat, 0, label)
      let previous = -1
      for (const hit of hits) {
        assert.ok(hit.beat > previous && hit.duration > 0 && hit.beat + hit.duration <= song.beats, label)
        assert.ok(hit.velocity > 0 && hit.velocity <= 1 && hit.keys.length > 0, label)
        for (const key of hit.keys) {
          assert.ok(shape.keys.includes(key), label)
          assert.ok((releases.get(key.midi) ?? 0) <= hit.beat, label)
          releases.set(key.midi, hit.beat + hit.duration)
        }
        previous = hit.beat
      }
      assert.equal(releases.size, shape.keys.length, label)
    }
  }
})

test('House of the Rising Sun opens with six evenly spaced notes over a held A2', () => {
  const [intro] = arrangePiano(songs.find(song => song.id === 'rising-sun')!)
  assert.deepEqual(intro.map(hit => hit.beat), [0, 1 / 3, 2 / 3, 1, 4 / 3, 5 / 3])
  assert.deepEqual(intro.flatMap(hit => hit.keys.map(key => key.midi)), [45, 57, 60, 64, 60, 57])
  assert.ok(intro[0].duration > 5 / 3)
})
