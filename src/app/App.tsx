// RoseQuartz Studio shell: navigation + one page at a time. The avatar runtime is shared
// by every page (see RuntimeProvider), so switching pages never reloads Airina.
import { useEffect, useState, type ReactNode } from 'react'
import { Icon, type IconName } from '../playground/Icon.tsx'
import { RuntimeProvider } from '../runtime/RuntimeContext.tsx'
import { studio, useStudio } from '../studio/store.ts'
import { CharactersPage } from '../pages/CharactersPage.tsx'
import { ScenesPage } from '../pages/ScenesPage.tsx'
import { EpisodesPage } from '../pages/EpisodesPage.tsx'
import { PlaygroundPage } from '../pages/PlaygroundPage.tsx'
import { LiveSimulationPage } from '../pages/LiveSimulationPage.tsx'
import { LiveStudioPage } from '../pages/LiveStudioPage.tsx'
import { BroadcastOutputPage } from '../pages/BroadcastOutputPage.tsx'
import { StoryPlayerPage } from '../pages/StoryPlayerPage.tsx'
import { LiveHistoryPage } from '../pages/LiveHistoryPage.tsx'
import { SettingsPage } from '../pages/SettingsPage.tsx'
import { navigate, ROUTES, useRoute, type Route } from './router.ts'
import { AuthGate } from './AuthGate.tsx'
import { auth, useAuth } from '../api/auth.ts'

interface NavItem {
  id: Route
  label: string
  hint: string
  icon: IconName
  later?: boolean
}

const GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: 'Studio',
    items: [
      { id: 'characters', label: 'Characters', hint: 'Characters and outfits', icon: 'user' },
      { id: 'episodes', label: 'Episodes', hint: 'Prepare podcast stories and voices', icon: 'monitor' },
      { id: 'scenes', label: 'Scenes', hint: 'Rooms, cameras and light', icon: 'sofa' },
      { id: 'playground', label: 'Playground', hint: 'Technical workspace', icon: 'flask' },
    ],
  },
  {
    label: 'Broadcast',
    items: [
      { id: 'live', label: 'Live Simulation', hint: 'Rehearse with mock viewers', icon: 'monitor' },
      { id: 'studio', label: 'Live Studio', hint: 'Real TikTok LIVE', icon: 'broadcast' },
      { id: 'history', label: 'LIVE History', hint: 'Review sessions and replies', icon: 'clock' },
    ],
  },
]

function Page({ route }: { route: Route }): ReactNode {
  switch (route) {
    case 'characters':
      return <CharactersPage />
    case 'episodes':
      return <EpisodesPage />
    case 'scenes':
      return <ScenesPage />
    case 'playground':
      return <PlaygroundPage />
    case 'live':
      return <LiveSimulationPage />
    case 'studio':
      return <LiveStudioPage />
    case 'history':
      return <LiveHistoryPage />
    case 'settings':
      return <SettingsPage />
    case 'story':
    case 'output':
      return null
  }
}

export function App() {
  const route = useRoute()
  // The broadcast output is a separate, clean page with its own runtime, added to TikTok LIVE
  // Studio or OBS. It uses its session's broadcast token, never the operator login, so it has
  // no sign-in screen.
  if (route === 'output')
    return (
      <RuntimeProvider>
        <BroadcastOutputPage />
      </RuntimeProvider>
    )
  return (
    <AuthGate>
      {route === 'story' ? <RuntimeProvider><StoryPlayerPage /></RuntimeProvider> : <Shell route={route} />}
    </AuthGate>
  )
}

function signOut() {
  if (confirm('Sign out of RoseQuartz Studio? A running live session keeps running on the backend, and broadcast outputs keep playing.')) auth.signOut()
}

function Shell({ route }: { route: Route }) {
  const { navCollapsed } = useStudio()
  const { status, username } = useAuth()
  const [narrow, setNarrow] = useState(() => globalThis.innerWidth < 1180)
  useEffect(() => {
    const on = () => setNarrow(window.innerWidth < 1180)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  const collapsed = navCollapsed || narrow
  const item = (n: NavItem) => (
    <button
      key={n.id}
      className={'navItem' + (route === n.id ? ' on' : '') + (n.later ? ' later' : '')}
      aria-current={route === n.id ? 'page' : undefined}
      title={collapsed ? n.label + ' · ' + n.hint : n.hint}
      onClick={() => navigate(n.id)}
    >
      <Icon name={n.icon} />
      <span className="navText">
        <b>{n.label}</b>
        <small>{n.hint}</small>
      </span>
    </button>
  )
  return (
    <RuntimeProvider>
      <div className={'studioApp' + (collapsed ? ' collapsed' : '')}>
        <nav className="sideNav" aria-label="Studio">
          <div className="sideBrand">
            <span className="mark">
              <Icon name="spark" />
            </span>
            <span className="navText">
              <b>RoseQuartz Studio</b>
              <small>AI character livestream</small>
            </span>
          </div>
          {GROUPS.map((g) => (
            <div className="navGroup" key={g.label}>
              <div className="navLabel">{g.label}</div>
              {g.items.map(item)}
            </div>
          ))}
          <div className="navEnd">
            {item({ id: 'settings', label: 'Settings', hint: 'Renderer and local data', icon: 'settings' })}
            {status === 'signedIn' && (
              <button className="navItem" title={collapsed ? 'Sign out · ' + username : 'Signed in as ' + username} onClick={signOut}>
                <Icon name="logout" />
                <span className="navText">
                  <b>Sign out</b>
                  <small>{username}</small>
                </span>
              </button>
            )}
            {!narrow && (
              <button className="navItem collapse" title={collapsed ? 'Expand navigation' : 'Collapse navigation'} onClick={() => studio.update({ navCollapsed: !navCollapsed })}>
                <Icon name="sidebar" />
                <span className="navText">
                  <b>Collapse</b>
                </span>
              </button>
            )}
          </div>
        </nav>
        <main className="studioPage" data-route={route} key={route}>
          <Page route={ROUTES.includes(route) ? route : 'live'} />
        </main>
      </div>
    </RuntimeProvider>
  )
}
