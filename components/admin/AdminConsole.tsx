'use client';

import {useCallback, useEffect, useMemo, useState} from 'react';
import {ApiError, api} from '@/lib/api-client';
import {authHandlers, onAuthChange} from '@/lib/auth-client';
import {PLATFORM_METRICS, buildQuestion, validateMarketDraft, type MarketDraft, type MetricKey, type Platform} from '@/lib/markets';
import type {AdminMarketRow, AuditRow} from '@/lib/db/admin';
import {useNow} from '../useNow';

type Tab = 'agent' | 'markets' | 'create' | 'fees' | 'audit';

const TAB_LABEL: Record<Tab, string> = {
  agent: 'AI drafts',
  markets: 'Markets',
  create: 'New market',
  fees: 'Fees',
  audit: 'Audit',
};
type Gate = 'loading' | 'signed-out' | 'forbidden' | 'ok';

const input =
  'min-h-[40px] w-full rounded-lg border border-white/15 bg-zinc-900 px-3 text-sm text-zinc-100 focus:border-[#CCFF00] focus:outline-none';
const button = 'min-h-[36px] rounded-lg px-3 text-xs font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';

function errorText(e: unknown) {
  return e instanceof ApiError ? e.message : 'Network error.';
}

/** Operator console: create, publish, record metrics, resolve, void, fees, audit log. */
export default function AdminConsole() {
  const [gate, setGate] = useState<Gate>('loading');
  const [tab, setTab] = useState<Tab>('agent');
  const [markets, setMarkets] = useState<AdminMarketRow[]>([]);
  const [notice, setNotice] = useState<{ok: boolean; text: string} | null>(null);

  const load = useCallback(async () => {
    try {
      setMarkets((await api<{markets: AdminMarketRow[]}>('/api/admin/markets')).markets);
      setGate('ok');
    } catch (e) {
      setGate(e instanceof ApiError && e.status === 403 ? 'forbidden' : 'signed-out');
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(load, 0);
    const off = onAuthChange(() => void load());
    return () => {
      clearTimeout(t);
      off();
    };
  }, [load]);

  const act = async (label: string, fn: () => Promise<unknown>) => {
    setNotice(null);
    try {
      await fn();
      setNotice({ok: true, text: label});
      await load();
    } catch (e) {
      setNotice({ok: false, text: errorText(e)});
    }
  };

  if (gate !== 'ok') {
    return (
      <Shell>
        <div className="mx-auto mt-20 max-w-sm space-y-4 text-center">
          <p className="text-sm text-zinc-300">
            {gate === 'loading'
              ? 'Loading...'
              : gate === 'forbidden'
                ? 'This account is not an admin. Ask a superadmin to add your handle.'
                : 'Sign in with an admin account.'}
          </p>
          {gate === 'signed-out' && (
            <button
              type="button"
              onClick={() => void authHandlers()?.login()}
              className={`${button} bg-[#CCFF00] text-zinc-950 px-5 min-h-[44px]`}
            >
              Sign in
            </button>
          )}
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <nav className="flex gap-1 rounded-xl border border-white/10 bg-zinc-900 p-1 w-fit">
        {(['agent', 'markets', 'create', 'fees', 'audit'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`${button} capitalize ${tab === t ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-zinc-100'}`}
          >
            {TAB_LABEL[t]}
          </button>
        ))}
      </nav>

      {notice && (
        <p
          role="status"
          className={`mt-4 rounded-lg border px-3 py-2 text-xs font-semibold ${
            notice.ok ? 'border-[#CCFF00]/40 text-[#CCFF00]' : 'border-[#EF4444]/40 text-[#EF4444]'
          }`}
        >
          {notice.text}
        </p>
      )}

      <div className="mt-5">
        {tab === 'markets' && <MarketsTable markets={markets} act={act} />}
        {tab === 'agent' && <AgentDrafts onReview={() => setTab('markets')} reload={load} />}
        {tab === 'create' && <CreateMarket act={act} onDone={() => setTab('markets')} />}
        {tab === 'fees' && <Fees act={act} />}
        {tab === 'audit' && <Audit />}
      </div>
    </Shell>
  );
}

function Shell({children}: {children: React.ReactNode}) {
  return (
    <main className="min-h-dvh bg-zinc-950 px-4 py-6 text-zinc-100 sm:px-8">
      <h1 className="mb-5 font-display text-2xl font-bold">810 Admin</h1>
      {children}
    </main>
  );
}

// ---------- markets ----------

type Act = (label: string, fn: () => Promise<unknown>) => Promise<void>;

function MarketsTable({markets, act}: {markets: AdminMarketRow[]; act: Act}) {
  const [open, setOpen] = useState<string | null>(null);
  if (markets.length === 0) return <p className="text-sm text-zinc-400">No markets yet. Create one under New market.</p>;
  return (
    <div className="space-y-2">
      {markets.map((m) => (
        <div key={m.id} className="rounded-xl border border-white/10 bg-zinc-900/60">
          <button
            type="button"
            onClick={() => setOpen(open === m.id ? null : m.id)}
            className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left cursor-pointer"
          >
            <span className="min-w-0 flex-1 text-sm font-semibold">{m.question}</span>
            <span className="font-mono text-[11px] text-zinc-400">
              {m.status} · pool {m.poolStatus} · {m.stakeCount} stakes · YES {m.yesGems} / NO {m.noGems}
              {m.outcome ? ` · ${m.outcome}` : ''}
              {m.voidReason ? ` · void ${m.voidReason}` : ''}
            </span>
          </button>
          {open === m.id && <MarketActions m={m} act={act} />}
        </div>
      ))}
    </div>
  );
}

function MarketActions({m, act}: {m: AdminMarketRow; act: Act}) {
  const [metric, setMetric] = useState('');
  const [finalValue, setFinalValue] = useState('');
  const [evidence, setEvidence] = useState('');
  const [reason, setReason] = useState('POST_REMOVED');
  const [note, setNote] = useState('');
  const base = `/api/admin/markets/${m.id}`;
  const finished = m.poolStatus === 'settled' || m.poolStatus === 'voided';
  const now = useNow(15_000);
  const closed = Date.parse(m.closeAt) <= now;

  return (
    <div className="grid gap-4 border-t border-white/10 px-4 py-4 text-xs sm:grid-cols-2">
      <div className="space-y-1 text-zinc-400 sm:col-span-2">
        <p>
          Source: <a className="text-[#CCFF00] underline" href={m.sourceUrl} target="_blank" rel="noopener noreferrer">{m.sourceUrl}</a>
        </p>
        <p>
          {m.metricKey} line {m.threshold} · latest {m.latestValue ?? 'none'} · closes {new Date(m.closeAt).toLocaleString()} · resolve by{' '}
          {new Date(m.resolveBy).toLocaleString()}
        </p>
        {m.finalValue && <p>Final value {m.finalValue} · evidence {m.evidenceUrl}</p>}
        {m.notes && <p className="rounded-lg border border-white/10 bg-zinc-950/60 p-2 text-zinc-300">{m.notes}</p>}
      </div>

      {m.status === 'draft' && (
        <button type="button" className={`${button} bg-[#CCFF00] text-zinc-950 w-fit`} onClick={() => act('Published.', () => api(`${base}/publish`, {method: 'POST'}))}>
          Publish
        </button>
      )}

      {!finished && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void act('Metric reading saved.', () => api(`${base}/metric`, {method: 'POST', body: {value: metric}}));
          }}
        >
          <p className="font-semibold text-zinc-300">Record a metric reading</p>
          <input className={input} inputMode="numeric" placeholder="Current value, e.g. 1340000" value={metric} onChange={(e) => setMetric(e.target.value)} />
          <div className="flex gap-2">
            <button type="submit" disabled={!metric} className={`${button} bg-zinc-100 text-zinc-950`}>Save reading</button>
            {m.platform === 'YOUTUBE' && (
              <button
                type="button"
                className={`${button} border border-white/15 text-zinc-100`}
                onClick={() => void act('Live count saved from YouTube.', () => api(`${base}/fetch`, {method: 'POST'}))}
              >
                Fetch from YouTube
              </button>
            )}
          </div>
        </form>
      )}

      {!finished && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void act('Resolved.', () => api(`${base}/resolve`, {method: 'POST', body: {finalValue, evidenceUrl: evidence}}));
          }}
        >
          <p className="font-semibold text-zinc-300">Resolve (after close)</p>
          <div className="flex gap-2">
            <input className={input} inputMode="numeric" placeholder="Final value at close" value={finalValue} onChange={(e) => setFinalValue(e.target.value)} />
            {m.platform === 'YOUTUBE' && (
              <button
                type="button"
                className={`${button} shrink-0 border border-white/15 text-zinc-100`}
                onClick={() =>
                  void act('Final count read from YouTube. Check it, add evidence, then resolve.', async () => {
                    const r = await api<{value: string}>(`${base}/fetch`, {method: 'POST'});
                    setFinalValue(r.value);
                  })
                }
              >
                Use YouTube count
              </button>
            )}
          </div>
          <input className={input} placeholder="Evidence URL (https, e.g. screenshot)" value={evidence} onChange={(e) => setEvidence(e.target.value)} />
          <p className="text-zinc-500">
            {finalValue && /^\d+$/.test(finalValue)
              ? `Outcome will be ${BigInt(finalValue) >= BigInt(m.threshold) ? 'YES' : 'NO'} (line ${m.threshold}). One-sided pools void instead.`
              : 'The outcome is computed from the value. You cannot pick YES or NO.'}
          </p>
          <button type="submit" disabled={!closed || !finalValue || !evidence} className={`${button} bg-[#CCFF00] text-zinc-950`}>
            {closed ? 'Resolve' : 'Not closed yet'}
          </button>
        </form>
      )}

      {!finished && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!window.confirm('Void this market and refund everyone?')) return;
            void act('Voided and refunded.', () => api(`${base}/void`, {method: 'POST', body: {reason, note}}));
          }}
        >
          <p className="font-semibold text-zinc-300">Void and refund everyone</p>
          <select className={input} value={reason} onChange={(e) => setReason(e.target.value)}>
            <option value="POST_REMOVED">Post removed or private</option>
            <option value="MANIPULATION">Manipulation</option>
            <option value="MANUAL">Other</option>
          </select>
          <input className={input} placeholder="Note (required for the audit log)" value={note} onChange={(e) => setNote(e.target.value)} />
          <button type="submit" disabled={!note.trim()} className={`${button} bg-[#EF4444] text-zinc-950`}>Void</button>
        </form>
      )}
    </div>
  );
}

