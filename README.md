# ORGANIC

Only buys real buyers. Every hour, $ORGANIC's creator fees buy the new coin with the most real buyers, ranked by Jupiter's organic score.

Live: https://organic-rust-five.vercel.app

## What's here

- `index.html`, `style.css`, `app.js` — the site (no build step).
- `api/board.js` — edge function. Pulls Jupiter's top organic score, trending and most-traded lists (1 h), keeps coins created in the last 7 days and checks them against the rule.
- `api/txs.js` — edge function. Live trades for the coins on the tape, from Jupiter's trade feed.

- `api/buys.js` — edge function. The buy log, read straight from the engine wallet on-chain (swaps out of SOL and creator-fee claims).
- `api/check.js` — edge function. Checks any contract address against the rule, live from Jupiter.
- `engine/` — the buy engine (runs on the dev's computer, not on Vercel). See below.

## The rule

1. New: created in the last 7 days.
2. Real buyers: Jupiter organic score of at least 55.
3. Actually traded: at least $20,000 of volume in the last hour.
4. A real launch: from a launchpad, never a stablecoin or a stock token.

The highest organic score that passes all four gets bought at the top of the hour. If nothing passes, the fees wait.

## Buy engine (`engine/`)

Every hour (UTC) the engine:

1. sweeps the creator fees pump.fun keeps on the curve and in the PumpSwap pool, and collects them from the creator vaults (official `@pump-fun/pump-sdk`),
2. reads the leader from this site's own `/api/board` (same rule, `$ORGANIC` excluded),
3. buys the leader with the claimed fees through Jupiter Swap API v2 (`/order` + `/execute`).

If nothing passes, the fees wait. Budget is tracked in `engine/state.json`, so only claimed fees are ever spent.
Start it with `start.bat` (Windows menu: set wallet, test run, start, status). The private key stays in `engine/.env` on that computer.
`engine/` is excluded from the Vercel deploy (`.vercelignore`).

## Launch

Set the contract address and the engine wallet in `index.html`: `window.ORGANIC={ca:"<CA>",x:"",engine:"<creator wallet>"}`. The CA box and Copy CA button appear, every buy button points to the coin on pump.fun, $ORGANIC is kept out of the race, and the buy log fills from the engine wallet.

All numbers on the site come from Jupiter. Nothing is invented.
