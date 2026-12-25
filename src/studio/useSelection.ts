// The current session selection, resolved against the backend catalog.
import { useMemo } from 'react'
import { useRuntime } from '../runtime/RuntimeContext.tsx'
import { useCatalog, type CatalogState } from './catalog.ts'
import { resolveSelection, type Selection, type SessionConfig } from './session.ts'
import { useStudio } from './store.ts'

export function useSelection(override?: SessionConfig): { catalog: CatalogState; config: SessionConfig; sel: Selection | null; cpu: boolean } {
  const catalog = useCatalog()
  const { session } = useStudio()
  const config = override ?? session
  const cpu = !!useRuntime()?.viewer.cpu
  const sel = useMemo(() => resolveSelection(config, catalog.characters, catalog.scenes, { cpu }), [config, catalog.characters, catalog.scenes, cpu])
  return { catalog, config, sel, cpu }
}
