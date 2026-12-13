import { useState } from 'react'
import { audio } from './audio'
import { ChevronDown, Heart, Metronome, Music2, Search, X } from 'lucide-react'
import { chords, songs, type Song, type Chord } from './music'
import { Diagram } from './Guitar'
import { PianoDiagram } from './Piano'
import { pianoChords } from './pianoMusic'
import type { Hands, Instrument } from './instruments'
import { Segments } from './controls'
import { playChord } from './usePlayer'
import { clock, secondsPerBar } from './timing'

function Cover({song}: {song: Song}) {
  const i = songs.indexOf(song)
  return <span className="cover" aria-hidden="true" style={{backgroundPosition: `${i % 3 * 50}% ${i >= 3 ? 100 : 0}%`}} />
}

function Level({song}: {song: Song}) {
  return <span className="level"><i className={song.difficulty}><i/><i/><i/></i>{song.difficulty}</span>
}

type LikeProps = { favorites: string[]; favorite: (song: Song) => void }
function Like({song, favorites, favorite}: LikeProps & {song: Song}) {
  const liked = favorites.includes(song.id)
  const title = liked ? 'Remove from favorites' : 'Add to favorites'
  return <button className="like icon-btn" aria-label={title} title={title} aria-pressed={liked}
    onClick={() => favorite(song)}><Heart size={22} fill={liked ? 'currentColor' : 'none'} /></button>
}

export function SongHeading({song, change, ...likes}: LikeProps & { song:Song; change:() => void }) {
  return <div className="song-heading">
    <Cover song={song} />
    <div className="song-info">
      <h1>{song.title}</h1>
      <div className="song-meta">
        <span className="artist">{song.artist}</span><i/>
        <Level song={song} /><i/>
        <span><Metronome size={16}/>{song.bpm} BPM</span><i/>
        <span><Music2 size={15}/>{song.key}</span>
      </div>
    </div>
    <div className="song-actions">
      <Like {...likes} song={song}/>
      <button className="outline change" onClick={change} aria-label="Change song"><span>Change song</span><ChevronDown size={16}/></button>
    </div>
  </div>
}

function SearchBox({ value, set, placeholder }: { value: string; set:(value:string) => void; placeholder:string }) {
  return <div className="search">
    <Search size={18}/>
    <input aria-label={placeholder} placeholder={placeholder} value={value} onChange={e => set(e.target.value)} />
    {value && <button className="icon-btn" onClick={() => set('')} aria-label="Clear search"><X size={15}/></button>}
  </div>
}

export function Songs({ pick, ...likes }: LikeProps & { pick: (song:Song) => void }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All songs')
  const normalize = (t:string) => t.toLowerCase().replaceAll(/[’']/g, '').trim()
  const filtered = songs.filter(s => normalize(s.title + ' ' + s.artist).includes(normalize(query))
    && (filter === 'All songs' || likes.favorites.includes(s.id)))
  return <section className="library">
    <h1>Song library</h1>
    <div className="filters">
      <Segments options={['All songs', 'Favorites']} value={filter} set={setFilter}/>
      <SearchBox value={query} set={setQuery} placeholder="Search songs or artists"/>
    </div>
    <div className="song-grid">
      {filtered.map(song => <article className="song" key={song.id}>
        <button onClick={() => pick(song)}>
          <Cover song={song}/>
          <span className="song-description">
            <strong>{song.title}</strong>
            <span>{song.artist}</span>
            <span className="song-meta"><Level song={song}/><i/>{song.bpm} BPM<i/>{clock(song.bars.length*secondsPerBar(song))}</span>
          </span>
        </button>
        <Like {...likes} song={song}/>
      </article>)}
    </div>
    {!filtered.length && <p className="empty">{query ? 'No matching songs. Try another title or artist.' : 'Tap the heart on a song to save it here.'}</p>}
  </section>
}

export function Chords({active, left, pick, instrument, hands}: {
  active:Chord; left:boolean; pick: (chord:Chord) => void; instrument:Instrument; hands:Hands
}) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All')
  const filtered = Object.values(chords).filter(chord => {
    const name = chord.name
    const matches = filter === 'All' || (filter === 'Major' && name.length === 1) ||
      (filter === 'Minor' && name.endsWith('m')) || (filter === '7th' && name.endsWith('7')) ||
      (filter === 'Other' && /sus|add/.test(name))
    return matches && (chord.name + ' ' + chord.fullName).toLowerCase().includes(query.trim().toLowerCase())
  })
  return <section className="chord-library">
    <p className="tip"><b>{active.name}</b>{instrument === 'piano' ? pianoChords[active.name].tip : active.tip}</p>
    <div className="filters">
      <Segments value={filter} set={setFilter} options={['All','Major','Minor','7th','Other']} />
      <SearchBox value={query} set={setQuery} placeholder="Search chords"/>
    </div>
    <div className="chord-grid">
      {filtered.map(chord =>
        <button className="chord-card" key={chord.name} onClick={() => {
          audio.stop()
          pick(chord)
          playChord(chord, instrument, hands)
        }}
          aria-current={chord === active} title={chord.fullName}>
          <strong>{chord.name}</strong>
          {instrument === 'piano' ? <PianoDiagram name={chord.name}/> : <Diagram chord={chord} left={left}/>}
        </button>)}
    </div>
    {!filtered.length && <p className="empty">No matching chords. Try another chord or filter.</p>}
  </section>
}
