'use client';

import { useCallback, useEffect, useEffectEvent } from 'react';

import { fetchAdminQuery, useAdminQueryStore } from '../store/admin-query-store';

export function useAdminQuery<T>(
  requestKey: string | null,
  query: (signal: AbortSignal) => Promise<T>,
  { refreshOnMount = false }: { refreshOnMount?: boolean } = {},
) {
  const runQuery = useEffectEvent(query);
  const entry = useAdminQueryStore((state) =>
    requestKey === null ? undefined : state.entries[requestKey],
  );
  const invalidated = entry?.invalidated ?? false;

  useEffect(() => {
    if (requestKey === null) return;
    const refreshIfStale = () => {
      if (document.visibilityState === 'visible') {
        void fetchAdminQuery(requestKey, (signal) => runQuery(signal));
      }
    };
    void fetchAdminQuery(requestKey, (signal) => runQuery(signal), refreshOnMount);
    window.addEventListener('focus', refreshIfStale);
    document.addEventListener('visibilitychange', refreshIfStale);
    const interval = window.setInterval(refreshIfStale, 60_000);
    return () => {
      window.removeEventListener('focus', refreshIfStale);
      document.removeEventListener('visibilitychange', refreshIfStale);
      window.clearInterval(interval);
      // The store owns shared requests across navigation and Strict Mode effects.
    };
  }, [requestKey, refreshOnMount]);

  useEffect(() => {
    if (requestKey !== null && invalidated) {
      void fetchAdminQuery(requestKey, (signal) => runQuery(signal));
    }
  }, [requestKey, invalidated]);

  const refetch = useCallback(() => {
    if (requestKey !== null) void fetchAdminQuery(requestKey, query, true);
  }, [requestKey, query]);
  return {
    data: entry?.hasData ? (entry.data as T) : null,
    error: entry?.error ?? null,
    loading: requestKey !== null && !entry?.hasData && !entry?.error,
    fetching: entry?.fetching ?? false,
    refetch,
  };
}
