/**
 * Optional profile details only change the wording, never the decision (app/AGENTS.md).
 */
import type { Assessment, Profile, Trigger } from '@/api/types';

/** Advice codes whose text mentions the inhaler; without a reliever they use the "no inhaler" wording. */
export const INHALER_ADVICE = ['leave_room_inhaler', 'close_windows'] as const;

/** Mention the inhaler only when the user said they have a reliever. */
export const hasReliever = (profile: Profile | null | undefined): boolean => profile?.has_reliever === true;

/** The user's trigger that matches the air right now, if any. */
export function matchingTrigger(air: Pick<Assessment, 'decision' | 'type' | 'likely_source'>, profile: Profile | null | undefined): Trigger | null {
  if (air.decision === 'Stay' || !profile?.triggers?.length) return null;
  const matches: Record<Trigger, boolean> = {
    dust: air.type === 'dust',
    smoke: air.type === 'smoke',
    perfume: air.likely_source === 'perfume' || air.type === 'smell',
    cooking: air.likely_source === 'cooking',
    cold_air: false, // the device doesn't report temperature as a decision yet
    other: false,
  };
  return profile.triggers.find((x) => matches[x]) ?? null;
}

/** Why Home shows the "sensitive" note: a matching trigger, else a severe profile; null for neither or for Stay. */
export function sensitiveNote(air: Pick<Assessment, 'decision' | 'type' | 'likely_source'>, profile: Profile | null | undefined): { kind: 'trigger'; trigger: Trigger } | { kind: 'severe' } | null {
  if (air.decision === 'Stay') return null;
  const trigger = matchingTrigger(air, profile);
  if (trigger) return { kind: 'trigger', trigger };
  return profile?.severity === 'severe' ? { kind: 'severe' } : null;
}