// ---------- AI drafts ----------

const EXAMPLES = [
  "MrBeast's newest video: views by tomorrow 8pm ET",
  'https://www.youtube.com/watch?v=... likes in 24 hours',
  '3 markets on trending gaming videos from the last 24 hours',
];

function AgentDrafts({onReview, reload}: {onReview: () => void; reload: () => Promise<void>}) {
  const [prompt, setPrompt] = useState('');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<{summary: string; drafts: {marketId: string; question: string}[]} | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunning(true);
    setError(null);
    setResult(null);
    try {
      setResult(await api('/api/admin/agent', {method: 'POST', body: {prompt}}));
      await reload();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-4">
      <p className="text-xs text-zinc-400">
        Describe the market you want. The agent finds the post, reads its live count, picks a fair line and timing, and saves
        drafts. Nothing goes live until you publish it under Markets.
      </p>
      <form onSubmit={run} className="space-y-2">
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          rows={3}
          maxLength={2000}
          placeholder={EXAMPLES[0]}
          className="w-full rounded-lg border border-white/15 bg-zinc-900 p-3 text-sm text-zinc-100 focus:border-[#CCFF00] focus:outline-none"
        />
        <div className="flex flex-wrap gap-1.5">
          {EXAMPLES.map((ex) => (
            <button key={ex} type="button" onClick={() => setPrompt(ex)} className="rounded-md border border-white/10 px-2 py-1 text-[11px] text-zinc-400 hover:text-zinc-100 cursor-pointer">
              {ex}
            </button>
          ))}
        </div>
        <button type="submit" disabled={running || prompt.trim().length < 3} className={`${button} bg-[#CCFF00] text-zinc-950 min-h-[44px] px-5`}>
          {running ? 'Working... (up to a minute)' : 'Draft markets'}
        </button>
      </form>

      {error && <p role="status" className="rounded-lg border border-[#EF4444]/40 px-3 py-2 text-xs font-semibold text-[#EF4444]">{error}</p>}

      {result && (
        <div className="space-y-3 rounded-xl border border-white/10 bg-zinc-900/60 p-4 text-sm">
          <p className="whitespace-pre-wrap text-zinc-200">{result.summary}</p>
          {result.drafts.length > 0 && (
            <>
              <ul className="list-disc space-y-1 pl-5 text-zinc-300">
                {result.drafts.map((d) => <li key={d.marketId}>{d.question}</li>)}
              </ul>
              <button type="button" onClick={onReview} className={`${button} bg-zinc-100 text-zinc-950`}>
                Review and publish ({result.drafts.length})
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ---------- create ----------

const PLATFORMS = Object.keys(PLATFORM_METRICS) as Platform[];

function localInput(d: Date) {
  const off = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - off).toISOString().slice(0, 16);
}

function CreateMarket({act, onDone}: {act: Act; onDone: () => void}) {
  const [f, setF] = useState(() => ({
    platform: 'TIKTOK' as Platform,
    metricKey: 'VIEWS' as MetricKey,
    sourceUrl: '',
    creatorHandle: '',
    threshold: '',
    baselineValue: '',
    closeAt: localInput(new Date(Date.now() + 24 * 3_600_000)),
    resolveBy: localInput(new Date(Date.now() + 26 * 3_600_000)),
    category: '',
    mediaUrl: '',
    poolType: 'STANDARD' as 'STANDARD' | 'CREATOR_BOOSTED',
    seedGems: '',
    seedSponsor: '',
    marketCreatorAccount: '',
    postCreatorAccount: '',
    publish: false,
  }));
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({...p, [k]: v}));

  const {draft, problems} = useMemo(() => {
    const whole = (s: string) => (/^\d+$/.test(s.replace(/[,_\s]/g, '')) ? BigInt(s.replace(/[,_\s]/g, '')) : -1n);
    const d: MarketDraft = {
      platform: f.platform,
      metricKey: f.metricKey,
      sourceUrl: f.sourceUrl,
      creatorHandle: f.creatorHandle,
      threshold: whole(f.threshold),
      baselineValue: whole(f.baselineValue),
      opensAt: new Date(),
      closeAt: new Date(f.closeAt),
      resolveBy: new Date(f.resolveBy),
      poolType: f.poolType,
      seed: f.seedGems ? 1n : 0n, // presence only; the server parses the amount
      seedSponsor: f.seedSponsor || undefined,
      marketCreatorAccount: f.marketCreatorAccount || undefined,
      postCreatorAccount: f.postCreatorAccount || undefined,
    };
    const errs = validateMarketDraft(d);
    if (d.threshold < 0n) errs.unshift('Threshold must be a whole number.');
    if (d.baselineValue < 0n) errs.unshift('Current value must be a whole number.');
    return {draft: d, problems: errs};
  }, [f]);

  const field = (label: string, el: React.ReactNode, hint?: string) => (
    <label className="block space-y-1 text-xs">
      <span className="font-semibold text-zinc-300">{label}</span>
      {el}
      {hint && <span className="block text-zinc-500">{hint}</span>}
    </label>
  );

  return (
    <form
      className="grid max-w-3xl gap-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        void act(f.publish ? 'Market created and published.' : 'Draft created.', async () => {
          await api('/api/admin/markets', {
            method: 'POST',
            body: {...f, closeAt: new Date(f.closeAt).toISOString(), resolveBy: new Date(f.resolveBy).toISOString()},
          });
          onDone();
        });
      }}
    >
      {field(
        'Platform',
        <select
          className={input}
          value={f.platform}
          onChange={(e) => {
            const p = e.target.value as Platform;
            setF((prev) => ({...prev, platform: p, metricKey: PLATFORM_METRICS[p][0]}));
          }}
        >
          {PLATFORMS.map((p) => <option key={p}>{p}</option>)}
        </select>
      )}
      {field(
        'Metric',
        <select className={input} value={f.metricKey} onChange={(e) => set('metricKey', e.target.value as MetricKey)}>
          {PLATFORM_METRICS[f.platform].map((m) => <option key={m}>{m}</option>)}
        </select>
      )}
      {field('Post URL', <input className={input} value={f.sourceUrl} onChange={(e) => set('sourceUrl', e.target.value)} placeholder="https://www.tiktok.com/@creator/video/..." />)}
      {field('Creator handle', <input className={input} value={f.creatorHandle} onChange={(e) => set('creatorHandle', e.target.value)} placeholder="@creator" />)}
      {field('Line (YES if the count reaches this)', <input className={input} inputMode="numeric" value={f.threshold} onChange={(e) => set('threshold', e.target.value)} placeholder="2000000" />)}
      {field('Current count', <input className={input} inputMode="numeric" value={f.baselineValue} onChange={(e) => set('baselineValue', e.target.value)} placeholder="1340000" />, 'Read it off the post right now.')}
      {field('Closes', <input type="datetime-local" className={input} value={f.closeAt} onChange={(e) => set('closeAt', e.target.value)} />)}
      {field('Resolve by', <input type="datetime-local" className={input} value={f.resolveBy} onChange={(e) => set('resolveBy', e.target.value)} />)}
      {field('Category (optional)', <input className={input} value={f.category} onChange={(e) => set('category', e.target.value)} placeholder="Creators" />)}
      {field('Cover image URL (optional, https)', <input className={input} value={f.mediaUrl} onChange={(e) => set('mediaUrl', e.target.value)} />)}
      {field(
        'Pool type',
        <select className={input} value={f.poolType} onChange={(e) => set('poolType', e.target.value as typeof f.poolType)}>
          <option value="STANDARD">Standard (protocol fee only)</option>
          <option value="CREATOR_BOOSTED">Creator boosted (creator fees, optional seed)</option>
        </select>
      )}
      {f.poolType === 'CREATOR_BOOSTED' && (
        <>
          {field('Market creator account', <input className={input} value={f.marketCreatorAccount} onChange={(e) => set('marketCreatorAccount', e.target.value)} placeholder="creator:handle" />)}
          {field('Post creator account', <input className={input} value={f.postCreatorAccount} onChange={(e) => set('postCreatorAccount', e.target.value)} placeholder="creator:handle" />)}
          {field('Seed (Gems, optional)', <input className={input} inputMode="decimal" value={f.seedGems} onChange={(e) => set('seedGems', e.target.value)} />)}
          {field('Seed sponsor account', <input className={input} value={f.seedSponsor} onChange={(e) => set('seedSponsor', e.target.value)} placeholder="sponsor:810" />)}
        </>
      )}

      <div className="space-y-2 rounded-xl border border-white/10 bg-zinc-900/60 p-4 text-xs sm:col-span-2">
        <p className="font-semibold text-zinc-300">Question users will see</p>
        <p className="text-sm text-zinc-100">
          {problems.length === 0 ? buildQuestion(draft) : 'Fill in the fields to preview the question.'}
        </p>
        {problems.length > 0 && (
          <ul className="list-disc pl-5 text-[#EF4444]">
            {problems.map((p) => <li key={p}>{p}</li>)}
          </ul>
        )}
      </div>

      <label className="flex items-center gap-2 text-xs sm:col-span-2">
        <input type="checkbox" checked={f.publish} onChange={(e) => set('publish', e.target.checked)} />
        Publish immediately (otherwise saved as a draft)
      </label>
      <button type="submit" disabled={problems.length > 0} className={`${button} bg-[#CCFF00] text-zinc-950 w-fit min-h-[44px] px-5`}>
        {f.publish ? 'Create and publish' : 'Create draft'}
      </button>
    </form>
  );
}

