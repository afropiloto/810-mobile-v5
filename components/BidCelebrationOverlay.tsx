'use client';

import {Zap} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import type {BidSide, CoinType} from '@/lib/parimutuel';
import {formatCoinAmount} from '@/lib/parimutuel';

export interface BidCelebrationEvent {
  id: string;
  amount: number;
  coin: CoinType;
  side: BidSide;
  sideLabel: string;
  projectedMult: number;
  projectedPayout: number;
  crowdPct?: number;
  handle: string;
}

interface BurstParticle {
  id: number;
  dx: number;
  dy: number;
  rotate: number;
  glyph: string;
  size: string;
  delay: number;
}

const BURST_PARTICLES: BurstParticle[] = [
  {id: 1, dx: -135, dy: -165, rotate: -28, glyph: '⚡', size: 'text-2xl', delay: 0},
  {id: 2, dx: 140, dy: -155, rotate: 26, glyph: '🔥', size: 'text-2xl', delay: 0.02},
  {id: 3, dx: -90, dy: -230, rotate: -14, glyph: '🚀', size: 'text-3xl', delay: 0.04},
  {id: 4, dx: 95, dy: -225, rotate: 18, glyph: '💎', size: 'text-2xl', delay: 0.03},
  {id: 5, dx: 0, dy: -260, rotate: 0, glyph: '👑', size: 'text-3xl', delay: 0.05},
  {id: 6, dx: -165, dy: -75, rotate: -42, glyph: '✨', size: 'text-xl', delay: 0.02},
  {id: 7, dx: 165, dy: -70, rotate: 40, glyph: '✨', size: 'text-xl', delay: 0.02},
  {id: 8, dx: -55, dy: -120, rotate: -20, glyph: '🔥', size: 'text-xl', delay: 0.06},
  {id: 9, dx: 55, dy: -125, rotate: 22, glyph: '⚡', size: 'text-xl', delay: 0.06},
  {id: 10, dx: -120, dy: 45, rotate: -35, glyph: '💰', size: 'text-xl', delay: 0.04},
  {id: 11, dx: 125, dy: 40, rotate: 35, glyph: '💰', size: 'text-xl', delay: 0.04},
  {id: 12, dx: -35, dy: -290, rotate: -10, glyph: '⚡', size: 'text-xl', delay: 0.07},
  {id: 13, dx: 42, dy: -285, rotate: 12, glyph: '🚀', size: 'text-2xl', delay: 0.07},
];

export function playLockInChime(side: BidSide) {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext?: typeof AudioContext})
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = side === 'YES' ? [523.25, 659.25, 1046.5] : [440, 587.33, 880];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      gain.gain.setValueAtTime(0.001, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.06, now + idx * 0.055 + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.055 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.24);
    });
  } catch {
    // Audio playback optional
  }
}

export default function BidCelebrationOverlay({
  celebration,
}: {
  celebration: BidCelebrationEvent | null;
}) {
  return (
    <AnimatePresence>
      {celebration && (
        <div
          key={celebration.id}
          aria-live="polite"
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center overflow-hidden px-4"
        >
          {/* Expanding Shockwave Halo */}
          <motion.div
            initial={{scale: 0.35, opacity: 0.75}}
            animate={{scale: 2.4, opacity: 0}}
            transition={{duration: 0.75, ease: [0.16, 1, 0.3, 1]}}
            className={`absolute h-44 w-44 rounded-full border-4 ${
              celebration.side === 'YES'
                ? 'border-[#FEC70A]'
                : 'border-[#FF3D96]'
            }`}
          />

          {/* Radial Emoji & Spark Burst */}
          <div className="relative flex items-center justify-center">
            {BURST_PARTICLES.map((p) => (
              <motion.span
                key={p.id}
                initial={{opacity: 0, x: 0, y: 0, scale: 0.3, rotate: 0}}
                animate={{
                  opacity: [0, 1, 1, 0],
                  x: p.dx,
                  y: p.dy,
                  scale: [0.4, 1.3, 1, 0.7],
                  rotate: p.rotate,
                }}
                transition={{
                  duration: 0.95,
                  delay: p.delay,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className={`absolute select-none ${p.size} drop-shadow-[0_4px_14px_rgba(0,0,0,0.85)]`}
              >
                {p.glyph}
              </motion.span>
            ))}

            {/* High-Impact Multiplier Callout Badge */}
            <motion.div
              initial={{opacity: 0, scale: 0.72, y: 18}}
              animate={{opacity: 1, scale: 1, y: 0}}
              exit={{opacity: 0, scale: 0.9, y: -16}}
              transition={{type: 'spring', damping: 20, stiffness: 380}}
              className={`relative rounded-2xl border px-5 py-3.5 shadow-2xl backdrop-blur-xl ${
                celebration.side === 'YES'
                  ? 'border-[#FEC70A]/75 bg-black/90 shadow-[#FEC70A]/20'
                  : 'border-[#FF3D96]/75 bg-black/90 shadow-[#FF3D96]/20'
              }`}
            >
              <div className="flex items-center justify-center gap-1.5 text-xs font-extrabold uppercase tracking-wider">
                <Zap
                  className={`h-4 w-4 ${
                    celebration.side === 'YES'
                      ? 'text-[#FEC70A]'
                      : 'text-[#FF4BA2]'
                  }`}
                  aria-hidden="true"
                />
                <span
                  className={
                    celebration.side === 'YES'
                      ? 'text-[#FEC70A]'
                      : 'text-[#FF4BA2]'
                  }
                >
                  LOCKED IN · {celebration.sideLabel}
                </span>
              </div>

              <div className="mt-1 text-center font-mono text-lg font-extrabold tabular-nums text-[#FAF4EA]">
                {formatCoinAmount(celebration.amount, celebration.coin)}{' '}
                <span
                  className={
                    celebration.side === 'YES'
                      ? 'text-[#FEC70A]'
                      : 'text-[#FF4BA2]'
                  }
                >
                  @ {celebration.projectedMult.toFixed(2)}x
                </span>
              </div>

              <div className="mt-0.5 text-center font-mono text-[11px] font-semibold tabular-nums text-zinc-300">
                {typeof celebration.crowdPct === 'number' && (
                  <>
                    <span className="text-[#FAF4EA]">
                      {celebration.crowdPct.toFixed(1)}% crowd
                    </span>
                    <span className="mx-1.5 text-zinc-500">·</span>
                  </>
                )}
                Est. payout{' '}
                <span className="text-[#F7DBB0]">
                  {formatCoinAmount(celebration.projectedPayout, celebration.coin)}
                </span>
              </div>
            </motion.div>
          </div>
        </div>
      )}
    </AnimatePresence>
  );
}
