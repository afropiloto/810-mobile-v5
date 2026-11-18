'use client';

import {useState} from 'react';
import {Send, X} from 'lucide-react';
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

export default function CommentDrawer({
  market,
  isOpen,
  onClose,
  userHandle,
  onAddComment,
}: CommentDrawerProps) {
  const [commentText, setCommentText] = useState('');
  const [stance, setStance] = useState<BidSide | undefined>('YES');
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed || sending) return;
    setSending(true);
    await onAddComment(market.id, trimmed, stance);
    setCommentText('');
    setSending(false);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.section
          initial={{opacity: 0, y: 14, scale: 0.98}}
          animate={{opacity: 1, y: 0, scale: 1}}
          exit={{opacity: 0, y: 12, scale: 0.98}}
          transition={{duration: 0.16, ease: 'easeOut'}}
          aria-label={`Live chat for ${market.handle}`}
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
          className="mr-14 flex flex-col overflow-hidden rounded-2xl border border-white/15 bg-zinc-950/75 backdrop-blur-md shadow-2xl"
        >
          {/* Compact Twitch/Kick Stream Chat Header */}
          <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-zinc-100">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-[#CCFF00] animate-pulse"
              />
              <span>LIVE CHAT</span>
              <span className="font-mono text-[10px] font-semibold text-zinc-400">
                ({market.comments.length})
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close live chat"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {/* Floating Scrollable Live Chat Stream (Newest pinned at bottom) */}
          <div className="flex max-h-[136px] flex-col-reverse gap-1.5 overflow-y-auto px-2.5 py-2 text-xs no-scrollbar">
            {market.comments.length === 0 ? (
              <p className="py-4 text-center text-[11px] text-zinc-400">
                No chat yet — drop a live take as {userHandle}.
              </p>
            ) : (
              market.comments.map((comment) => (
                <div
                  key={comment.id}
                  className="leading-snug text-zinc-100 break-words"
                >
                  {comment.stance && (
                    <span
                      className={`mr-1.5 inline-block rounded px-1 py-0.5 font-mono text-[9px] font-bold leading-none align-middle ${
                        comment.stance === 'YES'
                          ? 'bg-[#CCFF00]/20 text-[#CCFF00]'
                          : 'bg-[#FF2E93]/20 text-[#FF2E93]'
                      }`}
                    >
                      {comment.stance}
                    </span>
                  )}
                  <span
                    className={`mr-1 font-semibold ${
                      comment.stance === 'YES'
                        ? 'text-[#CCFF00]'
                        : comment.stance === 'NO'
                          ? 'text-[#FF2E93]'
                          : 'text-zinc-200'
                    }`}
                  >
                    {comment.handle}
                  </span>
                  <span className="mr-1 text-zinc-500">:</span>
                  <span className="text-zinc-100">{comment.text}</span>
                </div>
              ))
            )}
          </div>

          {/* Slim Single-Row Composer */}
          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-1.5 border-t border-white/10 bg-zinc-950/85 p-1.5"
          >
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setStance(stance === 'NO' ? undefined : 'NO')}
                className={`h-8 rounded-lg px-2 text-[10px] font-bold transition-colors cursor-pointer ${
                  stance === 'NO'
                    ? 'bg-[#FF2E93] text-zinc-950'
                    : 'bg-zinc-900 text-zinc-400 border border-white/10'
                }`}
              >
                NO
              </button>
              <button
                type="button"
                onClick={() =>
                  setStance(stance === 'YES' ? undefined : 'YES')
                }
                className={`h-8 rounded-lg px-2 text-[10px] font-bold transition-colors cursor-pointer ${
                  stance === 'YES'
                    ? 'bg-[#CCFF00] text-zinc-950'
                    : 'bg-zinc-900 text-zinc-400 border border-white/10'
                }`}
              >
                YES
              </button>
            </div>

            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Send a live chat..."
              className="h-8 min-w-0 flex-1 rounded-lg border border-white/10 bg-zinc-900/90 px-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-[#CCFF00] focus:outline-none"
            />

            <button
              type="submit"
              disabled={!commentText.trim() || sending}
              aria-label="Send live chat message"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#CCFF00] text-zinc-950 hover:bg-[#D9FF33] disabled:opacity-40 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </form>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
