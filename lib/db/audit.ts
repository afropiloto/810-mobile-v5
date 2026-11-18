import type {Sql, Tx} from './client';

export async function audit(
  sql: Sql | Tx,
  params: {actorId: string | null; action: string; targetId?: string; details?: Record<string, unknown>}
) {
  const details = JSON.parse(
    JSON.stringify(params.details ?? {}, (_k, v) => (typeof v === 'bigint' ? v.toString() : v))
  );
  await sql`
    insert into audit_log (actor_id, action, target_id, details)
    values (${params.actorId}, ${params.action}, ${params.targetId ?? null}, ${sql.json(details)})`;
}
