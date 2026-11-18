import {describe, expect, it} from 'vitest';
import {formatCountdown, formatGems, formatSignedGems, parseGemsInput, pct} from './format';
import {quoteFor} from './quote';
import type {MarketView} from './types';

const market = (over: Partial<MarketView['pool']['quoteInputs']> = {}, phase: MarketView['phase'] = 'OPEN'): MarketView => ({
  id: 'm1',
  question: 'Will @creator hit 1M views?',
  criteria: 'Resolves YES if ...',
  creatorHandle: '@creator',
  platform: 'TIKTOK',
  platformLabel: 'TikTok',
  category: null,
  sourceUrl: 'https://www.tiktok.com/@creator/video/1',
  mediaUrl: null,
  phase,
  closeAt: new Date(Date.now() + 3_600_000).toISOString(),
  outcome: null,
  voidReason: null,
  metric: {label: 'views', currentDisplay: '0', targetDisplay: '1M', progressPct: 0},
  pool: {
    totalDisplay: '0',
    yesPct: 50,
    noPct: 50,
    yesMultiplier: null,
    noMultiplier: null,
    stakeCount: 0,
    quoteInputs: {
      type: 'STANDARD',
      yesMicro: '0',
      noMicro: '0',
      seedMicro: '0',
      protocolBps: '300',
      marketCreatorBps: '100',
      postCreatorBps: '100',
      ...over,
    },
  },
});

describe('format', () => {
  it('formats Gems without trailing .00 and floors fractions', () => {
    expect(formatGems(1_250_000_000n)).toBe('1,250');
    expect(formatGems(12_345_678n)).toBe('12.34');
    expect(formatSignedGems(5_000_000n)).toBe('+5');
    expect(formatSignedGems(-5_000_000n)).toBe('-5');
  });

  it('parses user input strictly', () => {
    expect(parseGemsInput('25')).toBe(25_000_000n);
    expect(parseGemsInput('0.5')).toBe(500_000n);
    expect(parseGemsInput('-1')).toBeNull();
    expect(parseGemsInput('1e3')).toBeNull();
    expect(parseGemsInput('')).toBeNull();
  });

  it('computes whole percentages capped at 100', () => {
    expect(pct(1n, 3n)).toBe(33);
    expect(pct(5n, 2n)).toBe(100);
    expect(pct(1n, 0n)).toBe(0);
  });

  it('formats countdowns', () => {
    const now = Date.parse('2026-01-01T00:00:00Z');
    expect(formatCountdown('2026-01-01T00:05:09Z', now)).toBe('05:09');
    expect(formatCountdown('2026-01-01T03:04:00Z', now)).toBe('3h 04m');
    expect(formatCountdown('2026-01-03T01:00:00Z', now)).toBe('2d 01h');
    expect(formatCountdown('2025-12-31T23:59:59Z', now)).toBe('Closed');
  });
});

describe('quoteFor', () => {
  it('quotes with the engine, net of fees', () => {
    // YES 300, NO 100. Stake 100 on NO: prize 500, NO side 200 -> gross 250, fees 3% = 7.5 -> net 242.5
    const q = quoteFor(market({yesMicro: '300000000', noMicro: '100000000'}), 'NO', '100');
    expect(q).toMatchObject({valid: true, stakeDisplay: '100', estPayoutDisplay: '242.50', feesDisplay: '7.50', poolAfterDisplay: '500'});
    expect(q.multiplier).toBe('2.42');
  });

  it('shows a refund when nobody is on the other side', () => {
    const q = quoteFor(market(), 'YES', '50');
    expect(q.awaitingCounterparty).toBe(true);
    expect(q.estPayoutDisplay).toBe('50');
  });

  it('rejects bad amounts, over-balance and closed markets', () => {
    expect(quoteFor(market(), 'YES', 'abc').error).toBe('Enter a valid amount.');
    expect(quoteFor(market(), 'YES', '0').error).toBe('Enter an amount above zero.');
    expect(quoteFor(market(), 'YES', '20', 10_000_000n)).toMatchObject({valid: false, error: 'Not enough Gems.'});
    expect(quoteFor(market({}, 'LOCKED'), 'YES', '20').error).toBe('This market is closed.');
  });
});
