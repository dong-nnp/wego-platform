import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';
import { env } from '@/lib/env';
import { authApi } from './auth.api';
import type { AuthResponse } from '@/lib/types/api.types';

export async function signInWithGoogle(): Promise<AuthResponse | null> {
  if (Platform.OS !== 'android') {
    throw new Error('Đăng nhập Google hiện được hỗ trợ trên ứng dụng Android.');
  }
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) {
    throw new Error('Vui lòng dùng bản APK hoặc development build để đăng nhập Google.');
  }
  if (!env.googleWebClientId) {
    throw new Error('Đăng nhập Google chưa được cấu hình. Vui lòng dùng email và mật khẩu.');
  }
  if (env.googleAndroidClientId && env.googleAndroidClientId === env.googleWebClientId) {
    throw new Error('Cấu hình Google đang nhầm Android Client ID với Web Client ID.');
  }

  // Load native code only on supported builds so Expo Go can still open the login screen.
  const { GoogleSignin, isErrorWithCode, statusCodes } =
    await import('@react-native-google-signin/google-signin');

  try {
    // Android OAuth is selected by package + SHA-1 by Google Play Services.
    // The SDK requires a WEB/server client here for requestIdToken(); passing
    // googleAndroidClientId as webClientId causes DEVELOPER_ERROR (code 10).
    GoogleSignin.configure({ webClientId: env.googleWebClientId });
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    // Allow choosing a different account after logging out of WeGo.
    await GoogleSignin.signOut();
    const response = await GoogleSignin.signIn();
    if (response.type === 'cancelled') return null;
    if (!response.data.idToken) {
      throw new Error('Không lấy được thông tin đăng nhập Google. Vui lòng thử lại.');
    }
    return await authApi.loginWithGoogle(response.data.idToken);
  } catch (error) {
    if (isErrorWithCode(error)) {
      if (error.code === statusCodes.SIGN_IN_CANCELLED) return null;
      if (error.code === statusCodes.IN_PROGRESS) return null;
      if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        throw new Error('Vui lòng cập nhật Google Play Services để đăng nhập Google.');
      }
      // Android Google Sign-In reports configuration mismatches with status code 10.
      if (error.code === '10' || error.code === 'DEVELOPER_ERROR') {
        throw new Error(
          'Cấu hình Google chưa khớp với bản Android này. Cần kiểm tra package, SHA-1 của APK và Client ID.',
        );
      }
    }
    throw error;
  }
}
