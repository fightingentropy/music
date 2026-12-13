import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chords, songs } from '../src/music.ts'
import { adjacentNote, atLoop, pageAt, scheduledNotes, sectionAt } from '../src/timing.ts'
import { detectPitch } from '../src/pitch.ts'

test('every song can be played with the fingering shown on the instrument', () => {
  for (const chord of Object.values(chords)) {
    assert.equal(chord.frets.length, 6)
    assert.equal(chord.fingers.length, 6)
    chord.frets.forEach((fret, i) => {
      assert.ok(fret >= -1 && fret <= 12)
      if (fret > 0) assert.ok(chord.fingers[i] >= 1 && chord.fingers[i] <= 4)
      else assert.equal(chord.fingers[i], 0)
    })
  }
  for (const song of songs) {
    assert.equal(song.sections[0].start, 0)
    for (const [index, bar] of song.bars.entries()) {
      const label = song.title + ', bar ' + (index + 1)
      const chord = chords[bar.chord]
      assert.ok(bar.hits.length && chord, label)
      let last = -1
      for (const hit of bar.hits) {
        assert.ok(hit.beat >= 0 && hit.beat < song.beats && hit.beat > last, label)
        assert.ok(hit.velocity > 0 && hit.velocity <= 1, label)
        assert.equal(hit.fret, chord.frets[hit.string], label)
        assert.ok(hit.fret >= 0, label)
        last = hit.beat
      }
    }
  }
})

test('note stepping works in both directions, including at bar boundaries', () => {
  for (const song of songs) {
    const notes = song.bars.flatMap((bar, index) => bar.hits.map(hit => ({
      hit, position: index + hit.beat / song.beats,
    })))
    for (const [i, note] of notes.entries()) {
      assert.deepEqual(adjacentNote(song, note.position, 1), notes[i + 1])
      assert.deepEqual(adjacentNote(song, note.position, -1), notes[i - 1])
    }
  }
})

test('both chart views paginate without skipping short sections', () => {
  for (const size of [4, 8]) for (const song of songs) {
    const pages = new Set()
    for (let bar = 0; bar < song.bars.length; bar++) {
      const {start, end, section} = pageAt(song, bar + .5, size)
      assert.ok(start <= bar && end > bar && end - start <= size)
      assert.ok(start >= section.start && end <= section.end)
      if (bar === start && bar > 0) assert.equal(pageAt(song, bar - 1, size).end, start)
      pages.add(start)
    }
    assert.ok(song.sections.every(part => pages.has(part.start)))
  }
})

test('independent scheduling windows emit every note exactly once', () => {
  for (const song of songs) {
    const notes = song.bars.flatMap((bar, index) =>
      bar.hits.map(hit => ({ ...hit, at: index + hit.beat / song.beats })))
    const count = song.bars.length
    const actual = []
    for (let from = 0; from < count; from += 0.0625) {
      actual.push(...scheduledNotes(song, from, from + 0.0625, null, false))
    }
    assert.deepEqual(actual, notes)
    const ticks = scheduledNotes(song, 0, count, null, true).filter(cue => 'accent' in cue)
    assert.equal(ticks.length, count * song.beats)
    assert.equal(ticks.filter(cue => cue.accent).length, count)
  }
})

test('looping sends both audio and display back to the exact section start', () => {
  for (const song of songs) for (const { start } of song.sections) {
    const loop = sectionAt(song, start)
    assert.equal(atLoop(loop.end + .5, loop), start + .5)
    const wrapped = scheduledNotes(song, loop.end, loop.end + 1, loop, false)
    assert.deepEqual(wrapped, song.bars[start].hits.map(hit => ({ ...hit, at:loop.end + hit.beat / song.beats })))
  }
})

test('tuner detects all six standard pitches and ignores silence', () => {
  const signal = new Float32Array(4096)
  assert.equal(detectPitch(signal, 44100), null)
  for (const hz of [82.41, 110, 146.83, 196, 246.94, 329.63]) {
    for (let i = 0; i < signal.length; i++) {
      const phase = 2 * Math.PI * hz * i / 48000
      signal[i] = 0.6 * Math.sin(phase) + 0.28 * Math.sin(2 * phase)
    }
    const detected = detectPitch(signal, 48000)
    assert.ok(detected && Math.abs(1200 * Math.log2(detected / hz)) < 5)
  }
})
