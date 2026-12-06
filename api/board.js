// Live board: new coins (<= 7 days) from Jupiter's organic-score and trending lists, checked against the buy rule.
export const config = { runtime: 'edge' };

const SOURCES = [
  'https://lite-api.jup.ag/tokens/v2/toporganicscore/1h?limit=100',
  'https://lite-api.jup.ag/tokens/v2/toptrending/1h?limit=100',
  'https://lite-api.jup.ag/tokens/v2/toptraded/1h?limit=100',
];
const EXCLUDE = new Set(['stable', 'stocks', 'xstocks', 'rwa', 'equities', 'prestocks', 'lst']);
const RULE = { maxAgeDays: 7, minScore: 55, minVol1h: 20000 };
const MINT = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

async function get(url) {
  try {
    const r = await fetch(url, { headers: { accept: 'application/json' } });
    if (!r.ok) return [];
    const j = await r.json();
    return Array.isArray(j) ? j : [];
  } catch { return []; }
}

export default async function handler(req) {
  // ?exclude=<mint> keeps $ORGANIC itself out of the race (the site and the engine both pass it).
  const ex = new Set(((req && new URL(req.url).searchParams.get('exclude')) || '').split(',').filter((m) => MINT.test(m)));
  const lists = await Promise.all(SOURCES.map(get));
  const seen = new Map();
  for (const list of lists) for (const t of list) if (t && t.id) seen.set(t.id, t);
  const now = Date.now();
  const cutoff = now - RULE.maxAgeDays * 864e5;
  const coins = [];
  for (const t of seen.values()) {
    if (ex.has(t.id)) continue;
    const created = Date.parse(t.createdAt || (t.firstPool && t.firstPool.createdAt) || '');
    if (!created || created < cutoff) continue;
    const tags = t.tags || [];
    if (tags.some((x) => EXCLUDE.has(x))) continue;
    const s = t.stats1h || {};
    const vol = (s.buyVolume || 0) + (s.sellVolume || 0);
    const org = (s.buyOrganicVolume || 0) + (s.sellOrganicVolume || 0);
    const score = t.organicScore || 0;
    const checks = { score: score >= RULE.minScore, volume: vol >= RULE.minVol1h, launchpad: !!t.launchpad };
    coins.push({
      id: t.id, symbol: t.symbol, name: t.name, icon: t.icon || null, launchpad: t.launchpad || null, created,
      score, vol, org, share: vol ? (org / vol) * 100 : 0,
      buys: s.numBuys || 0, sells: s.numSells || 0, traders: s.numTraders || 0,
      organicBuyers: s.numOrganicBuyers || 0, holders: t.holderCount || 0, mcap: t.mcap || 0,
      change1h: s.priceChange || 0, checks, pass: checks.score && checks.volume && checks.launchpad,
      pending: score === 0 && now - created < 24 * 36e5,
    });
  }
  coins.sort((a, b) => (b.pass - a.pass) || (b.score - a.score));
  const funnel = {
    scanned: seen.size,
    fresh: coins.length,
    score: coins.filter((c) => c.checks.score).length,
    volume: coins.filter((c) => c.checks.score && c.checks.volume).length,
    pass: coins.filter((c) => c.pass).length,
  };
  // Bot share over every new coin found, not just the 14 shown.
  const agg = { vol: coins.reduce((a, c) => a + c.vol, 0), org: coins.reduce((a, c) => a + c.org, 0), coins: coins.length };
  return new Response(JSON.stringify({ at: now, rule: RULE, scanned: seen.size, funnel, agg, coins: coins.slice(0, 14) }), {
    headers: { 'content-type': 'application/json', 'cache-control': 'public, s-maxage=15, stale-while-revalidate=30' },
  });
}
