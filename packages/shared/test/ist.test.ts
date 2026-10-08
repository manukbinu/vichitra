import { describe, expect, it } from 'vitest';
import {
  CATEGORY_IDS,
  dailyTheme,
  endOfIstDayMs,
  formatIstRange,
  fromIstLocalInput,
  istDayIndex,
  nextCategory,
  toIstIso,
  toIstLocalInput,
} from '../src/index.ts';

describe('IST time helpers', () => {
  it('round-trips datetime-local values in IST', () => {
    expect(fromIstLocalInput('2026-10-08T14:05')).toBe('2026-10-08T14:05:00+05:30');
    expect(toIstLocalInput('2026-10-08T08:35:00Z')).toBe('2026-10-08T14:05');
    expect(toIstLocalInput(null)).toBe('');
    expect(fromIstLocalInput('nope')).toBeNull();
  });

  it('computes end of IST day', () => {
    expect(new Date(endOfIstDayMs('2026-10-08T10:00:00+05:30')).toISOString()).toBe(
      '2026-10-08T18:29:59.999Z',
    );
  });

  it('rotates the daily theme Agni → Chandra → Kaal', () => {
    const d0 = new Date('2026-10-08T09:00:00+05:30');
    const d1 = new Date('2026-10-09T09:00:00+05:30');
    expect(dailyTheme(d1)).toBe(nextCategory(dailyTheme(d0)));
    expect(CATEGORY_IDS).toContain(dailyTheme(d0));
    expect(istDayIndex(new Date('2026-10-08T23:59:00+05:30')) + 1).toBe(
      istDayIndex(new Date('2026-10-09T00:01:00+05:30')),
    );
  });

  it('formats ranges', () => {
    const now = new Date('2026-10-01T00:00:00+05:30');
    expect(
      formatIstRange('2026-10-18T17:00:00+05:30', '2026-10-18T21:00:00+05:30', false, now),
    ).toMatch(/18 Oct.*5:00 pm.*9:00 pm/);
    expect(
      formatIstRange('2026-10-18T00:00:00+05:30', '2026-10-20T00:00:00+05:30', true, now),
    ).toMatch(/18 Oct.*20 Oct/);
    expect(formatIstRange(null, null, false, now)).toBe('');
    expect(toIstIso(new Date('2026-10-08T00:00:00Z'))).toBe('2026-10-08T05:30:00+05:30');
  });
});
