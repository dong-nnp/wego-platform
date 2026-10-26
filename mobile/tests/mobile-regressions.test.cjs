const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

// Load the real TS modules with native/network boundaries mocked, without Metro.
function loadModule(relativePath, mocks = {}, globals = {}) {
  const { existsSync } = require('node:fs');
  let filename = path.join(__dirname, '..', relativePath);
  if (!existsSync(filename)) {
    const hoisted = path.join(__dirname, '../..', relativePath);
    if (existsSync(hoisted)) filename = hoisted;
  }
  const source = ts.transpileModule(readFileSync(filename, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.React,
    },
  }).outputText;
  const exports = {};
  vm.runInNewContext(
    source,
    {
      exports,
      require: (name) => {
        if (name in mocks) return mocks[name];
        if (name === './request-timeout') return loadModule('src/lib/request-timeout.ts');
        if (name === '@/features/notifications/notification-store') {
          return { notificationStore: { handleUserChange: () => {}, reset: () => {} } };
        }
        throw new Error(`Unexpected dependency: ${name}`);
      },
      AbortController,
      setTimeout,
      clearTimeout,
      setInterval,
      clearInterval,
      ...globals,
    },
    { filename },
  );
  return exports;
}

const navigation = loadModule('src/lib/place-navigation.ts');

test('responsive frames stay within phone/tablet windows and safe areas at large font scales', () => {
  const { getResponsiveMetrics } = loadModule('src/lib/responsive-layout.ts', {
    'react-native': {},
    'react-native-safe-area-context': {},
  });
  for (const width of [280, 320, 360, 390, 430, 600, 768, 1024]) {
    for (const height of [240, 568, 1024]) {
      for (const fontScale of [1, 1.3, 1.5, 2]) {
        const insets = { top: 24, bottom: 20, left: 8, right: 8 };
        const metrics = getResponsiveMetrics(width, height, fontScale, insets);
        assert.ok(metrics.pageWidth <= width - insets.left - insets.right);
        assert.ok(metrics.pageWidth <= 768);
        assert.ok(metrics.modalWidth + 2 * metrics.gutter <= width - 16);
        assert.ok(metrics.modalMaxHeight <= height - insets.top - insets.bottom);
        assert.ok(metrics.actionMinWidth >= 48);
        assert.ok(metrics.actionMinWidth <= metrics.modalWidth - 2 * metrics.modalPadding);
      }
    }
  }
});

test('larger system text increases action space without exceeding dialog width', () => {
  const { getResponsiveMetrics } = loadModule('src/lib/responsive-layout.ts', {
    'react-native': {},
    'react-native-safe-area-context': {},
  });
  const normal = getResponsiveMetrics(390, 844, 1);
  const large = getResponsiveMetrics(390, 844, 2);
  assert.ok(large.actionMinWidth > normal.actionMinWidth);
  assert.equal(large.modalWidth, normal.modalWidth);
  assert.equal(getResponsiveMetrics(390, 844, NaN).actionMinWidth, normal.actionMinWidth);
});

test('community deletion uses the owned-post DELETE endpoint and accepts an empty response', async () => {
  let requestPath;
  let method;
  const { communityApi } = loadModule('src/features/community/api/community.api.ts', {
    '@/lib/api-client': {
      apiFetch: async (value, options) => {
        requestPath = value;
        method = options.method;
        return undefined;
      },
    },
  });
  assert.equal(await communityApi.deletePost(88), undefined);
  assert.equal(requestPath, '/api/v1/community/posts/88');
  assert.equal(method, 'DELETE');
});

function loadTripPublication({ listPosts } = {}) {
  return loadModule('src/features/community/lib/trip-publication.ts', {
    '../api/community.api': {
      communityApi: { listPosts: listPosts ?? (async () => ({ data: [], total: 0 })) },
    },
  });
}

test('trip publication finds existing BE posts using both owner and trip filters', async () => {
  let query;
  const publication = loadTripPublication({
    listPosts: async (params) => {
      query = params;
      return { data: [{ id: 5 }], total: 1 };
    },
  });
  assert.equal(await publication.hasTripPublication(2, 74), true);
  assert.equal(query.userId, 2);
  assert.equal(query.tripId, 74);
  assert.equal(query.limit, 1);
});

test('publication checks remain isolated by user and trip after reopening', async () => {
  const listPosts = async ({ userId, tripId }) => ({
    data: [],
    total: userId === 2 && tripId === 74 ? 1 : 0,
  });
  await loadTripPublication({ listPosts }).rememberTripPublication(2, 74);
  const reloaded = loadTripPublication({ listPosts });
  assert.equal(await reloaded.hasTripPublication(2, 74), true);
  assert.equal(await reloaded.hasTripPublication(3, 74), false);
  assert.equal(await reloaded.hasTripPublication(2, 75), false);
});

test('a failed publication lookup cannot be treated as permission to publish', async () => {
  const publication = loadTripPublication({
    listPosts: async () => {
      throw new Error('Offline');
    },
  });
  publication.rememberTripPublication(2, 74);
  await assert.rejects(publication.hasTripPublication(2, 74), /Offline/);
});

