// Shared chain helpers: RPC with fallback, batched getTransaction, and the engine-wallet buy/claim parser.
export const RPCS = ['https://api.mainnet-beta.solana.com', 'https://solana-rpc.publicnode.com'];
export const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
export const SOL = 'So11111111111111111111111111111111111111112';
const PUMP = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P';
const PUMP_AMM = 'pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA';

export async function rpc(body) {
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

export async function getTxs(sigs) {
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

export function parse(tx, w, sig) {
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
  // A share: the engine's tokens of one coin go out to many holders.
  let out = null;
  for (const q of pre) {
    if (q.owner !== w || q.mint === SOL) continue;
    const p = post.find((x) => x.accountIndex === q.accountIndex);
    const d = BigInt(q.uiTokenAmount.amount) - BigInt(p ? p.uiTokenAmount.amount : 0);
    if (d > 0n && (!out || d > out.raw)) out = { mint: q.mint, raw: d, dec: q.uiTokenAmount.decimals };
  }
  if (out && !got) {
    const to = new Set();
    for (const p of post) {
      if (p.owner === w || p.mint !== out.mint) continue;
      const q = pre.find((x) => x.accountIndex === p.accountIndex);
      if (BigInt(p.uiTokenAmount.amount) > BigInt(q ? q.uiTokenAmount.amount : 0)) to.add(p.owner);
    }
    if (to.size) return { kind: 'share', sig, t, mint: out.mint, tokens: Number(out.raw) / 10 ** out.dec, holders: to.size };
  }
  const spent = -(dl + Number(wsol));
  if (got && spent > 1e6) return { kind: 'buy', sig, t, mint: got.mint, tokens: Number(got.raw) / 10 ** got.dec, sol: spent / 1e9 };
  if (!got && dl > 0 && keys.some((k) => k === PUMP || k === PUMP_AMM)) {
    const logs = (tx.meta.logMessages || []).join(' ');
    if (/CollectCreatorFee|collect_creator_fee|CollectCoinCreatorFee|collect_coin_creator_fee/i.test(logs)) return { kind: 'claim', sig, t, sol: dl / 1e9 };
  }
  return null;
}
