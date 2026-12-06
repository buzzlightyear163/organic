# ORGANIC

Only buys real buyers. Every hour, $ORGANIC's creator fees buy the new coin with the most real buyers, ranked by Jupiter's organic score.

Live: https://organic-rust-five.vercel.app

## What's here

- `index.html`, `style.css`, `app.js` — the site (no build step).
- `api/board.js` — edge function. Pulls Jupiter's top organic score, trending and most-traded lists (1 h), keeps coins created in the last 7 days and checks them against the rule.
- `api/txs.js` — edge function. Live trades for the coins on the tape, from Jupiter's trade feed.

## The rule

1. New: created in the last 7 days.
2. Real buyers: Jupiter organic score of at least 55.
3. Actually traded: at least $20,000 of volume in the last hour.
4. A real launch: from a launchpad, never a stablecoin or a stock token.

The highest organic score that passes all four gets bought at the top of the hour. If nothing passes, the fees wait.

## Launch

Set the contract address in `index.html`: `window.ORGANIC={ca:"<CA>",x:""}`. The CA box and Copy CA button appear, and every buy button points to the coin on pump.fun.

All numbers on the site come from Jupiter. Nothing is invented.
