import React, { createContext, useContext, useEffect, useReducer, useRef } from 'react';
import { AppState } from 'react-native';
import { usersApi } from '@/features/profile/api/users.api';
import { notificationStore } from '@/features/notifications/notification-store';
import { setOnUnauthorizedCallback } from './api-client';
import {
  clearAuth,
  getAuthToken,
  getRefreshToken,
  getStoredUser,
  saveAuthSession,
  saveStoredUser,
} from './storage';
import type { AuthResponse, AuthUser } from './types/api.types';

interface AuthState {
  status: 'idle' | 'loading' | 'authenticated' | 'unauthenticated';
  user: AuthUser | null;
  accessToken: string | null;
  refreshToken: string | null;
}

type AuthAction =
  | {
      type: 'RESTORE_SESSION';
      payload: { user: AuthUser | null; accessToken: string; refreshToken: string };
    }
  | { type: 'LOGIN_SUCCESS'; payload: AuthResponse }
  | { type: 'UPDATE_USER'; payload: Partial<AuthUser> }
  | { type: 'REFRESH_PROFILE'; payload: AuthUser }
  | { type: 'LOGOUT' };

const initialState: AuthState = {
  status: 'loading',
  user: null,
  accessToken: null,
  refreshToken: null,
};

function authReducer(state: AuthState, action: AuthAction): AuthState {
  switch (action.type) {
    case 'RESTORE_SESSION':
      return {
        status: 'authenticated',
        user: action.payload.user,
        accessToken: action.payload.accessToken,
        refreshToken: action.payload.refreshToken,
      };
    case 'LOGIN_SUCCESS':
      return {
        status: 'authenticated',
        user: action.payload.user,
        accessToken: action.payload.accessToken,
        refreshToken: action.payload.refreshToken,
      };
    case 'UPDATE_USER':
      return {
        ...state,
        user: state.user ? { ...state.user, ...action.payload } : null,
      };
    case 'REFRESH_PROFILE':
      return { ...state, user: action.payload };
    case 'LOGOUT':
      return {
        status: 'unauthenticated',
        user: null,
        accessToken: null,
        refreshToken: null,
      };
    default:
      return state;
  }
}

interface AuthContextValue extends AuthState {
  login: (response: AuthResponse) => Promise<void>;
  updateUser: (partialUser: Partial<AuthUser>) => void;
  refreshProfile: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(authReducer, initialState);
  const userRef = useRef(state.user);
  userRef.current = state.user;
  const profileRevision = useRef(0);
  const persistenceQueue = useRef(Promise.resolve());
  const profileRequestId = useRef(0);

  useEffect(() => {
    async function initAuth() {
      try {
        const token = await getAuthToken();
        const refresh = await getRefreshToken();
        const storedUser = await getStoredUser();

        if (token && refresh) {
          notificationStore.handleUserChange(storedUser?.id ?? null);
          dispatch({
            type: 'RESTORE_SESSION',
            payload: { user: storedUser, accessToken: token, refreshToken: refresh },
          });
        } else {
          notificationStore.reset();
          dispatch({ type: 'LOGOUT' });
        }
      } catch {
        notificationStore.reset();
        dispatch({ type: 'LOGOUT' });
      }
    }

    initAuth();

    setOnUnauthorizedCallback(() => {
      userRef.current = null;
      profileRevision.current += 1;
      notificationStore.reset();
      dispatch({ type: 'LOGOUT' });
    });
  }, []);

  const login = React.useCallback(async (response: AuthResponse) => {
    await persistenceQueue.current;
    userRef.current = response.user;
    profileRevision.current += 1;
    notificationStore.handleUserChange(response.user.id);
    await saveAuthSession(response.accessToken, response.refreshToken, response.user);
    dispatch({ type: 'LOGIN_SUCCESS', payload: response });
  }, []);

  const updateUser = React.useCallback((partialUser: Partial<AuthUser>) => {
    const current = userRef.current;
    if (!current) return;
    const updated = { ...current, ...partialUser };
    userRef.current = updated;
    profileRevision.current += 1;
    dispatch({ type: 'UPDATE_USER', payload: partialUser });
    persistenceQueue.current = persistenceQueue.current
      .then(() => saveStoredUser(updated))
      .catch(() => {});
  }, []);

  const refreshProfile = React.useCallback(async () => {
    if (!userRef.current) return;
    const requestId = ++profileRequestId.current;
    const revision = profileRevision.current;
    try {
      const profile = await usersApi.getMyProfile();
      if (
        requestId !== profileRequestId.current ||
        revision !== profileRevision.current ||
        profile.id !== userRef.current?.id
      ) {
        return;
      }
      userRef.current = profile;
      dispatch({ type: 'REFRESH_PROFILE', payload: profile });
      persistenceQueue.current = persistenceQueue.current
        .then(() => saveStoredUser(profile))
        .catch(() => {});
    } catch {
      // Offline sessions retain the last profile fetched from the server.
    }
  }, []);

  // Every screen reads the same profile; explicit refreshes also update persisted credits.
  useEffect(() => {
    if (state.status !== 'authenticated') return;
    void refreshProfile();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') void refreshProfile();
    });
    return () => {
      profileRequestId.current += 1;
      subscription.remove();
    };
  }, [state.status, state.user?.id, refreshProfile]);

  const logout = React.useCallback(async () => {
    userRef.current = null;
    profileRevision.current += 1;
    notificationStore.reset();
    await persistenceQueue.current;
    await clearAuth();
    dispatch({ type: 'LOGOUT' });
  }, []);

  const contextValue = React.useMemo<AuthContextValue>(
    () => ({ ...state, login, updateUser, refreshProfile, logout }),
    [state, login, updateUser, refreshProfile, logout],
  );

  return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
