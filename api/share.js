// Share links: /c/<mint> and /b/<signature>. X reads the card from the tags; people are sent on to the site.
export const config = { runtime: 'edge' };

import { MINT } from './_jup.js';

const SIG = /^[1-9A-HJ-NP-Za-km-z]{80,90}$/;
const esc = (s) => String(s).replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));

export default async function handler(req) {
  const u = new URL(req.url), origin = u.origin;
  const c = u.searchParams.get('c') || '', b = u.searchParams.get('b') || '';
  let img, dest, title, desc, self;
  if (MINT.test(c)) {
    // A new image URL every 10 minutes, so a fresh share shows the coin as it is now.
    img = `${origin}/api/card?c=${c}&t=${Math.floor(Date.now() / 6e5)}`;
    dest = `${origin}/?ca=${c}`;
    self = `${origin}/c/${c}`;
    let sym = '';
    try {
      const r = await fetch(`https://lite-api.jup.ag/tokens/v2/search?query=${c}`, { headers: { accept: 'application/json' } });
      const t = ((await r.json()) || []).find((x) => x && x.id === c);
      if (t && t.symbol) sym = '$' + t.symbol;
    } catch { /* title works without it */ }
    title = sym ? `${sym}: real buyers or bots?` : 'Real buyers or bots?';
    desc = 'Checked live on Jupiter’s organic score. Check any coin free.';
  } else if (SIG.test(b)) {
    img = `${origin}/api/card?b=${b}`;
    dest = `${origin}/#buys`;
    self = `${origin}/b/${b}`;
    title = '$ORGANIC bought a coin real people are buying';
    desc = 'Bought with creator fees, verified on-chain. Only buys real buyers.';
  } else {
    return Response.redirect(origin + '/', 302);
  }
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="ORGANIC">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(self)}">
<meta property="og:image" content="${esc(img)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(img)}">
<meta http-equiv="refresh" content="0;url=${esc(dest)}">
<style>html{background:#070d0a;color:#edf3ef;font:16px system-ui;display:grid;place-items:center;height:100%}a{color:#8fe3b0}</style>
</head><body><a href="${esc(dest)}">Open ORGANIC</a><script>location.replace(${JSON.stringify(dest)})</script></body></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, s-maxage=300' } });
}
