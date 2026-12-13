import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Check, ChevronDown, X } from 'lucide-react'

type MenuProps = {
  label: string
  value: string
  icon?: ReactNode
  options: { value: string; name: string; detail?: string }[]
  onChange: (value: string) => void
  className?: string
  side?: 'above' | 'below'
}

export function Menu({ value, icon, label, options, onChange, className='', side = 'above' }: MenuProps) {
  const [open, setOpen] = useState(false)
  const parent = useRef<HTMLDivElement>(null)
  const name = options.find(item => item.value === value)?.name
  useEffect(() => {
    if (!open) return
    function away(e: PointerEvent) {
      if (!parent.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', away)
    parent.current?.querySelector<HTMLElement>('[aria-current=true]')?.scrollIntoView({ block:'nearest' })
    return () => document.removeEventListener('pointerdown', away)
  }, [open])

  return <div className={`menu ${side} ${className}`} ref={parent}
    onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}
    onKeyDown={e => { if (e.key === 'Escape') setOpen(false) }}>
    <button className="menu-trigger" onClick={() => setOpen(!open)} aria-expanded={open}
      aria-label={label + ', ' + name} title={label}>{icon}{name}<ChevronDown size={15} /></button>
    {open && <div className="choices">
      <h3>{label}</h3>
      {options.map(item => <button key={item.value} aria-current={item.value === value}
        onClick={() => { onChange(item.value); setOpen(false) }}>
        {item.name}{item.detail && <small>{item.detail}</small>}{item.value === value && <Check size={16} />}
      </button>)}
    </div>}
  </div>
}

export function Modal({ children, title, close, className = '' }: {
  children: ReactNode; title: string; close: () => void; className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} aria-label={title} onCancel={close}
    className={className} onClick={event => { if (event.target === ref.current) close() }}>
    <div className="dialog-content">
      <div className="dialog-heading">
        <h2>{title}</h2>
        <button aria-label="Close" className="icon-btn" onClick={close}><X size={21} /></button>
      </div>
      {children}
    </div>
  </dialog>
}

export type RangeSetter = (value: number, dragStart?: number) => void

export function Range({ value, set, label, min=0, max=1, step=0.01, text }: {
  value:number; set:RangeSetter; label:string; min?:number; max?:number; step?:number; text?:string
}) {
  const dragStart = useRef<number>(undefined)
  function endDrag() { dragStart.current = undefined }
  return <input aria-label={label} type="range" min={min} max={max} step={step} value={value}
    onPointerDown={() => { dragStart.current = value }}
    onPointerUp={endDrag} onPointerCancel={endDrag} onBlur={endDrag} onKeyDown={endDrag}
    onChange={event => set(event.currentTarget.valueAsNumber, dragStart.current)} aria-valuetext={text}
    style={{'--value': (value - min) / (max - min) * 100 + '%'} as CSSProperties} />
}

export function Segments({ options, value, set }: { options: string[]; value: string; set: (value: string) => void }) {
  return <div className="segments">
    {options.map(option => <button key={option} onClick={() => set(option)} aria-pressed={option === value}>
      {option}
    </button>)}
  </div>
}
