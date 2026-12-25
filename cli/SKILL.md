---
name: attn
description: Query live 810 Attention Markets sentiment odds, outbound traffic attribution, and category/platform analytics via the zero-dependency attn CLI. Use when researching creator, brand, sports, StockX, Substack, or campaign velocity from a terminal or coding agent.
---

# attn CLI Skill

Use `attn` (`node cli/attn.mjs` or `npx attn`) when you need structured `--json` market intelligence from 810 without scraping HTML or burning web-chat context windows.

## Target Environment

Set `ATTN_BASE_URL` to the deployed 810 instance (defaults to `http://localhost:3000`) or pass `--url <https://...>`:

```bash
export ATTN_BASE_URL="https://<your-810-domain>"
```

If Phase 2 API gating is active, export `ATTN_API_KEY` (or pass `--key`).

## Commands

### 1. Rank Live Markets (`pulse`)
```bash
node cli/attn.mjs pulse --status LIVE --sort pool --limit 15 --json
```
- `--category`: `All`, `Viral Rivals`, `Trending Culture`, `Off The Clock`, `Wellness`, `Flag Football`, `Athletes`, `NIL`, `Creators`, `Events`, `Brands`
- `--source`: `TikTok`, `IG Reels`, `YouTube Shorts`, `Snapchat`, `Substack`, `Spotify`, `Shopify`, `StockX`, `Fanatics`, `Live Nation`, `WHOOP Live`, `Twitch Clip`
- `--status`: `LIVE`, `AWAITING_RESOLVE`, `SETTLED`, `ALL`
- `--sort`: `pool`, `views`, `clicks`, `likes`, `sentiment_yes`, `closing_soon`

### 2. Deep Read on One Market or Creator (`market`)
```bash
node cli/attn.mjs market @handle-or-id --json
```
Returns crowd odds (`impliedYesPct`), real metric goal progress (`progressPct`), `hypeSpreadPct`, `outboundClicks`, `ctrPct`, comments, and optional athlete/course telemetry (`vitalsTelemetry`, `stravaTelemetry`).

### 3. Category & Platform Rollups (`analytics`)
```bash
node cli/attn.mjs analytics --group category --json
node cli/attn.mjs analytics --group source --json
```
Aggregates total pool ATTN, views, outbound clicks, average CTR%, and average crowd conviction across categories or platforms.

### 4. Sentiment Divergences (`divergences`)
```bash
node cli/attn.mjs divergences --limit 5 --json
```
Surfaces three lists:
- `overhyped`: high crowd `YES` conviction lagging actual metric progress (`hypeSpreadPct >> 0`)
- `underpricedSleepers`: real metric growth outpacing crowd odds (`hypeSpreadPct < 0`)
- `topTrafficDrivers`: highest outbound post clicks and CTR%

### 5. Upstream Connectors & Discovery Thesis (`providers`, `thesis`)
```bash
node cli/attn.mjs providers --json
node cli/attn.mjs thesis --json
```

### 6. Market Changes (`watch`)
```bash
node cli/attn.mjs watch --limit 5 --json
```
Checks `/api/markets` every 30s and prints newline-delimited JSON for changed markets.

## Interpreting Key Signals

- `impliedYesPct`: Crowd probability priced from parimutuel `YES / (YES + NO)` ATTN liquidity.
- `progressPct`: Verified or tracked metric progress toward `targetMetricValue`.
- `hypeSpreadPct`: `impliedYesPct - progressPct`. Positive values indicate crowd hype ahead of current metrics; negative values indicate underpriced momentum.
- `ctrPct`: `outboundClicks / viewsCount * 100` (campaign conversion intent).