test('deleting the last post unlocks publishing, while deleting only one of several does not', async () => {
  let total = 2;
  const publication = loadTripPublication({ listPosts: async () => ({ data: [], total }) });
  publication.rememberTripPublication(2, 74);
  assert.equal(await publication.hasTripPublication(2, 74), true);
  total = 1;
  assert.equal(await publication.hasTripPublication(2, 74), true);
  total = 0;
  assert.equal(await publication.hasTripPublication(2, 74), false);
});

test('community editing sends PATCH fields without replacing media or trip ownership', async () => {
  let requestPath;
  let options;
  const { communityApi } = loadModule('src/features/community/api/community.api.ts', {
    '@/lib/api-client': {
      apiFetch: async (path, init) => {
        requestPath = path;
        options = init;
        return { id: 88 };
      },
    },
  });
  await communityApi.updatePost(88, {
    title: 'Tiêu đề mới',
    content: 'Nội dung mới',
    experienceRating: null,
  });
  assert.equal(requestPath, '/api/v1/community/posts/88');
  assert.equal(options.method, 'PATCH');
  assert.deepEqual(JSON.parse(options.body), {
    title: 'Tiêu đề mới',
    content: 'Nội dung mới',
    experienceRating: null,
  });
});

test('a late empty lookup cannot undo a publication completed while it was in flight', async () => {
  let resolve;
  const publication = loadTripPublication({
    listPosts: () =>
      new Promise((done) => {
        resolve = done;
      }),
  });
  const pending = publication.hasTripPublication(2, 74);
  while (!resolve) await Promise.resolve();
  await publication.rememberTripPublication(2, 74);
  resolve({ data: [], total: 0 });
  assert.equal(await pending, true);
});

test('community list serializes BE owner and trip filters in its request URL', async () => {
  let requestPath;
  const { communityApi } = loadModule(
    'src/features/community/api/community.api.ts',
    {
      '@/lib/api-client': {
        apiFetch: async (value) => {
          requestPath = value;
          return {};
        },
      },
    },
    { URLSearchParams },
  );
  await communityApi.listPosts({ userId: 2, tripId: 74, limit: 1 });
  const query = new URL(requestPath, 'http://test.local').searchParams;
  assert.equal(query.get('userId'), '2');
  assert.equal(query.get('tripId'), '74');
});

function createProfileRefreshHarness() {
  const actions = [];
  const saved = [];
  const requests = [];
  const user = { id: 1, remainingTrips: 3 };
  const react = {
    createContext: () => ({ Provider: 'provider' }),
    createElement: (_type, props) => props.value,
    useReducer: () => [{ status: 'authenticated', user }, (action) => actions.push(action)],
    useRef: (value) => ({ current: value }),
    useEffect: () => {},
    useCallback: (callback) => callback,
    useMemo: (factory) => factory(),
  };
  const { AuthProvider } = loadModule('src/lib/auth-store.tsx', {
    react: { __esModule: true, default: react, ...react },
    'react-native': {},
    '@/features/profile/api/users.api': {
      usersApi: {
        getMyProfile: () => new Promise((resolve, reject) => requests.push({ resolve, reject })),
      },
    },
    './api-client': {},
    './storage': {
      saveStoredUser: async (profile) => saved.push(profile),
      clearAuth: async () => {},
    },
  });
  return { auth: AuthProvider({ children: null }), requests, actions, saved };
}

test('credit refresh persists the latest response and ignores older in-flight profiles', async () => {
  const { auth, requests, actions, saved } = createProfileRefreshHarness();
  const older = auth.refreshProfile();
  const newer = auth.refreshProfile();
  requests[1].resolve({ id: 1, remainingTrips: 2 });
  await newer;
  requests[0].resolve({ id: 1, remainingTrips: 3 });
  await older;
  assert.equal(actions.length, 1);
  assert.equal(actions[0].payload.remainingTrips, 2);
  assert.equal(saved.at(-1).remainingTrips, 2);
});

test('accepted-trip deduction survives an old profile and a later refund refresh restores credit', async () => {
  const { auth, requests, actions, saved } = createProfileRefreshHarness();
  const older = auth.refreshProfile();
  auth.updateUser({ remainingTrips: 2 });
  requests[0].resolve({ id: 1, remainingTrips: 3 });
  await older;
  assert.equal(actions.filter((action) => action.type === 'REFRESH_PROFILE').length, 0);
  const refund = auth.refreshProfile();
  requests[1].resolve({ id: 1, remainingTrips: 3 });
  await refund;
  assert.equal(actions.at(-1).payload.remainingTrips, 3);
  assert.equal(saved.at(-1).remainingTrips, 3);
});

test('a late profile response cannot restore credits or a session after logout', async () => {
  const { auth, requests, actions, saved } = createProfileRefreshHarness();
  const pending = auth.refreshProfile();
  await auth.logout();
  requests[0].resolve({ id: 1, remainingTrips: 3 });
  await pending;
  assert.deepEqual(
    actions.map((action) => action.type),
    ['LOGOUT'],
  );
  assert.equal(saved.length, 0);
});

