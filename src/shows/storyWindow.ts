import { sanitizeSession, type SessionConfig } from '../studio/session.ts'

// Only the new tab gets this copy. Recording never updates the Studio's selection.
const CONFIG_KEY = 'rosequartz.story-player'
let playerWindow: Window | null = null

export function currentStoryWindow() {
  return playerWindow && !playerWindow.closed ? playerWindow : null
}

export function openStoryWindow(config: SessionConfig) {
  if (playerWindow && !playerWindow.closed) {
    playerWindow.focus()
    return playerWindow
  }
  // Reserve space for window chrome. ProgramFrame also letterboxes if the OS overrides the size.
  const unit = Math.max(1, Math.floor(Math.min((screen.availHeight - 120) / 16, (screen.availWidth - 32) / 9)))
  const width = unit * 9
  const height = unit * 16
  const left = Math.round((screen.availWidth - width) / 2)
  const top = Math.round((screen.availHeight - height) / 2)
  const popup = window.open('about:blank', '_blank', 'popup,width=' + width + ',height=' + height + ',left=' + left + ',top=' + top)
  if (!popup) throw Error('Allow pop-ups for RoseQuartz Studio to open the story player.')
  try {
    // The same-origin popup inherits the operator tab's sessionStorage. No tokens in the URL.
    popup.opener = null
    popup.sessionStorage.setItem(CONFIG_KEY, JSON.stringify({ ...config, aspect: '9:16' }))
    const url = new URL(window.location.href)
    url.hash = '/story'
    popup.location.replace(url.href)
    playerWindow = popup
    return popup
  } catch (error) {
    popup.close()
    throw error
  }
}

export function storyWindowConfig(): SessionConfig {
  try {
    return sanitizeSession(JSON.parse(sessionStorage.getItem(CONFIG_KEY) ?? 'null'))
  } catch {
    return sanitizeSession(null)
  }
}
