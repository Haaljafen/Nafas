/**
 * Read with literal `process.env.EXPO_PUBLIC_*` access: Expo inlines only that exact form at build time.
 * Defaults to mock mode, so the app runs without a backend.
 */
export function apiConfig() {
  return {
    useMock: process.env.EXPO_PUBLIC_USE_MOCK !== 'false',
    baseUrl: (process.env.EXPO_PUBLIC_API_BASE_URL ?? '').replace(/\/+$/, ''),
  };
}
