import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const require = createRequire(import.meta.url);
function loadTs(path, resolve = require) {
  const source = fs.readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');
  const code = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
  const loaded = { exports: {} };
  vm.runInThisContext('(function(require, module, exports) {' + code + '\n})')(
    resolve,
    loaded,
    loaded.exports,
  );
  return loaded.exports;
}
const search = loadTs('features/admin/lib/admin-search.ts');
const labels = loadTs('features/admin/lib/admin-labels.ts');
const client = loadTs('features/admin/api/admin-api-client.ts', (specifier) => {
  if (specifier === '@/lib/api-client') return {};
  if (specifier === '@/lib/env') return { env: { apiUrl: 'http://unused' } };
  if (specifier === '../store/admin-query-store') return {};
  return require(specifier);
});

test('trims search, omits empty/whitespace and enforces the 255-character contract', () => {
  assert.equal(search.normalizeAdminSearch(' Nguyễn Ánh '), 'Nguyễn Ánh');
  assert.equal(search.normalizeAdminSearch('  \t '), undefined);
  assert.equal(search.normalizeAdminSearch(), undefined);
  assert.equal(search.normalizeAdminSearch('x'.repeat(255)).length, 255);
  assert.throws(() => search.normalizeAdminSearch('x'.repeat(256)), /255/);
});

test('all searchable admin APIs encode the normalized keyword, retain filters, omit blank search and pass cancellation', async () => {
  const calls = [];
  const stub = {
    toQueryString: client.toQueryString,
    adminApiFetch: async (path, init) => {
      calls.push({ path, init });
      return { data: [], meta: { total: 0 } };
    },
  };
  const loadApi = (path) =>
    loadTs(`features/admin/api/${path}`, (specifier) => {
      if (specifier === './admin-api-client') return stub;
      if (specifier === '../lib/admin-search') return search;
      return require(specifier);
    });
  const apis = [
    [loadApi('admin-audit.api.ts').listAdminAuditLogs, '/api/v1/admin/audit-logs'],
    [loadApi('admin-users.api.ts').listAdminUsers, '/api/v1/admin/users'],
    [loadApi('admin-payments.api.ts').listAdminPayments, '/api/v1/admin/payments'],
    [loadApi('admin-places.api.ts').listAdminPlaces, '/api/v1/admin/places'],
    [loadApi('admin-places.api.ts').listClosureReports, '/api/v1/admin/closure-reports'],
  ];
  const signal = new AbortController().signal;
  for (const [list, endpoint] of apis) {
    await list({ page: 3, limit: 15, search: ' admin+test@example.com ' }, signal);
    const call = calls.at(-1);
    const url = new URL(call.path, 'http://unused');
    assert.equal(url.pathname, endpoint);
    assert.equal(url.searchParams.get('search'), 'admin+test@example.com');
    assert.equal(url.searchParams.get('page'), '3');
    assert.equal(url.searchParams.get('limit'), '15');
    assert.equal(call.init.signal, signal);
    assert.equal(call.init.method, undefined);
    await list({ search: '   ' });
    assert.equal(new URL(calls.at(-1).path, 'http://unused').searchParams.has('search'), false);
    const before = calls.length;
    assert.throws(() => list({ search: 'x'.repeat(256) }), /255/);
    assert.equal(calls.length, before);
  }
});

test('shared search field limits input and paste to 255 characters', () => {
  const icons = loadTs('components/admin/admin-icon.tsx');
  const controls = loadTs('components/admin/controls.tsx', (specifier) => {
    if (specifier === './admin-icon') return icons;
    if (specifier === '@/features/admin/lib/admin-labels') return labels;
    if (specifier === '@/features/admin/lib/admin-search') return search;
    return require(specifier);
  });
  let inputValue;
  const tree = controls.SearchField({
    value: '',
    placeholder: 'Tìm email',
    onChange: (value) => {
      inputValue = value;
    },
  });
  const input = tree.props.children.find((child) => child?.type === 'input');
  assert.equal(input.props.maxLength, 255);
  input.props.onChange({ target: { value: 'x'.repeat(300) } });
  assert.equal(inputValue.length, 255);
  assert.match(renderToStaticMarkup(tree), /maxLength="255"/);
});

