import { PASSWORD_MAX, PASSWORD_MIN } from '@/lib/config';
import { permissionCatalogue, roles } from '@/lib/mock/data';
import { delay } from '@/lib/mock/delay';

import { ApiError } from './errors';

/**
 * Frontend-only fake of the admin auth API. Same interface and response shapes as
 * auth.live.js, so screens can be built and reviewed without a running backend.
 *
 * - Any valid email with a password of 10+ characters signs in.
 * - The password "wrong-password" returns INVALID_CREDENTIALS, to exercise error UI.
 * - An email containing "viewer" (e.g. viewer@bbew.co.uk) signs in with the "Read only"
 *   role, and one containing "manager" as a sub-admin with the "Office manager" role, to
 *   try the permission-based menus and buttons. Anyone else is an owner.
 * - The session lives in sessionStorage (closing the tab signs you out), standing in
 *   for the HTTP-only cookies.
 */

const STORAGE_KEY = 'bbew-admin-mock-session';
const ACCESS_TTL_MS = 10 * 60 * 1000;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function read() {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null');
  } catch {
    return null;
  }
}

function write(session) {
  if (session) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  else sessionStorage.removeItem(STORAGE_KEY);
}

function nameFromEmail(email) {
  const local = email.split('@')[0] ?? 'admin';
  const parts = local.split(/[._-]+/).filter(Boolean);
  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
  return { firstName: cap(parts[0] ?? 'Admin'), lastName: cap(parts[1] ?? 'User') };
}

function sessionBody(session) {
  const now = Date.now();
  return {
    user: session.user,
    realm: 'admin',
    accessTokenExpiresAt: new Date(now + ACCESS_TTL_MS).toISOString(),
    sessionExpiresAt: session.sessionExpiresAt,
    csrfToken: 'mock-csrf-token',
  };
}

function unauthenticated() {
  return new ApiError({
    code: 'UNAUTHENTICATED',
    message: 'Authentication is required.',
    status: 401,
  });
}

function passwordPolicy(password) {
  const details = [];
  if (password.length < PASSWORD_MIN) details.push({ code: 'TOO_SHORT' });
  if (password.length > PASSWORD_MAX) details.push({ code: 'TOO_LONG' });
  if (details.length) {
    throw new ApiError({
      code: 'PASSWORD_POLICY_VIOLATION',
      message: 'The password does not meet the policy.',
      status: 400,
      details,
    });
  }
}

/** The signed-in mock user, or null. Used by the staff mock to label "you". */
export function readMockSessionUser() {
  return read()?.user ?? null;
}

/** The role the mock session holds, from its email (see the top of the file). */
const mockRoleName = (email) => (email.includes('viewer') ? 'Read only' : email.includes('manager') ? 'Office manager' : 'Owner');

/** Whether the mock session is the main admin. Services use it to refuse, as the API would. */
export function mockSessionIsOwner() {
  const session = read();
  return !session || mockRoleName(session.user.email) === 'Owner';
}

export const mockAuthApi = {
  async login({ email, password }) {
    await delay(700);
    const normalised = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalised)) {
      throw new ApiError({
        code: 'VALIDATION_ERROR',
        message: 'The request contains invalid fields.',
        status: 400,
        details: [{ location: 'body', path: 'email', message: 'Enter a valid email address.' }],
      });
    }
    if (password === 'wrong-password' || password.length < PASSWORD_MIN) {
      throw new ApiError({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
        status: 401,
      });
    }
    const session = {
      user: {
        id: '0193f5e2-0000-7000-8000-000000000001',
        email: normalised,
        ...nameFromEmail(normalised),
        emailVerified: true,
        createdAt: '2026-12-01T09:00:00.000Z',
      },
      sessionExpiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
    };
    write(session);
    return sessionBody(session);
  },

  async refresh() {
    await delay(200);
    const session = read();
    if (!session || Date.parse(session.sessionExpiresAt) < Date.now()) {
      write(null);
      throw new ApiError({
        code: 'REFRESH_TOKEN_INVALID',
        message: 'Sign in again.',
        status: 401,
      });
    }
    return sessionBody(session);
  },

  async logout() {
    await delay(250);
    write(null);
    return null;
  },

  async logoutAll() {
    await delay(400);
    if (!read()) throw unauthenticated();
    write(null);
    return { revokedSessions: 1 };
  },

  async getSession() {
    await delay(300);
    const session = read();
    if (!session) throw unauthenticated();
    const { user, csrfToken } = sessionBody(session);
    return { user, realm: 'admin', csrfToken };
  },

  async changePassword({ currentPassword, newPassword }) {
    await delay(600);
    if (!read()) throw unauthenticated();
    if (currentPassword === 'wrong-password') {
      throw new ApiError({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
        status: 401,
      });
    }
    passwordPolicy(newPassword);
    if (newPassword === currentPassword) {
      throw new ApiError({
        code: 'PASSWORD_POLICY_VIOLATION',
        message: 'The password does not meet the policy.',
        status: 400,
        details: [{ code: 'SAME_AS_CURRENT' }],
      });
    }
    return null;
  },

  async requestPasswordReset() {
    await delay(600);
    return { message: 'If the details are valid, an email has been sent.' };
  },

  async confirmPasswordReset({ token, newPassword }) {
    await delay(600);
    if (!token || token.length < 16) {
      throw new ApiError({
        code: 'TOKEN_INVALID_OR_EXPIRED',
        message: 'The link is invalid or expired.',
        status: 400,
      });
    }
    passwordPolicy(newPassword);
    write(null);
    return null;
  },

  async getAccess() {
    await delay(150);
    const session = read();
    if (!session) throw unauthenticated();
    const role = roles.find((r) => r.name === mockRoleName(session.user.email));
    return {
      userId: session.user.id,
      isOwner: role.isOwner,
      roles: [{ id: role.id, name: role.name, templateKey: role.templateKey }],
      permissions: role.isOwner ? permissionCatalogue.map((p) => p.key) : [...role.permissions].sort(),
    };
  },

  async acceptInvitation({ token, password }) {
    await delay(600);
    if (!token || token.length < 16) {
      throw new ApiError({
        code: 'TOKEN_INVALID_OR_EXPIRED',
        message: 'The link is invalid or expired.',
        status: 400,
      });
    }
    passwordPolicy(password);
    return null;
  },

  async health() {
    await delay(150);
    return { status: 'ok', mode: 'mock' };
  },
};
