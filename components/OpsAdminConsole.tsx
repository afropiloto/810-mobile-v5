'use client';

import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  Activity,
  CheckCircle2,
  ExternalLink,
  History,
  Lock,
  LogOut,
  PlayCircle,
  PlusCircle,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import {MARKET_CATEGORIES} from '@/lib/market-filters';
import type {
  AttentionMarket,
  AttentionMetricLabel,
  BidSide,
  MarketCategory,
  MarketStatus,
  ResolutionMode,
} from '@/lib/parimutuel';

type OpsTab = 'monitor' | 'create' | 'apis' | 'audit';
type StatusFilter = 'ALL' | MarketStatus;

interface ProviderStatus {
  provider: string;
  envKeys: string[];
  configured: boolean;
  mode: string;
  endpoint: string;
}

interface AuditEntry {
  id: string;
  action: string;
  targetId: string;
  actor: string;
  timestamp: string;
  details: string;
}

interface AdminSettings {
  defaultResolutionMode: ResolutionMode;
  demoTelemetryEnabled: boolean;
}

interface EngagementSummary {
  liveMarkets: number;
  awaitingResolveMarkets: number;
  settledMarkets: number;
  totalViews: number;
  totalOutboundClicks: number;
  totalLikes: number;
  totalShares: number;
}

const SOCIAL_SOURCES: AttentionMarket['socialSource'][] = [
  'YouTube Shorts',
  'IG Reels',
  'TikTok',
  'Snapchat',
  'Substack',
  'Spotify',
  'Shopify',
  'StockX',
  'WHOOP Live',
  'Twitch Clip',
  'Fanatics',
  'Live Nation',
];

const METRIC_LABELS: AttentionMetricLabel[] = [
  'Views',
  'Likes',
  'Shares',
  'Comments',
  'Subscribers',
  'Restacks',
  'Listens',
  'Replays',
  'Shopify Sales',
  'Merch Orders',
  'Resale Sales',
  'Last Sale',
  'Tickets',
  'Peak Viewers',
  'BPM',
  'Strain',
  'Creators',
  'Deals',
];

const CATEGORIES: Exclude<MarketCategory, 'All'>[] = MARKET_CATEGORIES.filter(
  (c): c is Exclude<MarketCategory, 'All'> => c !== 'All'
);

const MEDIA_KEYS = [
  'viral_bodega_shoot',
  'creator_tiktok_studio',
  'brand_collab_sneaker',
  'live_arena_show',
  'fitness_recovery_whoop',
  'flag_football_qb',
  'music_studio_drop',
  'shopify_product_launch',
];

function isSafeExternalUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function formatDurationCompact(seconds: number): string {
  if (seconds <= 0) return '0s';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function formatModeLabel(mode: ResolutionMode): string {
  if (mode === 'MANUAL') return 'Manual Hold';
  if (mode === 'API_AUTO') return 'Live API Auto';
  return 'Demo Auto-Clock';
}

export default function OpsAdminConsole() {
  const [authLoading, setAuthLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [authMode, setAuthMode] = useState<'env' | 'claimed' | 'unclaimed'>('env');
  const [passcodeInput, setPasscodeInput] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState<OpsTab>('monitor');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [markets, setMarkets] = useState<AttentionMarket[]>([]);
  const [auditLog, setAuditLog] = useState<AuditEntry[]>([]);
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [settings, setSettings] = useState<AdminSettings>({
    defaultResolutionMode: 'MANUAL',
    demoTelemetryEnabled: true,
  });
  const [summary, setSummary] = useState<EngagementSummary>({
    liveMarkets: 0,
    awaitingResolveMarkets: 0,
    settledMarkets: 0,
    totalViews: 0,
    totalOutboundClicks: 0,
    totalLikes: 0,
    totalShares: 0,
  });

  const [loadingData, setLoadingData] = useState(false);
  const [syncingApis, setSyncingApis] = useState(false);
  const [notice, setNotice] = useState<{type: 'ok' | 'err'; text: string} | null>(null);

  // Per-row inline metric edit drafts
  const [metricDrafts, setMetricDrafts] = useState<Record<string, string>>({});
  const [busyMarketId, setBusyMarketId] = useState<string | null>(null);

  // Create Market form state
  const [quickImportUrl, setQuickImportUrl] = useState('');
  const [quickImportQuestion, setQuickImportQuestion] = useState('');
  const [quickImporting, setQuickImporting] = useState(false);

  const [handle, setHandle] = useState('@');
  const [creatorName, setCreatorName] = useState('');
  const [socialSource, setSocialSource] =
    useState<AttentionMarket['socialSource']>('YouTube Shorts');
  const [category, setCategory] =
    useState<Exclude<MarketCategory, 'All'>>('Trending Culture');
  const [sourcePostUrl, setSourcePostUrl] = useState('');
  const [question, setQuestion] = useState('');
  const [resolutionCriteria, setResolutionCriteria] = useState('');
  const [metricLabel, setMetricLabel] = useState<AttentionMetricLabel>('Views');
  const [metricPrefix, setMetricPrefix] = useState<'' | '$'>('');
  const [currentMetricValue, setCurrentMetricValue] = useState('350000');
  const [targetMetricValue, setTargetMetricValue] = useState('1000000');
  const [closesInHours, setClosesInHours] = useState('6');
  const [yesPoolInput, setYesPoolInput] = useState('500000');
  const [noPoolInput, setNoPoolInput] = useState('500000');
  const [externalMediaUrl, setExternalMediaUrl] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [mediaKey, setMediaKey] = useState(MEDIA_KEYS[0]);
  const [createResolutionMode, setCreateResolutionMode] = useState<
    'INHERIT' | ResolutionMode
  >('INHERIT');
  const [creatingMarket, setCreatingMarket] = useState(false);

  const showNotice = useCallback((type: 'ok' | 'err', text: string) => {
    setNotice({type, text});
  }, []);

  const fetchAuditState = useCallback(async (silent = false) => {
    if (!silent) {
      setLoadingData(true);
    }
    try {
      const res = await fetch('/api/admin/markets', {cache: 'no-store'});
      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }
      const data = await res.json();
      if (res.ok && data.ok) {
        setMarkets(Array.isArray(data.markets) ? data.markets : []);
        setAuditLog(Array.isArray(data.auditLog) ? data.auditLog : []);
        setProviders(Array.isArray(data.providers) ? data.providers : []);
        if (data.settings) setSettings(data.settings);
        if (data.engagementSummary) setSummary(data.engagementSummary);
      }
    } catch {
      showNotice('err', 'Could not load operations data.');
    } finally {
      setLoadingData(false);
    }
  }, [showNotice]);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/auth', {cache: 'no-store'})
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setAuthMode(data.mode ?? 'env');
        setAuthenticated(Boolean(data.authenticated));
        setAuthLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setAuthLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!authenticated) return;
    let active = true;
    const syncOnce = () => {
      fetch('/api/admin/markets', {cache: 'no-store'})
        .then(async (res) => {
          if (!active) return;
          if (res.status === 401) {
            setAuthenticated(false);
            return;
          }
          const data = await res.json();
          if (!active) return;
          if (res.ok && data.ok) {
            setMarkets(Array.isArray(data.markets) ? data.markets : []);
            setAuditLog(Array.isArray(data.auditLog) ? data.auditLog : []);
            setProviders(Array.isArray(data.providers) ? data.providers : []);
            if (data.settings) setSettings(data.settings);
            if (data.engagementSummary) setSummary(data.engagementSummary);
          }
        })
        .catch(() => {
          if (active) showNotice('err', 'Could not load operations data.');
        });
    };
    syncOnce();
    const timer = setInterval(syncOnce, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [authenticated, showNotice]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (authMode === 'unclaimed') {
      if (passcodeInput.trim().length < 8) {
        setAuthError('Passcode must be at least 8 characters.');
        return;
      }
      if (passcodeInput !== confirmPasscode) {
        setAuthError('Passcodes do not match.');
        return;
      }
    }
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          action: authMode === 'unclaimed' ? 'bootstrap' : 'login',
          passcode: passcodeInput,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setAuthError(data.error || 'Authentication failed.');
      } else {
        setAuthenticated(true);
        setAuthMode(data.mode ?? 'claimed');
        setPasscodeInput('');
        setConfirmPasscode('');
      }
    } catch {
      setAuthError('Network error signing into operations console.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/admin/auth', {method: 'DELETE'}).catch(() => {});
    setAuthenticated(false);
    setPasscodeInput('');
  };

  const handleUpdateGlobalSettings = async (next: Partial<AdminSettings>) => {
    try {
      const res = await fetch('/api/admin/markets', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          action: 'update_settings',
          ...next,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok && data.settings) {
        setSettings(data.settings);
        showNotice(
          'ok',
          `Settings updated: ${formatModeLabel(data.settings.defaultResolutionMode)} · Demo Ticks ${data.settings.demoTelemetryEnabled ? 'On' : 'Off'}`
        );
        void fetchAuditState();
      } else {
        showNotice('err', data.error || 'Could not update settings.');
      }
    } catch {
      showNotice('err', 'Failed to save global settings.');
    }
  };

  const handleSyncApis = async (marketId?: string) => {
    setSyncingApis(true);
    try {
      const res = await fetch('/api/admin/markets', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          action: 'sync_apis',
          ...(marketId ? {marketId} : {}),
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        if (Array.isArray(data.markets)) setMarkets(data.markets);
        if (Array.isArray(data.providers)) setProviders(data.providers);
        if (data.engagementSummary) setSummary(data.engagementSummary);
        showNotice(
          'ok',
          marketId
            ? `Synced upstream provider check for ${marketId}.`
            : 'Completed verified API check across active markets.'
        );
      } else {
        showNotice('err', data.error || 'API sync failed.');
      }
    } catch {
      showNotice('err', 'Network error running API sync.');
    } finally {
      setSyncingApis(false);
    }
  };

  const handleReviveExpired = async () => {
    setSyncingApis(true);
    try {
      const res = await fetch('/api/admin/markets', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({action: 'revive_expired'}),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        if (Array.isArray(data.markets)) setMarkets(data.markets);
        if (data.engagementSummary) setSummary(data.engagementSummary);
        showNotice(
          'ok',
          `Reopened ${data.revivedCount ?? 0} awaiting/settled market(s) back to LIVE.`
        );
      } else {
        showNotice('err', data.error || 'Could not revive markets.');
      }
    } catch {
      showNotice('err', 'Network error reviving markets.');
    } finally {
      setSyncingApis(false);
    }
  };

  const handlePatchMarket = async (
    marketId: string,
    patch: {
      currentMetricValue?: number;
      closesInSeconds?: number;
      resolutionMode?: ResolutionMode | 'INHERIT';
      status?: Extract<MarketStatus, 'LIVE' | 'AWAITING_RESOLVE'>;
    },
    successLabel: string
  ) => {
    setBusyMarketId(marketId);
    try {
      const res = await fetch('/api/admin/markets', {
        method: 'PATCH',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({marketId, ...patch}),
      });
      const data = await res.json();
      if (res.ok && data.ok && data.market) {
        setMarkets((prev) =>
          prev.map((m) => (m.id === marketId ? data.market : m))
        );
        showNotice('ok', successLabel);
        void fetchAuditState();
      } else {
        showNotice('err', data.error || 'Could not update market.');
      }
    } catch {
      showNotice('err', 'Network error updating market.');
    } finally {
      setBusyMarketId(null);
    }
  };

  const handleSettleMarket = async (marketId: string, winningSide: BidSide) => {
    setBusyMarketId(marketId);
    try {
      const res = await fetch('/api/admin/markets', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          action: 'settle',
          marketId,
          winningSide,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        showNotice(
          'ok',
          `Settled ${marketId} as ${winningSide} · Paid ${Number(data.totalCcPaidAllPlayers || 0).toLocaleString('en-US')} ATTN`
        );
        void fetchAuditState();
      } else {
        showNotice('err', data.error || 'Failed to settle market.');
      }
    } catch {
      showNotice('err', 'Network error settling market.');
    } finally {
      setBusyMarketId(null);
    }
  };

  const handleQuickUrlImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickImportUrl.trim()) return;
    setQuickImporting(true);
    try {
      const res = await fetch('/api/social/import', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          url: quickImportUrl.trim(),
          question: quickImportQuestion.trim() || undefined,
          targetMetricValue: Number(targetMetricValue) || 1_000_000,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok && data.market) {
        showNotice('ok', `Imported & published market for ${data.market.handle}`);
        setQuickImportUrl('');
        setQuickImportQuestion('');
        await fetchAuditState();
        setActiveTab('monitor');
      } else {
        showNotice('err', data.error || 'Could not import URL.');
      }
    } catch {
      showNotice('err', 'Network error importing post URL.');
    } finally {
      setQuickImporting(false);
    }
  };

  const handleCreateMarket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!handle.trim() || handle.trim() === '@' || !question.trim()) {
      showNotice('err', 'Creator handle and market question are required.');
      return;
    }
    setCreatingMarket(true);
    try {
      const closesInSeconds = Math.max(
        60,
        Math.round((Number(closesInHours) || 6) * 3600)
      );
      const res = await fetch('/api/admin/markets', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          action: 'create',
          market: {
            handle: handle.trim(),
            creatorName: creatorName.trim() || handle.trim().replace(/^@/, ''),
            creatorRole: `${category} · Featured`,
            socialSource,
            category,
            ...(sourcePostUrl.trim() ? {sourcePostUrl: sourcePostUrl.trim()} : {}),
            question: question.trim(),
            ...(resolutionCriteria.trim()
              ? {resolutionCriteria: resolutionCriteria.trim()}
              : {}),
            metricLabel,
            ...(metricPrefix === '$' ? {metricPrefix: '$'} : {}),
            currentMetricValue: Number(currentMetricValue) || 0,
            targetMetricValue: Math.max(1, Number(targetMetricValue) || 1_000_000),
            closesInSeconds,
            pools: {
              CC: {
                yes: Math.max(1000, Number(yesPoolInput) || 500_000),
                no: Math.max(1000, Number(noPoolInput) || 500_000),
              },
            },
            mediaKey,
            ...(externalMediaUrl.trim()
              ? {externalMediaUrl: externalMediaUrl.trim()}
              : {}),
            ...(videoUrl.trim() ? {videoUrl: videoUrl.trim()} : {}),
            ...(createResolutionMode !== 'INHERIT'
              ? {resolutionMode: createResolutionMode}
              : {}),
          },
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok && data.market) {
        showNotice('ok', `Created live market ${data.market.handle}`);
        setQuestion('');
        setSourcePostUrl('');
        setResolutionCriteria('');
        setExternalMediaUrl('');
        setVideoUrl('');
        await fetchAuditState();
        setActiveTab('monitor');
      } else {
        showNotice('err', data.error || 'Could not create market.');
      }
    } catch {
      showNotice('err', 'Network error creating market.');
    } finally {
      setCreatingMarket(false);
    }
  };

  const filteredMarkets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return markets
      .filter((m) => {
        if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
        if (!q) return true;
        return (
          m.handle.toLowerCase().includes(q) ||
          m.question.toLowerCase().includes(q) ||
          m.socialSource.toLowerCase().includes(q) ||
          m.id.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const order = {AWAITING_RESOLVE: 0, LIVE: 1, SETTLED: 2};
        return order[a.status] - order[b.status];
      });
  }, [markets, searchQuery, statusFilter]);

  const configuredProvidersCount = providers.filter((p) => p.configured).length;

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#09090B] text-zinc-400">
        <span className="text-sm font-medium">Checking operator session...</span>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#09090B] px-4 py-12 text-[#FAF4EA]">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#100F12] p-7">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#FEC70A]/30 bg-[#FEC70A]/10 text-[#FEC70A]">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-[#FAF4EA] [text-wrap:balance]">
                {authMode === 'unclaimed'
                  ? 'Set Up 810 Operations Passcode'
                  : '810 Operations Console'}
              </h1>
              <p className="text-xs text-zinc-400">
                {authMode === 'unclaimed'
                  ? 'No ADMIN_API_KEY env var is set. Claim an initial operator passcode to lock this console.'
                  : 'Authorized operators only. Enter your ADMIN_API_KEY or claimed passcode.'}
              </p>
            </div>
          </div>

          <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="ops-passcode"
                className="block text-xs font-medium text-zinc-300"
              >
                {authMode === 'unclaimed' ? 'New Operator Passcode (min 8 chars)' : 'Operator Passcode'}
              </label>
              <input
                id="ops-passcode"
                type="password"
                required
                autoFocus
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                placeholder="Enter passcode"
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/10 bg-[#09090B] px-3.5 text-sm text-[#FAF4EA] placeholder:text-zinc-600 focus:border-[#FEC70A] focus:outline-none"
              />
            </div>

            {authMode === 'unclaimed' && (
              <div>
                <label
                  htmlFor="ops-passcode-confirm"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Confirm Passcode
                </label>
                <input
                  id="ops-passcode-confirm"
                  type="password"
                  required
                  value={confirmPasscode}
                  onChange={(e) => setConfirmPasscode(e.target.value)}
                  placeholder="Re-enter passcode"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/10 bg-[#09090B] px-3.5 text-sm text-[#FAF4EA] placeholder:text-zinc-600 focus:border-[#FEC70A] focus:outline-none"
                />
              </div>
            )}

            {authError && (
              <p role="alert" className="text-xs font-medium text-[#ED0A2C]">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#FEC70A] px-4 text-sm font-bold text-black hover:bg-[#FFD646] disabled:opacity-50 cursor-pointer"
            >
              {authSubmitting
                ? 'Verifying...'
                : authMode === 'unclaimed'
                  ? 'Claim Passcode & Unlock'
                  : 'Sign In to Console'}
            </button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-[#09090B] text-[#FAF4EA] lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      {/* Left Workspace Navigation */}
      <aside className="border-b border-white/10 bg-[#0D0C10] px-4 py-4 lg:flex lg:min-h-screen lg:flex-col lg:justify-between lg:border-b-0 lg:border-r lg:px-5 lg:py-6">
        <div>
          <div className="flex items-center justify-between lg:block">
            <span className="font-display text-lg font-extrabold tracking-tight text-[#F7DBB0]">
              810 Operations
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-xs font-medium text-zinc-300 hover:border-white/25 hover:text-white lg:hidden cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>

          <nav
            aria-label="Operations navigation"
            className="mt-4 flex gap-1.5 overflow-x-auto lg:mt-7 lg:flex-col lg:gap-1"
          >
            <button
              type="button"
              onClick={() => setActiveTab('monitor')}
              className={`flex min-h-[40px] items-center gap-2.5 rounded-xl px-3.5 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                activeTab === 'monitor'
                  ? 'bg-[#FEC70A]/12 text-[#FEC70A] border border-[#FEC70A]/30 font-semibold'
                  : 'text-zinc-400 hover:bg-white/[0.04] hover:text-[#FAF4EA]'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Monitor & Resolve</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('create')}
              className={`flex min-h-[40px] items-center gap-2.5 rounded-xl px-3.5 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                activeTab === 'create'
                  ? 'bg-[#FEC70A]/12 text-[#FEC70A] border border-[#FEC70A]/30 font-semibold'
                  : 'text-zinc-400 hover:bg-white/[0.04] hover:text-[#FAF4EA]'
              }`}
            >
              <PlusCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Create Market</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('apis')}
              className={`flex min-h-[40px] items-center gap-2.5 rounded-xl px-3.5 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                activeTab === 'apis'
                  ? 'bg-[#FEC70A]/12 text-[#FEC70A] border border-[#FEC70A]/30 font-semibold'
                  : 'text-zinc-400 hover:bg-white/[0.04] hover:text-[#FAF4EA]'
              }`}
            >
              <Radio className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Social APIs</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('audit')}
              className={`flex min-h-[40px] items-center gap-2.5 rounded-xl px-3.5 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                activeTab === 'audit'
                  ? 'bg-[#FEC70A]/12 text-[#FEC70A] border border-[#FEC70A]/30 font-semibold'
                  : 'text-zinc-400 hover:bg-white/[0.04] hover:text-[#FAF4EA]'
              }`}
            >
              <History className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Audit Log</span>
            </button>
          </nav>
        </div>

        <div className="hidden lg:block border-t border-white/10 pt-4 space-y-3">
          <div className="text-xs text-zinc-400">
            Auth source: <span className="text-zinc-200 font-medium">{authMode === 'env' ? 'ADMIN_API_KEY' : 'Claimed Passcode'}</span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#09090B] px-3 text-xs font-semibold text-zinc-300 hover:border-white/25 hover:text-white cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main Operations Content */}
      <div className="min-w-0 flex flex-col">
        {/* Top Control Bar */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 bg-[#09090B] px-5 py-4 lg:px-8">
          <div className="text-sm font-medium text-zinc-400 whitespace-nowrap shrink-0">
            <span>Operations</span>
            <span aria-hidden="true" className="mx-2 text-zinc-600">/</span>
            <span className="text-[#FAF4EA] font-semibold">
              {activeTab === 'monitor'
                ? 'Monitor & Resolve'
                : activeTab === 'create'
                  ? 'Create Market'
                  : activeTab === 'apis'
                    ? 'Social & Commerce APIs'
                    : 'Settlement Audit Log'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Global Resolution Mode Segmented Toggle */}
            <div
              role="group"
              aria-label="Default resolution mode"
              className="inline-flex items-center rounded-xl border border-white/10 bg-[#100F12] p-1"
            >
              {(['MANUAL', 'API_AUTO', 'DEMO_SIM'] as ResolutionMode[]).map((mode) => {
                const active = settings.defaultResolutionMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() =>
                      void handleUpdateGlobalSettings({defaultResolutionMode: mode})
                    }
                    className={`min-h-[32px] rounded-lg px-2.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#FEC70A] text-black'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {formatModeLabel(mode)}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() =>
                void handleUpdateGlobalSettings({
                  demoTelemetryEnabled: !settings.demoTelemetryEnabled,
                })
              }
              aria-pressed={settings.demoTelemetryEnabled}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                settings.demoTelemetryEnabled
                  ? 'border-[#FEC70A]/40 bg-[#FEC70A]/10 text-[#FEC70A]'
                  : 'border-white/15 bg-[#100F12] text-zinc-300'
              }`}
            >
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Demo Ticks: {settings.demoTelemetryEnabled ? 'On' : 'Off'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleReviveExpired()}
              disabled={syncingApis}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/35 px-3 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/45 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Revive Expired</span>
            </button>

            <button
              type="button"
              onClick={() => void handleSyncApis()}
              disabled={syncingApis}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#FEC70A] px-3.5 text-xs font-bold text-black hover:bg-[#FFD646] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${syncingApis ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{syncingApis ? 'Checking APIs...' : 'Sync APIs'}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 px-5 py-6 lg:px-8 space-y-6">
          {notice && (
            <div
              role="status"
              className={`flex items-center justify-between gap-4 rounded-xl border px-4 py-3 text-xs font-medium ${
                notice.type === 'ok'
                  ? 'border-emerald-500/35 bg-emerald-950/30 text-emerald-200'
                  : 'border-[#ED0A2C]/40 bg-red-950/30 text-red-200'
              }`}
            >
              <span>{notice.text}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* 4-Column KPI Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-white/10 bg-[#0D0C10] p-4">
              <div className="text-xs text-zinc-400">Awaiting Resolve</div>
              <div
                className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
                  summary.awaitingResolveMarkets > 0
                    ? 'text-[#FEC70A]'
                    : 'text-[#FAF4EA]'
                }`}
              >
                {summary.awaitingResolveMarkets}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#0D0C10] p-4">
              <div className="text-xs text-zinc-400">Live Markets</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#FAF4EA]">
                {summary.liveMarkets}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#0D0C10] p-4">
              <div className="text-xs text-zinc-400">Outbound Post Clicks</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#FAF4EA]">
                {summary.totalOutboundClicks.toLocaleString('en-US')}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#0D0C10] p-4">
              <div className="text-xs text-zinc-400">Connected Social APIs</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#FAF4EA]">
                {configuredProvidersCount}/{providers.length || 10}
              </div>
            </div>
          </div>

          {/* TAB 1: MONITOR & RESOLVE */}
          {activeTab === 'monitor' && (
            <section className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#0D0C10] p-1 overflow-x-auto">
                  {(
                    [
                      {id: 'ALL', label: `All (${markets.length})`},
                      {
                        id: 'AWAITING_RESOLVE',
                        label: `Awaiting (${summary.awaitingResolveMarkets})`,
                      },
                      {id: 'LIVE', label: `Live (${summary.liveMarkets})`},
                      {id: 'SETTLED', label: `Settled (${summary.settledMarkets})`},
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStatusFilter(tab.id)}
                      className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        statusFilter === tab.id
                          ? 'bg-[#FEC70A] text-black'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-72">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter handle, question, platform..."
                    aria-label="Filter operations table"
                    className="min-h-[40px] w-full rounded-xl border border-white/10 bg-[#0D0C10] pl-9 pr-3 text-xs text-[#FAF4EA] placeholder:text-zinc-500 focus:border-[#FEC70A] focus:outline-none"
                  />
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#0D0C10]">
                <table className="w-full min-w-[980px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-zinc-400">
                      <th className="px-4 py-3 font-medium">Market</th>
                      <th className="px-4 py-3 font-medium">Metric Value / Target</th>
                      <th className="px-4 py-3 font-medium text-right">Pool / Clicks</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Resolve Rule</th>
                      <th className="px-4 py-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {loadingData && markets.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-zinc-400">
                          Loading markets...
                        </td>
                      </tr>
                    ) : filteredMarkets.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-zinc-400">
                          No markets match this filter.
                        </td>
                      </tr>
                    ) : (
                      filteredMarkets.map((m) => {
                        const draftVal =
                          metricDrafts[m.id] ?? String(m.currentMetricValue);
                        const totalPool = m.pools.CC.yes + m.pools.CC.no;
                        const rowBusy = busyMarketId === m.id;
                        const isSettled = m.status === 'SETTLED';

                        return (
                          <tr key={m.id} className="hover:bg-white/[0.02]">
                            <td className="px-4 py-3 max-w-[300px]">
                              <div className="flex items-center gap-2 font-semibold text-[#FAF4EA]">
                                <span>{m.handle}</span>
                                <span aria-hidden="true" className="text-zinc-600">·</span>
                                <span className="text-zinc-400 font-normal">
                                  {m.socialSource}
                                </span>
                                {isSafeExternalUrl(m.sourcePostUrl) && (
                                  <a
                                    href={m.sourcePostUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    aria-label={`Inspect source post for ${m.handle}`}
                                    className="text-zinc-400 hover:text-[#FEC70A]"
                                  >
                                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                  </a>
                                )}
                              </div>
                              <div className="mt-0.5 truncate text-zinc-300" title={m.question}>
                                {m.question}
                              </div>
                              {m.verifiedApiSource && (
                                <div className="mt-0.5 font-mono text-[10px] text-emerald-400">
                                  API: {m.verifiedApiSource}
                                </div>
                              )}
                            </td>

                            <td className="px-4 py-3 font-mono tabular-nums">
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  aria-label={`Verified metric for ${m.handle}`}
                                  disabled={isSettled || rowBusy}
                                  value={draftVal}
                                  onChange={(e) =>
                                    setMetricDrafts((prev) => ({
                                      ...prev,
                                      [m.id]: e.target.value,
                                    }))
                                  }
                                  className="h-8 w-28 rounded-lg border border-white/10 bg-[#09090B] px-2 text-xs text-[#FAF4EA] focus:border-[#FEC70A] focus:outline-none disabled:opacity-50"
                                />
                                {!isSettled && (
                                  <button
                                    type="button"
                                    disabled={rowBusy}
                                    onClick={() =>
                                      void handlePatchMarket(
                                        m.id,
                                        {currentMetricValue: Number(draftVal) || 0},
                                        `Updated ${m.handle} metric to ${Number(draftVal).toLocaleString('en-US')}`
                                      )
                                    }
                                    className="h-8 rounded-lg border border-white/15 bg-[#100F12] px-2.5 text-[11px] font-semibold text-zinc-200 hover:border-[#FEC70A] hover:text-[#FEC70A] cursor-pointer whitespace-nowrap shrink-0"
                                  >
                                    Save
                                  </button>
                                )}
                              </div>
                              <div className="mt-1 text-[11px] text-zinc-400">
                                Target: {m.metricPrefix || ''}
                                {m.targetMetricValue.toLocaleString('en-US')} {m.metricLabel}
                              </div>
                            </td>

                            <td className="px-4 py-3 text-right font-mono tabular-nums">
                              <div className="text-zinc-200">
                                {totalPool.toLocaleString('en-US')} ATTN
                              </div>
                              <div className="mt-0.5 text-[11px] text-zinc-400">
                                {(m.outboundClicks ?? 0).toLocaleString('en-US')} clicks
                              </div>
                            </td>

                            <td className="px-4 py-3 font-mono tabular-nums">
                              <div
                                className={`font-semibold ${
                                  m.status === 'AWAITING_RESOLVE'
                                    ? 'text-[#FEC70A]'
                                    : m.status === 'SETTLED'
                                      ? 'text-emerald-400'
                                      : 'text-zinc-200'
                                }`}
                              >
                                {m.status === 'SETTLED'
                                  ? `SETTLED (${m.outcome})`
                                  : m.status === 'AWAITING_RESOLVE'
                                    ? 'AWAITING RESOLVE'
                                    : `LIVE · ${formatDurationCompact(m.closesInSeconds)}`}
                              </div>
                              {!isSettled && (
                                <button
                                  type="button"
                                  disabled={rowBusy}
                                  onClick={() =>
                                    void handlePatchMarket(
                                      m.id,
                                      {
                                        status:
                                          m.status === 'LIVE'
                                            ? 'AWAITING_RESOLVE'
                                            : 'LIVE',
                                        ...(m.status === 'AWAITING_RESOLVE' &&
                                        m.closesInSeconds === 0
                                          ? {closesInSeconds: 3600}
                                          : {}),
                                      },
                                      m.status === 'LIVE'
                                        ? `Paused ${m.handle} to Awaiting Resolve`
                                        : `Re-opened ${m.handle} to Live`
                                    )
                                  }
                                  className="mt-1 text-[11px] text-zinc-400 underline hover:text-[#FEC70A] cursor-pointer"
                                >
                                  {m.status === 'LIVE' ? 'Hold for resolve' : 'Re-open +1h'}
                                </button>
                              )}
                            </td>

                            <td className="px-4 py-3">
                              <select
                                aria-label={`Resolution mode for ${m.handle}`}
                                disabled={isSettled || rowBusy}
                                value={m.resolutionMode ?? 'INHERIT'}
                                onChange={(e) =>
                                  void handlePatchMarket(
                                    m.id,
                                    {
                                      resolutionMode: e.target.value as
                                        | ResolutionMode
                                        | 'INHERIT',
                                    },
                                    `Updated ${m.handle} resolution rule`
                                  )
                                }
                                className="h-8 rounded-lg border border-white/10 bg-[#09090B] px-2 text-xs text-zinc-200 focus:border-[#FEC70A] focus:outline-none disabled:opacity-50"
                              >
                                <option value="INHERIT">
                                  Inherit ({formatModeLabel(settings.defaultResolutionMode)})
                                </option>
                                <option value="MANUAL">Manual Hold</option>
                                <option value="API_AUTO">Live API Auto</option>
                                <option value="DEMO_SIM">Demo Auto-Clock</option>
                              </select>
                            </td>

                            <td className="px-4 py-3 text-right">
                              {isSettled ? (
                                <span className="inline-flex items-center gap-1 font-mono text-xs text-emerald-400">
                                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Paid ({m.outcome})</span>
                                </span>
                              ) : (
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    disabled={rowBusy}
                                    onClick={() => void handleSyncApis(m.id)}
                                    title="Poll configured upstream API"
                                    className="h-8 rounded-lg border border-white/10 bg-[#09090B] px-2.5 text-[11px] font-medium text-zinc-300 hover:border-white/25 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
                                  >
                                    Sync
                                  </button>
                                  <button
                                    type="button"
                                    disabled={rowBusy}
                                    onClick={() => void handleSettleMarket(m.id, 'YES')}
                                    className="h-8 rounded-lg bg-[#FEC70A] px-2.5 text-[11px] font-bold text-black hover:bg-[#FFD646] cursor-pointer whitespace-nowrap shrink-0"
                                  >
                                    Resolve YES
                                  </button>
                                  <button
                                    type="button"
                                    disabled={rowBusy}
                                    onClick={() => void handleSettleMarket(m.id, 'NO')}
                                    className="h-8 rounded-lg bg-[#FF3D96] px-2.5 text-[11px] font-bold text-black hover:bg-[#FF63AB] cursor-pointer whitespace-nowrap shrink-0"
                                  >
                                    Resolve NO
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* TAB 2: CREATE MARKET */}
          {activeTab === 'create' && (
            <section className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start">
              <form
                onSubmit={handleCreateMarket}
                className="rounded-xl border border-white/10 bg-[#0D0C10] p-6 space-y-5"
              >
                <div>
                  <h2 className="font-display text-lg font-bold text-[#FAF4EA]">
                    Create Attention Market
                  </h2>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    Markets published here appear immediately in the live consumer feed.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="mk-handle" className="block text-xs font-medium text-zinc-300">
                      Creator / Brand Handle
                    </label>
                    <input
                      id="mk-handle"
                      type="text"
                      required
                      value={handle}
                      onChange={(e) => setHandle(e.target.value)}
                      placeholder="@creatorhandle"
                      className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/10 bg-[#09090B] px-3 text-sm text-[#FAF4EA] focus:border-[#FEC70A] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="mk-name" className="block text-xs font-medium text-zinc-300">
                      Display Name
                    </label>
                    <input
                      id="mk-name"
                      type="text"
                      value={creatorName}
                      onChange={(e) => setCreatorName(e.target.value)}
                      placeholder="Optional display name"
                      className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/10 bg-[#09090B] px-3 text-sm text-[#FAF4EA] focus:border-[#FEC70A] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="mk-source" className="block text-xs font-medium text-zinc-300">
                      Social / Data Platform
                    </label>
                    <select
                      id="mk-source"
                      value={socialSource}
                      onChange={(e) =>
                        setSocialSource(e.target.value as AttentionMarket['socialSource'])
                      }
                      className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/10 bg-[#09090B] px-3 text-sm text-[#FAF4EA] focus:border-[#FEC70A] focus:outline-none"
                    >
                      {SOCIAL_SOURCES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="mk-category" className="block text-xs font-medium text-zinc-300">
                      Category Channel
                    </label>
                    <select
                      id="mk-category"
                      value={category}
                      onChange={(e) =>
                        setCategory(e.target.value as Exclude<MarketCategory, 'All'>)
                      }
                      className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/10 bg-[#09090B] px-3 text-sm text-[#FAF4EA] focus:border-[#FEC70A] focus:outline-none"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="mk-source-url" className="block text-xs font-medium text-zinc-300">
                    Original Post / Storefront URL (used for outbound clicks & API polling)
                  </label>
                  <input
                    id="mk-source-url"
                    type="url"
                    value={sourcePostUrl}
                    onChange={(e) => setSourcePostUrl(e.target.value)}
                    placeholder="https://www.youtube.com/shorts/..."
                    className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/10 bg-[#09090B] px-3 text-sm text-[#FAF4EA] focus:border-[#FEC70A] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="mk-question" className="block text-xs font-medium text-zinc-300">
                    Prediction Question
                  </label>
                  <input
                    id="mk-question"
                    type="text"
                    required
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder="Will this drop cross 2M Views in 6 hours?"
                    className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/10 bg-[#09090B] px-3 text-sm text-[#FAF4EA] focus:border-[#FEC70A] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="mk-criteria" className="block text-xs font-medium text-zinc-300">
                    Resolution Criteria (optional)
                  </label>
                  <input
                    id="mk-criteria"
                    type="text"
                    value={resolutionCriteria}
                    onChange={(e) => setResolutionCriteria(e.target.value)}
                    placeholder="Auto-generated from target metric if left blank"
                    className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/10 bg-[#09090B] px-3 text-sm text-[#FAF4EA] focus:border-[#FEC70A] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label htmlFor="mk-metric-label" className="block text-xs font-medium text-zinc-300">
                      Metric Type
                    </label>
                    <select
                      id="mk-metric-label"
                      value={metricLabel}
                      onChange={(e) =>
                        setMetricLabel(e.target.value as AttentionMetricLabel)
                      }
                      className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/10 bg-[#09090B] px-2.5 text-xs text-[#FAF4EA] focus:border-[#FEC70A] focus:outline-none"
                    >
                      {METRIC_LABELS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="mk-current" className="block text-xs font-medium text-zinc-300">
                      Current Metric
                    </label>
                    <input
                      id="mk-current"
                      type="number"
                      min={0}
                      value={currentMetricValue}
                      onChange={(e) => setCurrentMetricValue(e.target.value)}
                      className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/10 bg-[#09090B] px-3 font-mono text-xs text-[#FAF4EA] focus:border-[#FEC70A] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="mk-target" className="block text-xs font-medium text-zinc-300">
                      Target Metric
                    </label>
                    <input
                      id="mk-target"
                      type="number"
                      min={1}
                      value={targetMetricValue}
                      onChange={(e) => setTargetMetricValue(e.target.value)}
                      className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/10 bg-[#09090B] px-3 font-mono text-xs text-[#FAF4EA] focus:border-[#FEC70A] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="mk-hours" className="block text-xs font-medium text-zinc-300">
                      Close Window (hrs)
                    </label>
                    <input
                      id="mk-hours"
                      type="number"
                      min={0.1}
                      step={0.5}
                      value={closesInHours}
                      onChange={(e) => setClosesInHours(e.target.value)}
                      className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/10 bg-[#09090B] px-3 font-mono text-xs text-[#FAF4EA] focus:border-[#FEC70A] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label htmlFor="mk-prefix" className="block text-xs font-medium text-zinc-300">
                      Prefix
                    </label>
                    <select
                      id="mk-prefix"
                      value={metricPrefix}
                      onChange={(e) => setMetricPrefix(e.target.value as '' | '$')}
                      className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/10 bg-[#09090B] px-2.5 text-xs text-[#FAF4EA] focus:border-[#FEC70A] focus:outline-none"
                    >
                      <option value="">None</option>
                      <option value="$">$</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="mk-yes-pool" className="block text-xs font-medium text-zinc-300">
                      Opening YES Pool
                    </label>
                    <input
                      id="mk-yes-pool"
                      type="number"
                      min={1000}
                      value={yesPoolInput}
                      onChange={(e) => setYesPoolInput(e.target.value)}
                      className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/10 bg-[#09090B] px-3 font-mono text-xs text-[#FAF4EA] focus:border-[#FEC70A] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="mk-no-pool" className="block text-xs font-medium text-zinc-300">
                      Opening NO Pool
                    </label>
                    <input
                      id="mk-no-pool"
                      type="number"
                      min={1000}
                      value={noPoolInput}
                      onChange={(e) => setNoPoolInput(e.target.value)}
                      className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/10 bg-[#09090B] px-3 font-mono text-xs text-[#FAF4EA] focus:border-[#FEC70A] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="mk-res-mode" className="block text-xs font-medium text-zinc-300">
                      Resolution Rule
                    </label>
                    <select
                      id="mk-res-mode"
                      value={createResolutionMode}
                      onChange={(e) =>
                        setCreateResolutionMode(
                          e.target.value as 'INHERIT' | ResolutionMode
                        )
                      }
                      className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/10 bg-[#09090B] px-2.5 text-xs text-[#FAF4EA] focus:border-[#FEC70A] focus:outline-none"
                    >
                      <option value="INHERIT">
                        Inherit ({formatModeLabel(settings.defaultResolutionMode)})
                      </option>
                      <option value="MANUAL">Manual Hold</option>
                      <option value="API_AUTO">Live API Auto</option>
                      <option value="DEMO_SIM">Demo Auto-Clock</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="mk-media-key" className="block text-xs font-medium text-zinc-300">
                      Built-in Visual Key
                    </label>
                    <select
                      id="mk-media-key"
                      value={mediaKey}
                      onChange={(e) => setMediaKey(e.target.value)}
                      className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/10 bg-[#09090B] px-2.5 text-xs text-[#FAF4EA] focus:border-[#FEC70A] focus:outline-none"
                    >
                      {MEDIA_KEYS.map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="mk-ext-media" className="block text-xs font-medium text-zinc-300">
                      Cover Image URL (optional)
                    </label>
                    <input
                      id="mk-ext-media"
                      type="url"
                      value={externalMediaUrl}
                      onChange={(e) => setExternalMediaUrl(e.target.value)}
                      placeholder="https://..."
                      className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/10 bg-[#09090B] px-3 text-xs text-[#FAF4EA] focus:border-[#FEC70A] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="mk-video-url" className="block text-xs font-medium text-zinc-300">
                      Video Reel URL (optional)
                    </label>
                    <input
                      id="mk-video-url"
                      type="url"
                      value={videoUrl}
                      onChange={(e) => setVideoUrl(e.target.value)}
                      placeholder="https://...mp4"
                      className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/10 bg-[#09090B] px-3 text-xs text-[#FAF4EA] focus:border-[#FEC70A] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={creatingMarket}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#FEC70A] px-6 text-sm font-bold text-black hover:bg-[#FFD646] disabled:opacity-50 cursor-pointer"
                  >
                    {creatingMarket ? 'Publishing...' : 'Publish Live Market'}
                  </button>
                </div>
              </form>

              {/* Quick URL Importer Panel (Admin-only) */}
              <form
                onSubmit={handleQuickUrlImport}
                className="rounded-xl border border-white/10 bg-[#0D0C10] p-5 space-y-4"
              >
                <div>
                  <h3 className="font-display text-base font-bold text-[#FAF4EA]">
                    Quick Import from Post URL
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                    Paste a public TikTok, YouTube, Instagram, Snapchat, Substack, Spotify, Shopify, or StockX URL to extract metadata and publish directly.
                  </p>
                </div>

                <div>
                  <label htmlFor="qi-url" className="block text-xs font-medium text-zinc-300">
                    Post URL
                  </label>
                  <input
                    id="qi-url"
                    type="url"
                    required
                    value={quickImportUrl}
                    onChange={(e) => setQuickImportUrl(e.target.value)}
                    placeholder="https://www.tiktok.com/@creator/video/..."
                    className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/10 bg-[#09090B] px-3 text-xs text-[#FAF4EA] focus:border-[#FEC70A] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="qi-question" className="block text-xs font-medium text-zinc-300">
                    Custom Question (optional)
                  </label>
                  <input
                    id="qi-question"
                    type="text"
                    value={quickImportQuestion}
                    onChange={(e) => setQuickImportQuestion(e.target.value)}
                    placeholder="Auto-generated if blank"
                    className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/10 bg-[#09090B] px-3 text-xs text-[#FAF4EA] focus:border-[#FEC70A] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={quickImporting}
                  className="flex min-h-[42px] w-full items-center justify-center rounded-xl border border-[#FEC70A]/40 bg-[#FEC70A]/12 px-4 text-xs font-bold text-[#FEC70A] hover:bg-[#FEC70A]/20 disabled:opacity-50 cursor-pointer"
                >
                  {quickImporting ? 'Importing...' : 'Import & Publish'}
                </button>
              </form>
            </section>
          )}

          {/* TAB 3: SOCIAL & COMMERCE APIS */}
          {activeTab === 'apis' && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#FAF4EA]">
                    Social & Commerce API Connectors
                  </h2>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    Add server environment credentials in Settings or .env to enable verified real-time metric polling and API auto-resolution.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleSyncApis()}
                  disabled={syncingApis}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#FEC70A] px-4 text-xs font-bold text-black hover:bg-[#FFD646] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>{syncingApis ? 'Polling...' : 'Run Verified API Poll'}</span>
                </button>
              </div>

              <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#0D0C10]">
                <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-zinc-400">
                      <th className="px-4 py-3 font-medium">Platform</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Fetch Mode</th>
                      <th className="px-4 py-3 font-medium">Required Env Vars</th>
                      <th className="px-4 py-3 font-medium">Upstream Endpoint</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {providers.map((p) => (
                      <tr key={p.provider}>
                        <td className="px-4 py-3 font-semibold text-[#FAF4EA]">
                          {p.provider}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`font-semibold ${
                              p.configured ? 'text-emerald-400' : 'text-amber-400'
                            }`}
                          >
                            {p.configured ? 'Configured' : 'Manual Only (No Key)'}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-zinc-300">{p.mode}</td>
                        <td className="px-4 py-3 font-mono text-[11px] text-zinc-400">
                          {p.envKeys.join(', ')}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-zinc-400 truncate max-w-[260px]">
                          {p.endpoint}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0D0C10] p-4 text-xs text-zinc-300 space-y-1.5">
                <div className="font-semibold text-[#FAF4EA]">
                  External Agent / Webhook Ingest
                </div>
                <p className="text-zinc-400">
                  Authorized workers can push verified metrics directly via{' '}
                  <code className="font-mono text-[#FEC70A]">POST /api/feed/controller</code>{' '}
                  with <code className="font-mono text-zinc-200">action: &quot;ingest&quot;</code>{' '}
                  and header <code className="font-mono text-zinc-200">x-controller-secret</code>{' '}
                  or <code className="font-mono text-zinc-200">x-admin-key</code>.
                </p>
              </div>
            </section>
          )}

          {/* TAB 4: AUDIT LOG */}
          {activeTab === 'audit' && (
            <section className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#FAF4EA]">
                  Operations & Settlement Audit Log
                </h2>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Chronological record of market creations, timer holds, metric overrides, and parimutuel payouts.
                </p>
              </div>

              <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#0D0C10]">
                <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-zinc-400">
                      <th className="px-4 py-3 font-medium">Timestamp</th>
                      <th className="px-4 py-3 font-medium">Action</th>
                      <th className="px-4 py-3 font-medium">Target</th>
                      <th className="px-4 py-3 font-medium">Actor</th>
                      <th className="px-4 py-3 font-medium">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10 font-mono tabular-nums">
                    {auditLog.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center font-sans text-zinc-400">
                          No operator events recorded yet.
                        </td>
                      </tr>
                    ) : (
                      auditLog.map((entry) => (
                        <tr key={entry.id}>
                          <td className="px-4 py-3 text-zinc-400 whitespace-nowrap">
                            {new Date(entry.timestamp).toLocaleString('en-US')}
                          </td>
                          <td className="px-4 py-3 font-semibold text-[#FEC70A]">
                            {entry.action}
                          </td>
                          <td className="px-4 py-3 text-zinc-300">{entry.targetId}</td>
                          <td className="px-4 py-3 text-zinc-400">{entry.actor}</td>
                          <td className="px-4 py-3 font-sans text-zinc-200">{entry.details}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
