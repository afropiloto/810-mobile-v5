'use client';

import {LogIn, MessageCircle, Send} from 'lucide-react';
import type {
  AttentionMarket,
  BidSide,
  PrivySession,
} from '@/lib/parimutuel';
import {getSideDisplayLabel} from '@/lib/parimutuel';
import {SpectrumRule} from './BrandWordmark';

interface StreamChatPanelProps {
  market: AttentionMarket;
  privySession: PrivySession | null;
  draft: string;
  stance: BidSide;
  onChangeDraft: (value: string) => void;
  onChangeStance: (stance: BidSide) => void;
  onSubmitMessage: (
    marketId: string,
    text: string,
    stance: BidSide
  ) => Promise<void>;
  onOpenPrivyLogin: () => void;
  variant?: 'column' | 'dock';
}

export default function StreamChatPanel({
  market,
  privySession,
  draft,
  stance,
  onChangeDraft,
  onChangeStance,
  onSubmitMessage,
  onOpenPrivyLogin,
  variant = 'column',
}: StreamChatPanelProps) {
  const isColumn = variant === 'column';

  return (
    <div
      className={
        isColumn
          ? 'flex flex-col h-full min-h-0 overflow-hidden rounded-3xl border border-[#F7DBB0]/15 bg-[#100F12]'
          : 'flex flex-col h-full min-h-0 bg-black/55 p-3'
      }
    >
      {isColumn && <SpectrumRule />}

      <div
        className={`flex flex-col flex-1 min-h-0 ${
          isColumn ? 'p-3.5' : ''
        }`}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#FAF4EA] truncate">
            <MessageCircle
              className="h-3.5 w-3.5 text-[#FEC70A] shrink-0"
              aria-hidden="true"
            />
            <span>Stream Chat</span>
            <span className="text-[11px] font-medium text-zinc-400 truncate">
              · Live crowd
            </span>
          </span>
          <span className="font-mono text-[11px] text-zinc-400 shrink-0 ml-2">
            {market.comments.length} live
          </span>
        </div>

        <div className="mt-2 flex-1 min-h-0 space-y-1.5 overflow-y-auto pr-1">
          {market.comments.length === 0 ? (
            <div className="flex h-full items-center justify-center text-center px-3">
              <p className="text-xs text-zinc-400">
                Quiet in here so far — drop the first take.
              </p>
            </div>
          ) : (
            market.comments.map((c) => (
              <div
                key={c.id}
                className="rounded-xl bg-[#141318] border border-white/5 px-2.5 py-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#F7DBB0] truncate">
                    {c.handle}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {c.stance && (
                      <span
                        className={`font-mono text-[10px] font-bold ${
                          c.stance === 'YES'
                            ? 'text-[#FEC70A]'
                            : 'text-[#FF4BA2]'
                        }`}
                      >
                        {getSideDisplayLabel(market, c.stance)}
                      </span>
                    )}
                    <span className="text-[10px] text-zinc-500">
                      {c.timeAgo}
                    </span>
                  </div>
                </div>
                <p className="mt-0.5 text-zinc-200 leading-snug">{c.text}</p>
              </div>
            ))
          )}
        </div>

        {privySession ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const trimmed = draft.trim();
              if (!trimmed) return;
              onChangeDraft('');
              await onSubmitMessage(market.id, trimmed, stance);
            }}
            className="mt-2 space-y-1.5 border-t border-white/10 pt-2 shrink-0"
          >
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onChangeStance('NO')}
                className={`min-h-[26px] flex-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                  stance === 'NO'
                    ? 'bg-[#FF3D96] text-black'
                    : 'border border-white/10 bg-black text-zinc-400'
                }`}
              >
                {market.rivalsMatchup?.leftLabel ?? 'NO'}
              </button>
              <button
                type="button"
                onClick={() => onChangeStance('YES')}
                className={`min-h-[26px] flex-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                  stance === 'YES'
                    ? 'bg-[#FEC70A] text-black'
                    : 'border border-white/10 bg-black text-zinc-400'
                }`}
              >
                {market.rivalsMatchup?.rightLabel ?? 'YES'}
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={draft}
                onChange={(e) => onChangeDraft(e.target.value)}
                placeholder="Say something in chat..."
                aria-label="Stream chat message"
                className="min-h-[36px] flex-1 rounded-xl border border-white/15 bg-black px-3 text-xs text-[#FAF4EA] placeholder:text-zinc-500 focus:border-[#FEC70A] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Send message"
                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl bg-[#FEC70A] text-black hover:bg-[#FFD646] cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            onClick={onOpenPrivyLogin}
            className="mt-2 inline-flex min-h-[38px] w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-[#FEC70A]/40 bg-[#FEC70A]/10 text-xs font-bold text-[#FEC70A] hover:bg-[#FEC70A]/15 cursor-pointer"
          >
            <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign in to chat</span>
          </button>
        )}
      </div>
    </div>
  );
}
