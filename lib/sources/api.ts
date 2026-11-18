import {ApiError, api} from '@/lib/api-client';
import type {DataSource} from '@/lib/view/source';
import type {LeaderboardView, MarketView, MeView, PositionView} from '@/lib/view/types';

const GUEST: MeView = {
  signedIn: false,
  handle: null,
  gemsDisplay: '0',
  gemsMicro: '0',
  daily: {available: false, streak: 0, nextAmountDisplay: '0'},
};

function messageOf(e: unknown): string {
  return e instanceof ApiError ? e.message : 'Network error. Try again.';
}

/** Beta data source: everything comes from the 810 API. */
export const apiSource: DataSource = {
  refreshMs: 10_000,

  async listMarkets() {
    const r = await api<{markets: MarketView[]}>('/api/markets');
    return r.markets;
  },

  async getMe() {
    try {
      return (await api<{me: MeView}>('/api/me')).me;
    } catch (e) {
      if (e instanceof ApiError && e.status !== 401 && e.status !== 404) throw e;
      return GUEST;
    }
  },

  async listPositions() {
    try {
      return (await api<{positions: PositionView[]}>('/api/me/positions')).positions;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 404)) return [];
      throw e;
    }
  },

  async getLeaderboard() {
    try {
      return await api<LeaderboardView>('/api/leaderboard');
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return {top: [], bottom: []};
      throw e;
    }
  },

  async placeStake(input) {
    try {
      const data = await api<{me: MeView; market: MarketView}>('/api/stakes', {
        method: 'POST',
        body: {...input, idempotencyKey: crypto.randomUUID()},
      });
      return {ok: true, data, message: `Locked in ${input.amount} Gems on ${input.side}.`};
    } catch (e) {
      return {ok: false, message: messageOf(e)};
    }
  },

  async claimDaily() {
    try {
      const {me} = await api<{me: MeView}>('/api/me/daily-claim', {method: 'POST'});
      return {ok: true, data: me, message: 'Daily Gems claimed.'};
    } catch (e) {
      return {ok: false, message: messageOf(e)};
    }
  },

  async signIn() {
    // Wired to Privy (Apple, Google, email) once the Privy app keys are configured.
    return {ok: false, message: 'Sign-in is coming soon.'};
  },

  async signOut() {},
};
