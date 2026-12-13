import { useEffect, useRef, useState } from 'react'
import { AudioLines, Mic, Square } from 'lucide-react'
import { audio } from './audio'
import { listenForPitch } from './pitch'
import { Modal, Range, Segments, type RangeSetter } from './controls'

const strings = ['E2', 'A2', 'D3', 'G3', 'B3', 'E4']
const frequencies = [82.407, 110, 146.832, 195.998, 246.942, 329.628]

export function Tuner({ close }: { close: () => void }) {
  const [reference, setReference] = useState<number|null>(null)
  const [hz, setHz] = useState<number|null>(null)
  const [error, setError] = useState('')
  const [listening, setListening] = useState(false)
  const stop = useRef<(() => void) | undefined>(undefined)
  useEffect(() => () => { stop.current?.(); audio.stop() }, [])

  function toggleMic() {
    if (listening) {
      stop.current?.()
      setListening(false)
      setHz(null)
    } else {
      audio.stop()
      setError('')
      setReference(null)
      setListening(true)
      stop.current = listenForPitch(setHz, message => {
        setError(message)
        setListening(false)
        setHz(null)
      })
    }
  }
  function play(s: number) {
    if (listening) toggleMic()
    setError('')
    audio.stop()
    void audio.unlock()
    audio.pluck(s, 0)
    setReference(s)
  }
  const cents = frequencies.map(freq => hz ? Math.round(1200 * Math.log2(hz / freq)) : 0)
  const active = hz ? cents.reduce((best, n, s) => Math.abs(n) < Math.abs(cents[best]) ? s : best, 0) : reference
  const offset = active === null ? 0 : cents[active]
  const tuned = Math.abs(offset) <= 5
  const status = !hz ? (listening ? 'Pluck one string at a time' : 'Standard tuning') :
    tuned ? 'In tune' : Math.abs(offset) + ' cents ' + (offset < 0 ? 'flat · Tune up' : 'sharp · Tune down')
  return <Modal close={close} title="Guitar tuner" className="tuner">
    <div className={hz && tuned ? 'readout tuned' : 'readout'}>
      <div>{active === null ? <AudioLines size={38}/> : strings[active]}</div>
      <span>{active === null ? status : (hz ?? frequencies[active]).toFixed(1) + ' Hz'}</span>
      <div className="scale"><i style={{ left: Math.min(100, Math.max(0, 50 + offset)) + '%' }} /></div>
      <p>{active !== null ? status : listening ? 'Listening…' : 'Select a reference note'}</p>
    </div>
    <div className="tuner-notes">
      {strings.map((name, i) => <button key={name} aria-label={'Play ' + name} aria-pressed={active === i}
        onClick={() => play(i)}>{name}</button>)}
    </div>
    <button className="primary" onClick={toggleMic}>{listening ? <Square size={15} fill="currentColor"/> : <Mic size={18}/>}
      {listening ? 'Stop listening' : 'Use microphone'}</button>
    <p className="help" role="status">{error || 'Tap a string to tune by ear, or use your microphone for automatic tuning. Audio stays on this device.'}</p>
  </Modal>
}

export type Preferences = {
  piano:boolean; mapped:boolean; setMapped:(value:boolean) => void
  left:boolean; setLeft:(left:boolean) => void
  noteMode:boolean; setNotes:(show:boolean) => void
  volume:number; setVolume:RangeSetter
}

export function Settings({close, left, setLeft, noteMode, setNotes, volume, setVolume, piano, mapped, setMapped}: Preferences & {close:() => void}) {
  return <Modal title="Practice settings" close={close}>
    {piano ?
      <div className="setting">Computer keys<Segments value={mapped ? 'On' : 'Off'} set={v => setMapped(v === 'On')} options={['Off','On']} /></div> :
      <div className="setting">Playing hand<Segments value={left ? 'Left' : 'Right'} set={v => setLeft(v === 'Left')} options={['Right','Left']} /></div>}
    <div className="setting">{piano ? 'Piano' : 'Fretboard'} labels<Segments value={noteMode ? 'Notes' : 'Fingers'} set={v => setNotes(v === 'Notes')} options={['Fingers','Notes']} /></div>
    <div className="setting">Volume<Range label="Master volume" value={volume} set={setVolume} /></div>
    <h3>Keyboard shortcuts</h3>
    {['Play or pause','Previous or next chord or note','Loop section','Metronome','Focus mode'].map((label, i) =>
      !(piano && mapped && i >= 3) && <div className="shortcut" key={label}>{label}<kbd>{['Space','←  →','L','M','F'][i]}</kbd></div>)}
    <p className="help">{piano
      ? 'Fingers 1–5 run from thumb to little finger on each hand. Use the hand controls to practice either part. Turn on Key map to play the labeled keys on your computer.'
      : 'Fingers 1–4 run from index to little finger. Play open strings marked with a ring and skip strings marked ×. In Tabs, numbers show frets. Tap a number to hear it.'}</p>
  </Modal>
}
