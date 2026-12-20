// Operator wording for the backend's TikTok connector status (live sessions only).
import type { ConnectorError, ConnectorState, ConnectorStatus } from '../api/types.ts'

export const CONNECTOR_STATE: Record<ConnectorState, { label: string; tone: 'ok' | 'busy' | 'warn' | 'bad' | 'off' }> = {
  connecting: { label: 'Connecting', tone: 'busy' },
  connected: { label: 'Connected', tone: 'ok' },
  reconnecting: { label: 'Reconnecting', tone: 'warn' },
  disconnected: { label: 'Disconnected', tone: 'off' },
  failed: { label: 'Failed', tone: 'bad' },
  stopped: { label: 'Stopped', tone: 'off' },
}

/** What a failure code means and what the operator can do about it. */
export const CONNECTOR_ERROR: Record<ConnectorError, string> = {
  offline: 'This account is not live right now. Start the LIVE in TikTok, then reconnect.',
  rate_limited: 'The signing service is rate limiting requests. Wait a moment, then reconnect.',
  sign_failed: 'The signing service refused the request. Check the backend signing key.',
  premium_required: 'The signing service needs a plan that allows this request.',
  connection_timeout: 'TikTok did not answer in time.',
  connection_failed: 'Could not connect to the TikTok LIVE room.',
  connection_lost: 'The connection to the room dropped.',
  room_mismatch: 'The account is now live in a different room. End this session and start a new one.',
  ingest_failed: 'Events could not be stored by the backend.',
  stream_ended: 'The TikTok LIVE ended.',
}

export const connectorErrorText = (code: string | undefined): string =>
  code ? (CONNECTOR_ERROR[code as ConnectorError] ?? 'Connector error: ' + code.replaceAll('_', ' ')) : ''

/** Intake can be stopped while it runs or retries; a stopped or failed one can be retried. */
export const canDisconnect = (c: ConnectorStatus): boolean => c.state === 'connecting' || c.state === 'connected' || c.state === 'reconnecting'
export const canReconnect = (c: ConnectorStatus): boolean => c.state === 'failed' || c.state === 'disconnected'