test('failed AI generation preserves the exact trip form, transport IDs and advanced times', () => {
  const { getTripRetryParams } = loadModule('src/features/trips/lib/trip-form-navigation.ts');
  const restored = getTripRetryParams({
    tripName: 'Đà Nẵng',
    destination: 'Đà Nẵng',
    days: '4',
    budget: '12',
    peopleCount: '3',
    travelCompanion: 'FAMILY_WITH_ELDERLY',
    companion: 'Gia đình có người cao tuổi',
    transportations: 'CAR,MOTORBIKE',
    arrivalTime: '10:30',
    returnDepartureTime: '16:00',
    interests: 'Ẩm thực, Văn hóa',
    startDate: '2026-11-01',
    selectedPlaceIds: 'google-a,42',
  });
  assert.equal(restored.tripName, 'Đà Nẵng');
  assert.equal(restored.travelCompanion, 'FAMILY_WITH_ELDERLY');
  assert.equal(restored.transportations, 'CAR,MOTORBIKE');
  assert.equal(restored.arrivalTime, '10:30');
  assert.equal(restored.returnDepartureTime, '16:00');
  assert.equal(restored.selectedPlaceIds, 'google-a,42');
  assert.equal(restored.budget, '12');
  assert.equal(restored.numberOfPeople, '3');
  assert.equal(restored.days, '4');
  assert.equal(restored.startDate, '2026-11-01');
});

test('legacy trip-loading links still restore their destination and companion', () => {
  const { getTripRetryParams } = loadModule('src/features/trips/lib/trip-form-navigation.ts');
  const restored = getTripRetryParams({ destination: 'Đà Lạt', companion: 'Cặp đôi' });
  assert.equal(restored.tripName, 'Đà Lạt');
  assert.equal(restored.travelCompanion, 'Cặp đôi');
  assert.equal(restored.arrivalTime, '');
});

test('completed requests clear the deadline instead of being aborted later', async () => {
  const { withRequestTimeout } = loadModule('src/lib/request-timeout.ts');
  let signal;
  const result = await withRequestTimeout(async (requestSignal) => {
    signal = requestSignal;
    return 42;
  }, 5);
  await new Promise((resolve) => setTimeout(resolve, 15));
  assert.equal(result, 42);
  assert.equal(signal.aborted, false);
});

test('a hung request is aborted and released at the deadline', async () => {
  const { withRequestTimeout } = loadModule('src/lib/request-timeout.ts');
  let signal;
  await assert.rejects(
    withRequestTimeout((requestSignal) => {
      signal = requestSignal;
      return new Promise(() => {});
    }, 5),
    { name: 'RequestTimeoutError' },
  );
  assert.equal(signal.aborted, true);
});

test('an already canceled caller cannot start a new network operation', async () => {
  const { withRequestTimeout } = loadModule('src/lib/request-timeout.ts');
  const controller = new AbortController();
  controller.abort();
  let calls = 0;
  await assert.rejects(
    withRequestTimeout(
      async () => {
        calls++;
      },
      20,
      controller.signal,
    ),
    {
      name: 'AbortError',
    },
  );
  assert.equal(calls, 0);
});

test('trip creation and polling use separate bounded deadlines without application retries', async () => {
  const requests = [];
  const { tripsApi } = loadModule('src/features/trips/api/trips.api.ts', {
    '@/lib/api-client': {
      apiFetch: async (path, init, options) => {
        requests.push({ path, init, options });
        return { tripId: 42, status: 'GENERATING' };
      },
    },
  });
  await tripsApi.generateTrip({ destination: 'Đà Lạt' });
  await tripsApi.getGenerateTripStatus(42);
  assert.equal(requests.length, 2);
  assert.equal(requests[0].options.timeoutMs, 30000);
  assert.equal(requests[1].options.timeoutMs, 15000);
  assert.equal(requests[0].init.method, 'POST');
  assert.match(requests[1].path, /42\/status$/);
});

test('synchronous AI chat and draft extraction retain a longer deadline than ordinary reads', async () => {
  const requests = [];
  const { aiApi } = loadModule('src/features/ai/api/ai.api.ts', {
    '@/lib/api-client': {
      apiFetch: async (path, init, options) => {
        requests.push({ path, options });
        return { id: 1, role: 'assistant' };
      },
    },
    '@/lib/env': { env: {} },
    '@/lib/storage': {},
  });
  await aiApi.sendMessage(1, 'Gợi ý Đà Lạt');
  await aiApi.buildTripDraft(1);
  assert.equal(requests.length, 2);
  assert.ok(requests.every((request) => request.options.timeoutMs === 180000));
});

function recommendationClient({ discovery, search, profile }) {
  return loadModule('src/features/places/api/home-recommendations.ts', {
    './places.api': { placesApi: { getDiscoveryPlaces: discovery, searchPlaces: search } },
    '@/features/profile/api/users.api': { usersApi: { getMyProfile: profile } },
  });
}

function recommendationPlace(id, types = ['tourist_attraction']) {
  return {
    id,
    googlePlaceId: `google-${id}`,
    name: `Địa điểm ${id}`,
    formattedAddress: 'Việt Nam',
    types,
    photos: [{ photoUrl: 'https://images.example/place.jpg' }],
    rating: 4.9,
  };
}

