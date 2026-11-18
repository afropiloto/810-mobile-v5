import type {PoolType} from '@/lib/engine';

export type Platform = 'TIKTOK' | 'INSTAGRAM' | 'YOUTUBE' | 'TWITCH' | 'X';
export type MetricKey = 'VIEWS' | 'LIKES' | 'SHARES' | 'SAVES' | 'COMMENTS' | 'PEAK_VIEWERS';

/** What an admin (or an AI draft) submits to create a metric-anchored market. */
export interface MarketDraft {
  platform: Platform;
  sourceUrl: string;
  creatorHandle: string;
  metricKey: MetricKey;
  /** Count the metric must reach (>=) by close for YES. */
  threshold: bigint;
  /** Metric value when the market is created, so the line is not already crossed. */
  baselineValue: bigint;
  opensAt: Date;
  closeAt: Date;
  resolveBy: Date;
  poolType: PoolType;
  /** Optional side-neutral sponsor seed (creator-boosted pools only), micro-units. */
  seed?: bigint;
  seedSponsor?: string;
  marketCreatorAccount?: string;
  postCreatorAccount?: string;
  category?: string;
  mediaUrl?: string;
  /** Admin-only notes, e.g. the market agent's reasoning. */
  notes?: string;
}
