'use client';

import {createContext, useContext, type ReactNode} from 'react';
import type {
  ActionResult,
  CommentView,
  LeaderboardView,
  MarketView,
  MeView,
  PositionView,
  Side,
} from './types';

/**
 * Where the screens get their data. The beta passes the API-backed source
 * (lib/sources/api.ts); the investor demo passes its own sample-data source.
 * This is the only thing that differs between the two builds.
 */
export interface DataSource {
  listMarkets(): Promise<MarketView[]>;
  getMe(): Promise<MeView>;
  listPositions(): Promise<PositionView[]>;
  getLeaderboard(): Promise<LeaderboardView>;
  placeStake(input: {marketId: string; side: Side; amount: string}): Promise<
    ActionResult<{me: MeView; market: MarketView}>
  >;
  claimDaily(): Promise<ActionResult<MeView>>;
  signIn(): Promise<ActionResult<MeView>>;
  signOut(): Promise<void>;
  updateHandle(handle: string): Promise<ActionResult<MeView>>;
  /** Permanently deletes the account (App Store requires this in-app). */
  deleteAccount(): Promise<ActionResult<null>>;
  /** Optional: called when the signed-in state changes outside the app (e.g. session restored). */
  onAuthChange?(fn: () => void): () => void;
  /** Optional: omit to hide comments in the UI. */
  comments?: {
    list(marketId: string): Promise<CommentView[]>;
    add(marketId: string, text: string, stance: Side | null): Promise<ActionResult<CommentView>>;
  };
  /** How often the app refreshes markets, in ms. */
  refreshMs: number;
}

const DataSourceContext = createContext<DataSource | null>(null);

export function DataSourceProvider({source, children}: {source: DataSource; children: ReactNode}) {
  return <DataSourceContext.Provider value={source}>{children}</DataSourceContext.Provider>;
}

export function useDataSource(): DataSource {
  const source = useContext(DataSourceContext);
  if (!source) throw new Error('useDataSource must be used inside <DataSourceProvider>.');
  return source;
}
