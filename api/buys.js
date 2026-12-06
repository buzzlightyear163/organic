// Buy log, read straight from the chain: every swap the engine wallet made (SOL out, a token in)
// and every creator-fee claim (SOL in from the pump.fun / PumpSwap creator vaults).
export const config = { runtime: 'edge' };

const RPCS = ['https://api.mainnet-beta.solana.com', 'https://solana-rpc.publicnode.com'];
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const SOL = 'So11111111111111111111111111111111111111112';
const PUMP = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P';
const PUMP_AMM = 'pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA';

async function rpc(body) {
  let last;
  for (const url of RPCS) {
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (!r.ok) { last = r.status; continue; }
      const j = await r.json();
      if (!Array.isArray(j) && j.error) { last = j.error.message; continue; }
      return j;
    } catch (e) { last = e.message; }
  }
  throw new Error('rpc ' + last);
}

async function getTxs(sigs) {
  const out = [];
  for (let i = 0; i < sigs.length; i += 10) {
    const chunk = sigs.slice(i, i + 10);
    const body = chunk.map((s, k) => ({ jsonrpc: '2.0', id: i + k, method: 'getTransaction', params: [s, { encoding: 'json', maxSupportedTransactionVersion: 0, commitment: 'confirmed' }] }));
    let res;
    try { res = await rpc(body); } catch { res = null; }
    if (Array.isArray(res)) out.push(...res.map((x) => x && x.result));
    else for (const b of body) { try { const r = await rpc(b); out.push(r.result); } catch { out.push(null); } }
  }
  return out;
}

function parse(tx, w, sig) {
  if (!tx || !tx.meta || tx.meta.err) return null;
  const m = tx.transaction.message;
  const keys = [...(m.accountKeys || []), ...((tx.meta.loadedAddresses && tx.meta.loadedAddresses.writable) || []), ...((tx.meta.loadedAddresses && tx.meta.loadedAddresses.readonly) || [])];
  const wi = keys.indexOf(w);
  if (wi < 0) return null;
  const fee = wi === 0 ? tx.meta.fee : 0;
  const dl = tx.meta.postBalances[wi] - tx.meta.preBalances[wi] + fee;
  const t = (tx.blockTime || 0) * 1000;
  const pre = tx.meta.preTokenBalances || [], post = tx.meta.postTokenBalances || [];
  let got = null;
  for (const p of post) {
    if (p.owner !== w || p.mint === SOL) continue;
    const q = pre.find((x) => x.accountIndex === p.accountIndex);
    const d = BigInt(p.uiTokenAmount.amount) - BigInt(q ? q.uiTokenAmount.amount : 0);
    if (d > 0n && (!got || d > got.raw)) got = { mint: p.mint, raw: d, dec: p.uiTokenAmount.decimals };
  }
  // SOL can leave as native lamports or as wrapped SOL from a token account; count both.
  let wsol = 0n;
  for (const p of post) {
    if (p.owner !== w || p.mint !== SOL) continue;
    const q = pre.find((x) => x.accountIndex === p.accountIndex);
    wsol += BigInt(p.uiTokenAmount.amount) - BigInt(q ? q.uiTokenAmount.amount : 0);
  }
  for (const q of pre) {
    if (q.owner === w && q.mint === SOL && !post.some((x) => x.accountIndex === q.accountIndex)) wsol -= BigInt(q.uiTokenAmount.amount);
  }
  const spent = -(dl + Number(wsol));
  if (got && spent > 1e6) return { kind: 'buy', sig, t, mint: got.mint, tokens: Number(got.raw) / 10 ** got.dec, sol: spent / 1e9 };
  if (!got && dl > 0 && keys.some((k) => k === PUMP || k === PUMP_AMM)) {
    const logs = (tx.meta.logMessages || []).join(' ');
    if (/CollectCreatorFee|collect_creator_fee|CollectCoinCreatorFee|collect_coin_creator_fee/i.test(logs)) return { kind: 'claim', sig, t, sol: dl / 1e9 };
  }
  return null;
}

export default async function handler(req) {
  const w = new URL(req.url).searchParams.get('w') || '';
  if (!ADDR.test(w)) return new Response(JSON.stringify({ error: 'bad wallet' }), { status: 400, headers: { 'content-type': 'application/json' } });
  try {
    const s = await rpc({ jsonrpc: '2.0', id: 1, method: 'getSignaturesForAddress', params: [w, { limit: 60 }] });
    const sigs = (s.result || []).filter((x) => !x.err).map((x) => x.signature);
    const txs = await getTxs(sigs);
    const events = txs.map((tx, i) => parse(tx, w, sigs[i])).filter(Boolean);
    const buys = events.filter((e) => e.kind === 'buy');
    const claims = events.filter((e) => e.kind === 'claim');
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
    return new Response(JSON.stringify({ at: Date.now(), wallet: w, scanned: sigs.length, buys, claims, boughtSol: sum(buys), claimedSol: sum(claims) }), {
      headers: { 'content-type': 'application/json', 'cache-control': 'public, s-maxage=45, stale-while-revalidate=120' },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e.message || e) }), { status: 502, headers: { 'content-type': 'application/json', 'cache-control': 'public, s-maxage=10' } });
  }
}
