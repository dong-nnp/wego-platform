import { create } from 'zustand';

export const ADMIN_QUERY_STALE_MS = 5 * 60_000;

interface QueryEntry {
  data: unknown;
  hasData: boolean;
  error: Error | null;
  fetching: boolean;
  updatedAt: number;
  invalidated: boolean;
}

export const useAdminQueryStore = create<{ entries: Record<string, QueryEntry> }>(() => ({
  entries: {},
}));

const pendingQueries = new Map<string, { controller: AbortController; promise: Promise<void> }>();
let cacheGeneration = 0;

export function clearAdminQueryCache(): void {
  cacheGeneration += 1;
  for (const pending of pendingQueries.values()) pending.controller.abort();
  pendingQueries.clear();
  useAdminQueryStore.setState({ entries: {} });
}

/** Mutations also affect dashboard totals, filtered lists and audit logs. */
export function invalidateAdminQueries(prefix?: string): void {
  useAdminQueryStore.setState((state) => ({
    entries: Object.fromEntries(
      Object.entries(state.entries).map(([key, entry]) => [
        key,
        !prefix || key === prefix || key.startsWith(`${prefix}:`)
          ? { ...entry, invalidated: true }
          : entry,
      ]),
    ),
  }));
}

export function fetchAdminQuery<T>(
  key: string,
  query: (signal: AbortSignal) => Promise<T>,
  force = false,
): Promise<void> {
  const pending = pendingQueries.get(key);
  if (pending) return pending.promise;
  const cached = useAdminQueryStore.getState().entries[key];
  if (
    !force &&
    cached?.hasData &&
    !cached.invalidated &&
    Date.now() - cached.updatedAt < ADMIN_QUERY_STALE_MS
  )
    return Promise.resolve();

  const generation = cacheGeneration;
  const controller = new AbortController();
  useAdminQueryStore.setState((state) => {
    const entries = { ...state.entries };
    if (!entries[key] && Object.keys(entries).length >= 100) {
      const oldest = Object.keys(entries)
        .filter((candidate) => !entries[candidate].fetching)
        .sort((a, b) => entries[a].updatedAt - entries[b].updatedAt)[0];
      if (oldest) delete entries[oldest];
    }
    entries[key] = {
      data: cached?.data,
      hasData: cached?.hasData ?? false,
      updatedAt: cached?.updatedAt ?? 0,
      error: null,
      fetching: true,
      invalidated: false,
    };
    return { entries };
  });
  const promise = Promise.resolve()
    .then(() => query(controller.signal))
    .then((data) => {
      if (generation !== cacheGeneration) return;
      useAdminQueryStore.setState((state) => ({
        entries: {
          ...state.entries,
          [key]: {
            data,
            hasData: true,
            error: null,
            fetching: false,
            updatedAt: Date.now(),
            invalidated: state.entries[key]?.invalidated ?? false,
          },
        },
      }));
    })
    .catch((error: unknown) => {
      if (generation !== cacheGeneration) return;
      useAdminQueryStore.setState((state) => ({
        entries: {
          ...state.entries,
          [key]: {
            ...state.entries[key],
            fetching: false,
            invalidated: false,
            error: error instanceof Error ? error : new Error(String(error)),
          },
        },
      }));
    })
    .finally(() => {
      if (pendingQueries.get(key)?.controller === controller) {
        pendingQueries.delete(key);
        // A mutation may finish while this older read is still in flight.
        if (
          generation === cacheGeneration &&
          useAdminQueryStore.getState().entries[key]?.invalidated
        ) {
          void fetchAdminQuery(key, query);
        }
      }
    });
  pendingQueries.set(key, { controller, promise });
  return promise;
}
