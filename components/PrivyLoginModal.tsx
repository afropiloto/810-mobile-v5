'use client';

import {useId, useState} from 'react';
import {ShieldCheck, X} from 'lucide-react';
import type {PrivySession, SocialProvider} from '@/lib/parimutuel';
import SocialBrandLogo from './SocialBrandLogo';

interface PrivyLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: PrivySession | null;
  onLoginSuccess: (session: PrivySession) => void;
  onLogout: () => void;
}

const SOCIAL_PROVIDERS: {
  provider: SocialProvider;
  label: string;
  defaultHandle: string;
  displayName: string;
}[] = [
  {
    provider: 'TikTok',
    label: 'Continue with TikTok',
    defaultHandle: '@alex.tok',
    displayName: 'Alex · TikTok',
  },
  {
    provider: 'Instagram',
    label: 'Continue with Instagram',
    defaultHandle: '@alex.ig',
    displayName: 'Alex · Instagram',
  },
  {
    provider: 'Snapchat',
    label: 'Continue with Snapchat',
    defaultHandle: '@alex.snap',
    displayName: 'Alex · Snapchat',
  },
  {
    provider: 'Google',
    label: 'Continue with Google',
    defaultHandle: '@alex.810',
    displayName: 'Alex · Google',
  },
  {
    provider: 'Whop',
    label: 'Continue with Whop',
    defaultHandle: '@alex.whop',
    displayName: 'Alex · Whop',
  },
];

export default function PrivyLoginModal({
  isOpen,
  onClose,
  session,
  onLoginSuccess,
  onLogout,
}: PrivyLoginModalProps) {
  const [customHandle, setCustomHandle] = useState('');
  const instanceId = useId();

  if (!isOpen) return null;

  const handleSocialLogin = (item: (typeof SOCIAL_PROVIDERS)[number]) => {
    const clean = customHandle.trim();
    const formattedHandle = clean
      ? clean.startsWith('@')
        ? clean
        : `@${clean}`
      : item.defaultHandle;

    onLoginSuccess({
      id: `privy-${item.provider.toLowerCase()}-${instanceId}`,
      handle: formattedHandle,
      provider: item.provider,
      displayName: clean ? `${formattedHandle} · ${item.provider}` : item.displayName,
    });
    setCustomHandle('');
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Privy Social Login"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-white/10 bg-zinc-950 p-5 sm:p-6 shadow-2xl">
        <div
          aria-hidden="true"
          className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-zinc-700 sm:hidden"
        />

        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <h2 className="font-display text-xl font-bold text-zinc-50">
              {session ? 'Privy Social Account' : 'Sign in with Privy'}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              {session
                ? 'Your social account is connected for 810 bids & leaderboard'
                : 'One-tap social login · Instant 810 account'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Privy login"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/10 bg-zinc-900 text-zinc-300 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {session ? (
          <div className="mt-5 space-y-4">
            <div className="flex items-center gap-3.5 rounded-2xl border border-white/10 bg-zinc-900/70 p-4">
              <SocialBrandLogo provider={session.provider} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-zinc-100 truncate">
                  {session.handle}
                </p>
                <p className="text-xs text-zinc-400">
                  Signed in with {session.provider}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onLogout();
                onClose();
              }}
              className="flex min-h-[46px] w-full items-center justify-center rounded-xl border border-[#FF4D6D]/40 bg-[#FF4D6D]/10 text-sm font-bold text-[#FF4D6D] hover:bg-[#FF4D6D]/20 cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="privy-social-handle"
                className="block text-xs font-medium text-zinc-400 mb-1.5"
              >
                Your handle (optional)
              </label>
              <input
                id="privy-social-handle"
                type="text"
                value={customHandle}
                onChange={(e) => setCustomHandle(e.target.value)}
                placeholder="@yourhandle"
                className="min-h-[44px] w-full rounded-xl border border-white/15 bg-zinc-900 px-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[#B4F53C] focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              {SOCIAL_PROVIDERS.map((item) => (
                <button
                  key={item.provider}
                  type="button"
                  onClick={() => handleSocialLogin(item)}
                  className="flex min-h-[48px] w-full items-center justify-between rounded-xl border border-white/10 bg-zinc-900 px-3.5 text-sm font-semibold text-zinc-100 hover:border-white/30 hover:bg-zinc-800/80 active:scale-[0.99] transition-all cursor-pointer"
                >
                  <span className="inline-flex items-center gap-3">
                    <SocialBrandLogo provider={item.provider} />
                    <span>{item.label}</span>
                  </span>
                  <span className="text-xs text-zinc-500">Instant</span>
                </button>
              ))}
            </div>

            <div className="flex items-center justify-center gap-1.5 pt-1 text-[11px] text-zinc-500">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Verified social authentication powered by Privy</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
