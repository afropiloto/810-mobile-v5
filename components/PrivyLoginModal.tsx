'use client';

import {useEffect, useState} from 'react';
import Link from 'next/link';
import {
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  type PrivySession,
  type SocialProvider,
  STARTING_ATTN_BALANCE,
  type UserBid,
} from '@/lib/parimutuel';
import BrandWordmark, {SpectrumRule} from './BrandWordmark';
import SocialBrandLogo from './SocialBrandLogo';

interface AuthenticatedPayload {
  sessionToken?: string;
  session: PrivySession;
  account: {
    ccBalance: number;
    dailyClaimed: boolean;
    xp?: number;
  };
  bids: UserBid[];
  likedMarketIds?: string[];
  followedHandles?: string[];
}

interface ProviderOAuthConfig {
  configured: boolean;
  mode: 'supabase' | 'direct' | 'preview';
  url?: string;
  providerLabel: string;
}

interface PrivyLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: PrivySession | null;
  sessionToken?: string | null;
  onAuthenticated: (payload: AuthenticatedPayload) => void;
  onLogout: () => void;
  onDeleteAccount: () => Promise<void>;
}

const SOCIAL_PROVIDERS: {
  provider: Exclude<SocialProvider, 'Email'>;
  label: string;
}[] = [
  {provider: 'Apple', label: 'Apple'},
  {provider: 'Google', label: 'Google'},
  {provider: 'TikTok', label: 'TikTok'},
  {provider: 'Instagram', label: 'Instagram'},
  {provider: 'Snapchat', label: 'Snapchat'},
  {provider: 'Whop', label: 'Whop'},
];

