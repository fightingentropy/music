import { useCallback, useEffect, useRef, useState } from 'react'
import { AudioLines, ChevronLeft, Guitar as GuitarIcon, Keyboard, LibraryBig, Piano as PianoIcon, CirclePlay, Settings as SettingsIcon } from 'lucide-react'
import { audio } from './audio'
import { songs, chords, type Song } from './music'
import { Guitar } from './Guitar'
import { Piano } from './Piano'
import { boundMidi, type Instrument, type Hands } from './instruments'
import { Chords, SongHeading, Songs } from './Library'
import { Progression, Transport } from './Practice'
import { Settings, Tuner } from './Tools'
import { usePlayer } from './usePlayer'

type Page = 'Practice' | 'Songs' | 'Chords'
type Tool = 'tuner' | 'settings' | null

function usePreference<T,>(key: string, initial: T) {
  const storageKey = 'fretline.' + key
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(storageKey)
      if (raw != null) return JSON.parse(raw)
    } catch { /* Local storage is optional. */ }
    return initial
  })
  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(value)) } catch { /* Private browsing. */ }
  }, [storageKey, value])
  return [value, setValue] as const
}

function ChordIcon() {
  return <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round">
    <path d="M4 3v18M12 3v18M20 3v18M3 5h18M3 12h18M3 19h18"/>
    <circle cx={4} cy={8.5} r={1.8} fill="currentColor"/><circle cx={12} cy={15.5} r={1.8} fill="currentColor"/>
  </svg>
}

