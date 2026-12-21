// Operator review labels for the backend's stable reason codes.
import type { LiveEvent } from '../api/types.ts'

const REASONS: Readonly<Record<string, string>> = {
  global_injection_rule: 'Prompt injection blocked',
  safety_uncertain: 'Input safety uncertain',
  output_blocked: 'Generated speech blocked',
  viewer_repeat: 'Repeated comment skipped',
  viewer_repeat_cooldown: 'Cooldown started · repeated comments',
  viewer_flood_cooldown: 'Cooldown started · comment flood',
  viewer_disruptive: 'Deliberate disruption skipped',
  viewer_disruptive_cooldown: 'Cooldown started · repeated disruption',
  viewer_cooldown: 'Viewer reply cooldown',
}

export function guardrailReason(e: LiveEvent): string | undefined {
  const reason = e.decision?.reason
  return reason && Object.hasOwn(REASONS, reason) ? REASONS[reason] : undefined
}

export function isGuardrailEvent(e: LiveEvent): boolean {
  return !!guardrailReason(e)
}

export function isCooldownEvent(e: LiveEvent): boolean {
  const reason = e.decision?.reason
  return !!reason && reason.startsWith('viewer_') && reason.endsWith('cooldown')
}

/** Only the classifier scores, not upstream usage or arbitrary provider metadata. */
export function decisionConfidence(e: LiveEvent) {
  const metrics = e.decision?.metrics
  if (typeof metrics !== 'object' || metrics === null) return {}
  const probability = (key: string) => {
    const value = (metrics as Record<string, unknown>)[key]
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1 ? value : undefined
  }
  return {
    inputSafetyProbability: probability('inputSafetyProbability'),
    disruptionProbability: probability('disruptionProbability'),
    respondProbability: probability('respondProbability'),
  }
}

export function outputConfidence(metrics: unknown): number | undefined {
  if (typeof metrics !== 'object' || metrics === null) return
  const safety = (metrics as Record<string, unknown>).outputSafety
  if (typeof safety !== 'object' || safety === null) return
  const score = (safety as Record<string, unknown>).safetyProbability
  return typeof score === 'number' && Number.isFinite(score) && score >= 0 && score <= 1 ? score : undefined
}
