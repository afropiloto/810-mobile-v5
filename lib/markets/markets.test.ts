import {describe, expect, it} from 'vitest';
import {buildQuestion, compactCount, deriveOutcome, validateMarketDraft, type MarketDraft} from './index';

const base: MarketDraft = {
  platform: 'TIKTOK',
  sourceUrl: 'https://www.tiktok.com/@khaby.lame/video/123',
  creatorHandle: 'khaby.lame',
  metricKey: 'VIEWS',
  threshold: 1_000_000n,
  baselineValue: 240_000n,
  opensAt: new Date('2026-11-20T00:00:00Z'),
  closeAt: new Date('2026-11-22T01:00:00Z'),
  resolveBy: new Date('2026-11-22T13:00:00Z'),
  poolType: 'STANDARD',
};

describe('market framing', () => {
  it('builds a canonical, resolvable question', () => {
    expect(buildQuestion(base)).toBe("Will @khaby.lame's TikTok hit 1M views by Sat, Nov 21, 8:00 PM EST?");
    expect(compactCount(2_350_000n)).toBe('2.3M');
    expect(compactCount(1_500n)).toBe('1.5K');
    expect(compactCount(999n)).toBe('999');
  });

  it('accepts a valid draft and derives outcome from the metric only', () => {
    expect(validateMarketDraft(base)).toEqual([]);
    expect(deriveOutcome(1_000_000n, 1_000_000n)).toBe('YES');
    expect(deriveOutcome(999_999n, 1_000_000n)).toBe('NO');
  });

  it('rejects mismatched platform/metric/url and broken windows', () => {
    const errs = validateMarketDraft({
      ...base,
      platform: 'YOUTUBE',
      metricKey: 'SAVES',
      threshold: 100n,
      baselineValue: 200n,
      closeAt: new Date('2026-11-20T00:05:00Z'),
    });
    expect(errs.join(' | ')).toMatch(/does not support the SAVES/);
    expect(errs.join(' | ')).toMatch(/does not match YOUTUBE/);
    expect(errs.join(' | ')).toMatch(/already decided/);
    expect(errs.join(' | ')).toMatch(/at least 15 minutes/);
  });

  it('requires creator accounts on boosted pools and forbids seeds on standard ones', () => {
    expect(validateMarketDraft({...base, seed: 5_000_000n, seedSponsor: 'sponsor:x'})).toContain(
      'Only creator-boosted pools can carry a seed.'
    );
    expect(validateMarketDraft({...base, poolType: 'CREATOR_BOOSTED'}).length).toBe(2);
  });
});
