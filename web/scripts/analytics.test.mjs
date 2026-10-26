import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = fileURLToPath(new URL('../', import.meta.url));
const base = 'src/features/admin/analytics/';
const plain = (value) => JSON.parse(JSON.stringify(value));
function loader(options = {}) {
  const context = vm.createContext({
    URL,
    URLSearchParams,
    Date,
    Intl,
    AbortSignal,
    Response,
    Request,
    console,
    process: { env: options.env ?? {} },
    fetch:
      options.fetch ??
      (() => {
        throw new Error('Unexpected network request');
      }),
  });
  const loaded = new Map();
  function load(relative) {
    const file = path.resolve(root, relative);
    if (loaded.has(file)) return loaded.get(file).exports;
    const mod = { exports: {} };
    loaded.set(file, mod);
    const output = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        esModuleInterop: true,
      },
    }).outputText;
    const resolve = (name) => {
      if (name in (options.mocks ?? {})) return options.mocks[name];
      if (name === 'server-only') return {};
      if (name.startsWith('.'))
        return load(path.relative(root, path.resolve(path.dirname(file), name)) + '.ts');
      throw new Error('Unexpected dependency ' + name);
    };
    vm.runInContext('(function(require,module,exports){' + output + '\n})', context, {
      filename: file,
    })(resolve, mod, mod.exports);
    return mod.exports;
  }
  return load;
}
const model = loader()(base + 'analytics-model.ts');
const range = { from: '2026-10-01', to: '2026-10-03' };
const dim = (...values) => values.map((value) => ({ value }));
const met = (...values) => values.map((value) => ({ value: String(value) }));
function payload() {
  return {
    reports: [
      {
        rows: [{ metricValues: met(6, 3, 9) }],
        rowCount: 1,
        metadata: { timeZone: 'Asia/Ho_Chi_Minh' },
      },
      {
        rows: [
          { dimensionValues: dim('20261001'), metricValues: met(4) },
          { dimensionValues: dim('20261003'), metricValues: met(2) },
        ],
        rowCount: 2,
      },
      {
        rows: [
          { dimensionValues: dim('facebook', 'social', 'launch'), metricValues: met(4, 3, 6) },
          { dimensionValues: dim('tiktok', 'social', 'bio'), metricValues: met(2, 2, 3) },
        ],
        rowCount: 2,
      },
      {
        rows: [
          { dimensionValues: dim('facebook', 'social', 'launch'), metricValues: met(2) },
          { dimensionValues: dim('tiktok', 'social', 'bio'), metricValues: met(1) },
        ],
        rowCount: 2,
      },
      { rows: [{ metricValues: met(3) }], rowCount: 1 },
    ],
  };
}

test('UTM links use the real landing domain, normalize names and preserve existing query/hash', () => {
  const url = new URL(
    model.buildUtmLink(
      'https://wego-platform.vercel.app/?ref=group&utm_source=old#download',
      'tiktok',
      '  WeGo Launch ',
      ' Bio Video ',
    ),
  );
  assert.equal(url.hostname, 'wego-platform.vercel.app');
  assert.equal(url.searchParams.get('ref'), 'group');
  assert.equal(url.searchParams.get('utm_source'), 'tiktok');
  assert.equal(url.searchParams.get('utm_campaign'), 'wego launch');
  assert.equal(url.searchParams.getAll('utm_source').length, 1);
  assert.equal(url.hash, '#download');
  assert.throws(
    () => model.buildUtmLink('https://evil.test/', 'facebook', 'launch', ''),
    /landing/,
  );
  assert.throws(
    () => model.buildUtmLink('javascript:alert(1)', 'facebook', 'launch', ''),
    /landing/,
  );
  assert.throws(() => model.buildUtmLink(model.LANDING_PAGE_URL, 'facebook', '', ''), /chiến dịch/);
});

test('date validation enforces real inclusive dates, order, future and 90-day maximum', () => {
  const today = '2026-10-25';
  for (const bad of [
    { from: '2026-02-30', to: today },
    { from: today, to: '2026-10-01' },
    { from: '2026-10-01', to: '2026-10-26' },
    { from: '2026-01-01', to: today },
    { from: '10/01/2026', to: today },
  ])
    assert.throws(() => model.validateRange(bad, today));
  assert.deepEqual(plain(model.dateRange(7, today)), { from: '2026-10-19', to: today });
  assert.deepEqual(plain(model.validateRange({ from: '2026-07-28', to: today }, today)), {
    from: '2026-07-28',
    to: today,
  });
  assert.equal(model.todayInVietnam(new Date('2026-10-24T18:00:00Z')), '2026-10-25');
});

