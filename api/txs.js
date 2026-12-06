// Live trades per coin from Jupiter's trade feed. Route legs with an invalid price are dropped (they duplicate the main leg).
export const config = { runtime: 'edge' };
const MINT = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export default async function handler(req) {
  const u = new URL(req.url);
  const mints = (u.searchParams.get('mints') || '').split(',').filter((m) => MINT.test(m)).slice(0, 6);
  const limit = Math.max(10, Math.min(100, parseInt(u.searchParams.get('limit') || '60', 10) || 60));
  const out = {};
  await Promise.all(mints.map(async (m) => {
    try {
      const r = await fetch(`https://datapi.jup.ag/v1/txs/${m}?dir=desc&limit=${limit}`, { headers: { accept: 'application/json' } });
      const j = r.ok ? await r.json() : {};
      out[m] = (j.txs || []).filter((t) => t.isValidPrice !== false).map((t) => ({
        id: t.actionId || t.txHash, h: t.txHash, t: Date.parse(t.timestamp), b: t.type === 'buy' ? 1 : 0,
        usd: Math.round((t.usdVolume || 0) * 100) / 100, w: t.traderAddress, mev: !!t.isMev,
        tags: [...(t.holderTags || []), ...(t.walletCategories || [])],
      }));
    } catch { out[m] = []; }
  }));
  return new Response(JSON.stringify({ at: Date.now(), txs: out }), {
    headers: { 'content-type': 'application/json', 'cache-control': 'public, s-maxage=2, stale-while-revalidate=4' },
  });
}
