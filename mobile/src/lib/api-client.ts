import { env } from './env';
import { clearAuth, getAuthToken, getRefreshToken, setAuthToken, setRefreshToken } from './storage';
import type { TokenPairResponse } from './types/api.types';
import { withRequestTimeout } from './request-timeout';

/** Hình dạng JSON lỗi mà `AllExceptionsFilter` bên api luôn trả về. */
export interface ApiErrorBody {
  statusCode: number;
  message: string | string[];
  error: string;
  path: string;
  timestamp: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: ApiErrorBody | null,
  ) {
    super(
      Array.isArray(body?.message) ? body.message.join(', ') : (body?.message ?? `HTTP ${status}`),
    );
    this.name = 'ApiError';
  }
}

export function getFriendlyErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    const msg = err.message;
    if (msg.includes('Invalid email or password')) return 'Email hoặc mật khẩu không chính xác.';
    if (msg.includes('Current password is incorrect')) return 'Mật khẩu hiện tại không chính xác.';
    if (msg.includes('New password must be different'))
      return 'Mật khẩu mới không được trùng với mật khẩu hiện tại.';
    if (msg.includes('This account does not have a password'))
      return 'Tài khoản này chưa có mật khẩu. Vui lòng đặt lại mật khẩu qua email (OTP).';
    if (msg.includes('Account credentials changed') || msg.includes('Invalid or expired session'))
      return 'Phiên đăng nhập không còn hợp lệ. Vui lòng đăng nhập lại.';
    if (msg.includes('Log in with your password, then link'))
      return 'Email này đã có tài khoản WeGo. Vui lòng đăng nhập bằng email và mật khẩu trước.';
    if (msg.includes('Invalid Google credential'))
      return 'Không xác minh được tài khoản Google. Vui lòng thử lại.';
    if (msg.includes('Email is already in use') || msg.includes('Email already registered'))
      return 'Email này đã được sử dụng.';
    if (msg.includes('Password must be at least 8 characters'))
      return 'Mật khẩu phải từ 8 ký tự, bao gồm chữ hoa, chữ thường, số và ký tự đặc biệt.';
    if (msg.includes('Account is banned') || msg.includes('suspended'))
      return 'Tài khoản của bạn đã bị khóa hoặc tạm ngừng.';
    if (msg.includes('OTP không hợp lệ') || msg.includes('Invalid or expired OTP'))
      return 'Mã OTP không hợp lệ hoặc đã hết hạn.';
    if (msg.includes('Reset token không hợp lệ') || msg.includes('Reset token is invalid'))
      return 'Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.';
    if (msg.includes('At least one profile field'))
      return 'Vui lòng cung cấp ít nhất một thông tin cần cập nhật.';
    if (msg.includes('AI_REQUEST_IN_FLIGHT') || msg.includes('Tin nhắn trước đang được xử lý')) {
      return 'Tin nhắn trước đang được xử lý, vui lòng chờ trong giây lát.';
    }
    if (msg.includes('AI_RATE_LIMIT_BURST') || msg.includes('gửi tin nhắn quá nhanh')) {
      return 'Bạn đang gửi tin nhắn quá nhanh, vui lòng chờ vài giây.';
    }
    if (msg.includes('AI_RATE_LIMIT_DAILY') || msg.includes('hạn mức trò chuyện hôm nay')) {
      return 'Bạn đã dùng hết hạn mức trò chuyện hôm nay. Hẹn gặp lại bạn vào ngày mai nhé!';
    }
    return msg;
  }
  if (err instanceof Error) {
    if (err.message.includes('Network request failed') || err.message.includes('Failed to fetch')) {
      return `Không thể kết nối đến máy chủ (${env.apiUrl}). Hãy đảm bảo backend đang chạy.`;
    }
    return err.message;
  }
  return 'Đã xảy ra lỗi không xác định.';
}

export interface ApiFetchOptions {
  skipAuth?: boolean;
  timeoutMs?: number;
}

let isRefreshing = false;
let refreshSubscribers: ((token: string | null, error?: unknown) => void)[] = [];

function subscribeTokenRefresh(cb: (token: string | null, error?: unknown) => void) {
  refreshSubscribers.push(cb);
}

function onRefreshed(token: string | null, error?: unknown) {
  refreshSubscribers.forEach((cb) => cb(token, error));
  refreshSubscribers = [];
}

let onUnauthorizedCallback: (() => void) | null = null;

export function setOnUnauthorizedCallback(cb: () => void) {
  onUnauthorizedCallback = cb;
}

/**
 * Fetch wrapper cho api.
 *
 * Tự động gắn token, format Content-Type, và tự động refresh token khi gặp 401.
 */
export async function apiFetch<T>(
  path: string,
  init?: RequestInit,
  options?: ApiFetchOptions,
): Promise<T> {
  return withRequestTimeout(
    (signal) => performApiFetch<T>(path, { ...init, signal }, options),
    options?.timeoutMs,
    init?.signal,
  );
}

