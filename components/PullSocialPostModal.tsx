'use client';

import {useState} from 'react';
import {ArrowUpRight, Link2, Sparkles, X, Zap} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import type {AttentionMarket} from '@/lib/parimutuel';
import {SpectrumRule} from './BrandWordmark';

interface PullSocialPostModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImported: (market: AttentionMarket) => void;
}

const TARGET_PRESETS = [
  {label: '1M', value: 1_000_000},
  {label: '5M', value: 5_000_000},
  {label: '10M', value: 10_000_000},
  {label: '25M', value: 25_000_000},
];

export default function PullSocialPostModal({
  isOpen,
  onClose,
  onImported,
}: PullSocialPostModalProps) {
  const [url, setUrl] = useState('');
  const [question, setQuestion] = useState('');
  const [targetViews, setTargetViews] = useState<number>(5_000_000);
  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) {
      setErrorText('Paste an Instagram Reel, TikTok, or YouTube Shorts link.');
      return;
    }

    setLoading(true);
    setErrorText(null);
    try {
      const res = await fetch('/api/social/import', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          url: trimmed,
          question: question.trim() || undefined,
          targetMetricValue: targetViews,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.market) {
        setErrorText(data.error || 'Could not pull post.');
      } else {
        setUrl('');
        setQuestion('');
        onImported(data.market);
        onClose();
      }
    } catch {
      setErrorText('Network error pulling social post.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{opacity: 0}}
          animate={{opacity: 1}}
          exit={{opacity: 0}}
          transition={{duration: 0.14}}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-[2px] p-0 sm:p-4"
        >
          <motion.div
            initial={{y: '100%'}}
            animate={{y: 0}}
            exit={{y: '100%'}}
            transition={{type: 'spring', damping: 32, stiffness: 380}}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Pull social media post into 810 feed"
            className="relative w-full sm:max-w-md overflow-hidden rounded-t-3xl sm:rounded-3xl border-t sm:border border-[#F7DBB0]/15 bg-[#09090B]/95 backdrop-blur-xl px-4 pb-6 pt-2.5 sm:p-5 shadow-2xl"
          >
            <SpectrumRule className="absolute inset-x-0 top-0 opacity-85" />
            <div
              aria-hidden="true"
              className="mx-auto mb-3 mt-1 h-1 w-10 rounded-full bg-zinc-700 sm:hidden"
            />

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FEC70A]/15 text-[#FEC70A]">
                  <Link2 className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-sm font-bold text-[#F7DBB0]">
                    Pull Social Post
                  </h2>
                  <p className="text-[11px] text-zinc-400">
                    Server-cached cover &amp; handle · Zero iframe lag
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close pull post drawer"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#100F12] text-zinc-300 hover:border-[#F7DBB0]/30 hover:text-[#FAF4EA] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div>
                <label
                  htmlFor="social-post-url"
                  className="block text-[11px] font-medium text-zinc-400 mb-1"
                >
                  Instagram Reel, TikTok, or YouTube Shorts URL
                </label>
                <input
                  id="social-post-url"
                  type="url"
                  value={url}
                  onChange={(e) => {
                    setUrl(e.target.value);
                    setErrorText(null);
                  }}
                  placeholder="https://www.instagram.com/reels/Df9bZK6Nipf/"
                  className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#100F12] px-3.5 text-xs text-[#FAF4EA] placeholder:text-zinc-500 focus:border-[#FEC70A] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="social-post-question"
                  className="block text-[11px] font-medium text-zinc-400 mb-1"
                >
                  Custom market prompt (optional)
                </label>
                <input
                  id="social-post-question"
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Will this reel clear 5M views in 48h?"
                  className="min-h-[42px] w-full rounded-xl border border-white/15 bg-[#100F12] px-3.5 text-xs text-[#FAF4EA] placeholder:text-zinc-500 focus:border-[#FEC70A] focus:outline-none"
                />
              </div>

              <div>
                <span className="block text-[11px] font-medium text-zinc-400 mb-1.5">
                  24h–48h View Target
                </span>
                <div className="grid grid-cols-4 gap-1.5">
                  {TARGET_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setTargetViews(p.value)}
                      className={`min-h-[36px] rounded-lg border font-mono text-xs font-bold cursor-pointer transition-colors ${
                        targetViews === p.value
                          ? 'border-[#FEC70A]/60 bg-[#FEC70A]/15 text-[#FEC70A]'
                          : 'border-white/10 bg-[#100F12] text-zinc-300 hover:border-[#F7DBB0]/30'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-xl border border-white/10 bg-[#100F12]/80 px-3 py-2 text-[11px] text-zinc-400">
                <Zap
                  className="h-3.5 w-3.5 shrink-0 text-[#FEC70A] mt-0.5"
                  aria-hidden="true"
                />
                <span>
                  Thumbnails are fetched &amp; cached server-side so your snap
                  feed stays 60fps without heavy embed scripts.
                </span>
              </div>

              {errorText && (
                <p className="text-xs font-medium text-[#FF5E73]">{errorText}</p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#FEC70A] px-4 text-sm font-bold text-black hover:bg-[#FFD646] disabled:opacity-50 active:scale-[0.98] transition-all cursor-pointer"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>{loading ? 'Pulling Post...' : 'Launch in Feed'}</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
