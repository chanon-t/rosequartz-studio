import { useEffect, useRef, type FormEvent, type ReactNode } from 'react'
import { Icon } from './Icon.tsx'

export interface DialogSpec {
  title: string
  body?: string
  /** Confirm label; when set, a Cancel button is shown too. */
  ok?: string
  /** Return false to keep the dialog open. */
  onConfirm?(): boolean | void
  content?: ReactNode
}

/** The single `<dialog id="modal">`, same structure as the reference `showDialog()`. */
export function Modal({ spec, onClose }: { spec: DialogSpec | null; onClose(): void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (spec && !d.open) d.showModal()
    if (!spec && d.open) d.close()
  }, [spec])
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (spec?.onConfirm?.() !== false) ref.current?.close()
  }
  return (
    <dialog id="modal" ref={ref} onClose={onClose}>
      {spec ? (
        <form onSubmit={submit}>
          <div className="row">
            <h2>{spec.title}</h2>
            <button type="button" className="iconBtn" title="Close" onClick={() => ref.current?.close()}>
              <Icon name="close" />
            </button>
          </div>
          {spec.body ? <p>{spec.body}</p> : null}
          {spec.content}
          <div className="actions">
            {spec.ok ? (
              <button type="button" className="btn white" onClick={() => ref.current?.close()}>
                Cancel
              </button>
            ) : null}
            <button type="submit" className="btn primary">
              {spec.ok || 'Done'}
            </button>
          </div>
        </form>
      ) : null}
    </dialog>
  )
}
