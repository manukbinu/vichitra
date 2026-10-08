import { useState } from 'react';
import { useMatches } from 'react-router';
import { dailyTheme, type CategoryId } from '@vichitra/shared';
import { useContent, useNow } from '@/content/hooks.ts';
import { currentDomTheme, themeFromSettings, useSkinChoice } from '@/theme/theme.ts';
import type { RouteHandle } from './booking-target.ts';

/** The skin for this render: route-forced > visitor's choice > owner's mode (daily/fixed). */
export function useActiveTheme(): CategoryId {
  const { settings } = useContent();
  const now = useNow();
  const matches = useMatches();
  const choice = useSkinChoice();
  const [bootTheme] = useState(currentDomTheme);
  const forced =
    matches.map((m) => (m.handle as RouteHandle | undefined)?.theme).findLast(Boolean) ?? null;
  return (
    forced ??
    choice ??
    (settings ? themeFromSettings(settings.theme, now) : (bootTheme ?? dailyTheme(now)))
  );
}
