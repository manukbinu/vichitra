import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Script, createContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { CATEGORY_META, dailyTheme } from '@vichitra/shared';

const BOOT = readFileSync(resolve(import.meta.dirname, '../public/boot.js'), 'utf8');
/** One compiled script + one VM context reused for every run (creating contexts is slow). */
const SCRIPT = new Script(BOOT);
const SANDBOX: Record<string, unknown> = createContext({});

interface BootEnv {
  now: number;
  pathname?: string;
  session?: Record<string, string>;
  local?: Record<string, string>;
  forced?: string | null;
  throwingStorage?: boolean;
}

/** Run public/boot.js in an isolated VM with a fake DOM, clock and storage. */
function runBoot(env: BootEnv): { theme: string | null; themeColor: string | null } {
  const attrs: Record<string, string> = env.forced ? { 'data-force-theme': env.forced } : {};
  const meta: Record<string, string> = { content: '#000000' };
  const store = (data: Record<string, string> = {}) =>
    env.throwingStorage
      ? {
          getItem() {
            throw new Error('SecurityError');
          },
        }
      : { getItem: (k: string) => (k in data ? data[k] : null) };
  Object.assign(SANDBOX, {
    Date: { now: () => env.now },
    location: { pathname: env.pathname ?? '/' },
    sessionStorage: store(env.session),
    localStorage: store(env.local),
    document: {
      documentElement: {
        getAttribute: (k: string) => attrs[k] ?? null,
        setAttribute: (k: string, v: string) => {
          attrs[k] = v;
        },
      },
      querySelector: () => ({ setAttribute: (k: string, v: string) => (meta[k] = v) }),
    },
  });
  SCRIPT.runInContext(SANDBOX);
  return { theme: attrs['data-theme'] ?? null, themeColor: meta.content ?? null };
}

describe('public/boot.js', () => {
  it('stays under 1 KB', () => {
    expect(Buffer.byteLength(BOOT)).toBeLessThan(1024 + 64); // header comment allowance
    expect(
      Buffer.byteLength(BOOT.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ')),
    ).toBeLessThan(1024);
  });

  it('matches dailyTheme() for every hour across ~3 years (incl. IST midnight edges)', () => {
    const start = Date.UTC(2025, 0, 1);
    for (let t = start; t < start + 1100 * 86_400_000; t += 3_600_000) {
      expect(runBoot({ now: t }).theme).toBe(dailyTheme(new Date(t)));
    }
    // Just before/after IST midnight (18:30 UTC).
    const midnight = Date.UTC(2026, 9, 7, 18, 30);
    for (const t of [midnight - 1, midnight, midnight + 1]) {
      expect(runBoot({ now: t }).theme).toBe(dailyTheme(new Date(t)));
    }
  });

  it('sets the matching browser theme colour', () => {
    const now = Date.UTC(2026, 9, 8, 6);
    const r = runBoot({ now });
    expect(r.themeColor).toBe(CATEGORY_META[dailyTheme(new Date(now))].themeColor);
  });

  it('route-forced themes win over everything', () => {
    const session = { 'vi:theme': 'agni' };
    expect(runBoot({ now: 0, pathname: '/kaal', session }).theme).toBe('kaal');
    expect(runBoot({ now: 0, pathname: '/chandra/', session }).theme).toBe('chandra');
    expect(runBoot({ now: 0, pathname: '/missing', forced: 'kaal', session }).theme).toBe('kaal');
  });

  it("uses the visitor's session choice, then a cached fixed mode", () => {
    const local = { 'vi:theme-mode': JSON.stringify({ mode: 'fixed', fixed: 'chandra' }) };
    expect(runBoot({ now: 0, session: { 'vi:theme': 'kaal' }, local }).theme).toBe('kaal');
    expect(runBoot({ now: 0, local }).theme).toBe('chandra');
    const daily = { 'vi:theme-mode': JSON.stringify({ mode: 'daily', fixed: 'chandra' }) };
    expect(runBoot({ now: 0, local: daily }).theme).toBe(dailyTheme(new Date(0)));
  });

  it('ignores junk and survives storage that throws', () => {
    expect(
      runBoot({ now: 0, session: { 'vi:theme': 'evil' }, local: { 'vi:theme-mode': '{bad' } })
        .theme,
    ).toBe(dailyTheme(new Date(0)));
    expect(runBoot({ now: 0, throwingStorage: true }).theme).toBe(dailyTheme(new Date(0)));
  });
});
