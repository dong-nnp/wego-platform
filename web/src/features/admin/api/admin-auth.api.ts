import { apiFetch } from '@/lib/api-client';

import type { AdminSession } from '../types/admin.types';
import { clearAdminQueryCache } from '../store/admin-query-store';
import {
  adminApiFetch,
  clearAdminTokens,
  getAdminRefreshToken,
  saveAdminTokens,
} from './admin-api-client';

interface LoginResponse {
  accessToken: string;
  refreshToken: string;
}

export async function loginAdmin(email: string, password: string): Promise<AdminSession> {
  const tokens = await apiFetch<LoginResponse>('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  clearAdminQueryCache();
  saveAdminTokens(tokens);
  try {
    return await getAdminSession();
  } catch (error) {
    clearAdminTokens();
    throw error;
  }
}

export function getAdminSession(): Promise<AdminSession> {
  return adminApiFetch<AdminSession>('/api/v1/admin/me');
}

export async function logoutAdmin(): Promise<void> {
  const refreshToken = getAdminRefreshToken();
  try {
    if (refreshToken) {
      await adminApiFetch<void>('/api/v1/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      });
    }
  } finally {
    clearAdminTokens();
  }
}