test('empty discovery loads actual BE places and prioritizes saved interests without fake reviews', async () => {
  const requests = [];
  const client = recommendationClient({
    discovery: async () => ({ data: [] }),
    search: async (params) => {
      requests.push(params);
      return [recommendationPlace(1), recommendationPlace(2, ['cafe']), recommendationPlace(2)];
    },
    profile: async () => ({ interests: ['Cà phê'], travelStyles: [] }),
  });
  const result = await client.getHomeRecommendations(true);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].q, undefined);
  assert.equal(result.data.length, 2);
  assert.equal(result.data[0].googlePlaceId, 'google-2');
  assert.match(result.data[0].reason, /Cà phê/);
  assert.equal(result.data[0].placeType, 'SPECIFIC');
  assert.equal(result.data[0].primaryPhoto.url, 'https://images.example/place.jpg');
  assert.equal(result.data[0].wegoRating, null);
  assert.equal(result.data[0].wegoReviewCount, 0);
});

test('recommendations use existing discovery when available and do not request a guest profile', async () => {
  let profileCalls = 0;
  const client = recommendationClient({
    discovery: async () => ({
      data: [{ googlePlaceId: 'existing', name: 'Biển', category: 'beach' }],
    }),
    search: async () => {
      throw new Error('Search should not run');
    },
    profile: async () => {
      profileCalls++;
      throw new Error('Guest profile should not be requested');
    },
  });
  const result = await client.getHomeRecommendations(false);
  assert.equal(result.data[0].googlePlaceId, 'existing');
  assert.equal(profileCalls, 0);
});

test('recommendations reflect changed profile preferences without modifying BE discovery data', async () => {
  const data = [
    { googlePlaceId: 'museum', name: 'Bảo tàng', category: 'culture', reason: 'Khám phá' },
    { googlePlaceId: 'beach', name: 'Bãi biển', category: 'beach', reason: 'Khám phá' },
  ];
  let preferences = { interests: [], travelStyles: ['resort'] };
  const client = recommendationClient({
    discovery: async () => ({ data }),
    profile: async () => preferences,
  });
  const first = await client.getHomeRecommendations(true);
  assert.equal(first.data[0].googlePlaceId, 'beach');
  assert.match(first.data[0].reason, /Nghỉ dưỡng/);
  preferences = { interests: ['Lịch sử'], travelStyles: [] };
  const second = await client.getHomeRecommendations(true);
  assert.equal(second.data[0].googlePlaceId, 'museum');
  assert.equal(data[0].reason, 'Khám phá');
});

test('empty cached places trigger a bounded Vietnam search and classify real places', async () => {
  let requests = 0;
  const client = recommendationClient({
    discovery: async () => ({ data: [] }),
    search: async (params) => {
      requests++;
      if (!params.q) return [];
      assert.match(params.q, /Việt Nam/);
      assert.equal(params.limit, 20);
      return [recommendationPlace(1, ['beach']), recommendationPlace(2, ['museum'])];
    },
  });
  const result = await client.getHomeRecommendations(false);
  assert.equal(requests, 2);
  assert.equal(result.data[0].category, 'beach');
  assert.equal(result.data[1].category, 'culture');
});

test('discovery and optional profile failures can recover with real search results', async () => {
  const client = recommendationClient({
    discovery: async () => {
      throw new Error('Discovery unavailable');
    },
    search: async () => [recommendationPlace(1)],
    profile: async () => {
      throw new Error('Profile unavailable');
    },
  });
  const result = await client.getHomeRecommendations(true);
  assert.equal(result.data[0].googlePlaceId, 'google-1');
});

test('recommendation fallback failures reach the home error state instead of becoming empty data', async () => {
  const client = recommendationClient({
    discovery: async () => ({ data: [] }),
    search: async () => {
      throw new Error('Network unavailable');
    },
  });
  await assert.rejects(client.getHomeRecommendations(false), /Network unavailable/);
});

test('successful empty recommendation sources do not invent place cards', async () => {
  const client = recommendationClient({
    discovery: async () => ({ data: [] }),
    search: async () => [],
  });
  const result = await client.getHomeRecommendations(false);
  assert.equal(result.data.length, 0);
});

test('each home filter queries its own BE category before applying the result limit', async () => {
  for (const [category, type] of [
    ['nature', 'park'],
    ['beach', 'beach'],
    ['culture', 'museum'],
    ['city', 'shopping_mall'],
  ]) {
    const client = recommendationClient({
      discovery: async (params) => {
        assert.equal(params.category, category);
        return { data: [] };
      },
      search: async (params) => {
        assert.ok(params.category.split(',').includes(type));
        return [recommendationPlace(1, [type])];
      },
    });
    const result = await client.getHomeRecommendations(false, category);
    assert.equal(result.data.length, 1);
    assert.equal(result.data[0].category, category);
  }
});

test('category fallback searches the requested subject and excludes unrelated restaurants', async () => {
  let requests = 0;
  const client = recommendationClient({
    discovery: async () => ({ data: [] }),
    search: async (params) => {
      requests++;
      if (!params.q) return [recommendationPlace(1, ['restaurant'])];
      assert.match(params.q, /thiên nhiên Việt Nam/);
      return [
        { ...recommendationPlace(2), name: 'Thác Datanla' },
        recommendationPlace(3, ['cafe']),
      ];
    },
  });
  const result = await client.getHomeRecommendations(false, 'nature');
  assert.equal(requests, 2);
  assert.equal(result.data.length, 1);
  assert.equal(result.data[0].name, 'Thác Datanla');
});

