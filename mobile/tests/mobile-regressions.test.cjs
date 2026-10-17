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

const tripInvites = loadModule('src/lib/trip-invite.ts', {}, { URL });
const inviteToken = 'd83c21a4-921d-4034-a212-f4705a6bb9a2';

test('app invite links round-trip the BE token and still accept legacy web links', () => {
  const link = tripInvites.buildTripInviteLink(inviteToken.toUpperCase());
  assert.equal(link, `wego://join/${inviteToken}`);
  for (const value of [
    link,
    `  ${inviteToken}  `,
    `wego:///join/${inviteToken}`,
    `http://localhost:5173/join/${inviteToken}`,
    `https://example.com/join/${inviteToken}/?source=zalo`,
  ]) {
    assert.equal(tripInvites.parseTripInviteToken(value), inviteToken);
  }
});

test('invalid scanned/shared values never become invite tokens or post-login redirects', () => {
  for (const value of [
    '',
    undefined,
    [inviteToken],
    'invalid-token',
    `wego://other/join/${inviteToken}`,
    `https://example.com/other/${inviteToken}`,
    `wego://join/${inviteToken}/accept`,
    `javascript:join/${inviteToken}`,
    'https://example.com/join/%xx',
  ]) {
    assert.equal(tripInvites.parseTripInviteToken(value), null);
    assert.equal(tripInvites.getPostAuthInviteHref(value), '/(main)/home');
  }
  assert.throws(() => tripInvites.buildTripInviteLink('invalid'), /không hợp lệ/);
  assert.equal(
    JSON.stringify(tripInvites.getPostAuthInviteHref(inviteToken)),
    JSON.stringify({ pathname: '/join/[token]', params: { token: inviteToken } }),
  );
});

test('QR scanning ignores unrelated codes and accepts only one invitation per camera session', () => {
  const accepted = [];
  let invalidCount = 0;
  const onInvite = (token) => accepted.push(token);
  const onInvalid = () => invalidCount++;
  const scan = tripInvites.createTripInviteScanHandler(onInvite, onInvalid);
  scan('https://example.com');
  scan('https://example.com');
  assert.equal(invalidCount, 1);
  assert.deepEqual(accepted, []);

  scan(`http://localhost:5173/join/${inviteToken}`);
  for (let i = 0; i < 20; i++) scan(`wego://join/${inviteToken}`);
  scan('aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');
  assert.deepEqual(accepted, [inviteToken]);

  // Closing/reopening the scanner permits retry after a failed/expired invitation.
  const nextScan = tripInvites.createTripInviteScanHandler(onInvite, onInvalid);
  nextScan(inviteToken);
  assert.deepEqual(accepted, [inviteToken, inviteToken]);
});

function inviteImageHarness({ canceled = false, codes = [], scanError } = {}) {
  const calls = { picker: [], scans: [] };
  const api = loadModule('src/lib/trip-invite-image.ts', {
    './trip-invite': tripInvites,
    'expo-image-picker': {
      UIImagePickerPreferredAssetRepresentationMode: { Compatible: 'compatible' },
      launchImageLibraryAsync: async (options) => {
        calls.picker.push(options);
        return canceled
          ? { canceled: true, assets: null }
          : { canceled: false, assets: [{ uri: 'file:///cache/invite.png' }] };
      },
    },
    'expo-camera': {
      scanFromURLAsync: async (...args) => {
        calls.scans.push(args);
        if (scanError) throw scanError;
        return codes.map((data) => ({ data }));
      },
    },
  });
  return { ...api, calls };
}

test('library QR decoding keeps the image local and accepts legacy localhost invitation screenshots', async () => {
  const { pickTripInviteFromLibrary, calls } = inviteImageHarness({
    codes: ['https://example.com', `http://localhost:5173/join/${inviteToken}`, inviteToken],
  });
  assert.equal(await pickTripInviteFromLibrary(), inviteToken);
  assert.equal(calls.picker[0].allowsEditing, false);
  assert.equal(calls.picker[0].quality, 1);
  assert.equal(calls.scans[0][0], 'file:///cache/invite.png');
  assert.equal(JSON.stringify(calls.scans[0][1]), JSON.stringify(['qr']));
});

test('canceling library selection never scans or accepts an invitation', async () => {
  const { pickTripInviteFromLibrary, calls } = inviteImageHarness({ canceled: true });
  assert.equal(await pickTripInviteFromLibrary(), null);
  assert.equal(calls.scans.length, 0);
});