test('Google reports use session attribution, exact landing hostname and download event filter', () => {
  const requests = model.buildReportRequests(range);
  assert.equal(requests.length, 5);
  assert.deepEqual(
    plain(requests[2].dimensions),
    ['sessionSource', 'sessionMedium', 'sessionCampaignName'].map((name) => ({ name })),
  );
  assert.equal(
    requests[0].dimensionFilter.andGroup.expressions[0].filter.stringFilter.value,
    'wego-platform.vercel.app',
  );
  assert.equal(
    requests[3].dimensionFilter.andGroup.expressions[1].filter.stringFilter.value,
    'apk_download_click',
  );
  assert.equal(requests[3].metrics[0].name, 'eventCount');
  assert.equal(
    requests[0].dimensionFilter.andGroup.expressions[1].notExpression.filter.stringFilter.value,
    '/admin',
  );
});

test('report totals preserve GA4 unique users, session/download attribution and zero days', () => {
  const report = model.parseReport(payload(), range);
  assert.deepEqual(plain(report.totals), { sessions: 6, users: 3, views: 9, downloads: 3 });
  assert.equal(
    report.campaigns.reduce((n, row) => n + row.users, 0),
    5,
  );
  assert.equal(report.platforms.find((row) => row.platform === 'facebook').sessions, 4);
  assert.equal(report.platforms.find((row) => row.platform === 'tiktok').downloads, 1);
  assert.deepEqual(plain(report.daily), [
    { date: '2026-10-01', sessions: 4 },
    { date: '2026-10-02', sessions: 0 },
    { date: '2026-10-03', sessions: 2 },
  ]);
});

test('preserves direct, unknown and other sources and does not guess platform by substring', () => {
  assert.equal(model.platformForSource('l.facebook.com'), 'facebook');
  assert.equal(model.platformForSource('vm.tiktok.com'), 'tiktok');
  assert.equal(model.platformForSource('(direct)'), 'direct');
  assert.equal(model.platformForSource('(not set)'), 'unknown');
  assert.equal(model.platformForSource('facebook.evil.test'), 'other');
  assert.equal(model.platformForSource('newsletter'), 'other');
});

test('empty legitimate GA4 reports return zeros while malformed/truncated reports fail', () => {
  assert.equal(model.parseReport({ reports: [{}, {}, {}, {}, {}] }, range).totals.sessions, 0);
  assert.throws(() => model.parseReport({ reports: [] }, range));
  const bad = payload();
  bad.reports[2].rowCount = 10001;
  assert.throws(() => model.parseReport(bad, range), /giới hạn/);
  const metric = payload();
  metric.reports[0].rows[0].metricValues[0].value = 'NaN';
  assert.throws(() => model.parseReport(metric, range), /số liệu/);
  const missing = payload();
  missing.reports[0].rows = [null];
  assert.throws(() => model.parseReport(missing, range));
});

test('threshold and sampling warnings remain visible instead of inventing complete totals', () => {
  const data = payload();
  data.reports[0].metadata = {
    subjectToThresholding: true,
    dataLossFromOtherRow: true,
    samplingMetadatas: [{}],
  };
  assert.equal(model.parseReport(data, range).warnings.length, 3);
});

function boundary({
  sessionStatus = 200,
  session = { id: 1, role: 'ADMIN', status: 'ACTIVE' },
  loadReport = async () => ({ configured: false, missing: ['GA4_PROPERTY_ID'] }),
} = {}) {
  let sessions = 0,
    reports = 0;
  const create = loader()(base + 'analytics-handler.ts').createAnalyticsHandler;
  const handle = create({
    apiUrl: 'https://backend.test/',
    fetchSession: async (url, init) => {
      sessions++;
      assert.equal(url, 'https://backend.test/api/v1/admin/me');
      assert.equal(init.cache, 'no-store');
      assert.equal(init.redirect, 'error');
      assert.equal(init.headers.Authorization, 'Bearer fake-token');
      return Response.json(session, { status: sessionStatus });
    },
    loadReport: async (input) => {
      reports++;
      return loadReport(input);
    },
  });
  const request = (token = 'fake-token', query = 'from=2026-10-01&to=2026-10-03') =>
    new Request('https://admin.test/api/admin/analytics?' + query, {
      headers: token ? { authorization: 'Bearer ' + token } : {},
    });
  return { handle, request, count: () => ({ sessions, reports }) };
}

