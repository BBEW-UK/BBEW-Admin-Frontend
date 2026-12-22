import { AUTH_REALM } from '@/lib/config';

import { apiRequest } from './http';

/**
 * Admin-realm auth endpoints (BBEW-Backend docs/api/auth.md). Cookie flow only:
 * the bearer `/token` endpoints refuse browser requests by design.
 */
const base = `/auth/${AUTH_REALM}`;

export const liveAuthApi = {
  /** → { user, realm, accessTokenExpiresAt, sessionExpiresAt, csrfToken } */
  login: ({ email, password }) =>
    apiRequest(`${base}/login`, { method: 'POST', body: { email, password }, retry: false }),

  /** Uses the refresh cookie. → same body as login. */
  refresh: () => apiRequest(`${base}/refresh`, { method: 'POST', retry: false }),

  /** Revokes this session; always 204. */
  logout: () => apiRequest(`${base}/logout`, { method: 'POST', retry: false }),

  /** → { revokedSessions } */
  logoutAll: () => apiRequest(`${base}/logout-all`, { method: 'POST' }),

  /** → { user, realm, csrfToken } */
  getSession: () => apiRequest(`${base}/session`),

  /** 204. Other sessions are signed out. */
  changePassword: ({ currentPassword, newPassword }) =>
    apiRequest(`${base}/password`, { method: 'POST', body: { currentPassword, newPassword } }),

  /** Always 202 (no account enumeration). The email links to {ADMIN_URL}/reset-password. */
  requestPasswordReset: ({ email }) =>
    apiRequest('/auth/password-reset/request', {
      method: 'POST',
      body: { email, realm: AUTH_REALM },
      retry: false,
    }),

  /** 204. Signs the user out everywhere. */
  confirmPasswordReset: ({ token, newPassword }) =>
    apiRequest('/auth/password-reset/confirm', {
      method: 'POST',
      body: { token, newPassword },
      retry: false,
    }),

  /**
   * The signed-in user's roles and effective permissions (BBEW-Backend docs/api/admin.md).
   * → { userId, isOwner, roles: [{ id, name, templateKey }], permissions: string[] }
   */
  getAccess: () => apiRequest('/admin/me/access'),

  /**
   * Sets an invited staff user's first password (token from the invitation email, valid
   * 72 hours, single use). 204; does not sign in.
   */
  acceptInvitation: ({ token, password }) =>
    apiRequest('/auth/invitations/accept', { method: 'POST', body: { token, password }, retry: false }),

  /** Liveness of the API (used on the settings screen). */
  health: () => apiRequest('/health', { retry: false }),
};
