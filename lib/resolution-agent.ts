import {GoogleGenAI} from '@google/genai';
import {assertSafePublicHttpUrl} from './feed-controller';
import type {AttentionMarket} from './parimutuel';

export type AiVerdictOutcome = 'YES' | 'NO' | 'INCONCLUSIVE';
export type AiVerdictConfidence = 'HIGH' | 'MEDIUM' | 'LOW';
export type AiDataReliability =
  | 'EXACT_PUBLIC_METRIC'
  | 'WEB_REPORTED'
  | 'UNVERIFIABLE_LIVE_COUNTER';

export interface AiVerificationCitation {
  title: string;
  uri: string;
}

export interface AiMarketVerification {
  marketId: string;
  recommendedOutcome: AiVerdictOutcome;
  confidence: AiVerdictConfidence;
  observedMetricValue: number | null;
  targetMetricValue: number;
  metricLabel: string;
  dataReliability: AiDataReliability;
  reasoning: string;
  citations: AiVerificationCitation[];
  checkedAt: string;
  model: string;
}

const VERIFIER_MODEL = 'gemini-4-hydrogen';

function extractJsonObject(text: string): Record<string, unknown> | null {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    const parsed = JSON.parse(candidate);
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, unknown>;
    }
  } catch {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        const sliced = JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
        if (sliced && typeof sliced === 'object') {
          return sliced as Record<string, unknown>;
        }
      } catch {
        return null;
      }
    }
  }
  return null;
}

function normalizeOutcome(raw: unknown): AiVerdictOutcome {
  const val = String(raw || '')
    .trim()
    .toUpperCase();
  if (val === 'YES' || val === 'NO') return val;
  return 'INCONCLUSIVE';
}

function normalizeConfidence(raw: unknown): AiVerdictConfidence {
  const val = String(raw || '')
    .trim()
    .toUpperCase();
  if (val === 'HIGH' || val === 'MEDIUM') return val;
  return 'LOW';
}

function normalizeReliability(raw: unknown): AiDataReliability {
  const val = String(raw || '')
    .trim()
    .toUpperCase();
  if (val === 'EXACT_PUBLIC_METRIC' || val === 'WEB_REPORTED') {
    return val;
  }
  return 'UNVERIFIABLE_LIVE_COUNTER';
}

function normalizeObservedMetric(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const num =
    typeof raw === 'number'
      ? raw
      : Number(String(raw).replace(/[$,_\s]/g, ''));
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num);
}

export async function verifyMarketOutcomeWithAi(params: {
  market: AttentionMarket;
}): Promise<
  | {ok: true; verification: AiMarketVerification}
  | {ok: false; status: number; error: string}
> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      error:
        'GEMINI_API_KEY is missing on the server. Set GEMINI_API_KEY to use the AI Outcome Verification Agent.',
    };
  }

  const {market} = params;
  const safeSourceUrl = market.sourcePostUrl
    ? assertSafePublicHttpUrl(market.sourcePostUrl)?.toString() ?? ''
    : '';
  const nowIso = new Date().toISOString();

  const prompt = `Evaluate this 810 Attention Market outcome as of ${nowIso} (UTC):

Market ID: ${market.id}
Creator / Subject: ${market.handle} (${market.creatorName})
Platform / Oracle Source: ${market.socialSource}
Category: ${market.category}
Source URL: ${safeSourceUrl || 'None provided'}
Market Question: ${market.question}
Resolution Criteria: ${market.resolutionCriteria}
Tracked Metric: ${market.metricLabel} (${market.metricPrefix ? `currency prefix ${market.metricPrefix}` : 'count'})
Currently Recorded Baseline on 810: ${market.metricPrefix || ''}${market.currentMetricValue.toLocaleString('en-US')}
Target Threshold for YES: ${market.metricPrefix || ''}${market.targetMetricValue.toLocaleString('en-US')}
Market Status: ${market.status} (${market.closesInSeconds > 0 ? `${Math.round(market.closesInSeconds / 60)} minutes left` : 'closing window elapsed / awaiting resolve'})

Instructions:
1. If a public Source URL is provided and accessible, inspect it via URL Context, and run Google Search queries for the latest verified public figures, official announcements, box office grosses, charts, sports scores, or press reports.
2. Be strictly honest about data availability:
   - Live TikTok, Instagram Reel, private Shopify order counts, WHOOP/Strava biometric logs, or gated creator dashboards are often unindexed or stale in search snippets. If you cannot verify a trustworthy current figure or official outcome from live search / URL context, set "recommendedOutcome": "INCONCLUSIVE", "confidence": "LOW", "dataReliability": "UNVERIFIABLE_LIVE_COUNTER", and "observedMetricValue": null.
   - NEVER fabricate or copy 810's local baseline as if it came from the external web. Only set "observedMetricValue" if an external source explicitly states a verified number.
   - Only recommend "YES" or "NO" with "HIGH" or "MEDIUM" confidence when public evidence clearly answers the market criteria (or if market is still LIVE and already clearly surpassed a cumulative threshold, note that clearly).

Return ONLY valid JSON inside a single \`\`\`json code block:
{
  "recommendedOutcome": "YES" | "NO" | "INCONCLUSIVE",
  "confidence": "HIGH" | "MEDIUM" | "LOW",
  "observedMetricValue": 123456 | null,
  "dataReliability": "EXACT_PUBLIC_METRIC" | "WEB_REPORTED" | "UNVERIFIABLE_LIVE_COUNTER",
  "reasoning": "2-3 concise factual sentences citing what public search or source URL showed and any limitation."
}`;

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const interaction = await ai.interactions.create({
      model: VERIFIER_MODEL,
      system_instruction:
        'You are the 810 Prediction Market Resolution Verification Agent. Your job is to check public evidence via Google Search and URL Context so human operators never settle pools on bad or fabricated data. Prefer INCONCLUSIVE over guessing whenever real-time social counters or private metrics cannot be independently verified.',
      input: prompt,
      tools: [{type: 'google_search'}, {type: 'url_context'}],
      store: false,
    });

    const rawText = interaction.output_text ?? '';
    const parsed = extractJsonObject(rawText);

    const citationMap = new Map<string, AiVerificationCitation>();
    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'url_citation' && ann.url) {
                const safeUri = assertSafePublicHttpUrl(ann.url)?.toString();
                if (safeUri && !citationMap.has(safeUri)) {
                  citationMap.set(safeUri, {
                    title: String(ann.title || safeUri).slice(0, 140),
                    uri: safeUri,
                  });
                }
              }
            }
          }
        }
      } else if (step.type === 'url_context_result') {
        for (const res of step.result ?? []) {
          if (res.status === 'success' && res.url) {
            const safeUri = assertSafePublicHttpUrl(res.url)?.toString();
            if (safeUri && !citationMap.has(safeUri)) {
              citationMap.set(safeUri, {
                title: 'Direct Source URL Context',
                uri: safeUri,
              });
            }
          }
        }
      }
    }

    const recommendedOutcome = normalizeOutcome(parsed?.recommendedOutcome);
    let confidence = normalizeConfidence(parsed?.confidence);
    const dataReliability = normalizeReliability(parsed?.dataReliability);
    const observedMetricValue = normalizeObservedMetric(
      parsed?.observedMetricValue
    );

    if (
      recommendedOutcome !== 'INCONCLUSIVE' &&
      dataReliability === 'UNVERIFIABLE_LIVE_COUNTER'
    ) {
      confidence = 'LOW';
    }

    const reasoning =
      typeof parsed?.reasoning === 'string' && parsed.reasoning.trim()
        ? parsed.reasoning.trim().slice(0, 500)
        : rawText.trim().slice(0, 500) ||
          'Google Search returned insufficient structured verification details for this market.';

    return {
      ok: true,
      verification: {
        marketId: market.id,
        recommendedOutcome,
        confidence,
        observedMetricValue,
        targetMetricValue: market.targetMetricValue,
        metricLabel: market.metricLabel,
        dataReliability,
        reasoning,
        citations: Array.from(citationMap.values()).slice(0, 6),
        checkedAt: new Date().toISOString(),
        model: VERIFIER_MODEL,
      },
    };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Gemini outcome verification request failed.';
    return {
      ok: false,
      status: 502,
      error: `AI Verification error: ${message}`,
    };
  }
}
