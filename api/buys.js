// Buy log, read straight from the chain: every swap the engine wallet made (SOL out, a token in)
// and every creator-fee claim (SOL in from the pump.fun / PumpSwap creator vaults).
export const config = { runtime: 'edge' };

import { rpc, getTxs, parse, ADDR } from './_chain.js';

export default async function handler(req) {
  const w = new URL(req.url).searchParams.get('w') || '';
  if (!ADDR.test(w)) return new Response(JSON.stringify({ error: 'bad wallet' }), { status: 400, headers: { 'content-type': 'application/json' } });
  try {
    const s = await rpc({ jsonrpc: '2.0', id: 1, method: 'getSignaturesForAddress', params: [w, { limit: 150 }] });
    const sigs = (s.result || []).filter((x) => !x.err).map((x) => x.signature);
    const txs = await getTxs(sigs);
    const events = txs.map((tx, i) => parse(tx, w, sigs[i])).filter(Boolean);
    const buys = events.filter((e) => e.kind === 'buy');
    const claims = events.filter((e) => e.kind === 'claim');
    const shares = events.filter((e) => e.kind === 'share');
    // each buy is followed by the shares that send it on to holders
    for (const b of buys) {
      const mine = shares.filter((x) => x.mint === b.mint && x.t >= b.t - 60e3 && x.t < b.t + 3 * 36e5);
      if (mine.length) b.shared = { holders: mine.reduce((n, x) => n + x.holders, 0), txs: mine.length, sig: mine[mine.length - 1].sig };
    }
    const mints = [...new Set(buys.map((b) => b.mint))];
    const meta = {};
    if (mints.length) {
      try {
        const r = await fetch(`https://lite-api.jup.ag/tokens/v2/search?query=${mints.join(',')}`, { headers: { accept: 'application/json' } });
        const j = r.ok ? await r.json() : [];
        for (const t of j || []) meta[t.id] = { symbol: t.symbol, icon: t.icon || null, name: t.name };
      } catch { /* symbols are optional */ }
    }
    for (const b of buys) Object.assign(b, meta[b.mint] || { symbol: b.mint.slice(0, 4) + '…' });
    const sum = (a) => Math.round(a.reduce((x, e) => x + e.sol, 0) * 1e4) / 1e4;
    return new Response(JSON.stringify({ at: Date.now(), wallet: w, scanned: sigs.length, buys, claims, boughtSol: sum(buys), claimedSol: sum(claims), sharedHolders: buys.reduce((n, b) => n + (b.shared ? b.shared.holders : 0), 0) }), {
      headers: { 'content-type': 'application/json', 'cache-control': 'public, s-maxage=45, stale-while-revalidate=120' },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e.message || e) }), { status: 502, headers: { 'content-type': 'application/json', 'cache-control': 'public, s-maxage=10' } });
  }
}
