// Check any coin against the rule, live from Jupiter.
export const config = { runtime: 'edge' };

const RULE = { maxAgeDays: 7, minScore: 55, minVol1h: 20000 };
const EXCLUDE = new Set(['stable', 'stocks', 'xstocks', 'rwa', 'equities', 'prestocks', 'lst']);
const MINT = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const json = (o, status = 200, cache = 'public, s-maxage=20, stale-while-revalidate=40') =>
  new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': cache } });

export default async function handler(req) {
  const mint = (new URL(req.url).searchParams.get('mint') || '').trim();
  if (!MINT.test(mint)) return json({ error: 'That does not look like a Solana contract address.' }, 400, 'no-store');
  let t;
  try {
    const r = await fetch(`https://lite-api.jup.ag/tokens/v2/search?query=${mint}`, { headers: { accept: 'application/json' } });
    const list = r.ok ? await r.json() : [];
    t = (list || []).find((x) => x && x.id === mint);
  } catch { return json({ error: 'Jupiter did not answer. Try again in a moment.' }, 502, 'no-store'); }
  if (!t) return json({ found: false, mint });

  const created = Date.parse(t.createdAt || (t.firstPool && t.firstPool.createdAt) || '') || null;
  const ageMs = created ? Date.now() - created : null;
  const s = t.stats1h || {};
  const vol = (s.buyVolume || 0) + (s.sellVolume || 0);
  const org = (s.buyOrganicVolume || 0) + (s.sellOrganicVolume || 0);
  const tags = t.tags || [];
  const excluded = tags.filter((x) => EXCLUDE.has(x));
  const score = t.organicScore || 0;
  // Jupiter gives brand-new coins a score of 0 until it has enough trading to judge them.
  const pending = score === 0 && ageMs !== null && ageMs < 24 * 36e5;
  const checks = {
    fresh: ageMs !== null && ageMs <= RULE.maxAgeDays * 864e5,
    score: score >= RULE.minScore,
    volume: vol >= RULE.minVol1h,
    launchpad: !!t.launchpad && excluded.length === 0,
  };
  return json({
    found: true,
    rule: RULE,
    coin: {
      id: t.id, symbol: t.symbol, name: t.name, icon: t.icon || null, launchpad: t.launchpad || null, excluded,
      created, ageMs, score, scoreLabel: t.organicScoreLabel || null, vol, org, share: vol ? (org / vol) * 100 : 0,
      organicBuyers: s.numOrganicBuyers || 0, traders: s.numTraders || 0, mcap: t.mcap || 0, holders: t.holderCount || 0, pending,
    },
    pending,
    checks,
    pass: checks.fresh && checks.score && checks.volume && checks.launchpad,
  });
}
