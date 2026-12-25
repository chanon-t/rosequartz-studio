// React bindings for the shared AvatarRuntime: one provider for the app, a slot that shows
// the shared canvases on the current page, and a loading veil.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import gem from '../assets/gem.svg?inline'
import type { AvatarPlacement } from '../engine/camera.ts'
import { Viewer } from '../engine/Viewer.ts'
import { AvatarRuntime, type RuntimeStatus } from './AvatarRuntime.ts'

const params = new URLSearchParams(globalThis.location?.search ?? '')
export const FORCE_CPU = params.get('renderer') === 'cpu'

interface RuntimeValue {
  runtime: AvatarRuntime | null
  error: string
}
const RuntimeContext = createContext<RuntimeValue>({ runtime: null, error: '' })

export function RuntimeProvider({ children }: { children: ReactNode }) {
  const [value, setValue] = useState<RuntimeValue>({ runtime: null, error: '' })
  useEffect(() => {
    let rt: AvatarRuntime | null = null
    try {
      rt = new AvatarRuntime({ forceCpu: FORCE_CPU })
      setValue({ runtime: rt, error: '' })
      if (params.has('debug')) Object.assign(window, { __rosequartz: { viewer: rt.viewer, Viewer, runtime: rt } })
    } catch (e) {
      console.error(e)
      setValue({ runtime: null, error: e instanceof Error ? e.message : String(e) })
    }
    return () => {
      setValue({ runtime: null, error: '' })
      rt?.dispose()
    }
  }, [])
  return <RuntimeContext.Provider value={value}>{children}</RuntimeContext.Provider>
}

export const useRuntime = (): AvatarRuntime | null => useContext(RuntimeContext).runtime
export const useRuntimeError = (): string => useContext(RuntimeContext).error

export function useRuntimeStatus(rt: AvatarRuntime | null): RuntimeStatus {
  const [s, setS] = useState<RuntimeStatus>({ loading: true, label: '', error: '' })
  useEffect(() => rt?.onStatus(setS), [rt])
  return s
}

/** Shows the shared 3D view inside this element while mounted. */
export function RuntimeSlot({ className, children, placement = null }: { className?: string; children?: ReactNode; placement?: AvatarPlacement | null }) {
  const rt = useRuntime()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!rt || !ref.current) return
    return rt.attach(ref.current, placement)
  }, [rt, placement])
  return (
    <div className={'viewSlot' + (className ? ' ' + className : '')} ref={ref}>
      {children}
    </div>
  )
}

/** Loading / error overlay for pages that stage the shared runtime. */
export function LoadingVeil({ busy, title, detail }: { busy: boolean; title?: string; detail?: string }) {
  const rt = useRuntime()
  const startError = useRuntimeError()
  const status = useRuntimeStatus(rt)
  const show = !!startError || busy || status.loading || !rt
  if (!show) return null
  return (
    <div className="veil" role="status">
      <img src={gem} alt="" />
      <b>{startError ? 'Unable to start the 3D view' : (title ?? (status.label ? 'Loading ' + status.label + '…' : 'Loading character…'))}</b>
      <span>{startError || detail || status.error}</span>
    </div>
  )
}
