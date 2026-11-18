/**
 * Market agent: turns an admin's prompt into metric-anchored market DRAFTS.
 * It researches the post (YouTube search and live counts), proposes a fair line and
 * timing, checks the draft against the same rules as the manual form, and saves drafts.
 * It never publishes: an admin reviews and publishes in /admin.
 */
import Anthropic from '@anthropic-ai/sdk';
import {betaZodTool} from '@anthropic-ai/sdk/helpers/beta/zod';
import {z} from 'zod';
import {createMarket, type Sql} from '@/lib/db';
import {PLATFORM_METRICS, buildCriteria, buildQuestion, validateMarketDraft, type MarketDraft} from '@/lib/markets';
import {youtubeSearch, youtubeVideoDetails, youtubeVideoId} from '@/lib/metrics/youtube';

export const MARKET_AGENT_MODEL = 'claude-opus-5-5';
const MAX_DRAFTS_PER_RUN = 5;

const SYSTEM_PROMPT = `You create draft prediction markets for 810, a play-money app where people call YES or NO on whether a public social post reaches a metric by a deadline.

Every market is metric-anchored: one post URL, one metric (VIEWS, LIKES, SHARES, SAVES, COMMENTS or PEAK_VIEWERS), a threshold (the line), and a close time. YES wins if the post's public count is at or above the line at close. The question text is generated from these fields; you never write it yourself.

How to work:
- Find the exact post. If the admin gave a URL, use it. Otherwise search YouTube. Prefer recent, fast-growing videos from the creator or topic the admin named.
- Read the live counts with the tools. Never invent or estimate a current count. The baseline_value must be the latest reading you got from a tool.
- Only YouTube counts can be read automatically, and only VIEWS, LIKES and COMMENTS. For TikTok, Instagram, Twitch or X, draft a market only if the admin's prompt states the current count; otherwise stop and say what is missing.
- Choose a fair line: project the count at close from its current growth (views_per_hour, and the fact that growth slows as a video ages), then set the line near that projection so YES and NO both feel live. Round to a clean number (e.g. 2,500,000 not 2,487,113). The line must be above the current count.
- Timing: close between 1 hour and 7 days from now (default 24 hours unless the admin says otherwise). resolve_by is 2 hours after close unless the admin says otherwise.
- Category: a short label such as Creators, Gaming, Music, Sports, Athletes, Brands or Events.
- Use the video thumbnail as media_url when you have one.
- Always call preview_market first and fix every problem it reports before save_draft.
- Save at most ${MAX_DRAFTS_PER_RUN} drafts per run, and only as many as the admin asked for (one if they did not say).
- In save_draft's rationale, state the reading you used and when, the growth rate, the projected value at close and why the line is fair, in two to four sentences.

Finish with a short summary for the admin: one line per draft with the question and the line, plus anything they should double-check before publishing. If you could not draft a market, say exactly why.`;

const draftSchema = z.object({
  platform: z.enum(['TIKTOK', 'INSTAGRAM', 'YOUTUBE', 'TWITCH', 'X']),
  source_url: z.string().describe('The post URL, https.'),
  creator_handle: z.string().describe('Creator handle, e.g. @mrbeast'),
  metric: z.enum(['VIEWS', 'LIKES', 'SHARES', 'SAVES', 'COMMENTS', 'PEAK_VIEWERS']),
  threshold: z.number().int().positive().describe('The line: YES if the count is at least this at close.'),
  baseline_value: z.number().int().nonnegative().describe('The latest count read from a tool.'),
  close_at: z.string().describe('ISO 8601 close time, e.g. 2026-11-19T20:00:00Z'),
  resolve_by: z.string().describe('ISO 8601 time by which the market must be resolved.'),
  category: z.string().max(40).optional(),
  media_url: z.string().optional().describe('Cover image URL (https), e.g. the video thumbnail.'),
});
type DraftInput = z.infer<typeof draftSchema>;

function toMarketDraft(d: DraftInput, now: Date, notes?: string): MarketDraft {
  return {
    platform: d.platform,
    sourceUrl: d.source_url,
    creatorHandle: d.creator_handle,
    metricKey: d.metric,
    threshold: BigInt(d.threshold),
    baselineValue: BigInt(d.baseline_value),
    opensAt: now,
    closeAt: new Date(d.close_at),
    resolveBy: new Date(d.resolve_by),
    poolType: 'STANDARD',
    category: d.category,
    mediaUrl: d.media_url?.startsWith('https://') ? d.media_url : undefined,
    notes,
  };
}

function check(d: DraftInput, now: Date): {problems: string[]; draft: MarketDraft} {
  const draft = toMarketDraft(d, now);
  const problems: string[] = [];
  if (Number.isNaN(draft.closeAt.getTime())) problems.push('close_at is not a valid ISO time.');
  if (Number.isNaN(draft.resolveBy.getTime())) problems.push('resolve_by is not a valid ISO time.');
  if (!problems.length) problems.push(...validateMarketDraft(draft));
  if (draft.closeAt.getTime() - now.getTime() > 7 * 24 * 3_600_000) problems.push('Close must be within 7 days for the beta.');
  return {problems, draft};
}