async function performApiFetch<T>(
  path: string,
  init?: RequestInit,
  options?: ApiFetchOptions,
): Promise<T> {
  const isFormData =
    Boolean(init?.body) &&
    ((typeof FormData !== 'undefined' && init?.body instanceof FormData) ||
      typeof (init?.body as any)?.getParts === 'function' ||
      Object.prototype.toString.call(init?.body) === '[object FormData]');

  const headers: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(init?.headers as Record<string, string> | undefined),
  };

  if (!options?.skipAuth && !headers['Authorization']) {
    const token = await getAuthToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  if (init?.signal?.aborted) throw new Error('Yêu cầu đã được hủy.');
  const response = await fetch(`${env.apiUrl}${path}`, {
    ...init,
    headers,
  });

  // Handle 401 Unauthorized for authenticated requests (except auth routes)
  const isAuthRoute =
    path.startsWith('/api/v1/auth/login') ||
    path.startsWith('/api/v1/auth/register') ||
    path.startsWith('/api/v1/auth/refresh');

  if (response.status === 401 && !options?.skipAuth && !isAuthRoute) {
    const unauthorizedBody = (await response.json().catch(() => null)) as ApiErrorBody | null;
    // This endpoint also uses 401 for an incorrect current password. Refreshing
    // cannot fix that validation error and must not log the user out.
    if (
      path === '/api/v1/auth/change-password' &&
      (Array.isArray(unauthorizedBody?.message)
        ? unauthorizedBody.message.includes('Current password is incorrect')
        : unauthorizedBody?.message === 'Current password is incorrect')
    ) {
      throw new ApiError(response.status, unauthorizedBody);
    }
    const refreshToken = await getRefreshToken();
    if (!refreshToken) {
      await clearAuth();
      if (onUnauthorizedCallback) onUnauthorizedCallback();
      throw new ApiError(response.status, unauthorizedBody);
    }

    if (!isRefreshing) {
      isRefreshing = true;
      let tokenPair: TokenPairResponse;
      try {
        tokenPair = await withRequestTimeout(
          async (signal) => {
            const refreshResponse = await fetch(`${env.apiUrl}/api/v1/auth/refresh`, {
              method: 'POST',
              signal,
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ refreshToken }),
            });
            if (!refreshResponse.ok) throw new Error('Refresh token invalid or expired');
            const tokens = (await refreshResponse.json()) as TokenPairResponse;
            if (signal.aborted) throw new Error('Yêu cầu đã được hủy.');
            await setAuthToken(tokens.accessToken);
            await setRefreshToken(tokens.refreshToken);
            return tokens;
          },
          options?.timeoutMs,
          init?.signal,
        );
      } catch (error) {
        isRefreshing = false;
        onRefreshed(null, init?.signal?.aborted ? error : undefined);
        // A timeout/cancel cannot establish that the refresh token is invalid.
        if (init?.signal?.aborted) throw error;
        await clearAuth();
        if (onUnauthorizedCallback) onUnauthorizedCallback();
        throw new ApiError(response.status, unauthorizedBody);
      }
      isRefreshing = false;
      onRefreshed(tokenPair.accessToken);

      // A failed retried operation is not a failed token refresh. In particular,
      // a wrong password after refreshing an expired session must keep the session.
      headers['Authorization'] = `Bearer ${tokenPair.accessToken}`;
      const retryResponse = await fetch(`${env.apiUrl}${path}`, { ...init, headers });
      if (!retryResponse.ok) {
        const retryBody = (await retryResponse.json().catch(() => null)) as ApiErrorBody | null;
        throw new ApiError(retryResponse.status, retryBody);
      }
      if (retryResponse.status === 204) return undefined as T;
      return (await retryResponse.json()) as T;
    } else {
      // Already refreshing, queue this request
      return new Promise<T>((resolve, reject) => {
        subscribeTokenRefresh(async (newToken, error) => {
          if (!newToken) {
            return reject(error ?? new ApiError(response.status, unauthorizedBody));
          }
          if (init?.signal?.aborted) return reject(new Error('Yêu cầu đã được hủy.'));
          try {
            headers['Authorization'] = `Bearer ${newToken}`;
            const retryRes = await fetch(`${env.apiUrl}${path}`, {
              ...init,
              headers,
            });
            if (!retryRes.ok) {
              const b = (await retryRes.json().catch(() => null)) as ApiErrorBody | null;
              return reject(new ApiError(retryRes.status, b));
            }
            if (retryRes.status === 204) {
              return resolve(undefined as T);
            }
            resolve((await retryRes.json()) as T);
          } catch (err) {
            reject(err);
          }
        });
      });
    }
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as ApiErrorBody | null;
    throw new ApiError(response.status, body);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
