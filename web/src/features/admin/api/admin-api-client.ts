import { ApiError, createRequestSignal, type ApiErrorBody } from '@/lib/api-client';
import { env } from '@/lib/env';

import { clearAdminQueryCache, invalidateAdminQueries } from '../store/admin-query-store';

const ACCESS_TOKEN_KEY = 'wego.admin.access-token';
const REFRESH_TOKEN_KEY = 'wego.admin.refresh-token';
const UNAUTHORIZED_EVENT = 'wego-admin-unauthorized';

interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

let refreshPromise: Promise<TokenPair> | null = null;

function readToken(key: string): string | null {
  return typeof window === 'undefined' ? null : window.sessionStorage.getItem(key);
}

export function hasAdminTokens(): boolean {
  return Boolean(readToken(ACCESS_TOKEN_KEY) && readToken(REFRESH_TOKEN_KEY));
}

export function getAdminRefreshToken(): string | null {
  return readToken(REFRESH_TOKEN_KEY);
}

export function saveAdminTokens(tokens: TokenPair): void {
  window.sessionStorage.setItem(ACCESS_TOKEN_KEY, tokens.accessToken);
  window.sessionStorage.setItem(REFRESH_TOKEN_KEY, tokens.refreshToken);
}

export function clearAdminTokens(): void {
  clearAdminQueryCache();
  if (typeof window === 'undefined') return;
  window.sessionStorage.removeItem(ACCESS_TOKEN_KEY);
  window.sessionStorage.removeItem(REFRESH_TOKEN_KEY);
}

function notifyUnauthorized(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
}

export function subscribeToAdminUnauthorized(listener: () => void): () => void {
  window.addEventListener(UNAUTHORIZED_EVENT, listener);
  return () => window.removeEventListener(UNAUTHORIZED_EVENT, listener);
}

async function readApiError(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as ApiErrorBody | null;
  return new ApiError(response.status, body);
}

async function refreshAdminTokens(): Promise<TokenPair> {
  if (refreshPromise) return refreshPromise;

  const refreshToken = getAdminRefreshToken();
  if (!refreshToken) throw new ApiError(401, null);

  refreshPromise = (async () => {
    const response = await fetch(`${env.apiUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      signal: createRequestSignal(),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!response.ok) throw await readApiError(response);
    const tokens = (await response.json()) as TokenPair;
    saveAdminTokens(tokens);
    return tokens;
  })();

  try {
    return await refreshPromise;
  } catch (error) {
    clearAdminTokens();
    notifyUnauthorized();
    throw error;
  } finally {
    refreshPromise = null;
  }
}

export async function adminApiFetch<T>(
  path: string,
  init: RequestInit = {},
  retryOnUnauthorized = true,
  local = false,
): Promise<T> {
  const accessToken = readToken(ACCESS_TOKEN_KEY);
  const response = await fetch(local ? path : `${env.apiUrl}${path}`, {
    ...init,
    cache: 'no-store',
    signal: local
      ? init.signal
        ? AbortSignal.any([init.signal, AbortSignal.timeout(30000)])
        : AbortSignal.timeout(30000)
      : createRequestSignal(init.signal),
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...init.headers,
    },
  });

  if (response.status === 401 && retryOnUnauthorized && getAdminRefreshToken()) {
    await refreshAdminTokens();
    return adminApiFetch<T>(path, init, false, local);
  }

  if (!response.ok) {
    if (response.status === 401) {
      clearAdminTokens();
      notifyUnauthorized();
    }
    throw await readApiError(response);
  }

  if (!['GET', 'HEAD', 'OPTIONS'].includes((init.method ?? 'GET').toUpperCase())) {
    invalidateAdminQueries();
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export function toQueryString(values: Record<string, string | number | boolean | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  const query = params.toString();
  return query ? `?${query}` : '';
}

/** Same-origin Next endpoints share the admin refresh/session lifecycle. */
export function adminLocalApiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!path.startsWith('/api/admin/')) throw new Error('Invalid local admin API path');
  return adminApiFetch<T>(path, init, true, true);
}
