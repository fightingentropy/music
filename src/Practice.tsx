import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import {
  ChevronLeft, ChevronRight, Gauge, Metronome, Pause, Play, Repeat2,
  SkipBack, SkipForward, Volume1, Volume2, VolumeX,
} from 'lucide-react'
import { chords } from './music'
import { Menu, Range, type RangeSetter } from './controls'
import { Diagram } from './Guitar'
import { PianoDiagram } from './Piano'
import { pitch } from './instruments'
import { clock, pageAt, secondsPerBar } from './timing'
import type { Player } from './usePlayer'

const tabStrings = ['e', 'B', 'G', 'D', 'A', 'E']

function TabMeasure({ player, barIndex }: { player: Player; barIndex: number }) {
  const { index, position, song, seek, playing, preview } = player
  const bar = song.bars[barIndex]
  const current = barIndex === index
  const beat = (position - barIndex) * song.beats
  return <div className="measure" aria-current={current}>
    <button className="measure-name" title={'Play ' + bar.chord + ' · Bar ' + (barIndex+1)}
      onClick={() => seek(barIndex, true)}>{bar.chord}</button>
    <div className="staff">
      {tabStrings.map(label => <i key={label} />)}
      <div className="note-area">
        {current && <span className="playhead" style={{ left: (position - index) * 100 + '%' }} />}
        {bar.hits.map((hit, i) => {
          if ('keys' in hit) return null
          const active = current && (playing ? beat >= hit.beat && beat - hit.beat < 0.30 : hit === preview)
          const at = hit.beat / song.beats
          const label = `Bar ${barIndex + 1}, string ${6 - hit.string}, fret ${hit.fret}`
          return <button key={i} aria-label={label} title={label} aria-current={active}
            style={{ left: at * 100 + '%', top: (5 - hit.string) * 20 + '%' }}
            onClick={() => seek(barIndex + at, hit)}>{hit.fret}</button>
        })}
      </div>
    </div>
  </div>
}

function PianoRoll({ player, start, end, list }: {
  player: Player; start: number; end: number; list: React.RefObject<HTMLDivElement | null>
}) {
  const { song, index, position, seek, playing, preview } = player
  const bars = song.bars.slice(start, end)
  // Collapse unused pitches but keep each pitch on the same line across both bars.
  const pitches = bars.flatMap(bar => bar.hits.flatMap(hit => 'keys' in hit ? hit.keys.map(k => k.midi) : []))
  const rows = [...new Set(pitches)].sort((a, b) => b - a)
  return <div className="piano-roll" ref={list} style={{ '--rows': rows.length } as CSSProperties}>
    {bars.map((bar, i) => {
      const barIndex = i + start
      const current = index === barIndex
      const beat = (position - barIndex) * song.beats
      return <div className="measure" key={barIndex} aria-current={current}>
        <button className="measure-name" onClick={() => seek(barIndex, true)}>{bar.chord}</button>
        <div className="roll-grid" style={{'--beats': song.beats} as CSSProperties}>
          {current && <i className="playhead" style={{ left: (position - index) * 100 + '%' }}/>}
          {bar.hits.map((hit, hitIndex) => 'keys' in hit && hit.keys.map(key => {
            const name = pitch(key.midi, key.name)
            const active = current && (playing ? beat >= hit.beat && beat - hit.beat < hit.duration :
              preview && 'keys' in preview && preview.beat === hit.beat && preview.keys.includes(key))
            const startTime = hit.beat / song.beats
            return <button className="roll-note" key={hitIndex + '-' + key.midi} data-hand={key.hand}
              aria-label={`Bar ${barIndex + 1}, ${name}, ${key.hand} hand`} title={name} aria-current={!!active}
              style={{ left: startTime * 100 + '%', top: rows.indexOf(key.midi) / rows.length * 100 + '%',
                width: hit.duration / song.beats * 100 + '%' }}
              onClick={() => seek(barIndex + startTime, { ...hit, keys: [key] })}>{name}</button>
          }))}
        </div>
      </div>
    })}
  </div>
}

