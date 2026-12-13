import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { audio } from './audio'
import { chords, type Chord, type Song } from './music'
import { chordKeys, heldAt, scoreFor, type NoteEvent, type Instrument, type Hands } from './instruments'
import type { PianoKey } from './pianoMusic'
import { adjacentNote, atLoop, scheduledNotes, secondsPerBar, sectionAt } from './timing'

function strike(keys: PianoKey[], when: number, velocity: number, length: number) {
  for (const key of keys) {
    const energy = velocity * (key.hand === 'left' ? 0.88 : 1)
    audio.piano(key.midi, when, energy, length)
  }
}

export function playChord(chord: Chord, instrument: Instrument = 'guitar', hands: Hands = 'both') {
  void audio.unlock()
  const now = audio.now()
  if (instrument === 'piano') {
    strike(chordKeys(chord.name, hands), now, .72, 1.6)
  } else {
    chord.frets.forEach((fret, string) => {
      if (fret >= 0) audio.pluck(string, fret, now + string * 0.018, 0.74)
    })
  }
}

export function usePlayer(source: Song, instrument: Instrument, hands: Hands, sustain: boolean) {
  const song = useMemo(() => scoreFor(source, instrument, hands), [source, instrument, hands])
  const [position, setPosition] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [detail, setDetail] = useState(false)
  const [preview, setPreview] = useState<NoteEvent | null>(null)
  const [speed, setSpeed] = useState(1)
  const [loop, setLoop] = useState(false)
  const [metronome, setMetronome] = useState(false)
  const [revision, restart] = useState(0)
  const cursor = useRef(0)
  const duration = secondsPerBar(song) / speed
  const index = Math.min(Math.floor(position), song.bars.length - 1)
  const bar = song.bars[index]
  useEffect(() => setPreview(null), [song])

  const pause = useCallback(() => {
    setPlaying(false)
    audio.stop()
  }, [])

  const seek = useCallback((value: number, audition: boolean | NoteEvent = false) => {
    const next = Math.max(0, Math.min(value, song.bars.length))
    audio.stop()
    cursor.current = next
    setPosition(next)
    setPreview(null)
    restart(value => value + 1)
    if (next === song.bars.length) setPlaying(false)
    else if (audition && !playing) {
      if (audition === true) playChord(chords[song.bars[Math.floor(next)].chord], instrument, hands)
      else {
        setPreview(audition)
        void audio.unlock()
        if ('keys' in audition) strike(audition.keys, audio.now(), .75, 1.1)
        else audio.pluck(audition.string, audition.fret)
      }
    }
  }, [song, playing, instrument, hands])

  const toggle = useCallback(() => {
    if (playing) return pause()
    setPreview(null)
    void audio.unlock()
    if (cursor.current >= song.bars.length) seek(0)
    setPlaying(true)
  }, [playing, song, pause, seek])

  useEffect(() => {
    if (!playing) return
    const start = cursor.current
    const origin = audio.now() + 0.025
    const repeat = loop ? sectionAt(song, start) : null
    let scheduled = start
    for (const { key, velocity, beatsLeft } of heldAt(song, start, sustain)) {
      const seconds = beatsLeft * duration / song.beats
      if (seconds > .08) strike([key], origin, velocity * .8, seconds)
    }

    // The same fractional bar stays selected when changing instruments or tempo.
    function tick() {
      const now = audio.now()
      const current = Math.max(start, start + (now - origin) / duration)
      const next = current + 0.11 / duration
      const from = Math.max(scheduled, current - 0.035 / duration)
      for (const cue of scheduledNotes(song, from, next, repeat, metronome)) {
        const when = origin + (cue.at - start) * duration
        if ('accent' in cue) audio.click(cue.accent, when)
        else if ('keys' in cue) {
          const hold = sustain ? song.beats - cue.beat : cue.duration
          strike(cue.keys, when, cue.velocity, hold * duration / song.beats)
        } else audio.pluck(cue.string, cue.fret, when, cue.velocity)
      }
      scheduled = next
      cursor.current = Math.min(atLoop(current, repeat), song.bars.length)
      setPosition(cursor.current)
      if (cursor.current >= song.bars.length) setPlaying(false)
    }

    tick()
    const timer = window.setInterval(tick, 25)
    return () => {
      window.clearInterval(timer)
      audio.stop()
    }
  }, [playing, song, duration, revision, loop, metronome, sustain])

  const step = useCallback((change: number) => {
    if (detail) {
      const next = adjacentNote(song, cursor.current, change)
      if (next) seek(next.position, next.hit)
      return
    }
    const active = Math.min(Math.floor(cursor.current), song.bars.length - 1)
    seek(Math.max(0, Math.min(song.bars.length - 1, active + change)), true)
  }, [seek, song, detail])

  const beat = (position - index) * song.beats
  let activeStrings = 0
  const activeKeys = new Set<number>()
  if (detail && preview && 'keys' in preview && !playing) {
    preview.keys.forEach(k => activeKeys.add(k.midi))
  }
  // Keep just the pressed keys lit. Notes ringing under the pedal can sustain beyond them.
  for (const hit of bar.hits) {
    const length = 'keys' in hit ? hit.duration : 0.30
    const lit = playing ? beat >= hit.beat && beat - hit.beat < length : detail && hit === preview
    if (!lit) continue
    if ('keys' in hit) hit.keys.forEach(k => activeKeys.add(k.midi))
    else activeStrings |= 1 << hit.string
  }

  return {
    song, instrument, hands, position, index, activeStrings, activeKeys, playing, toggle, pause, seek, step,
    detail, setDetail, preview, metronome, setMetronome, loop, setLoop, speed, setSpeed,
  }
}

export type Player = ReturnType<typeof usePlayer>
