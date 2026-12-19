import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, ApiError, clearTokens, loadTokens, setSessionEndedHandler, setTokens, signOutOnServer } from './api';

export type Me = {
  id: string;
  phone: string;
  role: 'SWAMI' | 'GURUSWAMI' | 'ADMIN';
  displayName: string | null;
  language: 'te' | 'en';
  city: string | null;
  priorDeekshas: number;
  guru: null | { code: string; active: boolean };
  application: null | { status: string };
};

type Ctx = {
  status: 'loading' | 'out' | 'in';
  me: Me | null;
  /** Signed in but has not given a name yet. */
  needsName: boolean;
  /** Set when the app could not reach the server while starting. */
  offline: boolean;
  requestOtp: (phone: string) => Promise<{ devCode?: string }>;
  verifyOtp: (phone: string, code: string) => Promise<void>;
  saveProfile: (name: string, city: string) => Promise<void>;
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
    setMe(m);
    setStatus('in');
  }, []);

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
        if (e instanceof ApiError && e.status === 0) {
          // The session may still be good. Keep it and let the person retry.
          setOffline(true);
          setStatus('in');
        } else {
          await clearTokens();
          setStatus('out');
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
      needsName: status === 'in' && !!me && !me.displayName,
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
      saveProfile: async (name, city) => {
        await api('PATCH', '/me', { displayName: name.trim(), city: city.trim() || undefined });
        await reload();
      },
      reload: async () => {
        await reload();
        setOffline(false);
      },
      signOut: async () => {
        await signOutOnServer();
        setMe(null);
        setStatus('out');
      },
    }),
    [status, me, offline, reload],
  );

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