export function Progression({ player, left }: { player: Player; left:boolean }) {
  const { song, index, position, seek, playing, detail, setDetail } = player
  const piano = player.instrument === 'piano'
  const size = detail ? (piano ? 2 : 4) : 8
  const { start, end, section } = pageAt(song, index, size)
  const list = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const row = list.current!
    const card = row.children[index - start] as HTMLElement
    function reveal(smooth: boolean) {
      const rightEdge = card.offsetLeft + card.offsetWidth
      if (index === start || card.offsetLeft < row.scrollLeft || rightEdge + 60 > row.scrollLeft + row.clientWidth) {
        row.scrollTo({ left: card.offsetLeft - (index === start ? 0 : 22), behavior: smooth && index !== start ? 'smooth' : 'instant' })
      }
    }
    reveal(playing)
    let width = row.clientWidth
    const observer = new ResizeObserver(() => {
      if (row.clientWidth === width) return
      width = row.clientWidth
      reveal(false)
    })
    observer.observe(row)
    return () => observer.disconnect()
  }, [index, start, song, playing, detail])

  return <section className="progression" aria-label="Song chart">
    <div className="progression-heading">
      <h2>
        <button aria-label="Chord progression" aria-pressed={!detail} onClick={() => setDetail(false)}>Chord<span> progression</span></button>
        <span className="separator"/>
        <button aria-pressed={detail} onClick={() => setDetail(true)} title={piano ? 'Piano roll' : 'Guitar tablature'}
          aria-label={piano ? 'Piano roll' : 'Tabs'}>
          {piano ? <><span className="roll-prefix">Piano </span>roll</> : 'Tabs'}
        </button>
      </h2>
      <div className="page-controls">
        <Menu label="Song section" value={String(section.start)}
          options={song.sections.map(part => ({name:part.name, value:String(part.start), detail:clock(part.start * secondsPerBar(song))}))}
          onChange={v => seek(Number(v))} className="section-menu" />
        <span className="separator"/>
        <button disabled={start === 0} className="icon-btn" aria-label="Previous chord group" title="Previous chord group"
          onClick={() => seek(pageAt(song, start - 1, size).start)}><ChevronLeft size={20}/></button>
        <button disabled={end === song.bars.length} className="icon-btn" aria-label="Next chord group" title="Next chord group"
          onClick={() => seek(end)}><ChevronRight size={20}/></button>
      </div>
    </div>
    {detail && piano ? <PianoRoll player={player} start={start} end={end} list={list}/>
      : detail ? <div className="tab-chart">
      <div className="string-labels">{tabStrings.map(label => <b key={label}>{label}</b>)}</div>
      <div className="measures" ref={list}>
        {song.bars.slice(start, end).map((_, i) => <TabMeasure key={i+start} player={player} barIndex={i+start} />)}
      </div>
    </div> : <div className="chord-row" ref={list}>
      {song.bars.slice(start, end).map((bar, i) => {
        const active = start + i === index
        return <button className="chord-card" key={start+i}
          aria-current={active} title={chords[bar.chord].fullName + ' · Bar ' + (start+i+1)}
          aria-label={`${bar.chord}, bar ${start + i + 1}`} onClick={() => seek(start + i, true)}>
          <strong>{bar.chord}</strong>
          {piano ? <PianoDiagram name={bar.chord}/> : <Diagram chord={chords[bar.chord]} left={left}/>}
          {active && <span className="bar-fill" style={{ transform: `scaleX(${position-index})` }} />}
        </button>
      })}
    </div>}
  </section>
}

const speeds = [.25, .5, .65, .75, .85, 1, 1.25, 1.5]
export function Transport({ player, volume, setVolume, toggleMute }: {
  player: Player; volume:number; setVolume:RangeSetter; toggleMute:() => void
}) {
  const { song, position, step, toggle, seek, loop, setLoop, playing, speed, setSpeed, metronome, setMetronome } = player
  const time = clock(position * secondsPerBar(song))
  const length = clock(song.bars.length * secondsPerBar(song))
  const Volume = volume === 0 ? VolumeX : volume < .5 ? Volume1 : Volume2
  const unit = player.detail ? 'note' : 'chord'
  return <footer className="player">
    <div className="wrap">
      <div className="scrubber">
        <span>{time}</span>
        <div className="timeline">
          <Range label="Song position" value={position} max={song.bars.length} set={v => seek(v)} step={0.001}
            text={time + ' of ' + length}/>
          {song.sections.slice(1,-1).map(s => <i key={s.start}
            style={{left:(s.start / song.bars.length * 100) + '%'} as CSSProperties}/>)}
        </div>
        <span>{length}</span>
      </div>
      <div className="play-controls">
        <div className="timing">
          <Menu label="Playback speed" icon={<Gauge size={19}/>} value={String(speed)} className="speed"
            options={speeds.map(v => ({value:String(v), name:v+'×'}))} onChange={v => setSpeed(Number(v))} />
          <span className="separator"/>
          <button className="with-label" aria-label="Metronome" aria-pressed={metronome} title="Metronome (M)"
            onClick={() => setMetronome(!metronome)}><Metronome size={21}/><span>Metronome</span></button>
        </div>
        <div className="playback">
          <button className="skip icon-btn" onClick={() => step(-1)} aria-label={'Previous ' + unit} title={'Previous ' + unit + ' (←)'}>
            <SkipBack size={21} fill="currentColor"/></button>
          <button className="play" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'} title={playing ? 'Pause (Space)' : 'Play (Space)'}>
            {playing ? <Pause size={25} fill="currentColor" /> : <Play size={26} fill="currentColor" />}
          </button>
          <button className="skip icon-btn" onClick={() => step(1)} aria-label={'Next ' + unit} title={'Next ' + unit + ' (→)'}>
            <SkipForward size={21} fill="currentColor"/></button>
        </div>
        <div className="mix">
          <button className="with-label" aria-pressed={loop} aria-label="Loop section" onClick={() => setLoop(!loop)}
            title="Loop current section (L)"><Repeat2 size={21}/><span>Loop</span></button>
          <span className="separator"/>
          <div className="volume">
            <button className="icon-btn" aria-label={volume === 0 ? 'Unmute' : 'Mute'}
              title={volume === 0 ? 'Unmute' : 'Mute'} onClick={toggleMute}><Volume size={21}/></button>
            <Range label="Volume" value={volume} set={setVolume} text={Math.round(volume * 100) + '%'}/>
          </div>
        </div>
      </div>
    </div>
  </footer>
}
