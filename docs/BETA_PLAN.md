# 810 LockIn: beta plan

Two tracks run in parallel:

| Track | Branch | Deploy | Data |
|---|---|---|---|
| Investor demo | `demo` (frozen at `b719aa8`) | `810-mobile-v5.vercel.app` | Mock markets |
| Real beta | `beta` → `main` | Separate Vercel project | Supabase Postgres, no mock data |

Both builds render the **same screens** (`components/`), fed through one contract (`lib/view/types.ts`)
by a `DataSource` (`lib/view/source.tsx`). The beta uses `lib/sources/api.ts`; the demo will use its own
sample-data source on the `demo` branch. Design changes from AI Studio follow `docs/DESIGN_HANDOFF.md`.

## Rules that do not bend
- `lib/engine/` is the **only** code that computes odds, quotes, fees, payouts and refunds.
  - Amounts are `bigint` micro-units (1 Gem = 1,000,000). Lint bans floats in the engine.
  - Multiplier = prize pool / side stakes. It is a live estimate until lock; payouts are computed once, at settlement, from final totals.
  - Fees (admin-set, default 3% protocol + 1% market creator + 1% post creator on boosted pools) come off each winner's gross payout.
  - Rounding dust goes to protocol. `Σnet + Σfees + dust == prize` is asserted on every settlement.
  - Zero-volume and one-sided pools void: every stake refunded, seed returned.
  - The seed is side-neutral and never rescues a one-sided pool.
- Beta currency is **Gems** (play money). Sweeps Coins exist in code but the server rejects them.
- Markets are metric-anchored (platform, post URL, metric, threshold, close time). The outcome is derived from the final metric value; admins cannot pick YES/NO, only VOID with a reason.
- Every bid runs in one DB transaction with `SELECT … FOR UPDATE` on the pool and an idempotency key.

## Order of work
1. Pool engine + property tests ✅
2. Supabase schema and migrations ✅ (applied to `lee@810`, schema `lockin`; v3 tables in `public` untouched, cleanup review due Dec 9)
3. Privy auth (bearer tokens, server-verified) ✅ (ES256 verification with the public key; no Privy secret)
4. API routes rewritten on DB + engine ✅
5. UI off mock data, CC → Gems ✅ (screens on the view contract; mock store, fake login and SC/CC removed; `GET /api/markets` live on DB)
6. Admin: create / close / resolve / void, fee settings, audit log ✅ (`/admin`, see docs/OPERATIONS.md)
7. Cron close, daily Gems claim with streak ✅ (cron daily on Vercel Hobby)
8. Public `/api/v1` read API + MCP server (read tools first) ✅ (docs/PUBLIC_API.md)
9. Vercel beta project, CI ✅ (project `810-lockin-beta`, builds `beta` only; GitHub Actions CI)
10. App Store / Play Store builds (below)

## App Store and Google Play readiness
- **Architecture:** the API stays on Vercel. The mobile app is a Capacitor 7 shell around a static client build that calls the API with Privy bearer tokens. No cookies, no server rendering required in the app. All client calls go through one API client with a configurable base URL.
- **Not a thin web wrapper** (Apple 4.2): add native push notifications (market closing / you won), haptics on swipe, native share sheet, and deep links (`/m/:id`).
- **Login** (Apple 4.8): offering Google/TikTok-style social login means also offering Sign in with Apple. Privy supports it.
- **Account deletion in the app** (Apple 5.1.1(v)) and a reachable privacy policy and terms. ✅ in code (legal text is a draft for counsel to review).
- **Simulated gambling:** play-money Gems means an age rating of 17+ on iOS and the simulated-gambling content declaration on Google Play. Any future real-money Sweeps Coins need separate legal review, geo-restriction, and each store's real-money/contest rules.
- **Selling Gems later** must go through Apple/Google in-app purchase.
- **Store paperwork:** Apple privacy nutrition labels, Google Data safety form, screenshots, review account with test Gems.
- Verify each point against the current store guidelines before submission; they change.

## Open items (queue)
- [ ] Add `ANTHROPIC_API_KEY` (Sensitive) to Vercel `810-lockin-beta` to turn on the market agent (AI drafts).
- [ ] Rotate the YouTube API key (it was shared in chat): new key restricted to YouTube Data API v3, replace `YOUTUBE_API_KEY` in Vercel `810-lockin-beta`, delete the old key.
- [ ] Vercel `810-lockin-beta`: set Production Branch to `beta`.
- [ ] Privy dashboard: add the beta URL as an allowed origin; enable Email (fallback) and Sign in with Apple (required before iOS). Google, X, LinkedIn, Twitch, TikTok are on.
- [ ] First sign-in, then grant superadmin (see docs/OPERATIONS.md).
- [ ] Legal review of `/legal/privacy` and `/legal/terms` before public launch.
- [ ] Vercel Pro before public launch (Hobby: non-commercial, daily cron only).
- [ ] Automated readings for TikTok / Instagram (no public API; needs a data provider).
- [ ] Native shells (Capacitor) and store submission (needs a Mac with Xcode and store accounts).
- [ ] Dec 9: review v3 cleanup in `lee@810` `public` and the 810sweeper repos (back up first, ask before dropping).
