import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, ApiError, clearTokens, loadTokens, setSessionEndedHandler, setErrorLanguage, setTokens, signOutOnServer } from './api';

export type Me = {
  id: string;
  phone: string;
  role: 'SWAMI' | 'GURUSWAMI' | 'ADMIN';
  displayName: string | null;
  language: string; // one of the pooja languages (lib/pooja-lang)
  city: string | null;
  /** The city picked from the suggestions (lib CityField). null when typed by hand or not set. */
  placeId: string | null;
  priorDeekshas: number;
  guru: null | {
    code: string;
    active: boolean;
    intro?: string;
    location?: string;
    /** A place from the list is set, so the Guruswami can appear in nearby search. */
    placeSet?: boolean;
    pilgrimageCount?: number;
    firstPilgrimYear?: number | null;
    showPilgrimages?: boolean;
    showMemberCount?: boolean;
    appearInNearby?: boolean;
    autoApprove?: boolean;
    notify?: { pooja: boolean; niyamam: boolean; deeksha: boolean; request: boolean };
  };
  application: null | { status: 'SUBMITTED' | 'MORE_INFO' | 'APPROVED' | 'REJECTED'; submittedAt?: string; decisionNote?: string };
};

type Ctx = {
  status: 'loading' | 'out' | 'in';
  me: Me | null;
  /** Signed in but has not given a name yet. */
  /** Set when the app could not reach the server while starting. */
  offline: boolean;
  requestOtp: (phone: string) => Promise<{ devCode?: string }>;
  verifyOtp: (phone: string, code: string) => Promise<void>;
  needsName: boolean;
  saveProfile: (name: string, city: string, language?: string, placeId?: string | null) => Promise<void>;
  reload: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthCtx = createContext<Ctx>(null as unknown as Ctx);
export const useAuth = () => useContext(AuthCtx);

/** 10 digits become +91. Anything else must already start with + and a country code. */
export function normalisePhone(input: string) {
  const d = input.replace(/[\s\-()]/g, '');
  if (/^\d{10}$/.test(d)) return '+91' + d;
  return d;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Ctx['status']>('loading');
  const [me, setMe] = useState<Me | null>(null);
  const [offline, setOffline] = useState(false);

  const reload = useCallback(async () => {
    const m = await api<Me>('GET', '/me');
    setErrorLanguage(m.language);
    setMe(m);
    setStatus('in');
  }, []);

  // Kept stable so screens can depend on it without refetching every time the profile changes.
  const reloadAndOnline = useCallback(async () => {
    await reload();
    setOffline(false);
  }, [reload]);

  useEffect(() => {
    setSessionEndedHandler(() => {
      setMe(null);
      setStatus('out');
    });
    (async () => {
      const has = await loadTokens();
      if (!has) return setStatus('out');
      try {
        await reload();
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          // The server rejected the session (and its refresh). Only this signs the person out.
          await clearTokens();
          setStatus('out');
        } else {
          // No connection, a busy server (429) or a server error: the session may still be good.
          // Keep it and let the person retry.
          setOffline(true);
          setStatus('in');
        }
      }
    })();
    return () => setSessionEndedHandler(null);
  }, [reload]);

  const value = useMemo<Ctx>(
    () => ({
      status,
      me,
      offline,
      requestOtp: async (phone) => {
        const r = await api('POST', '/auth/otp/request', { phone: normalisePhone(phone) });
        return { devCode: r?.devCode };
      },
      verifyOtp: async (phone, code) => {
        const r = await api('POST', '/auth/otp/verify', { phone: normalisePhone(phone), code });
        await setTokens(r.accessToken, r.refreshToken);
        setOffline(false);
        await reload();
      },
      needsName: status === 'in' && !!me && !me.displayName,
      saveProfile: async (name, city, language, placeId) => {
        await api('PATCH', '/me', { displayName: name.trim(), city: city.trim() || undefined, placeId: placeId || undefined, language });
        await reload();
      },
      reload: reloadAndOnline,
      signOut: async () => {
        await signOutOnServer();
        setMe(null);
        setStatus('out');
      },
    }),
    [status, me, offline, reload, reloadAndOnline],
  );

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
