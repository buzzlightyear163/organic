// Live Jupiter lookup of one coin, judged against the ORGANIC rule. Shared by /api/check and the share cards.
export const RULE = { maxAgeDays: 7, minScore: 55, minVol1h: 20000 };
const EXCLUDE = new Set(['stable', 'stocks', 'xstocks', 'rwa', 'equities', 'prestocks', 'lst']);
export const MINT = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

// Returns null if Jupiter does not know the coin; throws if Jupiter does not answer.
export async function judge(mint) {
  const r = await fetch(`https://lite-api.jup.ag/tokens/v2/search?query=${mint}`, { headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error('jupiter ' + r.status);
  const list = await r.json();
  const t = (list || []).find((x) => x && x.id === mint);
  if (!t) return null;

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
  return {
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
  };
}

// The launch settings live in /config.js so the site, the cards and the engine read one place.
export async function siteConfig(origin) {
  try {
    const r = await fetch(origin + '/config.js', { headers: { accept: 'text/javascript' } });
    const m = (await r.text()).match(/window\.ORGANIC\s*=\s*(\{[\s\S]*?\})\s*;?/);
    return m ? JSON.parse(m[1]) : {};
  } catch { return {}; }
}
