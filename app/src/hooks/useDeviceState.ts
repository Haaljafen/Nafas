/**
 * Live device state for a screen: polls GET /devices/{id}/state every 3 s while the
 * screen is focused and the app is in the foreground (app/AGENTS.md). Push Kit covers
 * the app being closed.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState } from 'react-native';

import { type DeviceState, getDeviceState } from '@/api';

export const POLL_INTERVAL_MS = 3_000;

export function useDeviceState(deviceId: string, intervalMs = POLL_INTERVAL_MS) {
  const [state, setState] = useState<DeviceState | null>(null);
  const [error, setError] = useState<Error | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let inFlight = false;

      // Wait for each request to finish before scheduling the next, so slow networks never stack requests.
      const poll = async () => {
        if (inFlight) return;
        inFlight = true;
        try {
          const next = await getDeviceState(deviceId);
          if (active) {
            setState(next);
            setError(null);
          }
        } catch (e) {
          if (active) setError(e instanceof Error ? e : new Error(String(e)));
        } finally {
          inFlight = false;
          if (active && AppState.currentState === 'active') timer = setTimeout(poll, intervalMs);
        }
      };

      const sub = AppState.addEventListener('change', (next) => {
        clearTimeout(timer);
        if (next === 'active') poll(); // fresh data as soon as the user comes back
      });

      poll();
      return () => {
        active = false;
        clearTimeout(timer);
        sub.remove();
      };
    }, [deviceId, intervalMs]),
  );

  return { state, error };
}
