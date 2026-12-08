'use client';

import {useEffect, useState} from 'react';
import {type BidSide, formatCountdown, type MarketStatus} from '@/lib/parimutuel';

interface CountdownDisplayProps {
  status: MarketStatus;
  outcome?: BidSide;
  closesInSeconds: number;
  settledPrefix?: string;
}

export default function CountdownDisplay({
  status,
  outcome,
  closesInSeconds,
  settledPrefix = 'Settled ',
}: CountdownDisplayProps) {
  const [tickState, setTickState] = useState<{forBase: number; offset: number}>({
    forBase: closesInSeconds,
    offset: 0,
  });

  useEffect(() => {
    if (status !== 'LIVE' || closesInSeconds <= 0) return;
    const timer = setInterval(() => {
      setTickState((prev) =>
        prev.forBase === closesInSeconds
          ? {forBase: closesInSeconds, offset: prev.offset + 1}
          : {forBase: closesInSeconds, offset: 1}
      );
    }, 1000);
    return () => clearInterval(timer);
  }, [status, closesInSeconds]);

  if (status === 'SETTLED') {
    return (
      <span>
        {settledPrefix}
        {outcome}
      </span>
    );
  }

  if (status === 'AWAITING_RESOLVE') {
    return <span>Awaiting Result</span>;
  }

  const effectiveOffset =
    tickState.forBase === closesInSeconds ? tickState.offset : 0;
  const displaySeconds = Math.max(0, closesInSeconds - effectiveOffset);
  return <span>{formatCountdown(displaySeconds)}</span>;
}
