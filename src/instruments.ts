import type { Hit, Song } from './music.ts'
import { arrangePiano, pianoChords, type PianoHit, type PianoKey } from './pianoMusic.ts'

export type Instrument = 'guitar' | 'piano'
export type Hands = 'left' | 'right' | 'both'
export type NoteEvent = Hit | PianoHit

export const pitchNames = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B']
export const pitch = (midi: number, name = pitchNames[midi % 12]) => name + (Math.floor(midi / 12) - 1)
export const black = (midi: number) => pitchNames[midi % 12].includes('♯')
export const inPart = (hands: Hands, key: PianoKey) => hands === 'both' || key.hand === hands

export function chordKeys(name: string, hands: Hands) {
  return pianoChords[name].keys.filter(key => inPart(hands, key))
}

export function scoreFor(song: Song, instrument: Instrument, hands: Hands): Song<NoteEvent> {
  if (instrument === 'guitar') return song
  const parts = arrangePiano(song)
  const bars = song.bars.map(({chord}, index) => ({
    chord,
    hits: parts[index].map(hit => ({
      ...hit,
      keys: hit.keys.filter(key => inPart(hands, key)),
    })).filter(hit => hit.keys.length),
  }))
  return { ...song, bars }
}

// After a seek or instrument change the next attack may be a full bar away.
// Restore the keys still held at this instant, leaving new attacks to the scheduler.
export function heldAt(song: Song<NoteEvent>, position: number, sustain: boolean) {
  const index = Math.floor(position)
  const beat = (position - index) * song.beats
  const ringing = new Map<number, { key: PianoKey; velocity: number; beatsLeft: number; keyBeatsLeft: number }>()
  for (const hit of song.bars[index]?.hits ?? []) {
    if (!('keys' in hit)) continue
    if (hit.beat > beat + 1e-7) break
    const keyBeatsLeft = Math.max(0, hit.beat + hit.duration - beat)
    const beatsLeft = sustain ? song.beats - beat : keyBeatsLeft
    for (const key of hit.keys) {
      if (hit.beat >= beat - 1e-7 || beatsLeft <= 0) ringing.delete(key.midi)
      else ringing.set(key.midi, { key, velocity: hit.velocity, beatsLeft, keyBeatsLeft })
    }
  }
  return [...ringing.values()]
}

// Two rows of letter keys map to the two hands. The row above each plays accidentals.
export const keyBindings = new Map<number,string>(
  Array.from("zsxcfvgbnjmkq2we4r5ty7u8i9op-[=]", (key, i) => [45 + i, key]),
)
export const boundMidi = new Map(Array.from(keyBindings, ([midi, key]) => [key, midi]))
