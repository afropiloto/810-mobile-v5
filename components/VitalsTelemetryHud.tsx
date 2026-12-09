'use client';

import {useEffect, useState} from 'react';
import {Activity} from 'lucide-react';
import type {
  AttentionMetricLabel,
  BiometricVitalsTelemetry,
} from '@/lib/parimutuel';

interface VitalsTelemetryHudProps {
  vitals: BiometricVitalsTelemetry;
  metricLabel: AttentionMetricLabel;
  currentMetricValue: number;
  vitalTick?: number;
  isActive?: boolean;
  isLive?: boolean;
  className?: string;
}

export default function VitalsTelemetryHud({
  vitals,
  metricLabel,
  currentMetricValue,
  vitalTick,
  isActive = true,
  isLive = true,
  className = 'mt-2',
}: VitalsTelemetryHudProps) {
  const [internalTick, setInternalTick] = useState(0);

  useEffect(() => {
    if (typeof vitalTick === 'number') return;
    if (!isActive || !isLive) return;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const timer = setInterval(() => {
      setInternalTick((t) => (t + 1) % 4);
    }, 2000);
    return () => clearInterval(timer);
  }, [vitalTick, isActive, isLive]);

  const effectiveTick = typeof vitalTick === 'number' ? vitalTick : internalTick;
  const bpmJitter = effectiveTick === 1 ? 1 : effectiveTick === 3 ? -1 : 0;

  return (
    <div
      aria-label="Live athlete biometric vitals"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className={`${className} rounded-xl border border-[#00F0B5]/25 bg-zinc-950/75 backdrop-blur-md px-2.5 py-2`}
    >
      <div className="flex items-center justify-between gap-2 text-[10px] font-mono tracking-wide text-zinc-300">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#00F0B5]">
          <Activity
            className={`h-3 w-3 transition-transform duration-300 ${
              effectiveTick % 2 === 1 ? 'scale-110' : 'scale-100'
            }`}
            aria-hidden="true"
          />
          <span>{vitals.sourceLabel}</span>
        </span>
        {vitals.extraMetric && (
          <span className="tabular-nums text-zinc-200">
            {vitals.extraMetric.label}:{' '}
            <strong className="text-white">{vitals.extraMetric.value}</strong>
          </span>
        )}
      </div>

      {vitals.rivalComparison ? (
        <div className="mt-1.5 grid grid-cols-2 gap-2 border-t border-white/10 pt-1.5 font-mono tabular-nums">
          <div className="min-w-0">
            <div className="truncate text-[10px] font-bold text-[#FF4BA2]">
              {vitals.rivalComparison.leftName}
            </div>
            <div className="mt-0.5 flex items-baseline gap-2 text-[11px] text-zinc-100">
              <span className="font-bold">
                {vitals.rivalComparison.leftBpm + bpmJitter} BPM
              </span>
              <span className="text-[10px] text-zinc-400">
                {vitals.rivalComparison.leftStrain.toFixed(1)} Str ·{' '}
                {vitals.rivalComparison.leftRecoveryPct}%
              </span>
            </div>
          </div>

          <div className="min-w-0 border-l border-white/10 pl-2 text-right">
            <div className="truncate text-[10px] font-bold text-[#FEC70A]">
              {vitals.rivalComparison.rightName}
            </div>
            <div className="mt-0.5 flex items-baseline justify-end gap-2 text-[11px] text-zinc-100">
              <span className="text-[10px] text-zinc-400">
                {vitals.rivalComparison.rightRecoveryPct}% ·{' '}
                {vitals.rivalComparison.rightStrain.toFixed(1)} Str
              </span>
              <span className="font-bold">
                {(metricLabel === 'BPM'
                  ? Math.round(currentMetricValue)
                  : vitals.rivalComparison.rightBpm) +
                  (effectiveTick === 2 ? 1 : 0)}{' '}
                BPM
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-1.5 grid grid-cols-4 divide-x divide-white/10 border-t border-white/10 pt-1.5 text-center font-mono tabular-nums">
          <div className="px-1">
            <div className="text-[9px] text-zinc-400">Heart Rate</div>
            <div className="text-xs font-bold text-[#FF4D6D]">
              {(metricLabel === 'BPM' ? Math.round(currentMetricValue) : vitals.bpm) +
                bpmJitter}{' '}
              <span className="text-[9px] font-normal text-zinc-400">bpm</span>
            </div>
          </div>

          <div className="px-1">
            <div className="text-[9px] text-zinc-400">Strain</div>
            <div className="text-xs font-bold text-[#38BDF8]">
              {(metricLabel === 'Strain'
                ? currentMetricValue
                : vitals.strain
              ).toFixed(1)}
            </div>
          </div>

          <div className="px-1">
            <div className="text-[9px] text-zinc-400">Recovery</div>
            <div
              className={`text-xs font-bold ${
                vitals.recoveryPct >= 67 ? 'text-[#FEC70A]' : 'text-[#FC7705]'
              }`}
            >
              {vitals.recoveryPct}%
            </div>
          </div>

          <div className="px-1">
            <div className="text-[9px] text-zinc-400">HRV</div>
            <div className="text-xs font-bold text-[#FAF4EA]">
              {vitals.hrvMs}{' '}
              <span className="text-[9px] font-normal text-zinc-400">ms</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
