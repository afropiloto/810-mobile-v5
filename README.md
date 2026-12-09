# 810 · LockIn Attention Markets

Real-time social attention markets across creators, athletes, NIL, sports, brands, and live culture drops — combining predictive crowd odds (`YES` / `NO` ATTN pools), engagement velocity, outbound post click attribution (`outboundClicks` / CTR), and third-party telemetry (`WHOOP`, `Strava`, `Shopify`, `Spotify`, `TikTok`, `IG Reels`, `YouTube Shorts`).

---

## 1. Connect AI Agents & MCP Clients (Claude, ChatGPT, Cursor)

810 ships a live, read-only **Streamable HTTP MCP server** (`2025-06-18` / `2025-03-26` / `2024-11-05`) backed by live store state (`Cache-Control: no-store`).

### Endpoints
- **Remote MCP Endpoint:** `https://<your-domain>/api/mcp`
- **MCP Discovery Card:** `https://<your-domain>/.well-known/mcp.json`
- **AI Crawler Guide:** `https://<your-domain>/llms.txt`
- **Compliance Links:** `/privacy` · `/terms`

### Connect in Claude.ai (Custom Connector)
1. Open **Claude → Settings → Connectors → Add custom connector**.
2. Paste `https://<your-domain>/api/mcp`.
3. Leave OAuth/API key blank while `MCP_API_KEY` is unset (Phase 1 open discovery).
4. Ask Claude:
   - *"Read `lockin://platform/data-thesis` and run `get_attention_pulse` to brief me on 810 right now."*
   - *"Where is crowd sentiment diverging from real metric progress (`list_sentiment_divergences`)?"*
   - *"Which verticals have the highest outbound post CTR (`get_campaign_analytics`)?"*

### Connect in Claude Code / Cursor
```bash
claude mcp add --transport http 810-markets https://<your-domain>/api/mcp
```

Or in `.mcp.json` / Cursor MCP config:
```json
{
  "mcpServers": {
    "810-markets": {
      "type": "http",
      "url": "https://<your-domain>/api/mcp"
    }
  }
}
```

### Exposed MCP Capabilities
**Tools (Read-Only):**
- `get_attention_pulse` — Rank live/settled markets by `pool`, `views`, `clicks`, `likes`, `sentiment_yes`, or `closing_soon` with implied odds and CTR %.
- `analyze_market_sentiment` — Deep readout on one market or `@handle` comparing `impliedYesPct` vs. `progressPct` (`hypeSpreadPct`), comment stance split, outbound clicks, creator pool, and athlete/commerce telemetry.
- `get_campaign_analytics` — Rollups by `category` or `socialSource` (`totalPoolAttn`, `totalViews`, `totalOutboundClicks`, `avgCtrPct`, `totalLikes`, `totalShares`).
- `list_sentiment_divergences` — Surfaces overhyped markets, underpriced sleeper momentum, and top outbound traffic drivers.

**Resources:**
- `lockin://markets/live`
- `lockin://analytics/summary`
- `lockin://platform/data-thesis` (live totals + 5 proprietary data assets + Phase 2 roadmap)

**Prompts:**
- `investor_and_brand_brief`
- `campaign_intelligence_brief`
- `creator_brand_spotlight`

### Terminal CLI & Agent Skill (`attn` · `cli/SKILL.md`)
For coding agents (Claude Code, Cursor, Codex, Gemini CLI) and automation scripts, run the zero-dependency CLI directly against your REST + SSE endpoints:
```bash
ATTN_BASE_URL="https://<your-domain>" node cli/attn.mjs pulse --sort clicks --json
ATTN_BASE_URL="https://<your-domain>" node cli/attn.mjs divergences --json
ATTN_BASE_URL="https://<your-domain>" node cli/attn.mjs watch --limit 3 --json
```
See [`cli/SKILL.md`](./cli/SKILL.md) for the full agent skill specification.

---

## 2. REST & Admin Developer Endpoints

### Public Read & Engagement Telemetry
- `GET /api/markets` — Hydrated market snapshot + caller session state.
- `GET /api/social/metrics?marketId=<id>` — Live market telemetry (`viewsCount`, `likesCount`, `sharesCount`, `outboundClicks`, `currentMetricValue`).
- `POST /api/social/metrics` — Record `view`, `post_click` (`+15 XP` once per market when signed in), `share`, `like`, or `follow`.
- `GET /api/feed/controller` — Provider health (`sourceMode`: `provider_api`, `webhook`, `oembed`, `realtime_stream`) and telemetry statistics.
- `GET /api/creator-socket` — Real-time Server-Sent Events stream (`snapshot`, `market_created`, `market_update`, `social_sync`, `new_comment`).

### Admin Console, Create & Resolve (`/ops`, `x-admin-key: $ADMIN_API_KEY`)
All admin endpoints (`POST /api/admin/markets`, `PATCH /api/admin/markets`, `POST /api/markets/settle`, `POST /api/social/import`) fail closed (`401`) unless authorized via `x-admin-key: $ADMIN_API_KEY` or an operator session cookie from the unlisted **`/ops`** console (hidden from consumer navigation and `noindex`).

- **Default Resolution Rule (`MANUAL`):** Markets reaching `0s` freeze bidding and enter `AWAITING_RESOLVE` until an operator or Resolve Agent confirms the outcome.
- **Toggles in `/ops`:** Switch global default between `MANUAL`, `API_AUTO` (auto-settles only when verified by a configured upstream API), and `DEMO_SIM`, toggle `Demo Ticks` On/Off, or override rules per market via `PATCH /api/admin/markets`.

