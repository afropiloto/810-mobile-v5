# Running the 810 beta

## Vercel project

`810-lockin-beta` (team 810 projects) builds the `beta` branch only. The investor demo is the separate
project `810-mobile-v5`, which builds `demo` only.

- Settings → Git → Production Branch: set to `beta`. Scheduled jobs run only on production deployments.
- Settings → Deployment Protection: Vercel Authentication is on, so only team members can open it. Turn it off when
  testers should get in.
- Hobby plan: scheduled jobs at most once a day, and the plan is for non-commercial use. Move to Pro before a public launch.

## Environment variables (Vercel, beta project)

| Name | Secret? | What it is |
|---|---|---|
| `DATABASE_URL` | Yes | Supabase transaction pooler (port 6543), project `lee@810`, as role `lockin_app` (user `lockin_app.<project-ref>`). That role can only use schema `lockin` (migration 0002); its password is set in the database, never in git. Rotate with `alter role lockin_app password '...'` and update Vercel. |
| `NEXT_PUBLIC_PRIVY_APP_ID` | No | Privy app ID. Public: it ships in the app's JavaScript. |
| `PRIVY_VERIFICATION_KEY` | No | Optional. Privy dashboard → App settings → "Verify with key instead". Saves a network call per request. |
| `CRON_SECRET` | Yes | Long random string. Vercel Cron sends it to `/api/cron/close`. |
| `ANTHROPIC_API_KEY` | Yes | Claude API key for the market agent (`/admin` → AI drafts). Without it the agent tab reports "not configured". |
| `YOUTUBE_API_KEY` | Yes | YouTube Data API v3 key (restrict it to that API). Enables automatic readings for YouTube markets. |
| `NEXT_PUBLIC_API_BASE_URL` | No | Leave empty on the web. Set to the deployed origin for the native app build. |

Secrets go in Vercel → Project → Settings → Environment Variables. Never in the repo, never in chat.
The Privy **app secret** is not needed by the beta (sign-in tokens are verified with the public key).

## Privy dashboard

- Login methods are set only in the Privy dashboard (the app shows whatever is enabled there). Currently: Google, X (Twitter), LinkedIn, Twitch, TikTok. Add Email as a fallback, and Sign in with Apple before the iOS build (App Store 4.8).
- Embedded wallets: off.
- Allowed origins: the beta domain (and `capacitor://localhost` / `https://localhost` for the native shells later).

## First admin

Sign in to the beta once, then in Supabase SQL (schema `lockin` only):

```sql
insert into lockin.admin_users (user_id, role)
select id, 'superadmin' from lockin.users where handle = '<your handle without @>';
```

Roles: `viewer` (read the console), `operator` (create, publish, metrics, resolve, void), `superadmin` (also fees).
The console is at `/admin`.

## A market's life

1. **Create** in `/admin` → AI drafts: describe the market in plain words (or paste a post link); the agent finds the post,
   reads the live count, picks the line and timing, and saves drafts with its reasoning. Or create one by hand in New market: platform, post URL, metric, line, the count right now, close and resolve-by times.
   The question and resolution text are generated; there is no free-text title.
2. **Publish** (or tick "publish immediately").
3. **Record readings** while it runs, so cards show live progress. YouTube markets read themselves: "Fetch from YouTube" in `/admin`, plus a daily refresh. Other platforms: enter the count by hand.
4. **Close** happens on its own at the close time. Stakes are refused from that second; the daily cron job (and resolving) updates the stored status; nothing depends on it running often.
5. **Resolve** after close: enter the final count and an https evidence link (screenshot or archive). For YouTube, "Use YouTube count" fills in the live number; check it before resolving.
   The outcome is computed from the number. Pools with no bets, or bets on only one side, void and refund automatically.
6. **Void** at any time if the post is removed, made private, or manipulated. Everyone is refunded, including any seed.

Every admin action lands in the audit log (`/admin` → Audit).

## Fees

Default 3% protocol, plus 1% market creator and 1% post creator on creator-boosted pools, taken off each winner's
payout. Changes (superadmin) apply to pools that close after the change.

## Local development

```bash
npm ci
# Postgres 16 for integration tests
TEST_DATABASE_URL=postgres://postgres@127.0.0.1:55432/<db> npm run test:integration
npm test && npm run lint && npm run typecheck
```
