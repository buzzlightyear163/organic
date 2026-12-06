// Share cards (1200 x 630) drawn as plain element trees for @vercel/og.
// No JSX, so every node is { type, props: { style, children } }.

const C = {
  bg: '#070d0a', s1: '#0e1814', s2: '#132019', s3: '#182a21',
  ink: '#edf3ef', ink2: 'rgba(237,243,239,0.72)', ink3: 'rgba(237,243,239,0.48)', faint: 'rgba(237,243,239,0.24)',
  line: 'rgba(220,240,228,0.09)', line2: 'rgba(220,240,228,0.14)', mint: '#8fe3b0', deep: '#06130c',
};
const SANS = 'Geist', MONO = 'Geist Mono';

const h = (type, style, ...children) => {
  const kids = children.flat().filter((x) => x !== null && x !== undefined && x !== false && x !== '');
  const props = { style: { display: 'flex', ...style } };
  if (type === 'img') { props.src = style.src; delete props.style.src; props.width = style.width; props.height = style.height; }
  if (kids.length) props.children = kids.length === 1 ? kids[0] : kids;
  return { type, props };
};
const svg = (s) => 'data:image/svg+xml;base64,' + btoa(s);

const MARK = svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="22" y1="4" x2="78" y2="92" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#c8f6d9"/><stop offset=".5" stop-color="#8fe3b0"/><stop offset="1" stop-color="#4dbd84"/></linearGradient></defs><path d="M50 83 A46 46 0 0 1 12 27 A46 46 0 0 1 50 83Z" fill="url(#g)" opacity=".5"/><path d="M50 83 A46 46 0 0 0 88 19 A46 46 0 0 0 50 83Z" fill="url(#g)"/></svg>');
const ICON = {
  ok: (c) => svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`),
  no: (c) => svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round"><path d="M7 7l10 10M17 7L7 17"/></svg>`),
  wait: (c) => svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>`),
};

// Geist ships a Latin subset, so anything outside it is dropped instead of drawn as empty boxes.
const clean = (s, max) => {
  const t = String(s || '').replace(/[^\x20-\x7E -ÿ]/g, '').replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t;
};
const short = (a) => (a ? a.slice(0, 4) + '…' + a.slice(-4) : '');
const compact = (n) => n >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : String(Math.round(n));
const usd = (n) => '$' + compact(n || 0);
const age = (ms) => {
  const m = Math.max(0, Math.floor(ms / 6e4));
  if (m < 60) return m + 'm';
  const hrs = Math.floor(m / 60);
  if (hrs < 48) return hrs + 'h ' + (m % 60) + 'm';
  return Math.floor(hrs / 24) + 'd ' + (hrs % 24) + 'h';
};
const stamp = (t) => {
  const d = new Date(t);
  const mon = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  return `${mon} · ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC`;
};

function frame(pill, body, footL, footR) {
  return h('div', {
    width: 1200, height: 630, flexDirection: 'column', padding: '54px 64px 50px', fontFamily: SANS, color: C.ink,
    backgroundColor: C.bg,
    backgroundImage: 'radial-gradient(circle at 88% -10%, rgba(143,227,176,0.20), rgba(7,13,10,0) 52%), linear-gradient(180deg, #0f1f17 0%, #070d0a 72%)',
  },
  h('div', { position: 'absolute', top: 0, left: 0, width: 1200, height: 630,
    backgroundImage: 'radial-gradient(rgba(220,240,228,0.075) 1.2px, rgba(0,0,0,0) 1.4px)', backgroundSize: '24px 24px' }),
  h('div', { alignItems: 'center', justifyContent: 'space-between' },
    h('div', { alignItems: 'center', gap: 14 },
      h('img', { src: MARK, width: 38, height: 38 }),
      h('div', { fontSize: 27, fontWeight: 600, letterSpacing: '-0.01em' }, 'ORGANIC')),
    h('div', { alignItems: 'center', gap: 10, height: 40, padding: '0 18px', borderRadius: 999, border: `1px solid ${C.line2}`,
      backgroundColor: 'rgba(14,24,20,0.7)', fontFamily: MONO, fontSize: 16, color: C.ink2, letterSpacing: '0.04em' },
      h('div', { width: 9, height: 9, borderRadius: 9, backgroundColor: C.mint, boxShadow: '0 0 0 4px rgba(143,227,176,0.18)' }),
      pill)),
  h('div', { flex: 1, alignItems: 'center', gap: 44 }, body),
  h('div', { alignItems: 'center', justifyContent: 'space-between', paddingTop: 22, borderTop: `1px solid ${C.line}` },
    h('div', { fontSize: 21, color: C.ink2 }, footL),
    h('div', { fontFamily: MONO, fontSize: 17, color: C.ink3 }, footR)));
}

function avatar(sym, size) {
  return h('div', { width: size, height: size, borderRadius: size, alignItems: 'center', justifyContent: 'center', flexShrink: 0,
    backgroundColor: C.s2, border: `1px solid ${C.line2}`, color: C.mint, fontSize: Math.round(size * 0.46), fontWeight: 600 },
  (sym || '?').slice(0, 1).toUpperCase());
}

function stat(label, value, accent) {
  return h('div', { flexDirection: 'column', gap: 6, flex: 1 },
    h('div', { fontSize: 17, color: C.ink3 }, label),
    h('div', { fontSize: 32, fontWeight: 600, letterSpacing: '-0.02em', color: accent ? C.mint : C.ink }, value));
}

const symSize = (s, big) => {
  const n = s.length + 1;
  return big ? (n <= 5 ? 150 : n <= 7 ? 124 : n <= 9 ? 100 : 82) : (n <= 5 ? 96 : n <= 7 ? 84 : n <= 9 ? 70 : 58);
};

// d: result of judge(), opt: { host, rank }
export function checkCard(d, opt) {
  const c = d.coin, k = d.checks, pend = !!d.pending;
  const sym = clean(c.symbol, 12) || short(c.id), name = clean(c.name, 30);
  const fails = [
    !k.fresh && 'older than 7 days',
    !pend && !k.score && 'score under 55',
    !k.volume && 'under $20K volume in 1h',
    !k.launchpad && 'not from a launchpad',
  ].filter(Boolean);

  let verdict, sub, kind;
  if (d.pass) {
    kind = 'ok'; verdict = 'Passes the ORGANIC rule';
    sub = opt.rank === 1 ? 'Top score that passes right now. Next in line for $ORGANIC.' : opt.rank ? `Ranks #${opt.rank} right now. Only #1 gets bought.` : 'Real people are buying it.';
  } else if (pend && !fails.length) {
    kind = 'wait'; verdict = 'Not scored yet';
    sub = 'Too new for Jupiter to judge. ORGANIC waits for real buyers.';
  } else {
    kind = 'no'; verdict = pend ? 'Not scored yet, and fails' : "Doesn't pass the rule";
    sub = 'Fails: ' + fails.join(' · ');
  }
  const vc = kind === 'ok' ? C.deep : C.ink;
  const verdictPill = h('div', { alignItems: 'center', gap: 12, height: 56, padding: '0 24px 0 18px', borderRadius: 999, fontSize: 24, fontWeight: 600,
    backgroundColor: kind === 'ok' ? C.mint : 'rgba(19,32,25,0.9)', color: vc, border: `1px solid ${kind === 'ok' ? C.mint : C.faint}` },
  h('img', { src: ICON[kind](kind === 'ok' ? C.deep : kind === 'wait' ? C.ink2 : C.ink), width: 26, height: 26 }), verdict);

  const left = h('div', { flexDirection: 'column', width: 540 },
    h('div', { fontFamily: MONO, fontSize: 17, color: C.ink3, letterSpacing: '0.08em' }, 'COIN CHECK'),
    h('div', { alignItems: 'center', gap: 24, marginTop: 18 },
      avatar(sym, 96),
      h('div', { flexDirection: 'column' },
        h('div', { fontSize: symSize(sym, false), fontWeight: 600, letterSpacing: '-0.045em', lineHeight: 1 }, '$' + sym),
        name ? h('div', { fontSize: 24, color: C.ink2, marginTop: 10 }, name + (c.launchpad ? ' · ' + clean(c.launchpad, 16) : '')) : null)),
    h('div', { marginTop: 34 }, verdictPill),
    h('div', { fontSize: 22, color: kind === 'ok' ? C.mint : C.ink2, marginTop: 18, lineHeight: 1.35, maxWidth: 530 }, sub));

  const pct = Math.max(0, Math.min(100, c.score));
  const bar = h('div', { position: 'relative', width: '100%', height: 46, flexDirection: 'column' },
    h('div', { width: '100%', height: 12, borderRadius: 12, backgroundColor: C.s3 },
      h('div', { width: `${pend ? 0 : Math.max(pct, 2)}%`, height: 12, borderRadius: 12,
        backgroundImage: 'linear-gradient(90deg, #4dbd84, #8fe3b0)' })),
    h('div', { position: 'absolute', left: '55%', top: -6, width: 2, height: 24, backgroundColor: C.ink2 }),
    h('div', { position: 'absolute', left: '53%', top: 24, fontFamily: MONO, fontSize: 15, color: C.ink3 }, '55'));

  const right = h('div', { flexDirection: 'column', flex: 1, padding: '34px 36px 30px', borderRadius: 30,
    backgroundColor: 'rgba(14,24,20,0.82)', border: `1px solid ${C.line2}` },
  h('div', { fontFamily: MONO, fontSize: 16, color: C.ink3, letterSpacing: '0.06em' }, 'JUPITER ORGANIC SCORE'),
  h('div', { alignItems: 'flex-end', gap: 14, marginTop: 6 },
    h('div', { fontSize: pend ? 76 : 104, fontWeight: 600, letterSpacing: '-0.05em', lineHeight: 1.05, color: k.score ? C.mint : C.ink }, pend ? 'Pending' : c.score.toFixed(1)),
    pend ? null : h('div', { fontFamily: MONO, fontSize: 20, color: C.ink3, marginBottom: 16 }, '/ 100')),
  h('div', { marginTop: 18 }, bar),
  h('div', { gap: 18, marginTop: 26 },
    stat('Organic vol 1h', pend ? '—' : Math.round(c.share) + '%', !pend && c.share >= 50),
    stat(pend ? 'Traders 1h' : 'Real buyers 1h', compact(pend ? c.traders : c.organicBuyers)),
    stat('Age', c.ageMs != null ? age(c.ageMs) : '?')));

  return frame('LIVE · CHECKED ON JUPITER', [left, right],
    `Check any coin free at ${opt.host}`, `Volume 1h ${usd(c.vol)}`);
}