**Create Market (`POST /api/admin/markets`):**
```json
{
  "action": "create",
  "handle": "@creator",
  "question": "Will this reel hit 500K views in 24h?",
  "sourcePostUrl": "https://www.instagram.com/reel/example/",
  "socialSource": "IG Reels",
  "category": "Creators",
  "metricLabel": "Views",
  "targetMetricValue": 500000,
  "currentMetricValue": 120000,
  "closesInSeconds": 86400,
  "resolutionMode": "MANUAL",
  "externalMediaUrl": "https://cdn.example.com/cover.jpg",
  "videoUrl": "https://cdn.example.com/clip.mp4"
}
```

**Push External Telemetry (`POST /api/feed/controller` · `x-controller-secret` or `x-admin-key`):**
```json
{
  "action": "ingest",
  "marketId": "mkt-...",
  "currentMetricValue": 512400
}
```

**Resolve Market (`POST /api/admin/markets` or `POST /api/markets/settle`):**
```json
{
  "action": "settle",
  "marketId": "mkt-...",
  "autoResolve": true
}
```
Set `autoResolve: true` to settle `YES` if `currentMetricValue >= targetMetricValue` (otherwise `NO`), or pass `"winningSide": "YES" | "NO"` explicitly.

---

## 3. External Agents (Vertex AI) & Data Sources

Keep this app lean: **Discovery Radar, Market Create, and Resolve agents belong in Vertex AI (or lightweight Cloud Run / Cloud Scheduler jobs) calling the existing APIs above**, not baked inside the Next.js web server.

1. **Discovery Radar Agent (Vertex AI):** Scans external trends across social, sports, and culture sources, checks `GET /api/markets` or `/api/mcp` for existing markets, and scores candidate drops.
2. **Market Create Agent (Vertex AI):** Turns approved signals into live markets by calling `POST /api/admin/markets` (`action: "create"`) or `POST /api/social/import` with `x-admin-key: $ADMIN_API_KEY`.
3. **Resolve Agent (Vertex AI / Scheduler):** Polls configured provider APIs (or reads real metrics), pushes verified counts to `POST /api/feed/controller` (`action: "ingest"`), and settles ended markets via `POST /api/admin/markets` (`action: "settle"`).

### Connected & Target Data Sources
- **Built-in Upstream Poller Hooks (`lib/feed-controller.ts`):** YouTube Data API v3 (`YOUTUBE_API_KEY`), Instagram Graph API (`INSTAGRAM_ACCESS_TOKEN`), TikTok Open API (`TIKTOK_ACCESS_TOKEN`), Snapchat Creator API (`SNAPCHAT_ACCESS_TOKEN`), Substack (`SUBSTACK_API_KEY`), Spotify Web API (`SPOTIFY_ACCESS_TOKEN` or client credentials), Shopify Admin Orders (`SHOPIFY_STORE_DOMAIN` + `SHOPIFY_ADMIN_TOKEN`), StockX Catalog (`STOCKX_API_KEY` + `STOCKX_ACCESS_TOKEN`), WHOOP Live (`WHOOP_ACCESS_TOKEN`), Twitch (`TWITCH_CLIENT_ID` + `TWITCH_ACCESS_TOKEN`), Fanatics (`FANATICS_PARTNER_API_KEY`), and Live Nation / Ticketmaster (`TICKETMASTER_API_KEY`).
- **Additional Feeds (Webhook Ingest via `POST /api/feed/controller`):** Strava (`STRAVA_ACCESS_TOKEN`), Suno, Plott, Fanatics / sports telemetry, retail brand drops, and entertainment box-office/chart sources can all stream verified counts into `action: "ingest"` without extra backend boilerplate.

---

## 4. Media Handling on New Markets

- **Admin Quick URL Import (`POST /api/social/import`):** Admin-only endpoint accepting Instagram, TikTok, YouTube, Snapchat, Substack, Twitch, Spotify, Shopify, and StockX URLs. Extracts and caches `og:image` / `twitter:image` (`externalMediaUrl`) and progressive `.mp4` streams (`videoUrl`) under `/api/media/*`, falling back to a built-in `mediaKey` cover (`viral_bodega_shoot`) if a platform blocks scraping.
- **Admin Create (`POST /api/admin/markets`):** Uses explicit `externalMediaUrl` / `videoUrl` if supplied, or renders the selected `mediaKey` from `lib/market-media.ts`.
- **Gemini (`GEMINI_API_KEY`):** `@google/genai` is installed, while built-in `mediaKey` assets live in `src/assets/images/` (so moving to a clean GCP account requires no broken asset paths).

---

## 5. Phase 2 Gating & Connector Directory Checklist

- **Open Discovery vs. Gated B2B:** Leave `MCP_API_KEY` unset for zero-friction investor/dev Custom Connector access; set `MCP_API_KEY` in environment secrets to require `Authorization: Bearer <key>` or `x-api-key` on `/api/mcp`.
- **Before Applying to Claude / OpenAI Connector Directories:**
  1. Deploy behind your custom HTTPS production domain (avoid temporary preview URLs).
  2. Verify `GET /.well-known/mcp.json`, `GET /api/mcp`, `/privacy`, and `/terms` return `200`.
  3. Set `ADMIN_API_KEY`, `FEED_CONTROLLER_SECRET`, `SESSION_SECRET`, and Supabase credentials (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) in production environment secrets.
