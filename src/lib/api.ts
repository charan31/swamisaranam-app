import * as SecureStore from 'expo-secure-store';
import { API_URL } from './config';
import { DEFAULT_LANG, getLocale, isAppLang, type AppLang } from '../i18n/locales';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// What the user sees when the server failed or could not be reached. Never the server's own error text.
// The texts are in the language files (errOffline, errFailed).
let lang: AppLang = DEFAULT_LANG;
/** Called when the profile loads, so error messages follow the chosen language. */
export const setErrorLanguage = (l: string | null | undefined) => {
  lang = isAppLang(l) ? l : DEFAULT_LANG;
};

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


async function raw(method: string, path: string, body?: unknown, token?: string | null) {
  let res: Response;
  try {
    res = await fetch(API_URL + '/v1' + path, {
      method,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
      body: body == null ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, getLocale(lang).errOffline);
  }
  let json: any = null;
  try {
    json = await res.json();
  } catch {}
  if (!res.ok) {
    // The server marks the sentences written for people with friendly: true. Everything else (database errors,
    // framework texts, an older server) shows the generic message.
    const m = json?.message;
    const friendly = json?.friendly === true && res.status < 500 && typeof m === 'string' && m.length > 0;
    throw new ApiError(res.status, friendly ? m : getLocale(lang).errFailed);
  }
  return json;
}

/**
 * Gets a new access token. Refresh tokens rotate, so only one refresh may run at a time.
 * Returns false only when the server rejects the refresh token. A network failure keeps the session.
 */
function refreshSession(): Promise<boolean> {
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
