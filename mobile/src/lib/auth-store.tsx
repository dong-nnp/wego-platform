import React, { createContext, useContext, useEffect, useReducer } from 'react';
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
  | { type: 'RESTORE_SESSION'; payload: { user: AuthUser | null; accessToken: string; refreshToken: string } }
  | { type: 'LOGIN_SUCCESS'; payload: AuthResponse }
  | { type: 'UPDATE_USER'; payload: Partial<AuthUser> }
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
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(authReducer, initialState);

  useEffect(() => {
    async function initAuth() {
      try {
        const token = await getAuthToken();
        const refresh = await getRefreshToken();
        const storedUser = await getStoredUser();

        if (token && refresh) {
          dispatch({
            type: 'RESTORE_SESSION',
            payload: { user: storedUser, accessToken: token, refreshToken: refresh },
          });
        } else {
          dispatch({ type: 'LOGOUT' });
        }
      } catch {
        dispatch({ type: 'LOGOUT' });
      }
    }

    initAuth();

    setOnUnauthorizedCallback(() => {
      dispatch({ type: 'LOGOUT' });
    });
  }, []);

  const login = React.useCallback(async (response: AuthResponse) => {
    await saveAuthSession(response.accessToken, response.refreshToken, response.user);
    dispatch({ type: 'LOGIN_SUCCESS', payload: response });
  }, []);

  const updateUser = React.useCallback(
    (partialUser: Partial<AuthUser>) => {
      dispatch({ type: 'UPDATE_USER', payload: partialUser });
      getStoredUser()
        .then((stored) => {
          const base = stored || state.user;
          if (base) {
            saveStoredUser({ ...base, ...partialUser } as AuthUser);
          }
        })
        .catch(() => {});
    },
    [state.user],
  );

  const logout = React.useCallback(async () => {
    await clearAuth();
    dispatch({ type: 'LOGOUT' });
  }, []);

  const contextValue = React.useMemo<AuthContextValue>(
    () => ({ ...state, login, updateUser, logout }),
    [state, login, updateUser, logout],
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
