import AsyncStorage from '@react-native-async-storage/async-storage';

const KEYS = {
  ONBOARDING_DONE: '@wego/onboarding_done',
  AUTH_TOKEN: '@wego/auth_token',
  USER_PROFILE: '@wego/user_profile',
} as const;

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

export async function clearAuth(): Promise<void> {
  try {
    await AsyncStorage.multiRemove([KEYS.AUTH_TOKEN, KEYS.USER_PROFILE, KEYS.ONBOARDING_DONE]);
  } catch {
    // silent fail
  }
}
