import {EngineError} from '@/lib/engine';
import type {Sql} from './client';
import {FAUCET_ACCOUNT, postLedger, userAccount} from './ledger';

export interface DailyClaimConfig {
  /** Base daily amount, micro-units. */
  baseAmount: bigint;
  /** Extra per consecutive day, micro-units, capped by maxBonusDays. */
  streakBonus: bigint;
  maxBonusDays: number;
  timeZone: string;
}

export const DEFAULT_DAILY_CLAIM: DailyClaimConfig = {
  baseAmount: 100_000_000n, // 100 Gems
  streakBonus: 10_000_000n, // +10 Gems per streak day
  maxBonusDays: 6,
  timeZone: 'America/New_York',
};

/** What a claim pays on the given streak day (1 = first day). */
export function dailyAmount(streak: number, cfg: DailyClaimConfig = DEFAULT_DAILY_CLAIM): bigint {
  return cfg.baseAmount + cfg.streakBonus * BigInt(Math.min(Math.max(streak, 1) - 1, cfg.maxBonusDays));
}

/**
 * Claim today's free Gems. One claim per calendar day in `timeZone`; missing a day
 * resets the streak. Safe under concurrent requests (primary key on user + date).
 */
export async function claimDaily(sql: Sql, userId: string, cfg: DailyClaimConfig = DEFAULT_DAILY_CLAIM) {
  return sql.begin(async (tx) => {
    const [{today}] = await tx<{today: string}[]>`
      select (now() at time zone ${cfg.timeZone})::date::text as today`;
    const [prev] = await tx<{streak: number}[]>`
      select streak from daily_claims where user_id = ${userId} and claim_date = ${today}::date - 1`;
    const streak = (prev?.streak ?? 0) + 1;
    const amount = dailyAmount(streak, cfg);

    const inserted = await tx`
      insert into daily_claims (user_id, claim_date, streak, amount)
      values (${userId}, ${today}::date, ${streak}, ${amount})
      on conflict do nothing returning user_id`;
    if (inserted.length === 0) throw new EngineError('ALREADY_CLAIMED', 'Already claimed today.');

    await postLedger(tx, {
      currency: 'GEMS',
      kind: 'DAILY_CLAIM',
      lines: [
        {account: FAUCET_ACCOUNT, amount: -amount},
        {account: userAccount(userId), amount},
      ],
    });
    return {claimDate: today, streak, amount};
  });
}