test('analytics endpoint authenticates before exposing configuration or cached report', async () => {
  const api = boundary();
  assert.equal((await api.handle(api.request(''))).status, 401);
  assert.deepEqual(api.count(), { sessions: 0, reports: 0 });
  const first = await api.handle(api.request()),
    second = await api.handle(api.request());
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal(first.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(api.count(), { sessions: 2, reports: 2 });
  assert.deepEqual(await first.json(), { configured: false, missing: ['GA4_PROPERTY_ID'] });
});

test('rejects expired sessions, non-admin and inactive accounts without querying Google', async () => {
  for (const options of [
    { sessionStatus: 401 },
    { sessionStatus: 403 },
    { session: { role: 'USER', status: 'ACTIVE' } },
    { session: { role: 'ADMIN', status: 'BANNED' } },
  ]) {
    const api = boundary(options);
    assert.ok([401, 403].includes((await api.handle(api.request())).status));
    assert.equal(api.count().reports, 0);
  }
});

test('validates dates after auth and returns sanitized upstream errors', async () => {
  const api = boundary();
  assert.equal(
    (await api.handle(api.request('fake-token', 'from=2026-10-01&from=2026-10-02&to=2026-10-03')))
      .status,
    400,
  );
  assert.equal(api.count().reports, 0);
  const broken = boundary({
    loadReport: async () => {
      throw new Error('PRIVATE-KEY-MUST-NOT-LEAK');
    },
  });
  const response = await broken.handle(broken.request());
  assert.equal(response.status, 502);
  assert.ok(!(await response.text()).includes('PRIVATE-KEY'));
});

const credentials = {
  GA4_PROPERTY_ID: '123456',
  GA4_CLIENT_EMAIL: 'report@wego-test.iam.gserviceaccount.com',
  GA4_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----\nFAKE-KEY-FIXTURE\n-----END PRIVATE KEY-----',
};
function server(fetchImpl, env = credentials) {
  let authCalls = 0;
  class GoogleAuth {
    async getAccessToken() {
      authCalls++;
      return 'google-token-fixture';
    }
  }
  const mod = loader({ env, fetch: fetchImpl, mocks: { 'google-auth-library': { GoogleAuth } } })(
    base + 'analytics-server.ts',
  );
  return { ...mod, authCalls: () => authCalls };
}
test('unconfigured server returns missing field names without contacting Google', async () => {
  const api = server(() => {
    throw new Error('Must not fetch');
  }, {});
  const result = await api.loadAnalyticsReport(range);
  assert.equal(result.configured, false);
  assert.equal(result.missing.length, 3);
  assert.equal(api.authCalls(), 0);
});

test('deduplicates concurrent queries and caches only report data', async () => {
  let calls = 0,
    release;
  const api = server(async (url, init) => {
    calls++;
    assert.equal(
      url,
      'https://analyticsdata.googleapis.com/v1beta/properties/123456:batchRunReports',
    );
    assert.equal(init.headers.Authorization, 'Bearer google-token-fixture');
    assert.equal(init.cache, 'no-store');
    assert.equal(JSON.parse(init.body).requests.length, 5);
    await new Promise((resolve) => {
      release = resolve;
    });
    return Response.json(payload());
  });
  const one = api.loadAnalyticsReport(range),
    two = api.loadAnalyticsReport(range);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls, 1);
  release();
  const [a, b] = await Promise.all([one, two]);
  assert.deepEqual(plain(a), plain(b));
  await api.loadAnalyticsReport(range);
  assert.equal(calls, 1);
  assert.ok(!JSON.stringify(a).includes('FAKE-KEY'));
});

test('does not cache Google errors and surfaces permission/rate-limit failures safely', async () => {
  let calls = 0;
  const api = server(async () => {
    calls++;
    return calls === 1
      ? Response.json({ error: 'PRIVATE-RESPONSE' }, { status: 403 })
      : Response.json(payload());
  });
  await assert.rejects(
    api.loadAnalyticsReport(range),
    (error) => error.status === 502 && !error.message.includes('PRIVATE-RESPONSE'),
  );
  await api.loadAnalyticsReport(range);
  assert.equal(calls, 2);
  const quota = server(async () => Response.json({}, { status: 429 }));
  await assert.rejects(quota.loadAnalyticsReport(range), (error) => error.status === 429);
});

