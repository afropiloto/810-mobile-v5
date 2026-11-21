'use client';

import {useCallback, useEffect, useRef, useState} from 'react';
import {MessageCircle, Send, X} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import type {AttentionMarket, BidSide} from '@/lib/parimutuel';

interface CommentDrawerProps {
  market: AttentionMarket;
  isOpen: boolean;
  onClose: () => void;
  userHandle: string;
  onAddComment: (
    marketId: string,
    text: string,
    stance?: BidSide
  ) => Promise<void>;
}

interface FloatingEmojiParticle {
  id: string;
  emoji: string;
  startX: number;
  driftX: number;
  riseY: number;
  rotate: number;
  scalePeak: number;
}

const NEXT_GEN_EMOJIS = [
  {emoji: '🔥', label: 'Fire'},
  {emoji: '🚀', label: 'Moon'},
  {emoji: '💀', label: 'Cooked'},
  {emoji: '⚡', label: 'Locked'},
  {emoji: '💎', label: 'Diamond'},
  {emoji: '👑', label: 'GOAT'},
  {emoji: '🫡', label: 'Salute'},
  {emoji: '🍿', label: 'Cinema'},
];

export default function CommentDrawer({
  market,
  isOpen,
  onClose,
  userHandle,
  onAddComment,
}: CommentDrawerProps) {
  const [commentText, setCommentText] = useState('');
  const [stance, setStance] = useState<BidSide | undefined>('YES');
  const [particles, setParticles] = useState<FloatingEmojiParticle[]>([]);
  const [combo, setCombo] = useState<{emoji: string; count: number} | null>(
    null
  );

  const inputRef = useRef<HTMLInputElement | null>(null);
  const barrageTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const comboFadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeBarrageCountRef = useRef<{emoji: string; count: number}>({
    emoji: '🔥',
    count: 0,
  });

  const spawnEmojiBurst = useCallback((emoji: string, burstCount: number) => {
    const created: FloatingEmojiParticle[] = Array.from(
      {length: burstCount},
      (_, i) => ({
        id: `ep-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        emoji,
        startX: -20 + Math.random() * 48,
        driftX: (Math.random() - 0.5) * 96,
        riseY: -(210 + Math.random() * 195),
        rotate: (Math.random() - 0.5) * 38,
        scalePeak: 1.15 + Math.random() * 0.55,
      })
    );

    setParticles((prev) => [...prev.slice(-40), ...created]);

    const idsToPrune = new Set(created.map((p) => p.id));
    setTimeout(() => {
      setParticles((prev) => prev.filter((p) => !idsToPrune.has(p.id)));
    }, 1250);
  }, []);

  const triggerEmojiPulse = useCallback(
    (emoji: string, isHoldTick = false) => {
      spawnEmojiBurst(emoji, isHoldTick ? 2 : 4);

      if (activeBarrageCountRef.current.emoji === emoji) {
        activeBarrageCountRef.current.count += 1;
      } else {
        activeBarrageCountRef.current = {emoji, count: 1};
      }

      const nextCount = activeBarrageCountRef.current.count;
      setCombo({emoji, count: nextCount});

      if (comboFadeTimerRef.current) {
        clearTimeout(comboFadeTimerRef.current);
      }
      comboFadeTimerRef.current = setTimeout(() => {
        setCombo(null);
        activeBarrageCountRef.current = {emoji: '🔥', count: 0};
      }, 1400);
    },
    [spawnEmojiBurst]
  );

  const startBarrage = (emoji: string) => {
    triggerEmojiPulse(emoji, false);
    if (barrageTimerRef.current) clearInterval(barrageTimerRef.current);
    barrageTimerRef.current = setInterval(() => {
      triggerEmojiPulse(emoji, true);
    }, 85);
  };

  const stopBarrage = () => {
    if (barrageTimerRef.current) {
      clearInterval(barrageTimerRef.current);
      barrageTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (barrageTimerRef.current) clearInterval(barrageTimerRef.current);
      if (comboFadeTimerRef.current) clearTimeout(comboFadeTimerRef.current);
    };
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed) return;
    setCommentText('');
    void onAddComment(market.id, trimmed, stance);
    inputRef.current?.focus();
  };

  const noLabel = market.rivalsMatchup?.leftLabel ?? 'NO';
  const yesLabel = market.rivalsMatchup?.rightLabel ?? 'YES';

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.section
          initial={{opacity: 0, y: 16}}
          animate={{opacity: 1, y: 0}}
          exit={{opacity: 0, y: 12}}
          transition={{type: 'spring', damping: 28, stiffness: 380}}
          aria-label={`Comments for ${market.handle}`}
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
          className="relative mr-14 flex flex-col overflow-visible"
        >
          {/* Floating Next-Gen Emoji Barrage Layer */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-11 bottom-12 z-30 h-72 w-28 overflow-visible"
          >
            <AnimatePresence>
              {particles.map((p) => (
                <motion.span
                  key={p.id}
                  initial={{
                    opacity: 0,
                    x: p.startX,
                    y: 0,
                    scale: 0.45,
                    rotate: 0,
                  }}
                  animate={{
                    opacity: [0, 1, 1, 0],
                    x: p.startX + p.driftX,
                    y: p.riseY,
                    scale: [0.5, p.scalePeak, 1.05, 0.8],
                    rotate: p.rotate,
                  }}
                  exit={{opacity: 0}}
                  transition={{duration: 1.15, ease: [0.16, 1, 0.3, 1]}}
                  className="absolute bottom-0 right-4 select-none text-2xl drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]"
                >
                  {p.emoji}
                </motion.span>
              ))}
            </AnimatePresence>
          </div>

          {/* Ultra-Translucent Floating Overlay */}
          <div className="flex flex-col overflow-hidden rounded-2xl bg-gradient-to-t from-zinc-950/55 via-zinc-950/20 to-transparent backdrop-blur-[1.5px]">
            {/* Compact Header */}
            <div className="flex items-center justify-between gap-2 px-2.5 pt-1.5 pb-0.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-zinc-100 [text-shadow:0_1px_4px_rgba(0,0,0,0.95)]">
                <MessageCircle
                  className="h-3.5 w-3.5 text-[#CCFF00]"
                  aria-hidden="true"
                />
                <span>Comments</span>
                <span className="font-mono text-[10px] font-semibold text-zinc-300">
                  · {market.comments.length}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <AnimatePresence>
                  {combo && combo.count >= 2 && (
                    <motion.span
                      key={`${combo.emoji}-${combo.count}`}
                      initial={{scale: 0.8, opacity: 0}}
                      animate={{scale: 1, opacity: 1}}
                      exit={{scale: 0.8, opacity: 0}}
                      transition={{duration: 0.1}}
                      className="rounded-lg bg-zinc-950/60 px-2 py-0.5 font-mono text-[11px] font-extrabold text-[#CCFF00] backdrop-blur-sm"
                    >
                      {combo.emoji} ×{combo.count}
                    </motion.span>
                  )}
                </AnimatePresence>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close comments"
                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-950/35 text-zinc-200 hover:bg-zinc-950/70 hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Real Comments Stream (Instant Render, Top-Fade Mask) */}
            <div className="flex max-h-[152px] flex-col-reverse gap-1.5 overflow-y-auto px-2.5 py-1.5 text-xs no-scrollbar [mask-image:linear-gradient(to_bottom,transparent_0%,black_20%,black_100%)]">
              {market.comments.length === 0 ? (
                <p className="py-3 text-center text-[11px] text-zinc-200 [text-shadow:0_1px_4px_rgba(0,0,0,0.95)]">
                  No comments yet — drop the first take as {userHandle}.
                </p>
              ) : (
                market.comments.map((comment) => (
                  <div
                    key={comment.id}
                    className="leading-snug text-zinc-50 break-words [text-shadow:0_1px_4px_rgba(0,0,0,0.95)]"
                  >
                    {comment.stance && (
                      <span
                        className={`mr-1.5 inline-block rounded px-1 py-0.5 font-mono text-[9px] font-bold leading-none align-middle ${
                          comment.stance === 'YES'
                            ? 'bg-[#CCFF00]/25 text-[#CCFF00]'
                            : 'bg-[#FF2E93]/25 text-[#FF2E93]'
                        }`}
                      >
                        {comment.stance}
                      </span>
                    )}
                    <span
                      className={`mr-1 font-bold ${
                        comment.stance === 'YES'
                          ? 'text-[#CCFF00]'
                          : comment.stance === 'NO'
                            ? 'text-[#FF2E93]'
                            : 'text-zinc-200'
                      }`}
                    >
                      {comment.handle}
                    </span>
                    <span className="text-zinc-50">{comment.text}</span>
                  </div>
                ))
              )}
            </div>

            {/* Next-Gen Emoji Barrage Dock (Tap or Hold) */}
            <div className="flex items-center justify-between gap-1 px-2 pt-1 pb-1.5 overflow-x-auto no-scrollbar">
              {NEXT_GEN_EMOJIS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  aria-label={`Barrage ${item.label} emoji (tap or hold)`}
                  title="Tap or hold to barrage"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    startBarrage(item.emoji);
                  }}
                  onPointerUp={stopBarrage}
                  onPointerLeave={stopBarrage}
                  onPointerCancel={stopBarrage}
                  className="flex h-8 min-w-[34px] flex-1 items-center justify-center rounded-lg bg-zinc-950/30 text-base hover:bg-zinc-950/55 active:scale-125 transition-transform select-none cursor-pointer touch-none"
                >
                  <span>{item.emoji}</span>
                </button>
              ))}
            </div>

            {/* Instant Single-Row Composer */}
            <form
              onSubmit={handleSubmit}
              className="flex items-center gap-1.5 border-t border-white/10 bg-zinc-950/40 p-1.5 backdrop-blur-md"
            >
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setStance(stance === 'NO' ? undefined : 'NO')}
                  className={`h-8 max-w-[54px] truncate rounded-lg px-2 text-[10px] font-bold transition-colors cursor-pointer ${
                    stance === 'NO'
                      ? 'bg-[#FF2E93] text-zinc-950'
                      : 'bg-zinc-950/55 text-zinc-300 border border-white/10'
                  }`}
                >
                  {noLabel}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setStance(stance === 'YES' ? undefined : 'YES')
                  }
                  className={`h-8 max-w-[54px] truncate rounded-lg px-2 text-[10px] font-bold transition-colors cursor-pointer ${
                    stance === 'YES'
                      ? 'bg-[#CCFF00] text-zinc-950'
                      : 'bg-zinc-950/55 text-zinc-300 border border-white/10'
                  }`}
                >
                  {yesLabel}
                </button>
              </div>

              <input
                ref={inputRef}
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Drop a take..."
                enterKeyHint="send"
                className="h-8 min-w-0 flex-1 rounded-lg border border-white/15 bg-zinc-950/45 px-2.5 text-xs text-zinc-50 placeholder:text-zinc-400 focus:border-[#CCFF00] focus:outline-none"
              />

              <button
                type="submit"
                disabled={!commentText.trim()}
                aria-label="Send comment"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#CCFF00] text-zinc-950 hover:bg-[#D9FF33] disabled:opacity-40 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </form>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
