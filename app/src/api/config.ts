/**
 * Read with literal `process.env.EXPO_PUBLIC_*` access: Expo inlines only that exact form at build time.
 * Defaults to mock mode, so the app runs without a backend.
 */
export function apiConfig() {
  return {
    useMock: process.env.EXPO_PUBLIC_USE_MOCK !== 'false',
    baseUrl: (process.env.EXPO_PUBLIC_API_BASE_URL ?? '').replace(/\/+$/, ''),
    // Used when no device has been added on this phone yet (dev builds that skip onboarding).
    deviceId: process.env.EXPO_PUBLIC_DEVICE_ID || 'nafas-sim-01',
  };
}
