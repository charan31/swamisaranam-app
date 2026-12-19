import * as SecureStore from 'expo-secure-store';
import { API_URL } from './config';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// Tokens live in the device keychain (iOS) or keystore (Android), not in app storage.
const AT = 'ss_at';
const RT = 'ss_rt';
let access: string | null = null;
let refreshToken: string | null = null;
let refreshing: Promise<boolean> | null = null;
let onSessionEnded: (() => void) | null = null;

export const setSessionEndedHandler = (fn: (() => void) | null) => {
  onSessionEnded = fn;
};

export async function loadTokens(): Promise<boolean> {
  try {
    access = await SecureStore.getItemAsync(AT);
    refreshToken = await SecureStore.getItemAsync(RT);
  } catch {
    access = refreshToken = null;
  }
  return !!refreshToken;
}

export async function setTokens(a: string, r: string) {
  access = a;
  refreshToken = r;
  await SecureStore.setItemAsync(AT, a);
  await SecureStore.setItemAsync(RT, r);
}

export async function clearTokens() {
  access = refreshToken = null;
  await SecureStore.deleteItemAsync(AT).catch(() => {});
  await SecureStore.deleteItemAsync(RT).catch(() => {});
}

export const getAccessToken = () => access;

async function raw(method: string, path: string, body?: unknown, token?: string | null) {
  let res: Response;
  try {
    res = await fetch(API_URL + '/v1' + path, {
      method,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
      body: body == null ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Could not reach the server. Check your connection and try again.');
  }
  let json: any = null;
  try {
    json = await res.json();
  } catch {}
  if (!res.ok) {
    const m = json?.message;
    throw new ApiError(res.status, Array.isArray(m) ? m.join('. ') : m || `Something went wrong (${res.status}).`);
  }
  return json;
}

/**
 * Gets a new access token. Refresh tokens rotate, so only one refresh may run at a time.
 * Returns false only when the server rejects the refresh token. A network failure keeps the session.
 */
export function refreshSession(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      if (!refreshToken) return false;
      try {
        const j = await raw('POST', '/auth/refresh', { refreshToken });
        await setTokens(j.accessToken, j.refreshToken);
        return true;
      } catch (e) {
        if (e instanceof ApiError && e.status === 0) throw e;
        await clearTokens();
        onSessionEnded?.();
        return false;
      }
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

export async function api<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  try {
    return await raw(method, path, body, access);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401 && refreshToken && !path.startsWith('/auth/')) {
      if (await refreshSession()) return raw(method, path, body, access);
    }
    throw e;
  }
}

export async function signOutOnServer() {
  const rt = refreshToken;
  if (rt) await raw('POST', '/auth/logout', { refreshToken: rt }).catch(() => {});
  await clearTokens();
}