test('category with fewer than 6 discovery places supplements via searchPlaces to achieve at least 6 recommendations', async () => {
  const existingPlace = {
    googlePlaceId: 'existing-city-1',
    name: 'Café Giảng',
    category: 'city',
  };
  const supplementaryPlaces = Array.from({ length: 6 }, (_, i) =>
    recommendationPlace(i + 10, ['shopping_mall']),
  );
  const client = recommendationClient({
    discovery: async (params) => {
      assert.equal(params.category, 'city');
      return { data: [existingPlace] };
    },
    search: async (params) => {
      assert.ok(params.category.includes('shopping_mall'));
      return supplementaryPlaces;
    },
  });
  const result = await client.getHomeRecommendations(false, 'city');
  assert.equal(result.data.length, 7);
  assert.equal(result.data[0].googlePlaceId, 'existing-city-1');
  assert.equal(result.data[1].category, 'city');
});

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
  await assert.rejects(
    authApi.changePassword({ currentPassword: 'old', newPassword: 'new' }),
    /OTP/,
  );
});

test('change-password payload follows the newly pulled BE contract without trimming passwords', async () => {
  let request;
  const { authApi } = loadModule('src/features/auth/api/auth.api.ts', {
    '@/lib/api-client': {
      apiFetch: async (path, init) => {
        request = { path, ...init };
        return { message: 'Mật khẩu đã được cập nhật.' };
      },
    },
  });
  await authApi.changePassword({ currentPassword: ' old password ', newPassword: 'N3wP@ssword' });
  assert.equal(request.path, '/api/v1/auth/change-password');
  assert.equal(request.method, 'POST');
  assert.deepEqual(JSON.parse(request.body), {
    currentPassword: ' old password ',
    newPassword: 'N3wP@ssword',
  });
});

test('change-password form enforces BE strength, length and confirmation rules', () => {
  const { validateChangePassword } = loadModule('src/features/auth/validation/change-password.ts');
  for (const candidate of ['Ab1@xyz', 'abcdefgh1!', 'ABCDEFGH1!', 'Abcdefgh!', 'Abcdefgh1']) {
    assert.match(validateChangePassword('old', candidate, candidate), /8 ký tự/);
  }
  assert.match(validateChangePassword('', 'N3wP@ssword', 'N3wP@ssword'), /hiện tại/);
  assert.match(validateChangePassword('a'.repeat(256), 'N3wP@ssword', 'N3wP@ssword'), /255/);
  assert.match(validateChangePassword('old', 'N3wP@ssword'.repeat(26), ''), /255/);
  assert.match(validateChangePassword('N3wP@ssword', 'N3wP@ssword', 'N3wP@ssword'), /trùng/);
  assert.match(validateChangePassword('old', 'N3wP@ssword', 'different'), /xác nhận/);
  assert.equal(validateChangePassword(' old password ', 'N3wP@ssword', 'N3wP@ssword'), null);
});

function passwordClientHarness(responses) {
  const requests = [];
  const state = { cleared: 0, unauthorized: 0, access: 'old-token', refresh: 'old-refresh' };
  const client = loadModule(
    'src/lib/api-client.ts',
    {
      './env': { env: { apiUrl: 'https://api.example' } },
      './storage': {
        getAuthToken: async () => state.access,
        getRefreshToken: async () => state.refresh,
        setAuthToken: async (value) => {
          state.access = value;
        },
        setRefreshToken: async (value) => {
          state.refresh = value;
        },
        clearAuth: async () => {
          state.cleared++;
        },
      },
    },
    {
      fetch: async (url, init) => {
        requests.push({ url, ...JSON.parse(JSON.stringify(init)) });
        const response = responses.shift();
        assert.ok(response, 'unexpected request');
        if (response.waitForAbort) {
          return new Promise((_, reject) => {
            const abort = () => {
              const error = new Error('Request canceled');
              error.name = 'AbortError';
              reject(error);
            };
            if (init.signal.aborted) abort();
            else init.signal.addEventListener('abort', abort, { once: true });
          });
        }
        let consumed = false;
        return {
          status: response.status,
          ok: response.status < 400,
          json: async () => {
            assert.equal(consumed, false, 'response body can only be read once');
            consumed = true;
            if (response.bodyNeverEnds) return new Promise(() => {});
            return response.body;
          },
        };
      },
    },
  );
  client.setOnUnauthorizedCallback(() => state.unauthorized++);
  return { ...client, requests, state };
}

test('a timed-out trip creation sends only one POST and keeps the authenticated session', async () => {
  const client = passwordClientHarness([{ waitForAbort: true }]);
  await assert.rejects(
    client.apiFetch(
      '/api/v1/ai/trips/generate-trip',
      {
        method: 'POST',
        body: JSON.stringify({ destination: 'Đà Lạt' }),
      },
      { timeoutMs: 5 },
    ),
    { name: 'RequestTimeoutError' },
  );
  assert.equal(client.requests.length, 1);
  assert.equal(client.state.cleared, 0);
  assert.equal(client.state.unauthorized, 0);
});

test('the API deadline includes a hung JSON response body', async () => {
  const client = passwordClientHarness([{ status: 200, bodyNeverEnds: true }]);
  await assert.rejects(
    client.apiFetch('/api/v1/ai/trips/generate-trip/1/status', undefined, {
      timeoutMs: 5,
    }),
    { name: 'RequestTimeoutError' },
  );
  assert.equal(client.requests.length, 1);
});

