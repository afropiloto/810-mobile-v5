import {randomUUID} from 'node:crypto';
import {EngineError, type Currency} from '@/lib/engine';
import type {Tx} from './client';

export interface LedgerLine {
  account: string;
  amount: bigint;
}

export const userAccount = (userId: string) => `user:${userId}`;
export const poolAccount = (poolId: string) => `pool:${poolId}`;
export const PROTOCOL_ACCOUNT = 'protocol';
export const FAUCET_ACCOUNT = 'faucet';

/**
 * Post a balanced set of ledger lines in the current transaction and update cached
 * wallet balances for user accounts. The DB rejects unbalanced txns at commit and
 * negative wallets immediately.
 */
export async function postLedger(
  tx: Tx,
  params: {currency: Currency; kind: string; refId?: string; lines: LedgerLine[]; txnId?: string}
): Promise<string> {
  const txnId = params.txnId ?? randomUUID();
  const lines = params.lines.filter((l) => l.amount !== 0n);
  const sum = lines.reduce((a, l) => a + l.amount, 0n);
  if (sum !== 0n) {
    throw new EngineError('RECONCILIATION_FAILED', `Unbalanced ledger txn (${sum}).`);
  }
  for (const l of lines) {
    await tx`
      insert into ledger_entries (txn_id, account, currency, amount, kind, ref_id)
      values (${txnId}, ${l.account}, ${params.currency}, ${l.amount}, ${params.kind}, ${params.refId ?? null})`;
    if (l.account.startsWith('user:')) {
      const userId = l.account.slice(5);
      if (l.amount > 0n) {
        await tx`
          insert into wallets (user_id, currency, balance)
          values (${userId}, ${params.currency}, ${l.amount})
          on conflict (user_id, currency) do update set balance = wallets.balance + excluded.balance`;
      } else {
        // Debit with a guarded UPDATE: a missing wallet or a short balance changes no row.
        const rows = await tx`
          update wallets set balance = balance + ${l.amount}
           where user_id = ${userId} and currency = ${params.currency} and balance + ${l.amount} >= 0
          returning balance`;
        if (rows.length === 0) throw new EngineError('INSUFFICIENT_FUNDS', 'Not enough balance.');
      }
    }
  }
  return txnId;
}
