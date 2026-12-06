// Share card images. /api/card?c=<mint> checks a coin live; /api/card?b=<signature> draws a buy,
// but only if the chain shows that the engine wallet in /config.js made it. Anything else gets the site image.
// Runs on Node (not edge): the image renderer needs WebAssembly, which the edge runtime refuses to compile.

import { ImageResponse } from '@vercel/og';
import { checkCard, buyCard, fonts } from './_card.js';
import { judge, MINT, siteConfig } from './_jup.js';
import { rpc, parse, ADDR } from './_chain.js';

const SIG = /^[1-9A-HJ-NP-Za-km-z]{80,90}$/;

async function image(tree, origin, cache) {
  return new ImageResponse(tree, { width: 1200, height: 630, fonts: await fonts(origin), headers: { 'cache-control': cache } });
}

export async function GET(req) {
  const u = new URL(req.url, 'https://' + (req.headers.get('x-forwarded-host') || req.headers.get('host'))), origin = u.origin, host = u.host;
  const fallback = () => Response.redirect(origin + '/og.jpg', 302);
  const c = u.searchParams.get('c') || '', b = u.searchParams.get('b') || '';
  try {
    if (MINT.test(c)) {
      const [cfg, d] = await Promise.all([siteConfig(origin), judge(c)]);
      if (!d) return fallback();
      let rank = null;
      if (d.pass) {
        try {
          const r = await fetch(`${origin}/api/board${cfg.ca ? '?exclude=' + cfg.ca : ''}`);
          const board = await r.json();
          const passing = (board.coins || []).filter((x) => x.pass && x.id !== cfg.ca);
          rank = passing.filter((x) => x.id !== d.coin.id && x.score > d.coin.score).length + 1;
        } catch { /* rank is a bonus */ }
      }
      return image(checkCard(d, { host, rank }), origin, 'public, s-maxage=300, stale-while-revalidate=600');
    }
    if (SIG.test(b)) {
      const cfg = await siteConfig(origin);
      if (!ADDR.test(cfg.engine || '')) return fallback();
      const j = await rpc({ jsonrpc: '2.0', id: 1, method: 'getTransaction', params: [b, { encoding: 'json', maxSupportedTransactionVersion: 0, commitment: 'confirmed' }] });
      const e = parse(j && j.result, cfg.engine, b);
      if (!e || e.kind !== 'buy') return fallback();
      const d = await judge(e.mint).catch(() => null);
      return image(buyCard(e, d, { host }), origin, 'public, s-maxage=3600, stale-while-revalidate=86400');
    }
  } catch { /* fall through */ }
  return fallback();
}
