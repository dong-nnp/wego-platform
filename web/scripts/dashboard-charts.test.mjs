import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

function loadCharts(users, payments) {
  const source = fs.readFileSync(
    new URL('../src/features/admin/api/dashboard-charts.api.ts', import.meta.url),
    'utf8',
  );
  const code = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;
  const loaded = { exports: {} };
  vm.runInThisContext('(function(require, module, exports) {' + code + '\n})')(
    (specifier) => {
      if (specifier === './admin-users.api') return { listAdminUsers: users };
      if (specifier === './admin-payments.api') return { listAdminPayments: payments };
      throw new Error(`Unexpected dependency: ${specifier}`);
    },
    loaded,
    loaded.exports,
  );
  return loaded.exports;
}

test('user chart counts all records via metadata, requests only one row per status and forwards cancellation', async () => {
  const calls = [];
  const signal = new AbortController().signal;
  const totals = { ACTIVE: 310, BANNED: 20, DELETED: 4 };
  const api = loadCharts(
    async (params, receivedSignal) => {
      calls.push(params);
      assert.equal(receivedSignal, signal);
      return { data: [{ id: 1 }], meta: { total: totals[params.status] } };
    },
    async () => {
      throw new Error('Should not request payments');
    },
  );
  assert.deepEqual(await api.getDashboardUserCounts(signal), [
    { status: 'ACTIVE', count: 310 },
    { status: 'BANNED', count: 20 },
    { status: 'DELETED', count: 4 },
  ]);
  assert.deepEqual(
    calls,
    ['ACTIVE', 'BANNED', 'DELETED'].map((status) => ({ page: 1, limit: 1, status })),
  );
});

test('payment chart includes all six states and retains real zero counts', async () => {
  const calls = [];
  const api = loadCharts(
    async () => {
      throw new Error('Should not request users');
    },
    async (params) => {
      calls.push(params);
      return { data: [], meta: { total: params.status === 'SUCCESS' ? 500 : 0 } };
    },
  );
  const result = await api.getDashboardPaymentCounts();
  assert.deepEqual(
    result.map((item) => item.status),
    ['SUCCESS', 'PENDING', 'FAILED', 'CANCELLED', 'EXPIRED', 'REFUNDED'],
  );
  assert.deepEqual(
    result.map((item) => item.count),
    [500, 0, 0, 0, 0, 0],
  );
  assert.ok(calls.every((params) => params.page === 1 && params.limit === 1));
});

test('does not fabricate zero-valued charts on API errors or invalid totals', async () => {
  const failed = loadCharts(
    async () => {
      throw new Error('API unavailable');
    },
    async () => ({ meta: { total: -1 } }),
  );
  await assert.rejects(failed.getDashboardUserCounts(), /API unavailable/);
  await assert.rejects(failed.getDashboardPaymentCounts(), /không hợp lệ/);
});
