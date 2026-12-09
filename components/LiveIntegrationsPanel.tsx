'use client';

import {
  Calendar,
  ExternalLink,
  Radio,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react';
import {getCreatorSocialUrl} from '@/lib/market-filters';
import type {AttentionMarket} from '@/lib/parimutuel';
import {HostSourceLogo} from './SocialBrandLogo';
import StravaCourseHud from './StravaCourseHud';
import VitalsTelemetryHud from './VitalsTelemetryHud';

interface LiveIntegrationsPanelProps {
  market: AttentionMarket;
  onOriginalPostClick?: (marketId: string) => void;
  compact?: boolean;
}

export default function LiveIntegrationsPanel({
  market,
  onOriginalPostClick,
  compact = false,
}: LiveIntegrationsPanelProps) {
  const hasRichTelemetry = Boolean(
    market.vitalsTelemetry || market.stravaTelemetry || market.carousel
  );
  const sourceHref =
    market.sourcePostUrl ||
    getCreatorSocialUrl(market.handle, market.socialSource);

  return (
    <div
      className={
        compact
          ? 'space-y-2.5'
          : 'mt-3 border-t border-white/10 pt-3 space-y-2.5'
      }
    >
      {hasRichTelemetry && (
        <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
          <span className="inline-flex items-center gap-1.5 text-zinc-300">
            <Radio className="h-3 w-3 text-[#00F0B5]" aria-hidden="true" />
            <span>Live Feed Data</span>
          </span>
          {market.verifiedApiSource && (
            <span className="truncate font-mono text-[10px] font-normal normal-case tracking-normal text-zinc-400">
              {market.verifiedApiSource}
            </span>
          )}
        </div>
      )}

      {market.vitalsTelemetry && (
        <VitalsTelemetryHud
          vitals={market.vitalsTelemetry}
          metricLabel={market.metricLabel}
          currentMetricValue={market.currentMetricValue}
          isActive={true}
          isLive={market.status === 'LIVE'}
          className="mt-0"
        />
      )}

      {market.stravaTelemetry && (
        <StravaCourseHud
          telemetry={market.stravaTelemetry}
          isActive={true}
          className="mt-0"
        />
      )}

      {market.carousel && market.carousel.items.length > 0 && (
        <div className="rounded-xl border border-white/10 bg-[#0B0A0D] p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-zinc-300">
            <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-[#FAF4EA]">
              {market.carousel.kind === 'events' ? (
                <Calendar
                  className="h-3 w-3 shrink-0 text-[#FEC70A]"
                  aria-hidden="true"
                />
              ) : (
                <ShoppingBag
                  className="h-3 w-3 shrink-0 text-[#FEC70A]"
                  aria-hidden="true"
                />
              )}
              <span className="truncate">{market.carousel.providerLabel}</span>
            </span>
            <span className="shrink-0 text-zinc-400 tabular-nums">
              {market.carousel.items.length} tracked
            </span>
          </div>

          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {market.carousel.items.map((item) => (
              <div
                key={item.id}
                className="min-w-[168px] max-w-[196px] shrink-0 rounded-lg border border-white/10 bg-[#121116] p-2 space-y-1"
              >
                <div className="flex items-start justify-between gap-1.5">
                  <span className="text-[11px] font-bold leading-tight text-[#FAF4EA] line-clamp-1">
                    {item.title}
                  </span>
                  <span className="shrink-0 font-mono text-[10px] font-bold tabular-nums text-[#FEC70A]">
                    {item.priceOrDate}
                  </span>
                </div>
                <p className="text-[10px] text-zinc-400 line-clamp-1">
                  {item.subtitle}
                </p>
                <div className="flex items-center justify-between gap-1.5 pt-0.5 font-mono text-[10px] tabular-nums">
                  <span className="truncate text-[#00F0B5]">
                    {item.statusText}
                  </span>
                  <span className="shrink-0 font-semibold text-zinc-200">
                    {item.metricValue}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Verified Source Strip */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/45 px-2.5 py-2 text-[11px]">
        <div className="flex min-w-0 items-center gap-1.5 text-zinc-300">
          <HostSourceLogo source={market.socialSource} />
          <ShieldCheck
            className="h-3.5 w-3.5 shrink-0 text-[#00F0B5]"
            aria-hidden="true"
          />
          <span className="truncate">
            {market.verifiedApiSource || market.socialSource}
          </span>
        </div>

        <a
          href={sourceHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => onOriginalPostClick?.(market.id)}
          className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#F7DBB0] hover:text-[#FEC70A] hover:underline"
        >
          <span>Source</span>
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}
