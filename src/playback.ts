import type { audio } from './audio.ts'
import { heldAt, type NoteEvent } from './instruments.ts'
import type { Song } from './music.ts'
import type { PianoKey } from './pianoMusic.ts'
import { atLoop, scheduledNotes, sectionAt } from './timing.ts'

type PlaybackAudio = Pick<typeof audio, 'now' | 'click' | 'pluck' | 'piano' | 'cancelFrom' | 'setPedal'>
type Controls = { loop: boolean; metronome: boolean; sustain: boolean }

export function strike(
  output: Pick<PlaybackAudio, 'piano'>, keys: PianoKey[], when: number,
  velocity: number, length: number, toBarEnd?: number,
) {
  for (const key of keys) {
    const energy = velocity * (key.hand === 'left' ? 0.88 : 1)
    output.piano(key.midi, when, energy, length, toBarEnd)
  }
}

// One clock per uninterrupted run. The lookahead may already cross the
// section boundary when the user changes loop or metronome settings.
export function createPlayback(song: Song<NoteEvent>, start: number, duration: number, output: PlaybackAudio) {
  const origin = output.now() + 0.025
  const pulse = duration / song.beats
  const timeAt = (position: number) => origin + (position - start) * duration
  let scheduled = start
  let repeat: ReturnType<typeof sectionAt> | null = null
  let previous: Controls | undefined

  return function advance(controls: Controls) {
    const now = output.now()
    let current = start + Math.max(0, now - origin) / duration
    if (repeat && current >= repeat.end) {
      // Shift all three bar coordinates by the same whole number of bars.
      const wrapped = atLoop(current, repeat)
      const shift = Math.round(current - wrapped)
      start -= shift
      scheduled -= shift
      current = wrapped
    }
    if (current >= song.bars.length) return song.bars.length

    if (controls.loop !== Boolean(repeat)) {
      const section = repeat ?? sectionAt(song, current)
      if (scheduled > section.end) {
        output.cancelFrom(timeAt(section.end))
        scheduled = section.end
      }
      repeat = controls.loop ? section : null
    }
    if (previous?.sustain !== controls.sustain) output.setPedal(controls.sustain)
    if (!previous) {
      const toBarEnd = (Math.floor(start) + 1 - start) * duration
      for (const { key, velocity, beatsLeft, keyBeatsLeft } of heldAt(song, start, controls.sustain)) {
        if (beatsLeft * pulse > .08) strike(output, [key], origin, velocity * .8, keyBeatsLeft * pulse, toBarEnd)
      }
    }

    // When enabling the click, fill the already queued interval for clicks
    // only. Disabling it must leave all instrument voices alone.
    if (previous?.metronome && !controls.metronome) output.cancelFrom(now, true)
    const addClicks = controls.metronome && !previous?.metronome
    const from = Math.max(scheduled, current - .035 / duration)
    const next = current + .11 / duration
    for (const cue of scheduledNotes(song, addClicks ? Math.min(current, from) : from, next, repeat, controls.metronome)) {
      const when = timeAt(cue.at)
      if ('accent' in cue) output.click(cue.accent, when)
      else if (cue.at >= from) {
        if ('keys' in cue) {
          strike(output, cue.keys, when, cue.velocity, cue.duration * pulse, (song.beats - cue.beat) * pulse)
        } else output.pluck(cue.string, cue.fret, when, cue.velocity, true)
      }
    }
    scheduled = next
    previous = controls
    return current
  }
}
