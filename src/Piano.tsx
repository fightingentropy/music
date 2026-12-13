import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { audio } from './audio'
import { BoardHeading, type BoardProps } from './BoardHeading'
import { black, boundMidi, chordKeys, keyBindings, pitch, pitchNames, type Hands } from './instruments'
import { pianoChords } from './pianoMusic'
import { fallboard, pianoLayout } from './pianoLayout'
import { playChord } from './usePlayer'
import './piano.css'

// Black keys are offset slightly from the gaps so the backs of the white keys
// stay close to equal width, as on the real instrument.
function layout(first: number, last: number) {
  let count = 0
  const keys = Array.from({ length: last - first + 1 }, (_, i) => {
    const midi = first + i
    const offset = [0, -.105, 0, .105, 0, 0, -.135, 0, 0, 0, .135, 0][midi % 12]
    return { midi, sharp: black(midi), x: black(midi) ? count + offset : count++ }
  })
  return { keys, count }
}

const miniature = layout(57, 76)
export const PianoDiagram = memo(function PianoDiagram({name}: {name: string}) {
  const keys = pianoChords[name].keys.slice(1)
  const lit = (midi: number) => keys.some(k => k.midi === midi)
  return <span className="piano-diagram" aria-hidden="true">
    <svg viewBox={`0 0 ${miniature.count * 10} 50`}>
      {miniature.keys.map(({ sharp, midi, x }) => !sharp &&
        <rect key={midi} x={x * 10 + .6} y={1} width="8.8" height="48" rx="1.2" className={lit(midi) ? 'tone' : 'plain'} />)}
      {miniature.keys.map(({ sharp, midi, x }) => sharp &&
        <rect key={midi} x={x * 10 - 3.5} y={0} width="7" height="30" rx="1" className={lit(midi) ? 'tone' : 'sharp'} strokeWidth="1" />)}
    </svg>
    <span>{keys.map(key => key.name).join(' ')}</span>
  </span>
})

type PianoProps = BoardProps & {
  activeKeys?: ReadonlySet<number>
  hands: Hands
  setHands: (value: Hands) => void
  sustain: boolean
  setSustain: (value: boolean) => void
  mapped: boolean
}
const silentKeys = new Set<number>()

type Held = { midi: number; release: () => void }

function usePianoInput(mapped: boolean, sustain: boolean) {
  const held = useRef(new Map<string, Held>())
  const pedal = useRef(new Map<number, () => void>())
  const [pressed, setPressed] = useState<number[]>([])

  const releasePedal = useCallback(() => {
    for (const release of pedal.current.values()) release()
    pedal.current.clear()
  }, [])

  const lift = useCallback((id: string) => {
    const key = held.current.get(id)
    if (!key) return
    if (sustain) pedal.current.set(key.midi, key.release)
    else key.release()
    held.current.delete(id)
    setPressed(Array.from(held.current.values(), item => item.midi))
  }, [sustain])

  const press = useCallback((id: string, midi: number) => {
    if (held.current.get(id)?.midi === midi) return
    lift(id)
    void audio.unlock()
    const release = audio.piano(midi, undefined, .82, 6)
    held.current.set(id, { midi, release })
    setPressed(Array.from(held.current.values(), item => item.midi))
  }, [lift])

  useEffect(() => {
    if (!sustain) releasePedal()
  }, [sustain, releasePedal])

  useEffect(() => {
    const current = held.current
    function clear() {
      for (const key of current.values()) key.release()
      current.clear()
      setPressed([])
      releasePedal()
    }
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('blur', clear)
      clear()
    }
  }, [releasePedal, mapped])

  useEffect(() => {
    if (!mapped) return
    function down(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return
      if (event.target instanceof HTMLInputElement && event.target.type !== 'range') return
      if (document.querySelector('dialog[open]')) return
      const midi = boundMidi.get(event.key.toLowerCase())
      if (midi === undefined) return
      event.preventDefault()
      press(event.code, midi)
    }
    function up(event: KeyboardEvent) { lift(event.code) }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [mapped, press, lift])

  return { pressed, press, lift }
}

// Keep both hands visible without shifting the keyboard between every chord.
function alignKeys(el: HTMLDivElement, center: boolean) {
  if (el.scrollWidth <= el.clientWidth) return
  const markers = el.querySelectorAll<HTMLButtonElement>('[data-hand]')
  if (!markers.length) return
  const origin = el.getBoundingClientRect().left - el.scrollLeft
  const start = markers[0].getBoundingClientRect().left - origin
  const end = markers[markers.length - 1].getBoundingClientRect().right - origin
  const margin = Math.min(12, (el.clientWidth - (end - start)) / 2)
  const left = center ? (el.scrollWidth - el.clientWidth) / 2 : el.scrollLeft
  el.scrollLeft = Math.max(end - el.clientWidth + margin, Math.min(left, start - margin))
}

