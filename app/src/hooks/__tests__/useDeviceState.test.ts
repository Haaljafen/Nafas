import { act, renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { getDeviceState } from '@/api';
import { POLL_INTERVAL_MS, useDeviceState } from '@/hooks/useDeviceState';

// Outside a navigator, "focused" = mounted.
jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return { useFocusEffect: (cb: () => void | (() => void)) => useEffect(cb, [cb]) };
});
jest.mock('@/api', () => ({ getDeviceState: jest.fn() }));

const mockedGet = jest.mocked(getDeviceState);
let appStateListener: ((s: AppStateStatus) => void) | undefined;

beforeEach(() => {
  jest.useFakeTimers();
  mockedGet.mockReset();
  mockedGet.mockImplementation(async () => ({ decision: 'Stay' }) as never);
  Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    appStateListener = listener as (s: AppStateStatus) => void;
    return { remove: jest.fn() };
  });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const flush = () => act(async () => {});

it('fetches at once, then every 3 s', async () => {
  const { result } = await renderHook(() => useDeviceState('dev-1'));
  await flush();
  expect(mockedGet).toHaveBeenCalledTimes(1);
  expect(mockedGet).toHaveBeenCalledWith('dev-1');
  expect(result.current.state).toEqual({ decision: 'Stay' });

  await act(() => jest.advanceTimersByTimeAsync(POLL_INTERVAL_MS));
  expect(mockedGet).toHaveBeenCalledTimes(2);
  await act(() => jest.advanceTimersByTimeAsync(POLL_INTERVAL_MS));
  expect(mockedGet).toHaveBeenCalledTimes(3);
});

it('stops polling when the screen goes away', async () => {
  const { unmount } = await renderHook(() => useDeviceState('dev-1'));
  await flush();
  await unmount();
  await act(() => jest.advanceTimersByTimeAsync(POLL_INTERVAL_MS * 5));
  expect(mockedGet).toHaveBeenCalledTimes(1);
});

it('pauses in the background and refreshes on return', async () => {
  await renderHook(() => useDeviceState('dev-1'));
  await flush();
  await act(async () => appStateListener?.('background'));
  await act(() => jest.advanceTimersByTimeAsync(POLL_INTERVAL_MS * 5));
  expect(mockedGet).toHaveBeenCalledTimes(1);

  await act(async () => appStateListener?.('active'));
  expect(mockedGet).toHaveBeenCalledTimes(2);
});

it('keeps the last state and reports the error when a poll fails', async () => {
  const { result } = await renderHook(() => useDeviceState('dev-1'));
  await flush();
  mockedGet.mockRejectedValueOnce(new Error('offline'));
  await act(() => jest.advanceTimersByTimeAsync(POLL_INTERVAL_MS));
  expect(result.current.state).toEqual({ decision: 'Stay' });
  expect(result.current.error?.message).toBe('offline');

  await act(() => jest.advanceTimersByTimeAsync(POLL_INTERVAL_MS));
  expect(result.current.error).toBeNull();
});
