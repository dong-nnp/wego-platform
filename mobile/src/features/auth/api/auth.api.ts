import { apiFetch } from '@/lib/api-client';
import type {
  AuthResponse,
  MessageResponse,
  TokenPairResponse,
  UserProfile,
  VerifyOtpResponse,
} from '@/lib/types/api.types';

export interface RegisterPayload {
  email: string;
  password: string;
  fullName: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface ForgotPasswordPayload {
  email: string;
}

export interface VerifyOtpPayload {
  email: string;
  otp: string;
}

export interface ResetPasswordPayload {
  resetToken: string;
  newPassword: string;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export const authApi = {
  async loginWithGoogle(idToken: string): Promise<AuthResponse> {
    // Google login returns a minimal user; load the profile before storing the session.
    const tokens = await apiFetch<TokenPairResponse>(
      '/api/v1/auth/google',
      {
        method: 'POST',
        body: JSON.stringify({ idToken, platform: 'ANDROID' }),
      },
      { skipAuth: true },
    );
    const user = await apiFetch<UserProfile>(
      '/api/v1/users/me',
      { headers: { Authorization: `Bearer ${tokens.accessToken}` } },
      { skipAuth: true },
    );
    return { accessToken: tokens.accessToken, refreshToken: tokens.refreshToken, user };
  },

  register(payload: RegisterPayload): Promise<AuthResponse> {
    return apiFetch<AuthResponse>(
      '/api/v1/auth/register',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      { skipAuth: true },
    );
  },

  login(payload: LoginPayload): Promise<AuthResponse> {
    return apiFetch<AuthResponse>(
      '/api/v1/auth/login',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      { skipAuth: true },
    );
  },

  logout(refreshToken: string): Promise<void> {
    return apiFetch<void>('/api/v1/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    });
  },

  refresh(refreshToken: string): Promise<TokenPairResponse> {
    return apiFetch<TokenPairResponse>(
      '/api/v1/auth/refresh',
      {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      },
      { skipAuth: true },
    );
  },

  forgotPassword(payload: ForgotPasswordPayload): Promise<MessageResponse> {
    return apiFetch<MessageResponse>(
      '/api/v1/auth/forgot-password',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      { skipAuth: true },
    );
  },

  verifyOtp(payload: VerifyOtpPayload): Promise<VerifyOtpResponse> {
    return apiFetch<VerifyOtpResponse>(
      '/api/v1/auth/verify-otp',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      { skipAuth: true },
    );
  },

  resetPassword(payload: ResetPasswordPayload): Promise<MessageResponse> {
    return apiFetch<MessageResponse>(
      '/api/v1/auth/reset-password',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      { skipAuth: true },
    );
  },

  async changePassword(payload: ChangePasswordPayload): Promise<MessageResponse> {
    try {
      return await apiFetch<MessageResponse>('/api/v1/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch (err: unknown) {
      if (
        typeof err === 'object' &&
        err !== null &&
        'status' in err &&
        (err as { status: number }).status === 404
      ) {
        throw new Error(
          'Máy chủ chưa hỗ trợ đổi mật khẩu bằng mật khẩu hiện tại. Vui lòng dùng Quên mật khẩu để xác thực OTP và đặt mật khẩu mới.',
        );
      }
      throw err;
    }
  },
};
