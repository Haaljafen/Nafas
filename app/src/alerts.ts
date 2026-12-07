/**
 * Serious alert bookkeeping: Home opens the full-screen alert once per Leave event while the app is open.
 * Kept in memory: after a restart, an open Leave event shows its alert again, which is the safe side.
 */
import type { DeviceState } from '@/api/types';

/** The API tells contacts when there is no "I'm OK" within this time (issue #21). */
export const ALERT_COUNTDOWN_S = 120;

const shown = new Set<string>();

export function shouldShowAlert(state: Pick<DeviceState, 'decision' | 'event_id'> | null): state is DeviceState & { event_id: string } {
  return !!state && state.decision === 'Leave' && !!state.event_id && !shown.has(state.event_id);
}

export function markAlertShown(eventId: string): void {
  shown.add(eventId);
}

/** Tests only. */
export function resetAlerts(): void {
  shown.clear();
}
