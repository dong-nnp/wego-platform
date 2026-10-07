'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { getAdminSession, loginAdmin, logoutAdmin } from '../api/admin-auth.api';
import {
  clearAdminTokens,
  hasAdminTokens,
  subscribeToAdminUnauthorized,
} from '../api/admin-api-client';
import type { AdminSession } from '../types/admin.types';
import { ApiError } from '@/lib/api-client';

let sessionPromise: Promise<AdminSession> | null = null;

function loadAdminSession(): Promise<AdminSession> {
  if (!sessionPromise) {
    sessionPromise = getAdminSession().finally(() => {
      sessionPromise = null;
    });
  }
  return sessionPromise;
}

interface AdminAuthContextValue {
  session: AdminSession | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<AdminSession>;
  logout: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AdminSession | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeToAdminUnauthorized(() => {
      if (active) setSession(null);
    });

    if (!hasAdminTokens()) {
      void Promise.resolve().then(() => {
        if (active) setLoading(false);
      });
      return unsubscribe;
    }

    void loadAdminSession()
      .then((admin) => {
        if (active) setSession(admin);
      })
      .catch((error: unknown) => {
        if (active && error instanceof ApiError && (error.status === 401 || error.status === 403)) {
          clearAdminTokens();
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const admin = await loginAdmin(email, password);
    setSession(admin);
    return admin;
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutAdmin();
    } finally {
      // Luôn đóng phiên phía UI, kể cả API đang mất kết nối; logoutAdmin đã xóa token local.
      setSession(null);
    }
  }, []);

  const value = useMemo(
    () => ({ session, loading, login, logout }),
    [session, loading, login, logout],
  );
  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>;
}

export function useAdminAuth(): AdminAuthContextValue {
  const context = useContext(AdminAuthContext);
  if (!context) throw new Error('useAdminAuth must be used inside AdminAuthProvider');
  return context;
}
