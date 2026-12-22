'use client';

import { createContext, startTransition, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { authApi } from '@/lib/api/auth';
import { setCsrfRecoveryHandler, setCsrfToken, setRefreshHandler } from '@/lib/api/http';

import { hasPermission } from './permissions';

/**
 * Admin session state for the whole app.
 *
 * status: 'loading' → first session check in flight
 *         'authenticated' | 'unauthenticated'
 *
 * The session itself lives in HTTP-only cookies on the API host, which this app cannot
 * read. The only way to know whether we are signed in is GET /auth/admin/session, so the
 * check runs in the browser after mount. The CSRF token is kept in memory only.
 *
 * access: { isOwner, roles, permissions } from GET /admin/me/access, loaded before the
 * status becomes 'authenticated' so menus never flash items the user cannot use. null if
 * it could not be loaded (everything is shown and the API decides). `can(permission)`
 * reads it. UX only: the API checks every request.
 */

const SESSION_ENDED = new Set(['UNAUTHENTICATED', 'REFRESH_TOKEN_INVALID']);

/** Access for the current session, or null when it cannot be read (not fatal). */
async function loadAccess() {
  try {
    return await authApi.getAccess();
  } catch (error) {
    if (SESSION_ENDED.has(error?.code)) throw error;
    return null;
  }
}

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ status: 'loading', user: null, sessionExpiresAt: null, access: null });

  /** @param {object} body session body @param {object | null} [access] undefined keeps the current one */
  const applySession = useCallback((body, access) => {
    setCsrfToken(body.csrfToken);
    setState((prev) => ({
      bootError: null,
      status: 'authenticated',
      user: body.user,
      sessionExpiresAt: body.sessionExpiresAt ?? prev.sessionExpiresAt,
      access: access === undefined ? prev.access : access,
    }));
  }, []);

  const clearSession = useCallback(() => {
    setCsrfToken(null);
    setState({ status: 'unauthenticated', user: null, sessionExpiresAt: null, bootError: null, access: null });
  }, []);

  // Wire the HTTP client's automatic refresh and CSRF recovery to this provider.
  useEffect(() => {
    setRefreshHandler(async () => {
      try {
        applySession(await authApi.refresh());
      } catch (error) {
        clearSession();
        throw error;
      }
    });
    setCsrfRecoveryHandler(async () => {
      applySession(await authApi.getSession());
    });
    return () => {
      setRefreshHandler(null);
      setCsrfRecoveryHandler(null);
    };
  }, [applySession, clearSession]);

  // Initial session check. In live mode the HTTP client refreshes once on a 401.
  useEffect(() => {
    let cancelled = false;
    authApi
      .getSession()
      .then(async (body) => {
        setCsrfToken(body.csrfToken);
        const access = await loadAccess();
        if (!cancelled) startTransition(() => applySession(body, access));
      })
      .catch((error) => {
        if (cancelled) return;
        startTransition(() => {
          clearSession();
          // Keep "API unreachable" distinct from "signed out" so the login page can say so.
          if (error?.code === 'NETWORK_ERROR') {
            setState((prev) => ({ ...prev, bootError: error }));
          }
        });
      });
    return () => {
      cancelled = true;
    };
  }, [applySession, clearSession]);

  const login = useCallback(
    async (credentials) => {
      const body = await authApi.login(credentials);
      setCsrfToken(body.csrfToken);
      applySession(body, await loadAccess());
      return body;
    },
    [applySession],
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const logoutAll = useCallback(async () => {
    const result = await authApi.logoutAll();
    clearSession();
    return result;
  }, [clearSession]);

  const changePassword = useCallback((input) => authApi.changePassword(input), []);

  /** Re-reads the access record, e.g. after editing a role the user holds. */
  const refreshAccess = useCallback(async () => {
    const access = await loadAccess();
    setState((prev) => (prev.status === 'authenticated' ? { ...prev, access } : prev));
  }, []);

  const can = useCallback((permission) => hasPermission(state.access, permission), [state.access]);

  const value = useMemo(
    () => ({ ...state, login, logout, logoutAll, changePassword, refreshAccess, can }),
    [state, login, logout, logoutAll, changePassword, refreshAccess, can],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
