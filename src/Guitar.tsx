import { memo, useEffect, useRef, useState, type CSSProperties } from 'react'
import { BoardHeading, type BoardProps } from './BoardHeading'
import type { Chord } from './music'
import { audio } from './audio'
import { playChord } from './usePlayer'
import './guitar.css'

const tuning = ['E', 'A', 'D', 'G', 'B', 'e']
const notes = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B']
const noteAt = (s: number, fret: number) => notes[([4,9,2,7,11,4][s] + fret) % 12]
const stringIndices = [5, 4, 3, 2, 1, 0]
const frets = Array.from({length: 12}, (_, i) => i+1)
const fretWidth = (i: number) => Math.pow(2, (1 - i) / 12)
const columns = [...frets.map(f => 'minmax(0, ' + fretWidth(f) + 'fr)'), '0.22fr'].join(' ')

export const Diagram = memo(function Diagram({ chord, left = false }: { chord: Chord; left?: boolean }) {
  const rows = Math.max(4, ...chord.frets)
  const height = 52 / rows
  return <svg className="diagram" viewBox="0 0 72 70" fill="none" aria-hidden="true">
    <g stroke="currentColor" strokeWidth="1">
      {stringIndices.map(s => <path key={s} d={`M${6 + s * 12} 14v52`} />)}
      {Array.from({length: rows + 1}, (_, i) =>
        <path key={i} d={`M5.5 ${14 + height * i}h61`} strokeWidth={i === 0 ? 2.4 : 1} />)}
    </g>
    <g className="diagram-dots">
      {chord.frets.map((fret, s) => {
        const x = 6 + (left ? 5-s : s) * 12
        if (fret > 0) return <circle key={s} cx={x} cy={14 + height * (fret - 0.5)} r="4.5" fill="currentColor" />
        return fret === 0
          ? <circle key={s} cx={x} cy={5} r={2.5} strokeWidth={1.25} stroke="currentColor" />
          : <path key={s} d={`M${x-2.2} 2.8l4.4 4.4m0-4.4-4.4 4.4`} stroke="currentColor" strokeWidth={1.35} strokeLinecap="round" />
      })}
    </g>
  </svg>
})

export const Guitar = memo(function Guitar({
  chord, activeStrings = 0, noteMode, setNotes, expanded, onExpand, left,
}: BoardProps & { activeStrings?: number; left: boolean }) {
  const [plucked, setPlucked] = useState<number | null>(null)
  const [strum, setStrum] = useState(false)
  const timer = useRef<number>(0)
  const mousePluck = useRef(false)
  const dragString = useRef<number | null>(null)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  function showPluck(note: number | null) {
    setPlucked(note)
    setStrum(note === null)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      setPlucked(null)
      setStrum(false)
    }, 440)
  }

  function pick(s: number, fret: number) {
    void audio.unlock()
    audio.pluck(s, fret)
    showPluck(s * 13 + fret)
  }

  return <section className={`board ${left ? 'lefty' : ''}`} aria-label="Interactive guitar fretboard">
    <BoardHeading {...{chord, noteMode, setNotes, expanded, onExpand}} action="Strum"
      onHear={() => { playChord(chord); showPluck(null) }}/>
    <div className="instrument-scroll" dir={left ? 'rtl' : 'ltr'}>
      <div className="instrument" dir="ltr" style={{'--columns': columns} as CSSProperties}>
        <div className="neck">
          <div className="wood">
            {frets.map(fret => <div className="fret" key={fret}>
              { [3, 5, 7, 9].includes(fret) && <i className="inlay" /> }
              {fret === 12 && <><i className="inlay" /><i className="inlay" /></>}
            </div>)}
          </div>
          <div className="nut" />
          {stringIndices.map(s => {
            const finger = chord.fingers[s]
            const target = chord.frets[s]
            const active = !!(activeStrings & 1 << s) || (strum && target >= 0)
            const manual = plucked !== null && Math.floor(plucked / 13) === s ? plucked % 13 : null
            const soundingFret = manual ?? (active ? target : null)
            const thickness = [6.5, 5.5, 4.5, 3.1, 2.4, 1.65][s]
            return <div key={s} className={`string-row ${soundingFret !== null ? 'sounding' : ''}`}
              style={{ '--gauge': thickness + 'px' } as CSSProperties}>
              <div className={`wire ${s < 4 ? 'wound' : ''}`} />
              <button className="open-string" onClick={() => pick(s, 0)}
                aria-label={`Play open ${tuning[s]} string ${6 - s}`}>
                <b>{tuning[s]}</b>
                <span className={`open-symbol ${soundingFret === 0 ? 'ring plucked' : target === 0 ? 'ring' : ''}`}>
                  {soundingFret !== 0 && target < 0 ? '×' : ''}
                </span>
              </button>
              <div className="positions" onPointerLeave={() => { dragString.current = null }}>
                {frets.map(f => {
                  const isHeld = f === target
                  const note = noteAt(s, f)
                  return <button key={f}
                    aria-label={`${note}, string ${6 - s}, fret ${f}${isHeld ? ', finger ' + finger : ''}`}
                    onPointerDown={event => {
                      mousePluck.current = event.pointerType === 'mouse' && event.button === 0
                      if (!mousePluck.current) return
                      dragString.current = s
                      pick(s, f)
                    }}
                    onPointerEnter={event => {
                      if (event.buttons === 1 && event.pointerType === 'mouse' && dragString.current !== s) {
                        dragString.current = s
                        pick(s, f)
                      }
                    }}
                    onClick={event => {
                      if (event.detail === 0 || !mousePluck.current) pick(s, f)
                    }}>
                    <span className={`marker ${isHeld ? 'held' : ''} ${soundingFret === f ? 'plucked' : ''}`}>
                      {isHeld && !noteMode ? finger : note}
                    </span>
                  </button>
                })}
              </div>
            </div>
          })}
        </div>
        <div className="fret-labels" aria-hidden="true">{frets.map(f => <span key={f}>{f}</span>)}</div>
      </div>
    </div>
  </section>
})
