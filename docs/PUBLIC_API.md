# 810 public API and MCP server

Read-only access to 810 attention markets for apps and AI agents. No key needed during the beta.
Gems are play money. Placing stakes is not part of the public API.

## Units

- Amounts: **micro-Gems** as integer strings (1 Gem = 1,000,000). `"25000000"` is 25 Gems.
- Metric values (views, likes...): integer strings.
- Times: ISO 8601, UTC.
- Multipliers: `prize pool / side stakes` as a decimal string, a live estimate until close; `null` when nobody is on that side.
- `yesProbabilityBps`: share of stakes on YES in basis points (0-10000).

## REST

| Endpoint | What it returns |
|---|---|
| `GET /api/v1/markets?status=open\|closed\|settled\|voided\|all&limit=1..200` | Markets (default `open`, soonest close first) |
| `GET /api/v1/markets/:id` | One market |
| `GET /api/v1/markets/:id/quote?side=YES\|NO&amount=25` | Estimated net payout for a hypothetical stake of `amount` Gems, after fees |
| `GET /api/v1/markets/:id/metrics?limit=1..500` | Metric readings, newest first |

Errors: `{"error": {"code": "...", "message": "..."}}` with 400 / 404 / 409. CORS is open.

## MCP

Streamable HTTP at `/api/mcp` (stateless). Tools: `list_markets`, `get_market`, `get_quote`, `get_market_metrics`.

```json
{"mcpServers": {"810": {"type": "http", "url": "https://<beta-domain>/api/mcp"}}}
```

## Market status

`open` (taking stakes) → `closed` (past close, awaiting result) → `settled` (outcome YES/NO, `finalValue` set) or `voided`
(refunded: no bets, one-sided, post removed, manipulation).
