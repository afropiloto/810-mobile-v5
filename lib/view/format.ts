import {EngineError, formatCoins, parseCoins} from '@/lib/engine';

/** Micro-units to a Gems label: whole Gems without decimals, otherwise two (floored). */
export function formatGems(micro: bigint): string {
  const s = formatCoins(micro, 2);
  return s.endsWith('.00') ? s.slice(0, -3) : s;
}

export function formatSignedGems(micro: bigint): string {
  return micro > 0n ? `+${formatGems(micro)}` : formatGems(micro);
}

/** User-typed amount ("25", "12.5") to micro-units, or null if it is not a valid amount. */
export function parseGemsInput(input: string): bigint | null {
  try {
    return parseCoins(input);
  } catch (e) {
    if (e instanceof EngineError) return null;
    throw e;
  }
}

/** a / b as a whole percentage 0..100 (floored). 0 when b is 0. */
export function pct(a: bigint, b: bigint): number {
  if (b <= 0n) return 0;
  const v = (a * 100n) / b;
  return Number(v > 100n ? 100n : v);
}

/** "3h 04m", "12:09", or "Closed" for a close time relative to now. */
export function formatCountdown(closeAtIso: string, nowMs: number): string {
  const total = Math.floor((Date.parse(closeAtIso) - nowMs) / 1000);
  if (total <= 0) return 'Closed';
  const days = Math.floor(total / 86_400);
  const hrs = Math.floor((total % 86_400) / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (v: number) => String(v).padStart(2, '0');
  if (days > 0) return `${days}d ${pad(hrs)}h`;
  if (hrs > 0) return `${hrs}h ${pad(mins)}m`;
  return `${pad(mins)}:${pad(secs)}`;
}

/** "just now", "5m ago", "3h ago", "2d ago" */
export function formatTimeAgo(iso: string, nowMs: number): string {
  const s = Math.max(0, Math.floor((nowMs - Date.parse(iso)) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86_400)}d ago`;
}
