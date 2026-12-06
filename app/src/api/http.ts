import { apiConfig } from './config';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number | null, // null = network error or timeout
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const TIMEOUT_MS = 10_000;
let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export async function request<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const { baseUrl } = apiConfig();
  if (!baseUrl) throw new ApiError('EXPO_PUBLIC_API_BASE_URL is not set', null);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (e) {
    throw new ApiError(controller.signal.aborted ? 'Request timed out' : `Network error: ${String(e)}`, null);
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) throw new ApiError(`${method} ${path} failed with ${res.status}`, res.status);
  return (await res.json()) as T;
}
