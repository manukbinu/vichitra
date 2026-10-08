import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AdminUser } from '@/adapters/auth/types';
import { useServices } from '@/data/services';
import { AuthContext, type AuthState } from './context';

export function AuthProvider({ children }: { children: ReactNode }) {
  const { auth, queryClient } = useServices();
  const [state, setState] = useState<{ status: AuthState['status']; user: AdminUser | null }>({
    status: 'loading',
    user: null,
  });

  const refresh = useCallback(async () => {
    const user = await auth.getCurrentUser();
    setState({ status: 'ready', user });
    return user;
  }, [auth]);

  useEffect(() => {
    let cancelled = false;
    auth.getCurrentUser().then(
      (user) => {
        if (!cancelled) setState({ status: 'ready', user });
      },
      () => {
        if (!cancelled) setState({ status: 'ready', user: null });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [auth]);

  const signOut = useCallback(
    async (options?: { global?: boolean }) => {
      try {
        await auth.signOut(options);
      } finally {
        queryClient.clear();
        setState({ status: 'ready', user: null });
      }
    },
    [auth, queryClient],
  );

  const value = useMemo<AuthState>(
    () => ({ ...state, refresh, signOut }),
    [state, refresh, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
