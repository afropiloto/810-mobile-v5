# Designing 810 screens in AI Studio

The investor demo and the real beta share the same screens. Only the data source behind them differs.
Design once, and the change can land in both.

## How a change flows

1. Start AI Studio from the current `beta` branch, so your screens match the code.
2. Design or change screens. Follow the rules below.
3. Push to a new branch named `design/<short-name>`, for example `design/new-stake-sheet`.
   Never push AI Studio output to `beta`, `main` or `demo` directly.
4. Claude reviews it, removes anything that breaks the rules, and merges it into `beta`.
5. If you want investors to see it too, say so. Claude then applies the same visual change to `demo`.

## What lives where

| Path | What it is | Edit in AI Studio? |
|---|---|---|
| `components/*.tsx` | The screens | Yes |
| `app/globals.css`, `app/layout.tsx` | Fonts, colours, global styles | Yes |
| `lib/view/types.ts` | The data each screen is given (the contract) | Read it. Ask before changing it |
| `components/AttentionMarketsApp.tsx` | App shell: state and data loading | Layout only. Keep its data calls |
| `lib/engine`, `lib/db`, `lib/markets`, `app/api` | Money, database, API | No |

## Rules to paste into AI Studio

```
You are editing the screens of 810, a mobile app where people call YES or NO on whether
a social post hits a number (views, likes...) by a deadline, using play-money Gems.

- Screens only display data they are given through props. Use the types in
  lib/view/types.ts (MarketView, MeView, PositionView, QuoteView, LeaderboardView, CommentView).
- Never fetch data, call APIs, or use fetch()/useEffect for data in a screen component.
- Never put example markets, numbers, handles, balances or images in the code. If you need
  sample data to preview a screen, keep it in AI Studio only and do not commit it.
- Show every amount as Gems (for example "1,250 Gems"). Never show Sweeps Coins, SC, CC,
  cash, dollars, prizes or anything that implies real money.
- Do not compute odds, payouts or fees. Display the ready-made fields
  (pool.yesMultiplier, quote.estPayoutDisplay, ...). Quotes come from lib/view/quote.ts.
- Always show the market's criteria text and a way to open the original post.
- A market whose phase is not OPEN cannot take stakes: show its state instead of buttons.
- Keep existing file names and component names. Add new components as new files.
- Keep tap targets at least 44px, keep the mobile layout usable at 375px wide,
  and keep the existing colours: lime #CCFF00 for YES, red #EF4444 for NO, zinc-950 background.
```

## What Claude checks on every design branch

- Types still compile and the screens only use `lib/view/types.ts` data.
- No sample data, no network calls in screens, no currency other than Gems.
- Nothing outside `components/`, `app/globals.css` and `app/layout.tsx` changed without a reason.
- Lint and tests pass, and the screens are checked on a phone-sized and a desktop screen.