export default function PrivyLoginModal({
  isOpen,
  onClose,
  session,
  sessionToken,
  onAuthenticated,
  onLogout,
  onDeleteAccount,
}: PrivyLoginModalProps) {
  const [authTab, setAuthTab] = useState<'password' | 'otp' | 'social'>('social');
  const [emailAuthMode, setEmailAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [customHandle, setCustomHandle] = useState('');
  const [draftHandle, setDraftHandle] = useState<string | null>(null);
  const [profileSaved, setProfileSaved] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [previewOtpHint, setPreviewOtpHint] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [oauthConfigs, setOauthConfigs] = useState<
    Record<string, ProviderOAuthConfig>
  >({});

  const editHandle = draftHandle ?? session?.handle ?? '';

  useEffect(() => {
    if (!isOpen) return;
    const origin =
      typeof window !== 'undefined' ? window.location.origin : '';
    fetch(`/api/auth/oauth/url?origin=${encodeURIComponent(origin)}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.ok && data.providers) {
          setOauthConfigs(data.providers);
        }
      })
      .catch(() => {});
  }, [isOpen, session]);

  useEffect(() => {
    if (!isOpen) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (!event.data || typeof event.data !== 'object') return;
      if (event.data.type === 'OAUTH_AUTH_SUCCESS' && event.data.payload) {
        const p = event.data.payload;
        onAuthenticated({
          sessionToken: p.sessionToken,
          session: p.session,
          account: p.account,
          bids: p.bids ?? [],
          likedMarketIds: p.likedMarketIds,
          followedHandles: p.followedHandles,
        });
        setSubmitting(false);
        setCustomHandle('');
        onClose();
      } else if (event.data.type === 'OAUTH_AUTH_ERROR') {
        setSubmitting(false);
        setErrorText(event.data.error || "Sign-in didn't go through. Try again.");
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [isOpen, onAuthenticated, onClose]);

  if (!isOpen) return null;

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorText(null);
    try {
      const mode = emailAuthMode === 'signup' ? 'email_signup' : 'email_signin';
      const res = await fetch('/api/auth/session', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          mode,
          provider: 'Email',
          email: email.trim(),
          password,
          ...(emailAuthMode === 'signup' && customHandle.trim()
            ? {handle: customHandle.trim()}
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrorText(
          data.error ||
            (emailAuthMode === 'signup'
              ? 'Could not create account.'
              : 'Invalid email or password.')
        );
      } else {
        onAuthenticated({
          sessionToken: data.sessionToken,
          session: data.session,
          account: data.account,
          bids: data.bids ?? [],
          likedMarketIds: data.likedMarketIds,
          followedHandles: data.followedHandles,
        });
        setEmail('');
        setPassword('');
        setCustomHandle('');
        setShowPassword(false);
        onClose();
      }
    } catch {
      setErrorText('Network error reaching server. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorText(null);
    try {
      const res = await fetch('/api/auth/otp', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          email: email.trim(),
          handle: customHandle.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrorText(data.error || 'Could not send verification code.');
      } else {
        setOtpSent(true);
        if (data.delivery === 'beta_preview' && data.previewCode) {
          setPreviewOtpHint(String(data.previewCode));
        } else {
          setPreviewOtpHint(null);
        }
      }
    } catch {
      setErrorText('Network error sending code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorText(null);
    try {
      const cleanHandle = customHandle.trim();
      const res = await fetch('/api/auth/session', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          mode: 'email_otp',
          provider: 'Email',
          email: email.trim(),
          code: otpCode.trim(),
          handle: cleanHandle || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrorText(data.error || 'Verification failed.');
      } else {
        onAuthenticated({
          sessionToken: data.sessionToken,
          session: data.session,
          account: data.account,
          bids: data.bids ?? [],
          likedMarketIds: data.likedMarketIds,
          followedHandles: data.followedHandles,
        });
        setEmail('');
        setOtpCode('');
        setOtpSent(false);
        setPreviewOtpHint(null);
        setCustomHandle('');
        onClose();
      }
    } catch {
      setErrorText('Network error verifying code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSocialLogin = (item: (typeof SOCIAL_PROVIDERS)[number]) => {
    setErrorText(null);
    const config = oauthConfigs[item.provider];

    if (config?.configured && config.url) {
      setSubmitting(true);
      const width = 520;
      const height = 660;
      const left = Math.max(
        0,
        Math.round(window.screenX + (window.outerWidth - width) / 2)
      );
      const top = Math.max(
        0,
        Math.round(window.screenY + (window.outerHeight - height) / 2)
      );
      const popup = window.open(
        config.url,
        '810_social_oauth',
        `width=${width},height=${height},left=${left},top=${top},menubar=no,toolbar=no,status=no`
      );
      if (!popup) {
        setSubmitting(false);
        setErrorText('Please allow popups for 810 to finish signing in.');
      }
      return;
    }

    setErrorText(
      `${item.provider} sign-in isn’t connected yet. Sign in with Email or Email Code below.`
    );
  };

  const handleSaveHandle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editHandle.trim()) return;
    setSubmitting(true);
    setErrorText(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (sessionToken) {
        headers.Authorization = `Bearer ${sessionToken}`;
      }
      const res = await fetch('/api/auth/session', {
        method: 'PATCH',
        headers,
        body: JSON.stringify({handle: editHandle.trim()}),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        onAuthenticated({
          session: data.session,
          account: data.account,
          bids: data.bids,
          likedMarketIds: data.likedMarketIds,
          followedHandles: data.followedHandles,
        });
        setDraftHandle(null);
        setProfileSaved(true);
        setTimeout(() => setProfileSaved(false), 1800);
      } else {
        setErrorText(data.error || 'Could not update handle.');
      }
    } catch {
      setErrorText('Network error saving handle.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Account Sign In"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-[#F7DBB0]/15 bg-[#09090B] shadow-2xl">
        <SpectrumRule />
        <div className="p-5 sm:p-6">
          <div
            aria-hidden="true"
            className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-zinc-700 sm:hidden"
          />

          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <div>
              <BrandWordmark size="sm" className="mb-1.5" />
              <h2 className="font-display text-lg font-extrabold text-[#F7DBB0]">
                {session
                  ? 'Your 810 Account'
                  : authTab === 'password' && emailAuthMode === 'signup'
                    ? 'Create your 810 Account'
                    : 'Sign in to 810'}
              </h2>
              <p className="mt-0.5 text-xs text-zinc-400">
                {session
                  ? 'Signed in · Synced ATTN, XP & rankings'
                  : 'Save your ATTN balance, predictions, and XP across sessions'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sign in"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/10 bg-[#100F12] text-zinc-300 hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {session ? (
            <div className="mt-5 space-y-4">
              <div className="flex items-center gap-3.5 rounded-2xl border border-white/10 bg-[#100F12] p-4">
                <SocialBrandLogo provider={session.provider} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#FAF4EA] truncate">
                    {session.handle}
                  </p>
                  <p className="text-xs text-zinc-400 truncate">
                    {session.email
                      ? `${session.email} · Synced`
                      : `Connected via ${session.provider}`}
                  </p>
                </div>
              </div>

              <form onSubmit={handleSaveHandle} className="space-y-2">
                <label
                  htmlFor="edit-player-handle"
                  className="block text-xs font-medium text-zinc-400"
                >
                  Public Leaderboard Handle
                </label>
                <div className="flex gap-2">
                  <input
                    id="edit-player-handle"
                    type="text"
                    value={editHandle}
                    onChange={(e) => {
                      setDraftHandle(e.target.value);
                      setProfileSaved(false);
                      setErrorText(null);
                    }}
                    placeholder="@yourhandle"
                    className="min-h-[42px] flex-1 rounded-xl border border-white/15 bg-[#100F12] px-3.5 text-base md:text-sm text-[#FAF4EA] focus:border-[#FEC70A] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#FEC70A] px-3.5 text-xs font-bold text-black hover:bg-[#FFD646] disabled:opacity-50 cursor-pointer"
                  >
                    {profileSaved && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                    <span>{profileSaved ? 'Saved' : 'Save'}</span>
                  </button>
                </div>
                {errorText && (
                  <p className="text-xs font-medium text-[#FF5E73]">{errorText}</p>
                )}
              </form>

              <button
                type="button"
                onClick={() => {
                  onLogout();
                  onClose();
                }}
                className="flex min-h-[46px] w-full items-center justify-center rounded-xl border border-white/15 bg-[#100F12] text-sm font-bold text-[#FAF4EA] hover:bg-zinc-800 cursor-pointer"
              >
                Sign Out
              </button>

              {/* In-App Account Deletion (Required by Apple App Store 5.1.1 & Google Play) */}
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#ED0A2C]/35 bg-[#ED0A2C]/10 text-xs font-bold text-[#FF5E73] hover:bg-[#ED0A2C]/20 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>Delete Account &amp; Data</span>
                </button>
              ) : (
                <div className="rounded-2xl border border-[#ED0A2C]/45 bg-[#ED0A2C]/10 p-3.5 space-y-2.5">
                  <p className="text-xs text-zinc-200 leading-relaxed">
                    Permanently remove your 810 account, balance, and prediction
                    history?
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="min-h-[40px] rounded-xl border border-white/15 bg-[#100F12] text-xs font-semibold text-zinc-200 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await onDeleteAccount();
                        setConfirmDelete(false);
                        onClose();
                      }}
                      className="min-h-[40px] rounded-xl bg-[#ED0A2C] text-xs font-bold text-white cursor-pointer"
                    >
                      Confirm Delete
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              {/* Auth Method Tabs: Social | Email | Email Code */}
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-[#100F12] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('social');
                    setErrorText(null);
                  }}
                  className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    authTab === 'social'
                      ? 'bg-[#FEC70A] text-black'
                      : 'text-zinc-400 hover:text-[#FAF4EA]'
                  }`}
                >
                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Social</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('password');
                    setErrorText(null);
                  }}
                  className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    authTab === 'password'
                      ? 'bg-[#FEC70A] text-black'
                      : 'text-zinc-400 hover:text-[#FAF4EA]'
                  }`}
                >
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Email</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('otp');
                    setErrorText(null);
                  }}
                  className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    authTab === 'otp'
                      ? 'bg-[#FEC70A] text-black'
                      : 'text-zinc-400 hover:text-[#FAF4EA]'
                  }`}
                >
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Email Code</span>
                </button>
              </div>

              {authTab === 'password' ? (
                <form onSubmit={handlePasswordSubmit} className="space-y-3">
                  <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-[#100F12]/70 p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEmailAuthMode('signin');
                        setErrorText(null);
                      }}
                      className={`min-h-[34px] rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                        emailAuthMode === 'signin'
                          ? 'bg-white/12 text-[#FAF4EA]'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEmailAuthMode('signup');
                        setErrorText(null);
                      }}
                      className={`min-h-[34px] rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                        emailAuthMode === 'signup'
                          ? 'bg-white/12 text-[#FAF4EA]'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      Create Account
                    </button>
                  </div>

                  <div>
                    <label
                      htmlFor="auth-email-input"
                      className="block text-xs font-medium text-zinc-400 mb-1"
                    >
                      Email address
                    </label>
                    <input
                      id="auth-email-input"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setErrorText(null);
                      }}
                      placeholder="you@domain.com"
                      className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#100F12] px-3.5 text-base md:text-sm text-[#FAF4EA] placeholder:text-zinc-500 focus:border-[#FEC70A] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="auth-password-input"
                      className="block text-xs font-medium text-zinc-400 mb-1"
                    >
                      Password {emailAuthMode === 'signup' && '(min 8 characters)'}
                    </label>
                    <div className="relative">
                      <input
                        id="auth-password-input"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={emailAuthMode === 'signup' ? 8 : 1}
                        autoComplete={
                          emailAuthMode === 'signup'
                            ? 'new-password'
                            : 'current-password'
                        }
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          setErrorText(null);
                        }}
                        placeholder="Enter your password"
                        className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#100F12] pl-3.5 pr-11 text-base md:text-sm text-[#FAF4EA] placeholder:text-zinc-500 focus:border-[#FEC70A] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 hover:text-white cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  {emailAuthMode === 'signup' && (
                    <div>
                      <label
                        htmlFor="auth-signup-handle"
                        className="block text-xs font-medium text-zinc-400 mb-1"
                      >
                        Public handle (optional)
                      </label>
                      <input
                        id="auth-signup-handle"
                        type="text"
                        value={customHandle}
                        onChange={(e) => {
                          setCustomHandle(e.target.value);
                          setErrorText(null);
                        }}
                        placeholder="@yourhandle"
                        className="min-h-[42px] w-full rounded-xl border border-white/15 bg-[#100F12] px-3.5 text-base md:text-sm text-[#FAF4EA] placeholder:text-zinc-500 focus:border-[#FEC70A] focus:outline-none"
                      />
                    </div>
                  )}

                  {errorText && (
                    <p className="text-xs font-medium text-[#FF5E73]">
                      {errorText}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex min-h-[46px] w-full items-center justify-center rounded-xl bg-[#FEC70A] px-4 text-sm font-bold text-black hover:bg-[#FFD646] disabled:opacity-50 cursor-pointer"
                  >
                    {submitting
                      ? emailAuthMode === 'signup'
                        ? 'Creating Account...'
                        : 'Signing In...'
                      : emailAuthMode === 'signup'
                        ? `Create Account · Get ${STARTING_ATTN_BALANCE.toLocaleString('en-US')} ATTN`
                        : 'Sign In'}
                  </button>
                </form>
              ) : authTab === 'otp' ? (
                !otpSent ? (
                  <form onSubmit={handleRequestOtp} className="space-y-3">
                    <div>
                      <label
                        htmlFor="privy-otp-handle"
                        className="block text-xs font-medium text-zinc-400 mb-1"
                      >
                        Display handle (optional)
                      </label>
                      <input
                        id="privy-otp-handle"
                        type="text"
                        value={customHandle}
                        onChange={(e) => setCustomHandle(e.target.value)}
                        placeholder="@yourhandle"
                        className="min-h-[42px] w-full rounded-xl border border-white/15 bg-[#100F12] px-3.5 text-base md:text-sm text-[#FAF4EA] placeholder:text-zinc-500 focus:border-[#FEC70A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="privy-email-input"
                        className="block text-xs font-medium text-zinc-400 mb-1"
                      >
                        Email address
                      </label>
                      <input
                        id="privy-email-input"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          setErrorText(null);
                        }}
                        placeholder="you@domain.com"
                        className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#100F12] px-3.5 text-base md:text-sm text-[#FAF4EA] placeholder:text-zinc-500 focus:border-[#FEC70A] focus:outline-none"
                      />
                    </div>
                    {errorText && (
                      <div className="space-y-2">
                        <p className="text-xs font-medium text-[#FF5E73]">
                          {errorText}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setAuthTab('password');
                            setErrorText(null);
                          }}
                          className="text-xs font-semibold text-[#FEC70A] underline cursor-pointer"
                        >
                          Use Email &amp; Password instead
                        </button>
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex min-h-[46px] w-full items-center justify-center rounded-xl bg-[#FEC70A] px-4 text-sm font-bold text-black hover:bg-[#FFD646] disabled:opacity-50 cursor-pointer"
                    >
                      {submitting ? 'Sending Code...' : 'Send 6-Digit Code'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyOtp} className="space-y-3">
                    <div className="rounded-xl border border-white/10 bg-[#100F12] px-3.5 py-2.5 text-xs text-zinc-300">
                      Code sent to <strong className="text-[#FAF4EA]">{email}</strong>
                      {previewOtpHint && (
                        <div className="mt-1 font-mono font-bold text-[#FEC70A]">
                          Test code: {previewOtpHint}
                        </div>
                      )}
                    </div>
                    <div>
                      <label
                        htmlFor="privy-otp-code"
                        className="block text-xs font-medium text-zinc-400 mb-1"
                      >
                        6-digit verification code
                      </label>
                      <input
                        id="privy-otp-code"
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]{6}"
                        maxLength={6}
                        required
                        value={otpCode}
                        onChange={(e) => {
                          setOtpCode(e.target.value);
                          setErrorText(null);
                        }}
                        placeholder="123456"
                        className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#100F12] px-3.5 font-mono text-base tracking-[0.3em] text-[#FAF4EA] placeholder:text-zinc-600 focus:border-[#FEC70A] focus:outline-none"
                      />
                    </div>
                    {errorText && (
                      <p className="text-xs font-medium text-[#FF5E73]">
                        {errorText}
                      </p>
                    )}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setOtpSent(false);
                          setOtpCode('');
                          setPreviewOtpHint(null);
                        }}
                        className="min-h-[44px] rounded-xl border border-white/15 bg-[#100F12] px-3.5 text-xs font-semibold text-zinc-300 cursor-pointer"
                      >
                        Back
                      </button>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="flex-1 min-h-[44px] rounded-xl bg-[#FEC70A] px-4 text-sm font-bold text-black hover:bg-[#FFD646] disabled:opacity-50 cursor-pointer"
                      >
                        {submitting ? 'Verifying...' : 'Verify & Sign In'}
                      </button>
                    </div>
                  </form>
                )
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-zinc-400">
                    Choose a social account or{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setAuthTab('password');
                        setErrorText(null);
                      }}
                      className="font-semibold text-[#FEC70A] hover:underline cursor-pointer"
                    >
                      sign in with email
                    </button>
                    .
                  </p>
                  {errorText && (
                    <div className="rounded-xl border border-[#ED0A2C]/35 bg-[#ED0A2C]/10 p-3 text-xs text-[#FF8A9A] space-y-1.5">
                      <p className="font-medium">{errorText}</p>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthTab('password');
                          setErrorText(null);
                        }}
                        className="font-bold text-[#FEC70A] underline cursor-pointer"
                      >
                        Use Email &amp; Password
                      </button>
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    {SOCIAL_PROVIDERS.map((item) => (
                      <button
                        key={item.provider}
                        type="button"
                        disabled={submitting}
                        onClick={() => handleSocialLogin(item)}
                        className="flex min-h-[48px] w-full items-center gap-2.5 rounded-xl border border-white/10 bg-[#100F12] px-3.5 text-sm font-semibold text-[#FAF4EA] hover:border-[#F7DBB0]/30 hover:bg-zinc-800/80 active:scale-[0.99] disabled:opacity-50 transition-all cursor-pointer"
                      >
                        <SocialBrandLogo provider={item.provider} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3.5 text-[11px] text-zinc-500">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#FEC70A]" aria-hidden="true" />
              <span>Free to play · Zero buy-in</span>
            </span>
            <div className="flex items-center gap-3">
              <Link
                href="/privacy"
                onClick={onClose}
                className="hover:text-zinc-200 underline"
              >
                Privacy
              </Link>
              <Link
                href="/terms"
                onClick={onClose}
                className="hover:text-zinc-200 underline"
              >
                Terms
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