// b: parsed buy { sig, t, mint, tokens, sol }, d: judge() of the bought coin (may be null), opt: { host }
export function buyCard(b, d, opt) {
  const c = d && d.coin;
  const sym = clean((c && c.symbol) || b.symbol, 12) || short(b.mint), name = clean((c && c.name) || b.name, 30);
  const left = h('div', { flexDirection: 'column', width: 560 },
    h('div', { fontFamily: MONO, fontSize: 18, color: C.ink3, letterSpacing: '0.08em' }, '$ORGANIC BOUGHT'),
    h('div', { alignItems: 'center', gap: 26, marginTop: 14 },
      avatar(sym, 104),
      h('div', { fontSize: symSize(sym, true), fontWeight: 600, letterSpacing: '-0.05em', lineHeight: 1, color: C.mint }, '$' + sym)),
    name ? h('div', { fontSize: 26, color: C.ink2, marginTop: 18 }, name) : null,
    h('div', { fontSize: 24, color: C.ink, marginTop: 30, lineHeight: 1.35, maxWidth: 560 },
      'The new coin real people were buying, ranked by Jupiter’s organic score.'));

  const row = (k, v, mono) => h('div', { justifyContent: 'space-between', alignItems: 'center', paddingTop: 12, paddingBottom: 12, borderTop: `1px solid ${C.line}` },
    h('div', { fontSize: 19, color: C.ink3 }, k),
    h('div', { fontSize: 21, color: C.ink, fontFamily: mono ? MONO : SANS }, v));

  const right = h('div', { flexDirection: 'column', flex: 1, padding: '28px 34px 12px', borderRadius: 30,
    backgroundColor: 'rgba(14,24,20,0.82)', border: `1px solid ${C.line2}` },
  h('div', { fontFamily: MONO, fontSize: 16, color: C.ink3, letterSpacing: '0.06em' }, 'BOUGHT WITH CREATOR FEES'),
  h('div', { alignItems: 'flex-end', gap: 14, marginTop: 4, marginBottom: 12 },
    h('div', { fontSize: 84, fontWeight: 600, letterSpacing: '-0.05em', lineHeight: 1.05 }, b.sol >= 10 ? b.sol.toFixed(1) : b.sol.toFixed(2)),
    h('div', { fontSize: 32, fontWeight: 500, color: C.ink2, marginBottom: 12 }, 'SOL')),
  row('When', stamp(b.t)),
  row('Tokens', compact(b.tokens) + ' ' + sym),
  c && c.score ? row('Organic score now', c.score.toFixed(1)) : null,
  row('Transaction', short(b.sig), true));

  return frame('VERIFIED ON-CHAIN', [left, right],
    'Only buys real buyers. Check any coin free.', opt.host);
}

let FONTS;
export function fonts(origin) {
  if (!FONTS) {
    const get = (f) => fetch(`${origin}/fonts/${f}.woff`).then((r) => { if (!r.ok) throw new Error('font ' + f); return r.arrayBuffer(); });
    FONTS = Promise.all([
      get('geist-400').then((data) => ({ name: SANS, data, weight: 400, style: 'normal' })),
      get('geist-500').then((data) => ({ name: SANS, data, weight: 500, style: 'normal' })),
      get('geist-600').then((data) => ({ name: SANS, data, weight: 600, style: 'normal' })),
      get('geist-mono-400').then((data) => ({ name: MONO, data, weight: 400, style: 'normal' })),
    ]).catch((e) => { FONTS = null; throw e; });
  }
  return FONTS;
}