function screenHarness(path, stateValues, fixture, apiExport) {
  let index = 0;
  let query;
  const calls = [];
  const Wrapper = ({ children }) => React.createElement('div', null, children);
  const components = new Proxy(
    {
      SearchField: (props) =>
        React.createElement('input', {
          placeholder: props.placeholder,
          value: props.value,
          readOnly: true,
        }),
      PageHeader: ({ title, description }) =>
        React.createElement('header', null, title, description),
      TextLink: ({ href, children }) => React.createElement('a', { href }, children),
      ExcelExportButton: ({ children }) => React.createElement('button', null, children),
    },
    { get: (target, name) => target[name] ?? Wrapper },
  );
  const screen = loadTs(`features/admin/screens/${path}`, (specifier) => {
    if (specifier === 'react')
      return {
        ...React,
        useState: (initial) => {
          const slot = index++;
          if (!(slot in stateValues)) stateValues[slot] = initial;
          return [
            stateValues[slot],
            (value) => {
              stateValues[slot] = value;
            },
          ];
        },
      };
    if (specifier === '@/components/admin') return components;
    if (specifier === '../hooks/use-debounced-value')
      return { useDebouncedValue: (value) => value };
    if (specifier === '../hooks/use-admin-query')
      return {
        useAdminQuery: (key, callback) => {
          query = { key, callback };
          return { data: fixture, error: null, loading: false, refetch: () => {} };
        },
      };
    if (specifier.includes('/api/'))
      return {
        [apiExport]: async (params, signal) => {
          calls.push({ params, signal });
          return fixture;
        },
      };
    if (specifier === '../lib/admin-labels') return labels;
    if (specifier === '../lib/admin-export-columns') return { paymentExportColumns: [] };
    if (specifier === '../lib/api-error') return { adminErrorMessage: (error) => String(error) };
    if (specifier === '../lib/format') return loadTs('features/admin/lib/format.ts');
    return require(specifier);
  });
  const render = (name) => {
    index = 0;
    return screen[name]();
  };
  return { render, getQuery: () => query, calls, components };
}
function findElement(tree, type) {
  if (Array.isArray(tree)) return tree.map((child) => findElement(child, type)).find(Boolean);
  if (!tree || typeof tree !== 'object') return undefined;
  if (tree.type === type) return tree;
  return findElement(tree.props?.children, type);
}

test('audit search is sent with existing filters, changes the cache key and resets pagination', async () => {
  const states = [
    4,
    15,
    ' admin@example.com ',
    'PAYMENT_SYNCED',
    'PAYMENT',
    '2026-10-01',
    '2026-10-07',
    null,
  ];
  const fixture = { data: [], meta: { total: 0, page: 4, totalPages: 0 } };
  const harness = screenHarness('audit-logs-screen.tsx', states, fixture, 'listAdminAuditLogs');
  const tree = harness.render('AuditLogsScreen');
  const oldKey = harness.getQuery().key;
  assert.equal(JSON.parse(oldKey)[3], 'admin@example.com');
  const signal = new AbortController().signal;
  await harness.getQuery().callback(signal);
  assert.deepEqual(harness.calls.at(-1).params, {
    page: 4,
    limit: 15,
    search: 'admin@example.com',
    action: 'PAYMENT_SYNCED',
    targetType: 'PAYMENT',
    from: new Date('2026-10-01T00:00:00.000').toISOString(),
    to: new Date('2026-10-07T23:59:59.999').toISOString(),
  });
  assert.equal(harness.calls.at(-1).signal, signal);
  const field = findElement(tree, harness.components.SearchField);
  field.props.onChange('Nguyễn Ánh');
  harness.render('AuditLogsScreen');
  assert.equal(states[0], 1);
  assert.notEqual(harness.getQuery().key, oldKey);
  await harness.getQuery().callback(signal);
  assert.equal(harness.calls.at(-1).params.search, 'Nguyễn Ánh');
  field.props.onChange('   ');
  harness.render('AuditLogsScreen');
  await harness.getQuery().callback(signal);
  assert.equal(harness.calls.at(-1).params.search, undefined);
});

test('payment export stays enabled for a loaded keyword with surrounding whitespace', async () => {
  const fixture = { data: [], meta: { total: 1, page: 1, totalPages: 1 } };
  const harness = screenHarness(
    'payments-screen.tsx',
    [1, 20, ' admin@example.com ', '', 'newest'],
    fixture,
    'listAdminPayments',
  );
  const tree = harness.render('PaymentsScreen');
  const header = findElement(tree, harness.components.PageHeader);
  const exportButton = findElement(header.props.actions, harness.components.ExcelExportButton);
  assert.equal(exportButton.props.disabled, false);
  await exportButton.props.getPage(2, 100, new AbortController().signal);
  assert.equal(harness.calls.at(-1).params.search, 'admin@example.com');
  assert.equal(harness.calls.at(-1).params.page, 2);
});

test('closure table preserves backend filtered counts and links to the matching latest report', async () => {
  const fixture = {
    data: [
      {
        place: {
          id: 1,
          name: 'Hồ Hoàn Kiếm',
          formattedAddress: 'Hà Nội',
          businessStatus: 'OPERATIONAL',
        },
        reportCount: 2,
        reasonCounts: { CLOSED_TEMPORARILY: 2, CLOSED_PERMANENTLY: 0 },
        latestReportedAt: '2026-10-07T00:00:00.000Z',
        latestReport: { id: 17, reporter: { fullName: 'Nguyễn Ánh', email: 'match@example.com' } },
      },
    ],
    meta: { total: 1, page: 1, totalPages: 1 },
  };
  const harness = screenHarness(
    'closure-reports-screen.tsx',
    [1, 20, ' match@example.com ', 'PENDING', '', 'most_reported'],
    fixture,
    'listClosureReports',
  );
  const tree = harness.render('ClosureReportsScreen');
  const html = renderToStaticMarkup(tree);
  assert.match(html, /Báo cáo khớp bộ lọc/);
  assert.match(html, /text-lg font-bold">2<\/td>/);
  assert.match(html, /Tạm thời: 2/);
  assert.match(html, /match@example.com/);
  assert.match(html, /href="\/admin\/closure-reports\/17"/);
  await harness.getQuery().callback(new AbortController().signal);
  assert.equal(harness.calls.at(-1).params.search, 'match@example.com');
});