test('unreadable, unrelated, and ambiguous QR images cannot select a trip', async () => {
  for (const [codes, message] of [
    [[], /Không tìm thấy QR/],
    [['https://example.com'], /không chứa mã mời/],
    [[inviteToken, 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'], /nhiều lời mời/],
  ]) {
    const { pickTripInviteFromLibrary } = inviteImageHarness({ codes });
    await assert.rejects(pickTripInviteFromLibrary(), message);
  }
  const { pickTripInviteFromLibrary } = inviteImageHarness({
    scanError: new Error('Cannot load image'),
  });
  await assert.rejects(pickTripInviteFromLibrary(), /Cannot load image/);
});

test('invitation preview is public while acceptance still uses authenticated existing API', async () => {
  const calls = [];
  const { tripsApi } = loadModule('src/features/trips/api/trips.api.ts', {
    '@/lib/api-client': {
      apiFetch: async (...args) => {
        calls.push(args);
        return {};
      },
    },
  });
  await tripsApi.previewInvite(inviteToken);
  await tripsApi.acceptInvite(inviteToken);
  assert.equal(calls[0][0], `/api/v1/trips/invites/${inviteToken}`);
  assert.equal(calls[0][2].skipAuth, true);
  assert.equal(calls[1][0], `/api/v1/trips/invites/${inviteToken}/accept`);
  assert.equal(calls[1][1].method, 'POST');
  assert.equal(calls[1][2], undefined);
});

test('back navigation returns through history or a fallback without trapping direct links', () => {
  const calls = [];
  let hasHistory = false;
  let now = 1000;
  const { router } = loadModule(
    'src/lib/navigation.ts',
    {
      'expo-router': {
        router: {
          canGoBack: () => hasHistory,
          back: () => calls.push('back'),
          replace: (href) => calls.push(href),
        },
      },
    },
    { Date: { now: () => now } },
  );
  router.back();
  router.back(); // Ignore rapid repeated presses, including fallback navigation.
  assert.deepEqual(calls, ['/(main)/home']);
  now += 601;
  router.back('/(main)/profile');
  assert.deepEqual(calls, ['/(main)/home', '/(main)/profile']);
  now += 601;
  hasHistory = true;
  router.back('/(main)/trip');
  assert.deepEqual(calls, ['/(main)/home', '/(main)/profile', 'back']);
});

function googleLoginHarness({
  androidId = 'android-client',
  webId = 'server-client',
  response,
  error,
  platform = 'android',
  executionEnvironment = 'standalone',
} = {}) {
  const calls = { configurations: [], tokens: [], nativeLoads: 0 };
  const native = {
    GoogleSignin: {
      configure: (config) => calls.configurations.push(config),
      hasPlayServices: async () => true,
      signOut: async () => {},
      signIn: async () => {
        if (error) throw error;
        return response ?? { type: 'success', data: { idToken: 'google-id-token' } };
      },
    },
    isErrorWithCode: (value) => typeof value?.code === 'string',
    statusCodes: {
      SIGN_IN_CANCELLED: 'CANCELLED',
      IN_PROGRESS: 'IN_PROGRESS',
      PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE',
    },
  };
  const loginResult = { accessToken: 'access', refreshToken: 'refresh', user: { id: 1 } };
  const mocks = {
    'expo-constants': {
      __esModule: true,
      default: { executionEnvironment },
      ExecutionEnvironment: { StoreClient: 'storeClient' },
    },
    'react-native': { Platform: { OS: platform } },
    '@/lib/env': { env: { googleAndroidClientId: androidId, googleWebClientId: webId } },
    './auth.api': {
      authApi: {
        loginWithGoogle: async (token) => {
          calls.tokens.push(token);
          return loginResult;
        },
      },
    },
  };
  Object.defineProperty(mocks, '@react-native-google-signin/google-signin', {
    get() {
      calls.nativeLoads++;
      return native;
    },
  });
  return { ...loadModule('src/features/auth/api/google-sign-in.ts', mocks), calls, loginResult };
}

test('native Android login requests a server ID token and passes it to our API', async () => {
  const harness = googleLoginHarness();
  assert.equal(await harness.signInWithGoogle(), harness.loginResult);
  assert.equal(harness.calls.configurations[0].webClientId, 'server-client');
  assert.equal('androidClientId' in harness.calls.configurations[0], false);
  assert.deepEqual(harness.calls.tokens, ['google-id-token']);
});

test('Google cancellation or a missing token never creates a backend session', async () => {
  const cancelled = googleLoginHarness({ response: { type: 'cancelled' } });
  assert.equal(await cancelled.signInWithGoogle(), null);
  assert.deepEqual(cancelled.calls.tokens, []);
  const missing = googleLoginHarness({ response: { type: 'success', data: { idToken: null } } });
  await assert.rejects(missing.signInWithGoogle(), /Không lấy được/);
  assert.deepEqual(missing.calls.tokens, []);
});

test('mistaken client IDs and unsupported builds fail before loading the native SDK', async () => {
  for (const options of [
    { androidId: 'android-client', webId: 'android-client' },
    { webId: '' },
    { platform: 'web' },
    { executionEnvironment: 'storeClient' },
  ]) {
    const harness = googleLoginHarness(options);
    await assert.rejects(harness.signInWithGoogle());
    assert.equal(harness.calls.nativeLoads, 0);
    assert.deepEqual(harness.calls.tokens, []);
  }
});

test('Android configuration errors identify package and signing fingerprint checks', async () => {
  for (const code of ['10', 'DEVELOPER_ERROR']) {
    const harness = googleLoginHarness({ error: { code } });
    await assert.rejects(harness.signInWithGoogle(), /package, SHA-1/);
    assert.deepEqual(harness.calls.tokens, []);
  }
});

test('Google API login declares ANDROID and loads profile with the newly issued token', async () => {
  const requests = [];
  const profile = { id: 1, avatarUrl: 'https://example.com/avatar.jpg', remainingTrips: 3 };
  const { authApi } = loadModule('src/features/auth/api/auth.api.ts', {
    '@/lib/api-client': {
      apiFetch: async (url, init, options) => {
        requests.push({ url, init, options });
        return url === '/api/v1/auth/google'
          ? { accessToken: 'new-access', refreshToken: 'new-refresh' }
          : profile;
      },
    },
  });
  const result = await authApi.loginWithGoogle('native-google-token');
  assert.deepEqual(JSON.parse(requests[0].init.body), {
    idToken: 'native-google-token',
    platform: 'ANDROID',
  });
  assert.equal(requests[1].url, '/api/v1/users/me');
  assert.equal(requests[1].init.headers.Authorization, 'Bearer new-access');
  assert.equal(result.user, profile);
});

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

test('light-only startup ignores an old dark preference and never waits for storage', () => {
  const nativeModes = [],
    backgrounds = [],
    removed = [];
  const theme = loadModule('src/lib/theme-provider.tsx', {
    react: { useEffect: (effect) => effect(), useMemo: (factory) => factory() },
    'react-native': {
      Platform: { OS: 'android' },
      Appearance: { setColorScheme: (mode) => nativeModes.push(mode) },
      useWindowDimensions: () => ({ width: 320, fontScale: 1 }),
    },
    'expo-system-ui': { setBackgroundColorAsync: async (color) => backgrounds.push(color) },
    '@react-native-async-storage/async-storage': {
      __esModule: true,
      default: {
        getItem: () => {
          throw new Error('Old dark preference must not be read');
        },
        removeItem: async (key) => removed.push(key),
      },
    },
    './theme': { Colors },
  });
  assert.equal(theme.AppThemeProvider({ children: 'screen' }), 'screen');
  assert.deepEqual(nativeModes, ['light']);
  assert.deepEqual(backgrounds, [Colors.background]);
  assert.deepEqual(removed, ['@wego/theme_mode']);
  const styles = { card: { backgroundColor: '#FFFFFF' } };
  assert.equal(theme.useAppStyles(styles), styles);
  assert.equal(theme.useThemeColor()('#FFFFFF', 'background'), '#FFFFFF');
});

test('a missing BE change-password endpoint cannot report success', async () => {
  const { authApi } = loadModule('src/features/auth/api/auth.api.ts', {
    '@/lib/api-client': {
      apiFetch: async () => {
        throw { status: 404 };
      },
    },
  });
  await assert.rejects(authApi.changePassword({ oldPassword: 'old', newPassword: 'new' }), /OTP/);
});

const { convertFormDataAsync } = loadModule(
  'node_modules/expo/src/winter/fetch/convertFormData.ts',
  {
    '../../utils/blobUtils': { blobToArrayBufferAsync: (blob) => blob.arrayBuffer() },
  },
  { Blob, TextEncoder, Uint8Array },
);

test('native upload sends bytes that the real SDK 57 FormData serializer accepts', async () => {
  let request;
  class NativeFormData {
    parts = [];
    append(key, value) {
      this.parts.push([key, value]);
    }
    *entries() {
      yield* this.parts;
    }
  }
  class NativeFile {
    constructor(uri) {
      this.uri = uri;
    }
    name = 'avatar.jpg';
    type = 'image/jpeg';
    async bytes() {
      return new Uint8Array([255, 216, 255, 224]);
    }
  }
  const { uploadApi } = loadModule(
    'src/features/upload/api/upload.api.ts',
    {
      'react-native': { Platform: { OS: 'android' } },
      'expo-file-system': { File: NativeFile },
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
  assert.ok(request.init.body.parts[0][1] instanceof NativeFile);
  assert.equal(request.init.body.parts[0][1].uri, file.uri);
  const serialized = await convertFormDataAsync(request.init.body, 'test-boundary');
  const encoded = Buffer.from(serialized.body);
  assert.ok(encoded.includes(Buffer.from('name="file"; filename="avatar.jpg"')));
  assert.ok(encoded.includes(Buffer.from('content-type: image/jpeg')));
  assert.ok(encoded.includes(Buffer.from([255, 216, 255, 224])));
  const legacy = new NativeFormData();
  legacy.append('file', file);
  await assert.rejects(convertFormDataAsync(legacy, 'test-boundary'), /Unsupported FormDataPart/);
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
