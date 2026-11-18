import {ApiError, api} from '@/lib/api-client';
import {authHandlers, onAuthChange} from '@/lib/auth-client';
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

async function fetchMe(): Promise<MeView> {
  try {
    return (await api<{me: MeView}>('/api/me')).me;
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return GUEST;
    throw e;
  }
}

/** Beta data source: everything comes from the 810 API. */
export const apiSource: DataSource = {
  refreshMs: 10_000,

  async listMarkets() {
    return (await api<{markets: MarketView[]}>('/api/markets')).markets;
  },

  getMe: fetchMe,

  async listPositions() {
    try {
      return (await api<{positions: PositionView[]}>('/api/me/positions')).positions;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return [];
      throw e;
    }
  },

  async getLeaderboard() {
    return api<LeaderboardView>('/api/leaderboard');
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
      const {me, claimed} = await api<{me: MeView; claimed: string}>('/api/me/daily-claim', {method: 'POST'});
      return {ok: true, data: me, message: `+${claimed} Gems claimed.`};
    } catch (e) {
      return {ok: false, message: messageOf(e)};
    }
  },

  async signIn() {
    const auth = authHandlers();
    if (!auth) return {ok: false, message: 'Sign-in is not available yet.'};
    if (!(await auth.login())) return {ok: false, message: 'Sign-in cancelled.'};
    try {
      const me = await fetchMe();
      return {ok: true, data: me, message: `Signed in as @${me.handle}.`};
    } catch (e) {
      return {ok: false, message: messageOf(e)};
    }
  },

  async signOut() {
    await authHandlers()?.logout();
  },

  async updateHandle(handle) {
    try {
      const {me} = await api<{me: MeView}>('/api/me', {method: 'PATCH', body: {handle}});
      return {ok: true, data: me, message: `You are now @${me.handle}.`};
    } catch (e) {
      return {ok: false, message: messageOf(e)};
    }
  },

  async deleteAccount() {
    try {
      await api('/api/me', {method: 'DELETE'});
      await authHandlers()?.logout();
      return {ok: true, data: null, message: 'Your account was deleted.'};
    } catch (e) {
      return {ok: false, message: messageOf(e)};
    }
  },

  onAuthChange,
};