export function Piano({
  activeKeys = silentKeys, hands, setHands, sustain, setSustain, mapped, ...board
}: PianoProps) {
  const { chord, noteMode } = board
  const { pressed, press, lift } = usePianoInput(mapped, sustain)
  const [demo, setDemo] = useState<string>()
  const timer = useRef<number>(0)
  const surface = useRef<HTMLDivElement>(null)
  const keys = chordKeys(chord.name, hands)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  useLayoutEffect(() => {
    const el = surface.current!
    const observer = new ResizeObserver(() => alignKeys(el, true))
    observer.observe(el)
    observer.observe(el.firstElementChild!)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => alignKeys(surface.current!, false), [chord, hands])

  function demoChord() {
    playChord(chord, 'piano', hands)
    setDemo(chord.name)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setDemo(undefined), 650)
  }

  function toggleHand(hand: 'left'|'right') {
    audio.stop()
    const other = hand === 'left' ? 'right' : 'left'
    setHands(hands === other ? 'both' : other)
  }

  return <section className="board piano" aria-label="Interactive piano keyboard">
    <BoardHeading {...board} action="Play" onHear={demoChord}/>
    <div className="piano-case">
      <div className="piano-scroll" ref={surface}>
        <div className="keyboard"
          onPointerMove={event => {
            if (!event.buttons || !event.currentTarget.hasPointerCapture(event.pointerId)) return
            const key = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLButtonElement>('[data-midi]')
            if (key && event.currentTarget.contains(key)) press(String(event.pointerId), Number(key.dataset.midi))
            else lift(String(event.pointerId))
          }}
          onPointerUp={event => lift(String(event.pointerId))}
          onPointerCancel={event => lift(String(event.pointerId))}
          onLostPointerCapture={event => lift(String(event.pointerId))}>
          <div className="fallboard" aria-hidden="true">
            <i style={fallboard}/><i style={fallboard}/><i style={fallboard}/>
          </div>
          {pianoLayout.map(({ midi, sharp, bounds, surface }) => {
            const target = keys.find(k => k.midi === midi)
            const down = pressed.includes(midi) || activeKeys.has(midi) || Boolean(target && demo === chord.name)
            const name = target?.name ?? pitchNames[midi % 12]
            const label = pitch(midi, name)
            const binding = mapped ? keyBindings.get(midi)?.toUpperCase() : null
            return <button key={midi} data-midi={midi} data-hand={target?.hand}
              aria-label={label} aria-pressed={down} title={target ? `${label} · ${target.hand} hand, finger ${target.finger}` : label}
              className={'piano-key ' + (sharp ? 'ebony' : 'ivory')}
              style={bounds}
              onPointerDown={event => {
                if (event.button !== 0) return
                event.currentTarget.parentElement!.setPointerCapture(event.pointerId)
                press(String(event.pointerId), midi)
              }}
              onKeyDown={event => {
                if (event.key !== 'Enter' && event.key !== ' ') return
                event.preventDefault()
                if (!event.repeat) press('focus', midi)
              }}
              onKeyUp={event => { if (event.key === 'Enter' || event.key === ' ') lift('focus') }}
              onBlur={() => lift('focus')}
              onClick={event => {
                if (event.detail === 0) {
                  void audio.unlock()
                  audio.piano(midi, undefined, .82, .65)
                }
              }}>
              <span className="key-lever">
                <span className="key-surface" style={surface}/>
                {midi === 84 && <span className="key-surface" style={surface}/>}
                {binding && <kbd>{binding}</kbd>}
                <span className="key-face">
                  {target ? (noteMode ? name : target.finger) :
                    noteMode ? (midi % 12 === 0 ? label : name) : down ? name : ''}
                </span>
              </span>
            </button>
          })}
        </div>
      </div>
    </div>
    <div className="piano-footer">
      <div className="hands">
        {(['left','right'] as const).map(hand => <button key={hand} data-hand={hand}
          title={`Toggle ${hand} hand`} aria-pressed={hands === 'both' || hands === hand}
          onClick={() => toggleHand(hand)}><i/>{hand === 'left' ? 'Left' : 'Right'} hand</button>)}
      </div>
      <button className="pedal" aria-pressed={sustain} onClick={() => setSustain(!sustain)}
        title="Hold notes to the end of each bar">Sustain<span/></button>
    </div>
  </section>
}