test('a refresh timeout releases the refresh lock without logging the user out', async () => {
  const client = passwordClientHarness([
    { status: 401, body: { message: 'Unauthorized' } },
    { waitForAbort: true },
    { status: 401, body: { message: 'Unauthorized' } },
    { status: 200, body: { accessToken: 'new-token', refreshToken: 'new-refresh' } },
    { status: 200, body: { id: 1 } },
  ]);
  await assert.rejects(client.apiFetch('/api/v1/users/me', undefined, { timeoutMs: 5 }), {
    name: 'RequestTimeoutError',
  });
  await new Promise((resolve) => setTimeout(resolve, 0));
  const result = await client.apiFetch('/api/v1/users/me');
  assert.equal(result.id, 1);
  assert.equal(client.state.cleared, 0);
  assert.equal(client.state.unauthorized, 0);
});

test('a hung refresh JSON body cannot keep future authenticated requests waiting forever', async () => {
  const client = passwordClientHarness([
    { status: 401, body: { message: 'Unauthorized' } },
    { status: 200, bodyNeverEnds: true },
    { status: 401, body: { message: 'Unauthorized' } },
    { status: 200, body: { accessToken: 'new-token', refreshToken: 'new-refresh' } },
    { status: 200, body: { id: 1 } },
  ]);
  await assert.rejects(client.apiFetch('/api/v1/users/me', undefined, { timeoutMs: 5 }), {
    name: 'RequestTimeoutError',
  });
  await new Promise((resolve) => setTimeout(resolve, 0));
  const result = await client.apiFetch('/api/v1/users/me', undefined, { timeoutMs: 100 });
  assert.equal(result.id, 1);
  assert.equal(client.state.cleared, 0);
});

test('a timed-out token refresh releases queued requests without logout or late retries', async () => {
  const client = passwordClientHarness([
    { status: 401, body: { message: 'Unauthorized' } },
    { status: 401, body: { message: 'Unauthorized' } },
    { waitForAbort: true },
  ]);
  const results = await Promise.allSettled([
    client.apiFetch('/api/v1/users/me', undefined, { timeoutMs: 10 }),
    client.apiFetch('/api/v1/users/me', undefined, { timeoutMs: 100 }),
  ]);
  assert.ok(results.every((result) => result.status === 'rejected'));
  assert.equal(results[0].reason.name, 'RequestTimeoutError');
  assert.equal(client.requests.length, 3);
  assert.equal(client.state.cleared, 0);
  assert.equal(client.state.unauthorized, 0);
});

test('BE validation errors retain their message and keep the current session', async () => {
  const client = passwordClientHarness([
    { status: 400, body: { message: 'New password must be different from the current password' } },
  ]);
  await assert.rejects(
    client.apiFetch('/api/v1/auth/change-password', { method: 'POST' }),
    /New password must be different from the current password/,
  );
  assert.equal(client.state.cleared, 0);
  assert.equal(client.requests.length, 1);
});

test('an incorrect current password never refreshes tokens or logs the user out', async () => {
  const client = passwordClientHarness([
    { status: 401, body: { message: 'Current password is incorrect' } },
  ]);
  await assert.rejects(
    client.apiFetch('/api/v1/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword: 'wrong', newPassword: 'N3wP@ssword' }),
    }),
    /Current password is incorrect/,
  );
  assert.equal(client.requests.length, 1);
  assert.equal(client.state.cleared, 0);
  assert.equal(client.state.unauthorized, 0);
});

test('an expired token can refresh and retry changing the password successfully', async () => {
  const client = passwordClientHarness([
    { status: 401, body: { message: 'Unauthorized' } },
    { status: 200, body: { accessToken: 'new-token', refreshToken: 'new-refresh' } },
    { status: 200, body: { message: 'Mật khẩu đã được cập nhật.' } },
  ]);
  const result = await client.apiFetch('/api/v1/auth/change-password', {
    method: 'POST',
    body: '{}',
  });
  assert.equal(result.message, 'Mật khẩu đã được cập nhật.');
  assert.equal(client.requests.length, 3);
  assert.ok(client.requests[1].url.endsWith('/auth/refresh'));
  assert.equal(client.requests[2].headers.Authorization, 'Bearer new-token');
  assert.equal(client.state.cleared, 0);
});

test('a wrong password after successful token refresh keeps the refreshed session', async () => {
  const client = passwordClientHarness([
    { status: 401, body: { message: 'Unauthorized' } },
    { status: 200, body: { accessToken: 'new-token', refreshToken: 'new-refresh' } },
    { status: 401, body: { message: 'Current password is incorrect' } },
  ]);
  await assert.rejects(
    client.apiFetch('/api/v1/auth/change-password', { method: 'POST' }),
    /Current password is incorrect/,
  );
  assert.equal(client.state.access, 'new-token');
  assert.equal(client.state.cleared, 0);
  assert.equal(client.state.unauthorized, 0);
});

