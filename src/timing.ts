import type { Song } from './music.ts'

// All cursors are measured in fractional bars so tempo changes never change the chord.
export function sectionAt(song: Song<unknown>, position: number) {
  const index = song.sections.reduce((active, section, i) => position >= section.start ? i : active, 0)
  const section = song.sections[index]
  const end = song.sections[index + 1]?.start ?? song.bars.length
  return { ...section, end, index }
}

export function pageAt(song: Song<unknown>, position: number, size = 8) {
  const section = sectionAt(song, position)
  const start = section.start + Math.floor((position - section.start) / size) * size
  const end = Math.min(start + size, section.end)
  return { start, end, section }
}

export function adjacentNote<T extends { beat: number }>(song: Song<T>, position: number, direction: number) {
  const current = Math.min(Math.floor(position), song.bars.length - 1)
  const candidates = [current, current + direction]
  for (const index of candidates) {
    const bar = song.bars[index]
    if (!bar) continue
    const hits = direction > 0 ? bar.hits : [...bar.hits].reverse()
    const match = hits.find(hit => (index + hit.beat / song.beats - position) * direction > 0.000001)
    if (match) return { position: index + match.beat / song.beats, hit: match }
  }
}

export function secondsPerBar(song: Pick<Song, 'bpm' | 'beats'>) {
  return (60 / song.bpm) * song.beats
}

export function clock(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
}

export function atLoop(bar: number, loop: { start: number; end: number } | null) {
  if (!loop || bar < loop.end) return bar
  return loop.start + (bar - loop.start) % (loop.end - loop.start)
}

type Cue<T> = (T & { at: number }) | { at: number; accent: boolean }

// Produce an inclusive/exclusive slice of notes and metronome ticks.
export function scheduledNotes<T extends { beat: number }>(
  song: Song<T>, from: number, to: number, loop: { start: number; end: number } | null, metronome: boolean,
): Cue<T>[] {
  const events: Cue<T>[] = []
  for (let i = Math.floor(from); i < to; i++) {
    const bar = song.bars[atLoop(i, loop)]
    if (!bar) break
    for (const hit of bar.hits) {
      const at = i + hit.beat / song.beats
      if (at >= from && at < to) events.push({ ...hit, at })
    }
    if (metronome) {
      for (let j = 0; j < song.beats; j++) {
        const at = i + j / song.beats
        if (at >= from && at < to) events.push({ at, accent: j === 0 })
      }
    }
  }
  return events
}