// ---------- fees ----------

function Fees({act}: {act: Act}) {
  const [rates, setRates] = useState({protocolBps: '', marketCreatorBps: '', postCreatorBps: ''});
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    api<{rates: typeof rates}>('/api/admin/fees')
      .then((r) => {
        setRates(r.rates);
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
  }, []);

  const pct = (bps: string) => (/^\d+$/.test(bps) ? `${(Number(bps) / 100).toFixed(2)}%` : '—');
  const row = (key: keyof typeof rates, label: string) => (
    <label className="flex items-center justify-between gap-3 text-xs">
      <span className="text-zinc-300">{label}</span>
      <span className="flex items-center gap-2">
        <input className={`${input} w-28`} inputMode="numeric" value={rates[key]} onChange={(e) => setRates((r) => ({...r, [key]: e.target.value}))} />
        <span className="w-14 text-right font-mono text-zinc-400">{pct(rates[key])}</span>
      </span>
    </label>
  );

  if (!loaded) return <p className="text-sm text-zinc-400">Loading...</p>;
  return (
    <form
      className="max-w-md space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!window.confirm('Change fees for every pool that closes from now on?')) return;
        void act('Fees updated.', () => api('/api/admin/fees', {method: 'POST', body: rates}));
      }}
    >
      <p className="text-xs text-zinc-400">
        Basis points (100 = 1%), taken off each winner&apos;s payout. Creator fees apply to creator-boosted pools only. Changes apply to
        pools that close after now. Superadmins only.
      </p>
      {row('protocolBps', 'Protocol')}
      {row('marketCreatorBps', 'Market creator')}
      {row('postCreatorBps', 'Post creator')}
      <button type="submit" className={`${button} bg-[#CCFF00] text-zinc-950`}>Save fees</button>
    </form>
  );
}

// ---------- audit ----------

function Audit() {
  const [rows, setRows] = useState<AuditRow[] | null>(null);
  useEffect(() => {
    api<{entries: AuditRow[]}>('/api/admin/audit')
      .then((r) => setRows(r.entries))
      .catch(() => setRows([]));
  }, []);
  if (!rows) return <p className="text-sm text-zinc-400">Loading...</p>;
  if (rows.length === 0) return <p className="text-sm text-zinc-400">No entries yet.</p>;
  return (
    <div className="divide-y divide-white/10 rounded-xl border border-white/10 font-mono text-[11px]">
      {rows.map((r) => (
        <div key={r.id} className="grid gap-1 px-3 py-2 sm:grid-cols-[170px_120px_140px_1fr]">
          <span className="text-zinc-500">{new Date(r.at).toLocaleString()}</span>
          <span className="text-zinc-300">{r.actor ?? 'system'}</span>
          <span className="text-[#CCFF00]">{r.action}</span>
          <span className="break-all text-zinc-400">{JSON.stringify(r.details)}</span>
        </div>
      ))}
    </div>
  );
}