test('an invalid refresh token still clears an expired session', async () => {
  const client = passwordClientHarness([
    { status: 401, body: { message: 'Unauthorized' } },
    { status: 401, body: { message: 'Invalid refresh token' } },
  ]);
  await assert.rejects(
    client.apiFetch('/api/v1/auth/change-password', { method: 'POST' }),
    /Unauthorized/,
  );
  assert.equal(client.state.cleared, 1);
  assert.equal(client.state.unauthorized, 1);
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

test('notification store throttles unread count requests to 60s and dedupes concurrent calls', async () => {
  let apiCallCount = 0;
  const mockApi = {
    notificationsApi: {
      getUnreadCount: async () => {
        apiCallCount++;
        return { unreadCount: 5 };
      },
    },
  };

  const appStateListeners = [];
  const mockReactNative = {
    AppState: {
      currentState: 'active',
      addEventListener: (_event, handler) => {
        appStateListeners.push(handler);
        return { remove: () => {} };
      },
    },
  };

  const { notificationStore } = loadModule('src/features/notifications/notification-store.ts', {
    react: { useEffect: () => {}, useState: (v) => [v, () => {}] },
    'react-native': mockReactNative,
    './api/notifications.api': mockApi,
  });

  notificationStore.handleUserChange(1);

  // 1. Concurrent calls coalesce into 1 API request
  const [c1, c2, c3] = await Promise.all([
    notificationStore.refresh(),
    notificationStore.refresh(),
    notificationStore.refresh(),
  ]);
  assert.equal(c1, 5);
  assert.equal(c2, 5);
  assert.equal(c3, 5);
  assert.equal(apiCallCount, 1);

  // 2. Throttle within 60s: Calling refresh again immediately does NOT hit the network
  const c4 = await notificationStore.refresh(false);
  assert.equal(c4, 5);
  assert.equal(apiCallCount, 1);

  // 3. Optimistic decrement and setAllRead
  notificationStore.decrementUnread(1);
  assert.equal(notificationStore.getUnreadCount(), 4);

  notificationStore.setAllRead();
  assert.equal(notificationStore.getUnreadCount(), 0);
  notificationStore.reset();
});

test('notification store isolates unread count across user sessions (Logout A -> Login B)', async () => {
  let currentUserInApi = 1;
  const mockApi = {
    notificationsApi: {
      getUnreadCount: async () => {
        return { unreadCount: currentUserInApi === 1 ? 8 : 2 };
      },
    },
  };

  const mockReactNative = {
    AppState: {
      currentState: 'active',
      addEventListener: () => ({ remove: () => {} }),
    },
  };

  const { notificationStore } = loadModule('src/features/notifications/notification-store.ts', {
    react: { useEffect: () => {}, useState: (v) => [v, () => {}] },
    'react-native': mockReactNative,
    './api/notifications.api': mockApi,
  });

  // User A logs in
  notificationStore.handleUserChange(1);
  await notificationStore.refresh(true);
  assert.equal(notificationStore.getUnreadCount(), 8);

  // User A logs out
  notificationStore.reset();
  assert.equal(notificationStore.getUnreadCount(), 0);

  // User B logs in
  currentUserInApi = 2;
  notificationStore.handleUserChange(2);
  await notificationStore.refresh(true);
  assert.equal(notificationStore.getUnreadCount(), 2);
  notificationStore.reset();
});

test('notification store discards late in-flight responses if user logs out or switches account before response arrives', async () => {
  let resolveUserAFetch;
  const mockApi = {
    notificationsApi: {
      getUnreadCount: () => {
        return new Promise((resolve) => {
          resolveUserAFetch = resolve;
        });
      },
    },
  };

  const mockReactNative = {
    AppState: {
      currentState: 'active',
      addEventListener: () => ({ remove: () => {} }),
    },
  };

  const { notificationStore } = loadModule('src/features/notifications/notification-store.ts', {
    react: { useEffect: () => {}, useState: (v) => [v, () => {}] },
    'react-native': mockReactNative,
    './api/notifications.api': mockApi,
  });

  // User A logs in and starts fetch
  notificationStore.handleUserChange(1);
  const fetchPromise = notificationStore.refresh(true);

  // Before fetch resolves, User A logs out!
  notificationStore.reset();
  assert.equal(notificationStore.getUnreadCount(), 0);

  // Now the slow network response for User A finally arrives
  resolveUserAFetch({ unreadCount: 15 });
  await fetchPromise;

  // Store must still be 0, NOT 15!
  assert.equal(notificationStore.getUnreadCount(), 0);
  notificationStore.reset();
});

test('notification store preserves User B fetchPromise reference when User A late response finally completes', async () => {
  let resolveUserA;
  let resolveUserB;

  const mockApi = {
    notificationsApi: {
      getUnreadCount: () => {
        return new Promise((resolve) => {
          if (!resolveUserA) {
            resolveUserA = resolve;
          } else {
            resolveUserB = resolve;
          }
        });
      },
    },
  };

  const mockReactNative = {
    AppState: {
      currentState: 'active',
      addEventListener: () => ({ remove: () => {} }),
    },
  };

  const { notificationStore } = loadModule('src/features/notifications/notification-store.ts', {
    react: { useEffect: () => {}, useState: (v) => [v, () => {}] },
    'react-native': mockReactNative,
    './api/notifications.api': mockApi,
  });

  // 1. User A starts request
  notificationStore.handleUserChange(1);
  const promiseA = notificationStore.refresh(true);

  // 2. User logs out and switches to User B, starting a new request for B
  notificationStore.handleUserChange(2);
  const promiseB = notificationStore.refresh(true);

  // At this moment, store.fetchPromise points to promiseB
  // 3. Late response for A completes!
  resolveUserA({ unreadCount: 10 });
  await promiseA;

  // 4. Calling refresh() immediately while promiseB is still pending MUST return promiseB (deduped),
  // proving that promiseA's finally block did NOT nullify store.fetchPromise!
  const promiseB2 = notificationStore.refresh(false);
  assert.equal(promiseB2, promiseB);

  // 5. Finally User B completes
  resolveUserB({ unreadCount: 3 });
  const countB = await promiseB;
  assert.equal(countB, 3);
  assert.equal(notificationStore.getUnreadCount(), 3);
  notificationStore.reset();
});

test('notification store manages active polling lifecycle based on app state and auth', async () => {
  let appStateListener;
  const mockReactNative = {
    AppState: {
      currentState: 'active',
      addEventListener: (_event, handler) => {
        appStateListener = handler;
        return { remove: () => {} };
      },
    },
  };

  let intervalsCreated = 0;
  let intervalsCleared = 0;
  const originalSetInterval = setInterval;
  const originalClearInterval = clearInterval;

  global.setInterval = (fn, ms) => {
    intervalsCreated++;
    return originalSetInterval(fn, ms);
  };
  global.clearInterval = (id) => {
    intervalsCleared++;
    originalClearInterval(id);
  };

  try {
    const { notificationStore } = loadModule(
      'src/features/notifications/notification-store.ts',
      {
        react: { useEffect: () => {}, useState: (v) => [v, () => {}] },
        'react-native': mockReactNative,
        './api/notifications.api': {
          notificationsApi: { getUnreadCount: async () => ({ unreadCount: 1 }) },
        },
      },
      {
        setInterval: global.setInterval,
        clearInterval: global.clearInterval,
      },
    );

    // Logging in while active starts polling interval
    notificationStore.handleUserChange(1);
    assert.ok(intervalsCreated >= 1);

    // App goes to background -> interval cleared
    appStateListener('background');
    assert.ok(intervalsCleared >= 1);

    // App returns to active -> interval restarted
    appStateListener('active');
    assert.ok(intervalsCreated >= 2);

    // Logout -> interval cleared
    notificationStore.reset();
    assert.ok(intervalsCleared >= 2);
  } finally {
    global.setInterval = originalSetInterval;
    global.clearInterval = originalClearInterval;
  }
});

test('placesApi.getExperiences gracefully falls back to limit 50 if limit 100 fails on backend', async () => {
  const fetchCalls = [];
  const fakeApiFetch = async (url) => {
    fetchCalls.push(url);
    if (url.includes('limit=100')) {
      throw new Error('limit must not be greater than 50');
    }
    return { data: [{ id: 1, activityTitle: 'Test' }] };
  };

  const { placesApi } = loadModule(
    'src/features/places/api/places.api.ts',
    {
      '@/lib/api-client': { apiFetch: fakeApiFetch },
    },
    { URLSearchParams },
  );

  const result = await placesApi.getExperiences({ limit: 100 });
  assert.equal(fetchCalls.length, 2);
  assert.ok(fetchCalls[0].includes('limit=100'));
  assert.ok(fetchCalls[1].includes('limit=50'));
  assert.equal(result.data.length, 1);
});

test('payment callbacks require exact configured targets and the current order, including PROCESSING', () => {
  const urls = ['https://payments.example.test/return', 'https://payments.example.test/cancel'];
  assert.equal(
    paymentNavigation.isPaymentReturnUrl(
      'https://payments.example.test/return?orderCode=123&status=PROCESSING',
      '123',
      urls,
    ),
    true,
  );
  for (const url of [
    'https://evil.test/return?orderCode=123&status=PAID',
    'https://payments.example.test/other?orderCode=123&status=PAID',
    'https://payments.example.test/return?orderCode=123&orderCode=456&status=PAID',
    'https://payments.example.test/return?orderCode=123&status=PAID&status=PENDING',
    'https://user:pass@payments.example.test/return?orderCode=123&status=PAID',
    'http://localhost:3001/payment/success?orderCode=123&status=PAID',
  ])
    assert.equal(paymentNavigation.isPaymentReturnUrl(url, '123', urls), false, url);
  assert.equal(
    paymentNavigation.isPaymentReturnUrl(
      'http://localhost:3001/api?orderCode=123&status=PAID',
      '123',
    ),
    false,
  );
  assert.equal(
    paymentNavigation.isPaymentReturnUrl(
      'http://localhost.evil.test/payment/success?orderCode=123&status=PAID',
      '123',
    ),
    false,
  );
});

test('payment deadline formatting accepts server dates and tolerates legacy missing dates', () => {
  assert.equal(paymentNavigation.formatPaymentDeadline(undefined), null);
  assert.equal(paymentNavigation.formatPaymentDeadline(null), null);
  assert.equal(paymentNavigation.formatPaymentDeadline('not a date'), null);
  assert.ok(paymentNavigation.formatPaymentDeadline('2026-10-24T10:00:00Z').includes('2026'));
});
