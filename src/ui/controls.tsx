// Small shared studio UI primitives.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { OutputAspect } from '../studio/session.ts'

export interface SegOption<T extends string> {
  id: T
  label: ReactNode
  disabled?: boolean
  title?: string
}

export function Segmented<T extends string>(p: { value: T; options: SegOption<T>[]; onChange(v: T): void; label: string; disabled?: boolean; small?: boolean }) {
  return (
    <div className={'segmented' + (p.small ? ' small' : '')} role="radiogroup" aria-label={p.label}>
      {p.options.map((o) => (
        <button
          key={o.id}
          role="radio"
          aria-checked={p.value === o.id}
          disabled={p.disabled || o.disabled}
          title={o.title}
          onClick={() => p.onChange(o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Section(p: { title: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={'panelSection' + (p.className ? ' ' + p.className : '')}>
      <div className="sectionHead">
        <h3>{p.title}</h3>
        {p.aside}
      </div>
      {p.children}
    </section>
  )
}

export function PageHeader(p: { title: string; subtitle?: ReactNode; children?: ReactNode }) {
  return (
    <header className="pageHeader">
      <div>
        <h1>{p.title}</h1>
        {p.subtitle ? <p>{p.subtitle}</p> : null}
      </div>
      {p.children ? <div className="pageActions">{p.children}</div> : null}
    </header>
  )
}

/** A box with the output aspect ratio, centred and as large as the area allows. */
export function ProgramFrame({ aspect, children, className }: { aspect: OutputAspect; children: ReactNode; className?: string }) {
  return (
    <div className="programArea">
      <div className={'programFrame' + (aspect === '9:16' ? ' portrait' : ' landscape') + (className ? ' ' + className : '')}>{children}</div>
    </div>
  )
}

export function useToast(): [ReactNode, (msg: string) => void] {
  const [msg, setMsg] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const notify = useCallback((m: string) => {
    setMsg(m)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setMsg(null), 3200)
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])
  return [
    <div className="studioToast" role="status" hidden={!msg} key="toast">
      {msg}
    </div>,
    notify,
  ]
}

export const clockText = (ms: number): string => {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${String(m).padStart(2, '0')}:${sec}`
}
