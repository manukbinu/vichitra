import {
  Ellipsis,
  ExternalLink,
  House,
  Images,
  LogOut,
  Megaphone,
  Settings,
  UserRound,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { NavLink, Outlet } from 'react-router';
import { useAuth } from '@/auth/context';
import { SchemaBanner } from '@/components/AppDialogs';
import { BrandMark } from '@/components/brand';
import { useServices } from '@/data/services';
import { cn } from '@/lib/utils';

interface NavItem {
  to: string;
  label: string;
  short?: string;
  icon: LucideIcon;
  end?: boolean;
}

const MAIN_NAV: NavItem[] = [
  { to: '/', label: 'Home', icon: House, end: true },
  { to: '/gallery', label: 'Gallery', icon: Images },
  { to: '/posts', label: 'Events & offers', short: 'Posts', icon: Megaphone },
  { to: '/settings', label: 'Website settings', short: 'Settings', icon: Settings },
];

const EXTRA_NAV: NavItem[] = [
  { to: '/account', label: 'My account', icon: UserRound },
  { to: '/maintenance', label: 'Backup & refresh', icon: Wrench },
];

/** Dev-only banner text comes from the local adapter set, so it never ships to production. */
function DevBanner() {
  const { dev } = useServices();
  if (!dev) return null;
  return (
    <div className="bg-[repeating-linear-gradient(45deg,#fde68a,#fde68a_12px,#fcd34d_12px,#fcd34d_24px)] px-4 py-1.5 text-center text-xs font-extrabold tracking-wide text-black">
      {dev.banner}
    </div>
  );
}

function SidebarLink({ item }: { item: NavItem }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        cn(
          'flex min-h-11 items-center gap-3 rounded-md px-3 text-[15px] font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
          isActive && 'bg-card text-foreground shadow-sm ring-1 ring-border',
        )
      }
    >
      <Icon className="size-5" aria-hidden />
      {item.label}
    </NavLink>
  );
}

export function AppShell() {
  const { config } = useServices();
  const { user, signOut } = useAuth();
  return (
    <div className="min-h-dvh">
      <DevBanner />
      <SchemaBanner />
      <div className="md:flex">
        {/* Desktop sidebar */}
        <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r bg-muted/60 p-4 md:flex">
          <div className="mb-6 flex items-center gap-2.5 px-1">
            <BrandMark />
            <div className="leading-tight">
              <p className="font-extrabold">Vichitra Ink</p>
              <p className="text-xs text-muted-foreground">Website admin</p>
            </div>
          </div>
          <nav aria-label="Main" className="flex flex-col gap-1">
            {MAIN_NAV.map((item) => (
              <SidebarLink key={item.to} item={item} />
            ))}
            <div className="my-2 h-px bg-border" />
            {EXTRA_NAV.map((item) => (
              <SidebarLink key={item.to} item={item} />
            ))}
            <a
              href={config.siteUrl}
              target="_blank"
              rel="noreferrer"
              className="flex min-h-11 items-center gap-3 rounded-md px-3 text-[15px] font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <ExternalLink className="size-5" aria-hidden />
              View website
            </a>
          </nav>
          <div className="mt-auto border-t pt-3">
            <p className="truncate px-1 text-xs text-muted-foreground" title={user?.email}>
              {user?.email}
            </p>
            <button
              type="button"
              onClick={() => void signOut()}
              className="mt-1 flex min-h-10 w-full items-center gap-3 rounded-md px-3 text-sm font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <LogOut className="size-4" aria-hidden /> Sign out
            </button>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          {/* Phone top bar */}
          <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur md:hidden">
            <BrandMark className="size-8" />
            <p className="flex-1 truncate font-extrabold">Vichitra Ink admin</p>
            <a
              href={config.siteUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-md px-2 text-sm font-semibold text-link"
            >
              Website <ExternalLink className="size-4" aria-hidden />
            </a>
          </header>

          <main
            id="main"
            className="mx-auto w-full max-w-5xl px-4 pt-5 pb-28 md:px-8 md:pt-8 md:pb-12"
          >
            <Outlet />
          </main>
        </div>
      </div>

      {/* Phone bottom tab bar */}
      <nav
        aria-label="Main"
        className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 backdrop-blur md:hidden"
      >
        <ul className="grid grid-cols-5">
          {[...MAIN_NAV, { to: '/more', label: 'More', icon: Ellipsis }].map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      'flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-bold text-muted-foreground',
                      isActive && 'text-foreground',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={cn(
                          'grid h-7 w-12 place-items-center rounded-full transition-colors',
                          isActive && 'bg-brand-gradient text-brand-ink',
                        )}
                      >
                        <Icon className="size-5" aria-hidden />
                      </span>
                      {item.short ?? item.label}
                    </>
                  )}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
