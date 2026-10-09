const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

// Load the real TS modules with native/network boundaries mocked, without Metro.
function loadModule(relativePath, mocks = {}, globals = {}) {
  const filename = path.join(__dirname, '..', relativePath);
  const source = ts.transpileModule(readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(
    source,
    {
      exports,
      require: (name) => {
        if (name in mocks) return mocks[name];
        throw new Error(`Unexpected dependency: ${name}`);
      },
      ...globals,
    },
    { filename },
  );
  return exports;
}

const navigation = loadModule('src/lib/place-navigation.ts');
const paymentNavigation = loadModule('src/lib/payment-navigation.ts', {}, { URL });

test('PayOS localhost success/cancel callbacks match only the current order', () => {
  for (const status of ['PAID', 'CANCELLED', 'PENDING']) {
    assert.equal(
      paymentNavigation.isPaymentReturnUrl(
        `http://localhost:3001/payment/success?code=00&orderCode=123&status=${status}`,
        '123',
      ),
      true,
    );
  }
  assert.equal(
    paymentNavigation.isPaymentReturnUrl('wego://payment-result?orderCode=123&status=PAID', '123'),
    true,
  );
  assert.equal(
    paymentNavigation.isPaymentReturnUrl('https://pay.payos.vn/checkout/123', '123'),
    false,
  );
  assert.equal(
    paymentNavigation.isPaymentReturnUrl(
      'http://localhost:3001/payment/success?orderCode=456&status=PAID',
      '123',
    ),
    false,
  );
  assert.equal(paymentNavigation.isPaymentReturnUrl('invalid url', '123'), false);
});

test('payment routes reject invalid, repeated or unsafe payment IDs', () => {
  assert.equal(paymentNavigation.parsePaymentId('42'), 42);
  for (const value of [undefined, '', '0', '-1', '1.2', 'NaN', '9007199254740992', ['42', '43']]) {
    assert.equal(paymentNavigation.parsePaymentId(value), null);
  }
});
const { Colors } = loadModule('src/lib/theme.ts');
const { resolveThemeColor, DarkColors } = loadModule('src/lib/theme-colors.ts', {
  './theme': { Colors },
});

test('AI venue without an ID opens detail with name and destination', () => {
  const href = navigation.getTripPlaceDetailHref({ aiPlaceName: 'Chợ Đà Lạt' }, 'Đà Lạt');
  assert.equal(href.pathname, '/place-detail');
  assert.equal(href.params.name, 'Chợ Đà Lạt');
  assert.equal(href.params.destination, 'Đà Lạt');
  assert.equal(href.params.id, undefined);
});

test('cached and suggested places preserve BE identifiers, including nested cache ID', () => {
  const href = navigation.getTripPlaceDetailHref({
    placeCache: { id: 42, googlePlaceId: 'ChIJ-real-id', name: 'Chợ Đà Lạt' },
  });
  assert.equal(href.params.id, '42');
  assert.equal(href.params.googlePlaceId, 'ChIJ-real-id');
  assert.equal(navigation.getTripPlaceDetailHref({ placeCacheId: 42 }).params.id, '42');
});

test('unlocated activities do not fabricate a venue; linked activities open real detail', () => {
  for (const locationMode of ['UNSPECIFIED', 'STAY_AT_PREVIOUS']) {
    assert.equal(
      navigation.getTripPlaceDetailHref({
        itemType: 'ACTIVITY',
        locationMode,
        activityTitle: 'Nghỉ ngơi',
      }),
      null,
    );
  }
  assert.equal(
    navigation.getTripPlaceDetailHref({
      itemType: 'ACTIVITY',
      locationMode: 'LINKED',
      placeCacheId: 42,
    }).params.id,
    '42',
  );
});

test('name lookup supports Vietnamese accents and rejects ambiguous/wrong-city venues', () => {
  const candidates = [
    { name: 'Chợ Đà Lạt', formattedAddress: 'Đà Lạt, Lâm Đồng' },
    { name: 'Chợ Đà Lạt', formattedAddress: 'Hà Nội' },
  ];
  assert.equal(navigation.findExactPlaceMatch(candidates, 'cho da lat', 'Đà Lạt'), candidates[0]);
  assert.equal(navigation.findExactPlaceMatch(candidates, 'Chợ Đà Lạt'), undefined);
  assert.equal(navigation.findExactPlaceMatch(candidates, 'Chợ Đà Lạt', 'Đà Nẵng'), undefined);
  assert.equal(navigation.findExactPlaceMatch(candidates, 'Quán khác', 'Đà Lạt'), undefined);
});

test('theme separates white foreground, dark surfaces, brand buttons and borders', () => {
  assert.equal(resolveThemeColor(Colors.white, 'foreground', 'dark'), '#FFFFFF');
  assert.equal(resolveThemeColor(Colors.white, 'background', 'dark'), DarkColors.white);
  assert.equal(resolveThemeColor(Colors.background, 'background', 'dark'), DarkColors.background);
  assert.equal(resolveThemeColor(Colors.blue500, 'background', 'dark'), Colors.blue500);
  assert.equal(resolveThemeColor(Colors.separator, 'border', 'dark'), DarkColors.inputBorder);
  assert.equal(resolveThemeColor(Colors.textPrimary, 'foreground', 'dark'), DarkColors.textPrimary);
  assert.equal(resolveThemeColor('#F8FAFC', 'background', 'light'), '#F8FAFC');
});

function luminance(hex) {
  const rgb = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}

test('dark text and category labels retain readable contrast on their surfaces', () => {
  for (const [foreground, background] of [
    [Colors.textPrimary, Colors.white],
    [Colors.textMuted, Colors.background],
    ['#B45309', '#FEF3C7'],
    ['#059669', '#ECFDF5'],
    ['#0058A8', '#EFF6FF'],
    ['#DC2626', '#FEE2E2'],
  ]) {
    const fg = resolveThemeColor(foreground, 'foreground', 'dark');
    const bg = resolveThemeColor(background, 'background', 'dark');
    assert.ok((luminance(fg) + 0.05) / (luminance(bg) + 0.05) >= 4.5, `${fg} on ${bg}`);
  }
});

test('avatar native multipart sends a URI file and AVATAR purpose, without fetching local Blob', async () => {
  let request;
  class NativeFormData {
    parts = [];
    append(key, value) {
      this.parts.push([key, value]);
    }
  }
  const { uploadApi } = loadModule(
    'src/features/upload/api/upload.api.ts',
    {
      'react-native': { Platform: { OS: 'android' } },
      '@/lib/api-client': {
        apiFetch: async (url, init) => {
          request = { url, init };
          return { url: 'https://images.example/avatar.jpg' };
        },
      },
    },
    {
      FormData: NativeFormData,
      fetch: () => {
        throw new Error('Native upload must not fetch a Blob');
      },
    },
  );
  const file = { uri: 'file:///avatar.jpg', name: 'avatar.jpg', type: 'image/jpeg' };
  const response = await uploadApi.uploadImage(file, 'AVATAR');
  assert.equal(request.url, '/api/v1/upload?purpose=AVATAR');
  assert.equal(request.init.method, 'POST');
  assert.equal(request.init.body.parts[0][0], 'file');
  assert.equal(request.init.body.parts[0][1], file);
  assert.equal(response.url, 'https://images.example/avatar.jpg');
});

test('web multipart retains Blob upload with original filename', async () => {
  let request;
  class WebFormData {
    append(key, value, name) {
      this.part = { key, value, name };
    }
  }
  const blob = { type: 'image/png' };
  const { uploadApi } = loadModule(
    'src/features/upload/api/upload.api.ts',
    {
      'react-native': { Platform: { OS: 'web' } },
      '@/lib/api-client': {
        apiFetch: async (_url, init) => {
          request = init;
          return {};
        },
      },
    },
    { FormData: WebFormData, fetch: async () => ({ ok: true, blob: async () => blob }) },
  );
  await uploadApi.uploadImage({ uri: 'blob:avatar', name: 'avatar.png', type: 'image/png' });
  assert.equal(request.body.part.value, blob);
  assert.equal(request.body.part.name, 'avatar.png');
});
