import { API_BASE_URL } from '@/lib/config';

import { ApiError } from './errors';

/**
 * Browser HTTP client for the BBEW API (cookie flow, ADR 0002 in BBEW-Backend).
 *
 * - Always sends `credentials: 'include'` so the HTTP-only session cookies travel.
 * - Holds the CSRF token in memory only (never localStorage) and sends it as
 *   `X-CSRF-Token` on POST/PUT/PATCH/DELETE.
 * - On `401 UNAUTHENTICATED`, refreshes the session once (single-flight) and retries.
 * - On `403 CSRF_TOKEN_INVALID`, re-reads the session to recover the token and retries.
 * - Unwraps the `{ success, data, meta }` envelope.
 */

const UNSAFE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

let csrfToken = null;
/** @type {null | (() => Promise<void>)} */
let refreshHandler = null;
/** @type {null | (() => Promise<void>)} */
let csrfRecoveryHandler = null;
let refreshing = null;

export function setCsrfToken(token) {
  csrfToken = token || null;
}

/** Registered by AuthProvider: refreshes the session and stores the new CSRF token. */
export function setRefreshHandler(handler) {
  refreshHandler = handler;
}

/** Registered by AuthProvider: re-reads the session to recover the CSRF token. */
export function setCsrfRecoveryHandler(handler) {
  csrfRecoveryHandler = handler;
}

function refreshOnce() {
  refreshing ??= refreshHandler().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/**
 * @param {string} path  Path under the API base, e.g. '/auth/admin/session'.
 * @param {{
 *   method?: string,
 *   body?: unknown,
 *   signal?: AbortSignal,
 *   retry?: boolean,
 *   withMeta?: boolean,
 *   headers?: Record<string, string>,
 * }} [options]
 *   retry: allow one automatic refresh/CSRF recovery (default true).
 *   withMeta: resolve to { data, meta, status } instead of data (status tells 200 from 201).
 *   headers: extra request headers, e.g. Idempotency-Key on refunds.
 */
export async function apiRequest(path, options = {}) {
  const { method = 'GET', body, signal, retry = true, withMeta = false, headers: extraHeaders } = options;
  // FormData (file uploads) goes as multipart: the browser sets the boundary header.
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  const headers = { Accept: 'application/json', ...extraHeaders };
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  if (UNSAFE.has(method) && csrfToken) headers['X-CSRF-Token'] = csrfToken;

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
      credentials: 'include',
      cache: 'no-store',
      signal,
    });
  } catch (cause) {
    if (cause?.name === 'AbortError') throw cause;
    throw new ApiError({ code: 'NETWORK_ERROR', message: 'Cannot reach the BBEW API.' });
  }

  if (response.status === 204) return withMeta ? { data: null, meta: undefined, status: 204 } : null;

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    // Non-JSON body (proxy error page etc.); handled below.
  }

  if (response.ok && payload?.success) {
    return withMeta ? { data: payload.data, meta: payload.meta, status: response.status } : payload.data;
  }

  const error = toApiError(response, payload);
  if (await recover(error, retry)) return apiRequest(path, { ...options, retry: false });
  throw error;
}

/**
 * Authenticated file download (e.g. a Trade application document). Same cookie,
 * refresh and error handling as apiRequest, but resolves to the file as a Blob.
 *
 * @param {string} path
 * @param {{ signal?: AbortSignal, retry?: boolean }} [options]
 * @returns {Promise<Blob>}
 */
export async function apiDownload(path, options = {}) {
  const { signal, retry = true } = options;
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { credentials: 'include', cache: 'no-store', signal });
  } catch (cause) {
    if (cause?.name === 'AbortError') throw cause;
    throw new ApiError({ code: 'NETWORK_ERROR', message: 'Cannot reach the BBEW API.' });
  }
  if (response.ok) return response.blob();

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    // Non-JSON error body.
  }
  const error = toApiError(response, payload);
  if (await recover(error, retry)) return apiDownload(path, { ...options, retry: false });
  throw error;
}

function toApiError(response, payload) {
  return new ApiError({
    code: payload?.error?.code ?? `HTTP_${response.status}`,
    message: payload?.error?.message ?? `Request failed with status ${response.status}.`,
    status: response.status,
    details: payload?.error?.details,
  });
}

/** One automatic recovery per request: refresh on 401, re-read the CSRF token on 403. */
async function recover(error, retry) {
  if (!retry) return false;
  if (error.code === 'UNAUTHENTICATED' && refreshHandler) {
    await refreshOnce(); // throws if the session cannot be refreshed
    return true;
  }
  if (error.code === 'CSRF_TOKEN_INVALID' && csrfRecoveryHandler) {
    await csrfRecoveryHandler();
    return true;
  }
  return false;
}

/**
 * A single file as the multipart body the API's upload routes expect (field `file`).
 * @param {File} file
 */
export function fileBody(file) {
  const form = new FormData();
  form.append('file', file, file.name);
  return form;
}

/**
 * Absolute URL for a media path from the API. Catalogue responses give paths such as
 * `/api/v1/media/catalogue/…` (MEDIA_PUBLIC_BASE_URL), which belong to the API host, not
 * this app. Absolute, blob: and data: URLs are returned as they are.
 * @param {string | null | undefined} url
 */
export function mediaUrl(url) {
  if (!url) return null;
  if (/^(https?:|blob:|data:)/i.test(url)) return url;
  return new URL(url, API_BASE_URL).toString();
}

/**
 * Query string from an object, skipping empty values.
 * @param {Record<string, string | number | null | undefined>} params
 */
export function toQuery(params) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '' && value !== 'ALL') search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}
