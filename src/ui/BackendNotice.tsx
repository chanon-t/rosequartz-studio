// Backend connection notice for pages that depend on the catalog.
import { API_BASE } from '../api/client.ts'
import { Icon } from '../playground/Icon.tsx'
import { catalog, type CatalogState } from '../studio/catalog.ts'

export function BackendNotice({ state, compact }: { state: CatalogState; compact?: boolean }) {
  if (state.status === 'ready') return null
  if (state.status !== 'error')
    return (
      <div className={'notice info' + (compact ? ' compact' : '')} role="status">
        <Icon name="clock" />
        <div>
          <b>Connecting to the RoseQuartz backend…</b>
        </div>
      </div>
    )
  return (
    <div className={'notice error' + (compact ? ' compact' : '')} role="alert">
      <Icon name="alert" />
      <div>
        <b>{state.disconnected ? 'Backend disconnected' : 'Backend error'}</b>
        <p>{state.disconnected ? `No answer from ${API_BASE}. Start rosequartz-api (npm run start:dev) or check VITE_API_BASE_URL.` : state.error}</p>
      </div>
      <button className="ghostBtn" onClick={() => void catalog.refresh()}>
        <Icon name="reset" />
        Retry
      </button>
    </div>
  )
}
