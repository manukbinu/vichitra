import { createContext, useContext } from 'react';
import type { AdminUser } from '@/adapters/auth/types';

export interface AuthState {
  status: 'loading' | 'ready';
  user: AdminUser | null;
  /** Re-read the signed-in user (after a sign-in step returns 'done'). */
  refresh: () => Promise<AdminUser | null>;
  signOut: (options?: { global?: boolean }) => Promise<void>;
}

export const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth() outside <AuthProvider>');
  return ctx;
}
