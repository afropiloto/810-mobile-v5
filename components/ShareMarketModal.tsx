'use client';

import {useState, useSyncExternalStore} from 'react';
import {
  Check,
  Ghost,
  Instagram,
  Link2,
  MessageCircle,
  Music2,
  Send,
  Share2,
  X,
} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import type {AttentionMarket, CoinType} from '@/lib/parimutuel';
import {calculateParimutuelQuote} from '@/lib/parimutuel';

interface ShareMarketModalProps {
  market: AttentionMarket | null;
  activeCoin: CoinType;
  isOpen: boolean;
  onClose: () => void;
  onShared?: (label: string) => void;
}

const emptySubscribe = () => () => {};

export default function ShareMarketModal({
  market,
  activeCoin,
  isOpen,
  onClose,
  onShared,
}: ShareMarketModalProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const origin = useSyncExternalStore(
    emptySubscribe,
    () => window.location.origin,
    () => 'https://810.app'
  );

  const marketId = market?.id ?? '';
  const shareUrl = `${origin}/?market=${encodeURIComponent(marketId)}`;

  const pool = market ? market.pools[activeCoin] : {yes: 1, no: 1};
  const quote = calculateParimutuelQuote(pool.yes, pool.no, 'YES', 0);

  const matchupText = market?.rivalsMatchup
    ? `${market.rivalsMatchup.leftLabel} ${quote.currentNoPct.toFixed(0)}% vs ${market.rivalsMatchup.rightLabel} ${quote.currentYesPct.toFixed(0)}%`
    : `NO ${quote.currentNoPct.toFixed(0)}% · YES ${quote.currentYesPct.toFixed(0)}%`;

  const shareText = market
    ? `${market.question} (${matchupText}) on 810`
    : '810 Social Attention Markets';
  const combinedCopy = `${shareText}\n${shareUrl}`;

  const canNativeShare = useSyncExternalStore(
    emptySubscribe,
    () => typeof navigator.share === 'function',
    () => false
  );

  const flashCopy = (id: string, text: string, feedback: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedId(id);
    onShared?.(feedback);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
  };

  const handleNativeShare = async () => {
    if (!canNativeShare || !market) {
      flashCopy('copy', combinedCopy, 'Copied post & link');
      return;
    }
    try {
      await navigator.share({
        title: `810 · ${market.creatorName}`,
        text: shareText,
        url: shareUrl,
      });
      onShared?.('Shared market');
      onClose();
    } catch {
      // Dismissed native share sheet
    }
  };

  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedText = encodeURIComponent(shareText);
  const encodedCombined = encodeURIComponent(`${shareText} ${shareUrl}`);

  const socialItems = [
    {
      id: 'x',
      label: 'X',
      href: `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`,
      circleClass: 'bg-zinc-900 text-white ring-1 ring-white/15',
      shortMark: '𝕏',
      copyFirst: false,
    },
    {
      id: 'whatsapp',
      label: 'WhatsApp',
      href: `https://wa.me/?text=${encodedCombined}`,
      circleClass: 'bg-[#25D366] text-zinc-950',
      icon: MessageCircle,
      copyFirst: false,
    },
    {
      id: 'telegram',
      label: 'Telegram',
      href: `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`,
      circleClass: 'bg-[#229ED9] text-white',
      icon: Send,
      copyFirst: false,
    },
    {
      id: 'instagram',
      label: 'Instagram',
      href: 'https://www.instagram.com/',
      circleClass:
        'bg-gradient-to-tr from-amber-500 via-pink-500 to-purple-600 text-white',
      icon: Instagram,
      copyFirst: true,
      feedback: 'Link copied for IG Story / DM',
    },
    {
      id: 'tiktok',
      label: 'TikTok',
      href: 'https://www.tiktok.com/',
      circleClass: 'bg-zinc-950 text-white ring-1 ring-cyan-400/70',
      icon: Music2,
      copyFirst: true,
      feedback: 'Caption & link copied for TikTok',
    },
    {
      id: 'snapchat',
      label: 'Snapchat',
      href: `https://www.snapchat.com/scan?attachmentUrl=${encodedUrl}`,
      circleClass: 'bg-[#FFFC00] text-zinc-950',
      icon: Ghost,
      copyFirst: false,
    },
    {
      id: 'reddit',
      label: 'Reddit',
      href: `https://www.reddit.com/submit?url=${encodedUrl}&title=${encodedText}`,
      circleClass: 'bg-[#FF4500] text-white',
      shortMark: 'r/',
      copyFirst: false,
    },
  ];

  return (
    <AnimatePresence>
      {isOpen && market && (
        <motion.div
          key="share-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Share ${market.creatorName} market`}
          initial={{opacity: 0}}
          animate={{opacity: 1}}
          exit={{opacity: 0}}
          transition={{duration: 0.18, ease: 'easeOut'}}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-[2px] p-0 sm:p-4"
        >
          <motion.div
            key="share-sheet"
            initial={{y: '100%', opacity: 0.6}}
            animate={{y: 0, opacity: 1}}
            exit={{y: '100%', opacity: 0}}
            transition={{
              type: 'spring',
              damping: 32,
              stiffness: 420,
              mass: 0.75,
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-[390px] rounded-t-[26px] sm:rounded-[26px] border-t sm:border border-[#F7DBB0]/15 bg-[#09090B]/95 backdrop-blur-2xl px-4 pt-2.5 pb-[max(1.1rem,env(safe-area-inset-bottom))] shadow-[0_-12px_40px_rgba(0,0,0,0.65)]"
          >
            {/* Grabber */}
            <div
              aria-hidden="true"
              className="mx-auto mb-2.5 h-1 w-9 rounded-full bg-zinc-700/80 sm:hidden"
            />

            {/* Compact Header */}
            <div className="flex items-center justify-between gap-2 pb-3">
              <div className="min-w-0 flex items-center gap-2">
                <span className="font-display text-sm font-bold text-[#FAF4EA]">
                  Share
                </span>
                <span className="text-xs font-medium text-zinc-400 truncate">
                  {market.handle} · {matchupText}
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close share sheet"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#100F12] text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 active:scale-90 transition-all cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Single Sleek Horizontal Social Dock */}
            <div className="flex items-start gap-3 overflow-x-auto no-scrollbar py-1">
              <button
                type="button"
                onClick={() =>
                  flashCopy('copy', shareUrl, 'Market link copied')
                }
                className="group flex w-[58px] shrink-0 flex-col items-center gap-1.5 text-center cursor-pointer"
              >
                <span
                  className={`flex h-12 w-12 items-center justify-center rounded-full transition-transform duration-150 group-active:scale-90 ${
                    copiedId === 'copy'
                      ? 'bg-[#FEC70A] text-black'
                      : 'bg-[#100F12] text-[#FAF4EA] ring-1 ring-white/15 group-hover:ring-[#FEC70A]/65'
                  }`}
                >
                  {copiedId === 'copy' ? (
                    <Check className="h-5 w-5 stroke-[2.5]" aria-hidden="true" />
                  ) : (
                    <Link2 className="h-5 w-5" aria-hidden="true" />
                  )}
                </span>
                <span className="text-[11px] font-medium text-zinc-300 leading-none">
                  {copiedId === 'copy' ? 'Copied' : 'Copy'}
                </span>
              </button>

              {socialItems.map((item) => {
                const Icon = item.icon;
                return (
                  <a
                    key={item.id}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      if (item.copyFirst && item.feedback) {
                        flashCopy(item.id, combinedCopy, item.feedback);
                      } else {
                        onShared?.(`Shared to ${item.label}`);
                      }
                    }}
                    className="group flex w-[58px] shrink-0 flex-col items-center gap-1.5 text-center"
                  >
                    <span
                      className={`flex h-12 w-12 items-center justify-center rounded-full shadow-sm transition-transform duration-150 group-hover:scale-105 group-active:scale-90 ${item.circleClass}`}
                    >
                      {Icon ? (
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <span className="font-display text-[17px] font-bold leading-none">
                          {item.shortMark}
                        </span>
                      )}
                    </span>
                    <span className="text-[11px] font-medium text-zinc-300 leading-none">
                      {copiedId === item.id ? 'Copied' : item.label}
                    </span>
                  </a>
                );
              })}

              <button
                type="button"
                onClick={handleNativeShare}
                className="group flex w-[58px] shrink-0 flex-col items-center gap-1.5 text-center cursor-pointer"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#100F12] text-[#FEC70A] ring-1 ring-white/15 transition-transform duration-150 group-hover:ring-[#FEC70A]/65 group-active:scale-90">
                  <Share2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-[11px] font-medium text-zinc-300 leading-none">
                  {canNativeShare ? 'More' : 'Text'}
                </span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