export default function App() {
  const [page, setPage] = useState<Page>('Practice')
  const [tool, setTool] = useState<Tool>(null)
  const [expanded, setExpanded] = useState(false)
  const [selected, setSelected] = useState(chords.Am)
  const libraryBoard = useRef<HTMLDivElement>(null)
  const [songId, setSongId] = usePreference('song', songs[0].id)
  const [instrument, setInstrument] = usePreference<Instrument>('instrument', 'guitar')
  const isPiano = instrument === 'piano'
  const [hands, setHands] = useState<Hands>('both')
  const [mapped, setMapped] = useState(false)
  const [sustain, setSustain] = usePreference('sustain', false)
  const [favorites, setFavorites] = usePreference<string[]>('favorites', [])
  const [guitarNotes, setGuitarNotes] = usePreference('notes', false)
  const [pianoNotes, setPianoNotes] = usePreference('pianoNotes', false)
  const [left, setLeft] = usePreference('left', false)
  const [level, setLevel] = usePreference('volume', 0.8)
  // Older versions stored zero for mute, with no saved level to restore.
  const [muted, setMuted] = usePreference('muted', level === 0)
  const unmutedLevel = level > 0 ? level : 0.8
  const volume = muted ? 0 : unmutedLevel
  function setVolume(value: number, dragStart?: number) {
    if (value > 0) setLevel(value)
    else if (dragStart) setLevel(dragStart)
    setMuted(value === 0)
  }
  const song = songs.find(option => option.id === songId) ?? songs[0]
  const player = usePlayer(song, instrument, hands, sustain)
  const active = chords[song.bars[player.index].chord]
  const board = {
    noteMode: isPiano ? pianoNotes : guitarNotes,
    setNotes: isPiano ? setPianoNotes : setGuitarNotes,
  }
  const piano = {hands, setHands, mapped, sustain, setSustain}
  const mixer = { volume, setVolume }
  const { toggle, step, setLoop, setMetronome } = player
  useEffect(() => { audio.setVolume(volume) }, [volume])
  useEffect(() => {
    if (isPiano) audio.preparePiano()
    document.title = 'Fretline — ' + (isPiano ? 'Piano' : 'Guitar') + ' practice'
  }, [isPiano])

  function changeInstrument(next: Instrument) {
    if (instrument === next) return
    audio.stop()
    setInstrument(next)
  }
  const onExpand = useCallback(() => {
    setExpanded(v => !v)
    window.scrollTo(0, 0)
  }, [])

  useEffect(() => {
    if (page !== 'Practice' || tool) return
    function shortcut(e: KeyboardEvent) {
      if (e.altKey || e.metaKey || e.ctrlKey || e.repeat) return
      const key = e.key.toLowerCase()
      if (isPiano && mapped && boundMidi.has(key)) return
      if (e.target instanceof HTMLInputElement && key.startsWith('arrow')) return
      if (e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible') && key === ' ') return
      if (key === ' ') toggle()
      else if (key === 'arrowright') step(1)
      else if (key === 'arrowleft') step(-1)
      else if (key === 'l') setLoop(v => !v)
      else if (key === 'm') setMetronome(v => !v)
      else if (key === 'f') onExpand()
      else if (key === 'escape') setExpanded(false)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [page, tool, step, toggle, onExpand, setLoop, setMetronome, isPiano, mapped])

  function navigate(next: Page) {
    if (next === page) return
    player.pause()
    if (next === 'Chords') setSelected(active)
    setPage(next)
    window.scrollTo(0, 0)
  }
  function pick(song: Song) {
    if (song.id !== songId) {
      player.seek(0)
      player.setLoop(false)
      setSongId(song.id)
    }
    navigate('Practice')
  }
  function favorite(song: Song) {
    setFavorites(list => list.includes(song.id) ? list.filter(id => id !== song.id) : [...list, song.id])
  }

  return <div className={`app ${expanded ? 'focused' : ''}`}>
    {!expanded && <header className="site-header">
      <div className="wrap header-inner">
        <div className="brand-group">
          {import.meta.env.BASE_URL === '/music/' &&
            <a className="subjects" href="/" aria-label="All subjects" title="All subjects"><ChevronLeft size={20}/></a>}
          <button className="brand" onClick={() => navigate('Practice')}><img src={import.meta.env.BASE_URL + 'pick.svg'} alt=""/>Fretline</button>
        </div>
        <nav aria-label="Main">
          {(['Practice', 'Songs', 'Chords'] as const).map((name, i) =>
            <button key={name} aria-current={page === name ? 'page' : undefined} onClick={() => navigate(name)}>
              {[<CirclePlay size={18}/>, <LibraryBig size={19}/>, <ChordIcon/>][i]}{name}
            </button>)}
        </nav>
        <div className="tools">
          <div className="segments instrument-switch" role="group" aria-label="Instrument">
            <button aria-pressed={!isPiano} onClick={() => changeInstrument('guitar')}><GuitarIcon size={16}/>Guitar</button>
            <button aria-pressed={isPiano} onClick={() => changeInstrument('piano')}><PianoIcon size={16}/>Piano</button>
          </div>
          <span className="separator"/>
          {isPiano ?
            <button className="outline key-map" aria-label="Key map" aria-pressed={mapped} title="Play piano with computer keys"
              onClick={() => { if (page === 'Songs') navigate('Practice'); setMapped(!mapped) }}><Keyboard size={18}/><span>Key map</span></button> :
            <button className="outline" aria-label="Tuner" title="Guitar tuner" onClick={() => { player.pause(); setTool('tuner') }}><AudioLines size={18}/><span>Tuner</span></button>}
          <button className="icon-btn" aria-label="Settings" title="Settings" onClick={() => setTool('settings')}><SettingsIcon size={21}/></button>
        </div>
      </div>
    </header>}
    {page === 'Practice' && <>
      <main className="wrap practice">
        {!expanded && <SongHeading song={song} change={() => navigate('Songs')} {...{favorites, favorite}}/>}
        {isPiano
          ? <Piano {...board} {...piano} chord={active} activeKeys={player.activeKeys} expanded={expanded} onExpand={onExpand}/>
          : <Guitar {...board} left={left} chord={active} activeStrings={player.activeStrings} expanded={expanded} onExpand={onExpand}/>}
        <Progression player={player} left={left}/>
      </main>
      <Transport player={player} {...mixer} toggleMute={() => setMuted(value => !value)} />
    </>}
    {page === 'Songs' && <main className="wrap"><Songs {...{pick, favorites, favorite}}/></main>}
    {page === 'Chords' && <main className="wrap library">
      <h1>Chord library</h1>
      <div ref={libraryBoard}>
        {isPiano ? <Piano {...board} {...piano} chord={selected}/> : <Guitar {...board} left={left} chord={selected}/>}
      </div>
      <Chords pick={chord => {
        setSelected(chord)
        const board = libraryBoard.current
        if (board && board.getBoundingClientRect().top < 0) board.scrollIntoView({ block: 'start' })
      }} left={left} active={selected} instrument={instrument} hands={hands}/>
    </main>}
    {tool === 'tuner' && <Tuner close={() => setTool(null)}/>}
    {tool === 'settings' && <Settings close={() => setTool(null)} {...board} {...mixer} left={left} setLeft={setLeft}
      piano={isPiano} mapped={mapped} setMapped={setMapped}/>}
  </div>
}
