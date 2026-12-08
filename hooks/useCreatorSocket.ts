'use client';

import {useEffect, useRef} from 'react';
import type {
  AttentionMarket,
  BiometricVitalsTelemetry,
  PrivySession,
  StravaCourseTelemetry,
  UserBid,
} from '@/lib/parimutuel';

interface UseCreatorSocketCallbacks {
  onSnapshot: (payload: {
    markets: AttentionMarket[];
    bids: UserBid[];
    session?: PrivySession | null;
    account?: {ccBalance: number; dailyClaimed: boolean; xp?: number};
    likedMarketIds?: string[];
    followedHandles?: string[];
  }) => void;
  onMarketCreated: (market: AttentionMarket) => void;
  onMarketUpdated: (market: AttentionMarket) => void;
  onNewComment: (
    marketId: string,
    comment: AttentionMarket['comments'][number]
  ) => void;
  onSocialSync: (
    marketId: string,
    currentMetricValue: number,
    likesCount: number,
    vitalsTelemetry?: BiometricVitalsTelemetry,
    stravaTelemetry?: StravaCourseTelemetry,
    sharesCount?: number,
    viewsCount?: number,
    outboundClicks?: number
  ) => void;
}

export function useCreatorSocket(callbacks: UseCreatorSocketCallbacks) {
  const callbacksRef = useRef(callbacks);
  useEffect(() => {
    callbacksRef.current = callbacks;
  }, [callbacks]);

  useEffect(() => {
    const es = new EventSource('/api/creator-socket');

    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        const cb = callbacksRef.current;

        if (data.type === 'snapshot') {
          cb.onSnapshot(data);
        } else if (data.type === 'market_created' && data.market) {
          cb.onMarketCreated(data.market);
        } else if (
          (data.type === 'market_update' ||
            data.type === 'creator_claim_update') &&
          data.market
        ) {
          cb.onMarketUpdated(data.market);
        } else if (data.type === 'new_comment' && data.comment) {
          cb.onNewComment(data.marketId, data.comment);
        } else if (data.type === 'social_sync') {
          cb.onSocialSync(
            data.marketId,
            data.currentMetricValue,
            data.likesCount,
            data.vitalsTelemetry,
            data.stravaTelemetry,
            data.sharesCount,
            data.viewsCount,
            data.outboundClicks
          );
        }
      } catch {
        // Ignore malformed socket frames
      }
    };

    return () => {
      es.close();
    };
  }, []);
}
