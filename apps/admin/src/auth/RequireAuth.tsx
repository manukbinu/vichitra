import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { BrandMark } from '@/components/brand';
import { useAuth } from './context';

export function Splash() {
  return (
    <div className="grid min-h-dvh place-items-center" aria-busy="true">
      <div className="flex flex-col items-center gap-3 text-muted-foreground">
        <BrandMark className="size-14 animate-pulse" />
        <p className="text-sm font-semibold">Loading…</p>
      </div>
    </div>
  );
}

/** Signed-in area: anyone else is sent to /login and returned here afterwards. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status, user } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <Splash />;
  if (!user)
    return (
      <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />
    );
  return children;
}
