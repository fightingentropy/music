import { Maximize2, Minimize2, Volume2 } from 'lucide-react'
import type { Chord } from './music'

export type BoardProps = {
  chord: Chord
  noteMode: boolean
  setNotes: (show: boolean) => void
  expanded?: boolean
  onExpand?: () => void
}

export function BoardHeading({chord, noteMode, setNotes, expanded, onExpand, action, onHear}: BoardProps & {
  action: string
  onHear: () => void
}) {
  const title = action + ' ' + chord.fullName
  const focus = expanded ? 'Exit focus mode' : 'Focus mode'
  return <div className="board-heading">
    <div className="chord-title">
      <strong>{chord.name}</strong><span>{chord.fullName}</span>
      <button className="icon-btn hear" title={title} aria-label={title} onClick={onHear}>
        <Volume2 size={19} />
      </button>
    </div>
    <div className="board-options">
      <div className="segments">
        <button aria-pressed={!noteMode} onClick={() => setNotes(false)}>Fingers</button>
        <button aria-pressed={noteMode} onClick={() => setNotes(true)}>Notes</button>
      </div>
      {onExpand && <>
        <span className="separator" />
        <button className="icon-btn expand" onClick={onExpand} title={focus} aria-label={focus}>
          {expanded ? <Minimize2 size={19} /> : <Maximize2 size={19} />}
        </button>
      </>}
    </div>
  </div>
}