test('same-origin admin API retries against the same route after refreshing its token', async () => {
  const store = new Map([
    ['wego.admin.access-token', 'old'],
    ['wego.admin.refresh-token', 'refresh'],
  ]);
  const calls = [];
  class ApiError extends Error {
    constructor(status, body) {
      super(body?.message ?? 'Error');
      this.status = status;
    }
  }
  // Inject a window only into this isolated loader's VM, not the process globals.
  const source = fs.readFileSync(
    path.join(root, 'src/features/admin/api/admin-api-client.ts'),
    'utf8',
  );
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const loadedModule = { exports: {} };
  const mockWindow = {
    sessionStorage: {
      getItem: (key) => store.get(key),
      setItem: (key, value) => store.set(key, value),
      removeItem: (key) => store.delete(key),
    },
  };
  vm.runInNewContext('(function(require,module,exports){' + code + '})', {
    window: mockWindow,
    AbortSignal,
    fetch: async (url, init) => {
      calls.push({ url, authorization: init.headers.Authorization });
      if (url.endsWith('/auth/refresh'))
        return Response.json({ accessToken: 'new', refreshToken: 'refresh-new' });
      return calls.length === 1
        ? Response.json({ message: 'Expired' }, { status: 401 })
        : Response.json({ configured: false, missing: [] });
    },
  })(
    (name) =>
      name === '@/lib/api-client'
        ? { ApiError, createRequestSignal: () => undefined }
        : name === '@/lib/env'
          ? { env: { apiUrl: 'https://backend.test' } }
          : { clearAdminQueryCache() {}, invalidateAdminQueries() {} },
    loadedModule,
    loadedModule.exports,
  );
  await loadedModule.exports.adminLocalApiFetch('/api/admin/analytics?from=a&to=b');
  assert.deepEqual(
    calls.map((item) => item.url),
    [
      '/api/admin/analytics?from=a&to=b',
      'https://backend.test/api/v1/auth/refresh',
      '/api/admin/analytics?from=a&to=b',
    ],
  );
  assert.equal(calls[2].authorization, 'Bearer new');
});

function tracker({
  url = 'https://wego-platform.vercel.app/?utm_source=tiktok&email=private#invite',
  id = 'G-TEST123',
  dnt,
  config = {},
} = {}) {
  const listeners = {},
    scripts = [];
  const context = {
    window: {
      WEGO_ANALYTICS_CONFIG: { measurementId: id, hostname: 'wego-platform.vercel.app', ...config },
    },
    location: new URL(url),
    URL,
    URLSearchParams,
    navigator: { doNotTrack: dnt },
    document: {
      title: 'WeGo',
      referrer: 'https://facebook.com/post?token=private',
      head: { appendChild: (node) => scripts.push(node) },
      createElement: () => ({}),
      addEventListener: (name, handler) => {
        listeners[name] = handler;
      },
    },
  };
  const code = fs.readFileSync(path.join(root, '../landing-page/analytics.js'), 'utf8');
  const run = () => vm.runInNewContext(code, context);
  run();
  const click = (href, { marked = true, prevented = false } = {}) =>
    listeners.click?.({
      button: 0,
      defaultPrevented: prevented,
      target: { closest: () => ({ getAttribute: () => href, matches: () => marked }) },
    });
  return {
    context,
    scripts,
    run,
    click,
    events: () => context.window.dataLayer?.map((item) => Array.from(item)) ?? [],
  };
}
test('tracker stays disabled with missing ID, local/other hosts, admin pages, or opt-out', () => {
  for (const options of [
    { id: '' },
    { url: 'http://localhost:3000/' },
    { url: 'https://evil.test/' },
    { url: 'https://wego-platform.vercel.app/admin/login' },
    { dnt: '1' },
    { config: { disabled: true } },
  ])
    assert.equal(tracker(options).scripts.length, 0);
});
test('tracker emits one page view, strips unrelated queries and does not duplicate setup', () => {
  const api = tracker();
  api.run();
  assert.equal(api.scripts.length, 1);
  const pages = api.events().filter((item) => item[0] === 'event' && item[1] === 'page_view');
  assert.equal(pages.length, 1);
  assert.ok(pages[0][2].page_location.includes('utm_source=tiktok'));
  assert.ok(!pages[0][2].page_location.includes('email'));
  assert.ok(!pages[0][2].page_referrer.includes('token'));
});
test('download tracker ignores placeholders and counts only eligible click once', () => {
  const api = tracker();
  api.click('#download');
  api.click('');
  api.click('javascript:alert(1)');
  api.click('https://example.com/', { marked: false });
  api.click('https://example.com/app.apk', { prevented: true });
  assert.equal(api.events().filter((item) => item[1] === 'apk_download_click').length, 0);
  api.click('https://example.com/app.apk?signature=private');
  const events = api.events().filter((item) => item[1] === 'apk_download_click');
  assert.equal(events.length, 1);
  assert.equal(events[0][2].link_domain, 'example.com');
  assert.ok(!JSON.stringify(events).includes('signature'));
});
