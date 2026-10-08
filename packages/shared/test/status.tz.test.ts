import { describe, expect, it } from 'vitest';
import { dailyTheme, istDateStamp, toIstIso } from '../src/index.ts';
import { statusSuite } from './status.cases.ts';

statusSuite('TZ=America/Los_Angeles');

describe('IST helpers ignore the machine time zone', () => {
  it('formats IST regardless of TZ', () => {
    expect(process.env.TZ).toBe('America/Los_Angeles');
    const d = new Date(Date.UTC(2026, 9, 7, 20, 0, 0));
    expect(toIstIso(d)).toBe('2026-10-08T01:30:00+05:30');
    expect(istDateStamp(d)).toBe('20261008');
    expect(dailyTheme(d)).toBe(dailyTheme(new Date('2026-10-08T23:00:00+05:30')));
  });
});
