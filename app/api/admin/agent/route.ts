import Anthropic from '@anthropic-ai/sdk';
import {NextResponse} from 'next/server';
import {runMarketAgent} from '@/lib/agent/market-agent';
import {requireAdmin} from '@/lib/auth';
import {audit, db} from '@/lib/db';
import {jsonBody, route, str} from '@/lib/http';

export const dynamic = 'force-dynamic';
// Research + several model turns; allow up to 5 minutes.
export const maxDuration = 300;

/**
 * POST /api/admin/agent  {prompt}
 * Runs the market agent. It only saves drafts; an admin reviews and publishes them.
 */
export const POST = route(async (req: Request) => {
  const sql = db();
  const admin = await requireAdmin(sql, req);
  const prompt = str(await jsonBody(req), 'prompt', {max: 2000});

  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json(
      {error: {code: 'NOT_CONFIGURED', message: 'The market agent is not configured (ANTHROPIC_API_KEY).'}},
      {status: 503}
    );
  }

  try {
    const result = await runMarketAgent(prompt, {sql, actorId: admin.id});
    await audit(sql, {
      actorId: admin.id,
      action: 'agent.run',
      details: {prompt, drafts: result.drafts.map((d) => d.marketId), stopReason: result.stopReason},
    });
    return NextResponse.json(result);
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) {
      return NextResponse.json({error: {code: 'RATE_LIMITED', message: 'The AI is busy. Try again in a minute.'}}, {status: 429});
    }
    if (e instanceof Anthropic.APIError) {
      console.error('market agent API error', e.status, e.message);
      return NextResponse.json({error: {code: 'AGENT_ERROR', message: 'The AI request failed. Try again.'}}, {status: 502});
    }
    throw e;
  }
});
