import { useCallback } from 'react';
import { api } from './api';
import { useAuth } from './auth';

/**
 * Saves the app language on the person's profile, then reloads it so every screen follows. Used by Profile and
 * the side menu. Throws when the server could not save it.
 */
export function useChangeLanguage() {
  const { me, reload } = useAuth();
  return useCallback(
    async (l: string) => {
      if (l === me?.language) return;
      await api('PATCH', '/me', { language: l });
      await reload();
    },
    [me?.language, reload],
  );
}
