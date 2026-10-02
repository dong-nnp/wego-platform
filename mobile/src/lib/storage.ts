import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AuthUser } from './types/api.types';

const KEYS = {
  ONBOARDING_DONE: '@wego/onboarding_done',
  AUTH_TOKEN: '@wego/auth_token',
  REFRESH_TOKEN: '@wego/refresh_token',
  USER_PROFILE: '@wego/user_profile',
  SEARCH_HISTORY: '@wego/search_history',
} as const;

const MAX_SEARCH_HISTORY = 10;

export async function getSearchHistory(): Promise<string[]> {
  try {
    const val = await AsyncStorage.getItem(KEYS.SEARCH_HISTORY);
    if (!val) return [];
    const parsed = JSON.parse(val);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveSearchKeyword(keyword: string): Promise<string[]> {
  const trimmed = keyword.trim();
  if (!trimmed) return await getSearchHistory();
  try {
    const current = await getSearchHistory();
    const updated = [trimmed, ...current.filter((k) => k !== trimmed)].slice(0, MAX_SEARCH_HISTORY);
    await AsyncStorage.setItem(KEYS.SEARCH_HISTORY, JSON.stringify(updated));
    return updated;
  } catch {
    return [];
  }
}

export async function removeSearchKeyword(keyword: string): Promise<string[]> {
  try {
    const current = await getSearchHistory();
    const updated = current.filter((k) => k !== keyword);
    await AsyncStorage.setItem(KEYS.SEARCH_HISTORY, JSON.stringify(updated));
    return updated;
  } catch {
    return [];
  }
}

export async function clearSearchHistory(): Promise<void> {
  try {
    await AsyncStorage.removeItem(KEYS.SEARCH_HISTORY);
  } catch {
    // silent fail
  }
}

export async function hasSeenOnboarding(): Promise<boolean> {
  try {
    const val = await AsyncStorage.getItem(KEYS.ONBOARDING_DONE);
    return val === 'true';
  } catch {
    return false;
  }
}

export async function markOnboardingDone(): Promise<void> {
  try {
    await AsyncStorage.setItem(KEYS.ONBOARDING_DONE, 'true');
  } catch {
    // silent fail
  }
}

export async function getAuthToken(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(KEYS.AUTH_TOKEN);
  } catch {
    return null;
  }
}

export async function setAuthToken(token: string): Promise<void> {
  try {
    await AsyncStorage.setItem(KEYS.AUTH_TOKEN, token);
  } catch {
    // silent fail
  }
}

export async function getRefreshToken(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(KEYS.REFRESH_TOKEN);
  } catch {
    return null;
  }
}

export async function setRefreshToken(token: string): Promise<void> {
  try {
    await AsyncStorage.setItem(KEYS.REFRESH_TOKEN, token);
  } catch {
    // silent fail
  }
}

export async function saveAuthSession(
  accessToken: string,
  refreshToken: string,
  user?: AuthUser,
): Promise<void> {
  try {
    const pairs: [string, string][] = [
      [KEYS.AUTH_TOKEN, accessToken],
      [KEYS.REFRESH_TOKEN, refreshToken],
    ];
    if (user) {
      pairs.push([KEYS.USER_PROFILE, JSON.stringify(user)]);
    }
    await AsyncStorage.multiSet(pairs);
  } catch {
    // silent fail
  }
}

export async function getStoredUser(): Promise<AuthUser | null> {
  try {
    const json = await AsyncStorage.getItem(KEYS.USER_PROFILE);
    return json ? (JSON.parse(json) as AuthUser) : null;
  } catch {
    return null;
  }
}

export async function saveStoredUser(user: AuthUser): Promise<void> {
  try {
    await AsyncStorage.setItem(KEYS.USER_PROFILE, JSON.stringify(user));
  } catch {
    // silent fail
  }
}

export async function clearAuth(): Promise<void> {
  try {
    await AsyncStorage.multiRemove([
      KEYS.AUTH_TOKEN,
      KEYS.REFRESH_TOKEN,
      KEYS.USER_PROFILE,
    ]);
  } catch {
    // silent fail
  }
}
