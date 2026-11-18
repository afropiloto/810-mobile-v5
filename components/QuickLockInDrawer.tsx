'use client';

import {X} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import type {MarketView, MeView, Side} from '@/lib/view/types';
import {multiplierLabel} from './MarketBits';
import StakeForm, {type PlaceStake} from './StakeForm';

interface QuickLockInDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  market: MarketView | null;
  selectedSide: Side;
  onChangeSide: (side: Side) => void;
  me: MeView;
  onSignIn: () => void;
  onPlaceStake: PlaceStake;
}

/** Mobile slide-up sheet for entering a stake amount. */
export default function QuickLockInDrawer({
  isOpen,
  onClose,
  market,
  selectedSide,
  onChangeSide,
  me,
  onSignIn,
  onPlaceStake,
}: QuickLockInDrawerProps) {
  return (
    <AnimatePresence>
      {isOpen && market && (
        <motion.div
          initial={{opacity: 0}}
          animate={{opacity: 1}}
          exit={{opacity: 0}}
          transition={{duration: 0.14}}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px] lg:hidden"
        >
          <motion.div
            initial={{y: '100%'}}
            animate={{y: 0}}
            exit={{y: '100%'}}
            transition={{type: 'spring', damping: 32, stiffness: 360}}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Quick lockIn amount"
            className="w-full max-w-[440px] rounded-t-3xl border-t border-x border-white/15 bg-zinc-950 px-4 pb-6 pt-2.5 shadow-2xl"
          >
            <div aria-hidden="true" className="mx-auto mb-3 h-1 w-10 rounded-full bg-zinc-700" />

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-xl bg-zinc-900 p-0.5 border border-white/10">
                {(['YES', 'NO'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => onChangeSide(s)}
                    className={`min-h-[34px] rounded-lg px-3 text-xs font-bold transition-colors cursor-pointer ${
                      selectedSide === s
                        ? s === 'YES'
                          ? 'bg-[#CCFF00] text-zinc-950'
                          : 'bg-[#EF4444] text-zinc-950'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    {s} {multiplierLabel(s === 'YES' ? market.pool.yesMultiplier : market.pool.noMultiplier)}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close amount drawer"
                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl border border-white/10 bg-zinc-900 text-zinc-300"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-3.5">
              <StakeForm
                key={`${market.id}-${selectedSide}`}
                market={market}
                side={selectedSide}
                me={me}
                onSignIn={() => {
                  onClose();
                  onSignIn();
                }}
                onPlaceStake={onPlaceStake}
                onPlaced={onClose}
                variant="sheet"
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
