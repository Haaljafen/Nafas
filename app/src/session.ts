/**
 * The signed-in user and their device, saved on the phone so later launches open Home.
 * Screens read it with useSession(); the root layout uses it to pick onboarding or Home.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { setAuthToken } from '@/api/http';
import type { Device, User } from '@/api/types';

export type SavedDevice = Pick<Device, 'id' | 'name' | 'mode'>;

export interface Session {
  token: string | null;
  user: User | null;
  device: SavedDevice | null;
}

const KEY = 'nafas.session';
const EMPTY: Session = { token: null, user: null, device: null };

let current: Session = EMPTY;
const listeners = new Set<() => void>();

function emit(next: Session) {
  current = next;
  setAuthToken(next.token);
  listeners.forEach((l) => l());
}

/** Reads the saved session (call once at start-up). */
export async function loadSession(): Promise<Session> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    emit(raw ? { ...EMPTY, ...JSON.parse(raw) } : EMPTY);
  } catch {
    emit(EMPTY);
  }
  return current;
}

export async function updateSession(patch: Partial<Session>): Promise<void> {
  const next = { ...current, ...patch };
  emit(next);
  await AsyncStorage.setItem(KEY, JSON.stringify(next));
}

export async function clearSession(): Promise<void> {
  emit(EMPTY);
  await AsyncStorage.removeItem(KEY);
}

export function getSession(): Session {
  return current;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSession(): Session {
  return useSyncExternalStore(subscribe, getSession, getSession);
}

/** Signed in, profile done and a device added: the app opens on Home. Otherwise onboarding starts at Welcome. */
export function isOnboarded(s: Session): boolean {
  return Boolean(s.token && s.user?.condition && s.device);
}
