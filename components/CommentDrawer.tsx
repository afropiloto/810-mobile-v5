'use client';

import {useState} from 'react';
import {MessageCircle, Send, X} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import {formatTimeAgo} from '@/lib/view/format';
import type {CommentView, MarketView, MeView, Side} from '@/lib/view/types';
import {useNow} from './useNow';

interface CommentDrawerProps {
  market: MarketView | null;
  comments: CommentView[];
  isOpen: boolean;
  onClose: () => void;
  me: MeView;
  onSignIn: () => void;
  onAddComment: (marketId: string, text: string, stance: Side | null) => Promise<boolean>;
}

/** Slide-up comments for one market. Only shown when the data source supports comments. */
export default function CommentDrawer({market, comments, isOpen, onClose, me, onSignIn, onAddComment}: CommentDrawerProps) {
  const now = useNow(30_000);
  const [text, setText] = useState('');
  const [stance, setStance] = useState<Side | null>(null);
  const [sending, setSending] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!market || !text.trim() || sending) return;
    setSending(true);
    const ok = await onAddComment(market.id, text.trim(), stance);
    setSending(false);
    if (ok) setText('');
  };

  return (
    <AnimatePresence>
      {isOpen && market && (
        <motion.div
          initial={{opacity: 0}}
          animate={{opacity: 1}}
          exit={{opacity: 0}}
          transition={{duration: 0.16}}
          role="dialog"
          aria-modal="true"
          aria-label={`Comments on ${market.creatorHandle}`}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm"
        >
          <motion.div
            initial={{y: '100%'}}
            animate={{y: 0}}
            exit={{y: '100%'}}
            transition={{type: 'spring', damping: 32, stiffness: 340}}
            onClick={(e) => e.stopPropagation()}
            className="flex w-full max-w-lg h-[72dvh] flex-col rounded-t-3xl border-t border-x border-white/15 bg-zinc-950 shadow-2xl overflow-hidden"
          >
            <div aria-hidden="true" className="mx-auto mt-3 h-1.5 w-12 rounded-full bg-zinc-700 shrink-0" />
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-400">
                  <MessageCircle className="h-3.5 w-3.5 text-[#CCFF00]" aria-hidden="true" />
                  <span>Comments · {comments.length}</span>
                </div>
                <h2 className="mt-0.5 truncate font-display text-sm font-bold text-zinc-100">{market.question}</h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close comments"
                className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-white/10 bg-zinc-900 text-zinc-300 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {comments.length === 0 ? (
                <p className="py-12 text-center text-sm text-zinc-500">No comments yet. Drop the first take.</p>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className="border-b border-white/5 pb-3.5 last:border-none">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-zinc-100">{c.handle}</span>
                        {c.stance && (
                          <span className={`font-mono font-bold ${c.stance === 'YES' ? 'text-[#CCFF00]' : 'text-[#EF4444]'}`}>
                            {c.stance}
                          </span>
                        )}
                      </div>
                      <span className="text-zinc-500">{formatTimeAgo(c.createdAt, now)}</span>
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed text-zinc-200">{c.text}</p>
                  </div>
                ))
              )}
            </div>

            {me.signedIn ? (
              <form onSubmit={submit} className="border-t border-white/10 bg-zinc-950 p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-400">
                    Commenting as <strong className="text-zinc-200">@{me.handle}</strong>
                  </span>
                  <div className="flex items-center gap-1">
                    {(['YES', 'NO'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setStance(stance === s ? null : s)}
                        className={`min-h-[28px] rounded-lg px-2.5 text-[11px] font-bold cursor-pointer ${
                          stance === s
                            ? s === 'YES'
                              ? 'bg-[#CCFF00] text-zinc-950'
                              : 'bg-[#EF4444] text-zinc-950'
                            : 'bg-zinc-900 text-zinc-400 border border-white/10'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    maxLength={280}
                    placeholder="Drop a take..."
                    className="min-h-[44px] flex-1 rounded-xl border border-white/15 bg-zinc-900 px-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[#CCFF00] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!text.trim() || sending}
                    aria-label="Send comment"
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-[#CCFF00] text-zinc-950 hover:bg-[#D9FF33] disabled:opacity-40 cursor-pointer"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </form>
            ) : (
              <div className="border-t border-white/10 p-4">
                <button
                  type="button"
                  onClick={onSignIn}
                  className="min-h-[44px] w-full rounded-xl bg-[#CCFF00] text-sm font-bold text-zinc-950 cursor-pointer"
                >
                  Sign in to comment
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
