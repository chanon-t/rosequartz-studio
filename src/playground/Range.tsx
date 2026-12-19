import type { CSSProperties } from 'react'
import { clamp } from '../engine/expressions.ts'

export interface RangeProps {
  name: string
  value: number
  onChange(v: number): void
  min?: number
  max?: number
  step?: number
  fmt?(v: number): string
  /** Value restored by double-click. */
  reset?: number
  disabled?: boolean
  note?: string
  /** Raw morph key shown below the label. */
  tag?: string
  hidden?: boolean
}

const percent = (v: number) => Math.round(v * 100) + '%'

/** Labelled slider, markup identical to the reference `range()` helper. */
export function Range({ name, value, onChange, min = 0, max = 1, step = 0.01, fmt = percent, reset = 0, disabled = false, note, tag, hidden }: RangeProps) {
  const x = clamp(value, min, max)
  const style = { '--val': (100 * (x - min)) / (max - min) + '%' } as CSSProperties
  return (
    <label className="range" hidden={hidden}>
      <div className="row">
        <span className="name">
          {name}
          {note ? <b>{note}</b> : null}
        </span>
        <output>{fmt(x)}</output>
      </div>
      {tag ? <div className="keyname">{tag}</div> : null}
      <input
        type="range"
        aria-label={name}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={x}
        style={style}
        onChange={(e) => onChange(Number(e.currentTarget.value))}
        onDoubleClick={() => {
          if (!disabled) onChange(reset)
        }}
      />
    </label>
  )
}