export interface MarketAgentDeps {
  sql: Sql;
  actorId: string;
  now?: Date;
  search?: typeof youtubeSearch;
  details?: typeof youtubeVideoDetails;
}

export interface SavedDraft {
  marketId: string;
  question: string;
}

/** The agent's tools. Exported so they can be tested without calling the model. */
export function buildMarketAgentTools(deps: MarketAgentDeps, saved: SavedDraft[]) {
  const now = deps.now ?? new Date();
  const search = deps.search ?? youtubeSearch;
  const details = deps.details ?? youtubeVideoDetails;

  const searchYoutube = betaZodTool({
    name: 'search_youtube',
    description:
      'Search public YouTube videos and return each with title, channel, publish time, live views/likes/comments and views_per_hour. ' +
      'Use order=date or a published_within_hours window to find fresh videos; order=viewCount for the biggest.',
    inputSchema: z.object({
      query: z.string().min(2),
      max_results: z.number().int().min(1).max(10).default(5),
      order: z.enum(['relevance', 'date', 'viewCount']).default('relevance'),
      published_within_hours: z.number().int().min(1).max(24 * 30).optional(),
    }),
    run: async (i) =>
      JSON.stringify(
        await search(
          {query: i.query, maxResults: i.max_results, order: i.order, publishedWithinHours: i.published_within_hours},
          {now}
        )
      ),
  });

  const getYoutubeVideo = betaZodTool({
    name: 'get_youtube_video',
    description:
      'Live details for one YouTube video URL: title, channel and channel handle, publish time, views, likes, comments, views_per_hour, thumbnail. Use the returned counts as the baseline.',
    inputSchema: z.object({url: z.string()}),
    run: async ({url}) => {
      const id = youtubeVideoId(url);
      if (!id) return 'Error: not a YouTube video URL.';
      const [v] = await details([id], {now, withHandles: true});
      return v ? JSON.stringify(v) : 'Error: video not found (deleted or private).';
    },
  });

  const previewMarket = betaZodTool({
    name: 'preview_market',
    description:
      'Check a draft against the market rules and show the exact question and resolution text users will see. Returns problems to fix, if any. Does not save.',
    inputSchema: draftSchema,
    run: async (d) => {
      const {problems, draft} = check(d, now);
      return JSON.stringify(
        problems.length
          ? {ok: false, problems, metrics_allowed_for_platform: PLATFORM_METRICS[d.platform]}
          : {ok: true, question: buildQuestion(draft), criteria: buildCriteria(draft)}
      );
    },
  });

  const saveDraft = betaZodTool({
    name: 'save_draft',
    description:
      'Save a validated draft market for an admin to review. It is NOT published. Call preview_market first. Include a short rationale for the line and timing.',
    inputSchema: draftSchema.extend({rationale: z.string().min(20).max(1200)}),
    run: async ({rationale, ...d}) => {
      if (saved.length >= MAX_DRAFTS_PER_RUN) return `Error: draft limit of ${MAX_DRAFTS_PER_RUN} per run reached.`;
      const {problems} = check(d, now);
      if (problems.length) return JSON.stringify({ok: false, problems});
      const draft = toMarketDraft(d, now, `Market agent: ${rationale}`);
      const {marketId} = await createMarket(deps.sql, draft, deps.actorId, {publish: false});
      const question = buildQuestion(draft);
      saved.push({marketId, question});
      return JSON.stringify({ok: true, marketId, question, status: 'draft (an admin must publish it)'});
    },
  });

  return [searchYoutube, getYoutubeVideo, previewMarket, saveDraft];
}

export interface MarketAgentResult {
  summary: string;
  drafts: SavedDraft[];
  stopReason: string | null;
}

export async function runMarketAgent(
  prompt: string,
  deps: MarketAgentDeps,
  client: Anthropic = new Anthropic()
): Promise<MarketAgentResult> {
  const now = deps.now ?? new Date();
  const saved: SavedDraft[] = [];

  const final = await client.beta.messages.toolRunner({
    model: MARKET_AGENT_MODEL,
    max_tokens: 16000,
    output_config: {effort: 'medium'},
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    max_iterations: 14,
    system: SYSTEM_PROMPT,
    tools: buildMarketAgentTools({...deps, now}, saved),
    messages: [
      {
        role: 'user',
        content: `Current time: ${now.toISOString()} (UTC).\n\nAdmin request:\n${prompt}`,
      },
    ],
  });

  const text = final.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('\n')
    .trim();

  let summary = text;
  if (final.stop_reason === 'refusal') summary = 'The model declined this request. Rephrase it and try again.';
  else if (!summary) summary = saved.length ? 'Drafts saved.' : 'The agent stopped without a summary.';

  return {summary, drafts: saved, stopReason: final.stop_reason ?? null};
}
