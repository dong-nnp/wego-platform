import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);

const source = fs.readFileSync(
  new URL('../src/features/admin/store/admin-query-store.ts', import.meta.url),
  'utf8',
);
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const cacheModule = { exports: {} };
vm.runInThisContext('(function(require, module, exports) {' + compiled + '\n})')(
  require,
  cacheModule,
  cacheModule.exports,
);
const { fetchAdminQuery, clearAdminQueryCache, invalidateAdminQueries, useAdminQueryStore } =
  cacheModule.exports;

test('shared requests, cached navigation, invalidation and stale background reads', async () => {
  clearAdminQueryCache();
  let calls = 0;
  let finish;
  const query = () => {
    calls += 1;
    return new Promise((resolve) => {
      finish = resolve;
    });
  };
  const first = fetchAdminQuery('users:1', query);
  assert.equal(fetchAdminQuery('users:1', query), first);
  await Promise.resolve();
  assert.equal(calls, 1);
  finish(['first']);
  await first;
  await fetchAdminQuery('users:1', query);
  assert.equal(calls, 1, 'revisiting fresh data must not fetch');

  invalidateAdminQueries();
  const updated = fetchAdminQuery('users:1', query);
  assert.deepEqual(useAdminQueryStore.getState().entries['users:1'].data, ['first']);
  await Promise.resolve();
  finish(['updated']);
  await updated;
  assert.equal(calls, 2);

  useAdminQueryStore.setState((state) => ({
    entries: { ...state.entries, 'users:1': { ...state.entries['users:1'], updatedAt: 0 } },
  }));
  const stale = fetchAdminQuery('users:1', query);
  await Promise.resolve();
  finish(['fresh']);
  await stale;
  assert.equal(calls, 3);

  await fetchAdminQuery('users:1', () => Promise.reject(new Error('offline')), true);
  assert.deepEqual(useAdminQueryStore.getState().entries['users:1'].data, ['fresh']);
  assert.equal(useAdminQueryStore.getState().entries['users:1'].error.message, 'offline');
});

test('logout aborts pending reads and prevents old responses repopulating cache', async () => {
  clearAdminQueryCache();
  let finish;
  let requestSignal;
  const pending = fetchAdminQuery('user:1', (signal) => {
    requestSignal = signal;
    return new Promise((resolve) => {
      finish = resolve;
    });
  });
  await Promise.resolve();
  clearAdminQueryCache();
  assert.equal(requestSignal.aborted, true);
  finish({ id: 1 });
  await pending;
  assert.deepEqual(useAdminQueryStore.getState().entries, {});
});

test('mutation during an in-flight read triggers a subsequent fresh read', async () => {
  clearAdminQueryCache();
  let calls = 0;
  let finish;
  const query = () => {
    calls += 1;
    if (calls > 1) return Promise.resolve(['after mutation']);
    return new Promise((resolve) => {
      finish = resolve;
    });
  };
  const pending = fetchAdminQuery('places:1', query);
  await Promise.resolve();
  invalidateAdminQueries();
  finish(['before mutation']);
  await pending;
  await fetchAdminQuery('places:1', query);
  assert.equal(calls, 2);
  assert.deepEqual(useAdminQueryStore.getState().entries['places:1'].data, ['after mutation']);
});

test('forced refresh bypasses fresh cache, shares in-flight reads and retains previous data', async () => {
  clearAdminQueryCache();
  await fetchAdminQuery('dashboard', async () => ({ total: 1 }));
  let calls = 0;
  let resolve;
  const query = () => {
    calls += 1;
    return new Promise((finish) => {
      resolve = finish;
    });
  };
  const fresh = fetchAdminQuery('dashboard', query, true);
  assert.equal(fetchAdminQuery('dashboard', query, true), fresh);
  assert.deepEqual(useAdminQueryStore.getState().entries.dashboard.data, { total: 1 });
  assert.equal(useAdminQueryStore.getState().entries.dashboard.fetching, true);
  await Promise.resolve();
  resolve({ total: 2 });
  await fresh;
  assert.equal(calls, 1);
  assert.deepEqual(useAdminQueryStore.getState().entries.dashboard.data, { total: 2 });
});

test('dashboard refresh invalidates all its charts without invalidating unrelated cached pages', async () => {
  clearAdminQueryCache();
  const keys = [
    'dashboard',
    'dashboard:users-chart',
    'dashboard:payments-chart',
    'users:1',
    'dashboard-other',
  ];
  for (const key of keys) await fetchAdminQuery(key, async () => key);
  invalidateAdminQueries('dashboard');
  const entries = useAdminQueryStore.getState().entries;
  for (const key of keys)
    assert.equal(entries[key].invalidated, key === 'dashboard' || key.startsWith('dashboard:'));
  let calls = 0;
  await fetchAdminQuery('users:1', async () => {
    calls++;
    return 'changed';
  });
  assert.equal(calls, 0);
  await fetchAdminQuery('dashboard', async () => {
    calls++;
    return 'changed';
  });
  assert.equal(calls, 1);
});
