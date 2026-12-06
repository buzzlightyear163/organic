'use strict';
// ORGANIC buy engine.
// Every hour (UTC) it: 1) claims the wallet's pump.fun creator fees (bonding curve + PumpSwap),
// 2) reads the leader from the site's own board (same rule the site shows),
// 3) buys the leader through Jupiter with the claimed fees. If nothing passes the rule, the fees wait.

const fs = require('fs');
const path = require('path');
const {
  Connection, Keypair, PublicKey, VersionedTransaction, TransactionMessage, ComputeBudgetProgram,
} = require('@solana/web3.js');
const spl = require('@solana/spl-token');
const bs58mod = require('bs58');
const bs58 = bs58mod.default || bs58mod;
const PumpSdkLib = require('@pump-fun/pump-sdk');
const { OnlinePumpSdk, PUMP_SDK, canonicalPumpPoolPda, getPumpAmmProgram } = PumpSdkLib;
const H = require('./holders');

const DIR = __dirname;
const ENV = path.join(DIR, '.env');
const STATE = path.join(DIR, 'state.json');
const LOGDIR = path.join(DIR, 'logs');
const LOCK = path.join(DIR, 'motor.lock');
const SOL_MINT = 'So11111111111111111111111111111111111111112';
const JUP = 'https://api.jup.ag/swap/v2';
const LAMPORTS = 1e9;

const DEFAULTS = {
  PRIVATE_KEY: '',
  RPC_URL: 'https://api.mainnet-beta.solana.com',
  SITE_URL: 'https://organic-rust-five.vercel.app',
  OWN_CA: '',
  BUY_PERCENT: '100',
  RESERVE_SOL: '0.02',
  MIN_BUY_SOL: '1',
  MAX_BUY_SOL: '0',
  MIN_CLAIM_SOL: '0.002',
  PRIORITY_MICROLAMPORTS: '100000',
  JUP_API_KEY: '',
  MIN_HOLD: '1000000',
  MAX_HOLDERS: '100',
  EXCLUDE: '',
};

// ---------- config ----------
function readEnv() {
  const out = { ...DEFAULTS };
  if (fs.existsSync(ENV)) {
    for (const line of fs.readFileSync(ENV, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
      if (m) out[m[1]] = m[2].replace(/^"(.*)"$/, '$1');
    }
  }
  return out;
}

function writeEnv(values) {
  const cur = { ...readEnv(), ...values };
  const lines = [
    '# ORGANIC motor. Dela ALDRIG den har filen med nagon: PRIVATE_KEY ar nyckeln till planboken.',
    ...Object.keys(DEFAULTS).map((k) => `${k}=${cur[k] ?? ''}`),
  ];
  fs.writeFileSync(ENV, lines.join('\r\n') + '\r\n');
}

function parseKey(s) {
  s = (s || '').trim();
  if (!s) throw new Error('Ingen nyckel inlagd. Välj "Ställ in plånbok" först.');
  try {
    if (s.startsWith('[')) return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(s)));
    return Keypair.fromSecretKey(bs58.decode(s));
  } catch {
    throw new Error('Nyckeln ser inte rätt ut. Den ska vara den långa privata nyckeln från Phantom.');
  }
}

function num(v, d) { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : d; }

function loadConfig() {
  const e = readEnv();
  return {
    raw: e,
    rpc: e.RPC_URL || DEFAULTS.RPC_URL,
    site: (e.SITE_URL || DEFAULTS.SITE_URL).replace(/\/+$/, ''),
    ownCa: (e.OWN_CA || '').trim(),
    pct: Math.max(0, Math.min(100, num(e.BUY_PERCENT, 100))),
    reserve: Math.round(num(e.RESERVE_SOL, 0.02) * LAMPORTS),
    minBuy: Math.round(num(e.MIN_BUY_SOL, 1) * LAMPORTS),
    maxBuy: Math.round(num(e.MAX_BUY_SOL, 0) * LAMPORTS),
    minClaim: Math.round(num(e.MIN_CLAIM_SOL, 0.002) * LAMPORTS),
    priority: Math.round(num(e.PRIORITY_MICROLAMPORTS, 100000)),
    jupKey: (e.JUP_API_KEY || '').trim(),
    minHold: Math.max(0, num(e.MIN_HOLD, 1000000)),
    maxHolders: Math.max(1, Math.min(500, Math.round(num(e.MAX_HOLDERS, 100)))),
    exclude: String(e.EXCLUDE || '').split(/[\s,]+/).filter(Boolean),
  };
}

// ctx = { cfg, conn, sdk, kp }  (kp may be { publicKey } only, for read-only checks)
function makeContext({ requireKey = true, publicKey } = {}) {
  const cfg = loadConfig();
  const conn = new Connection(cfg.rpc, 'confirmed');
  const sdk = new OnlinePumpSdk(conn);
  let kp;
  if (publicKey) kp = { publicKey: new PublicKey(publicKey) };
  else if (requireKey) kp = parseKey(cfg.raw.PRIVATE_KEY);
  return { cfg, conn, sdk, kp };
}

// ---------- state + log ----------
function loadState() {
  try { return { budget: 0, claimedTotal: 0, boughtTotal: 0, buys: [], skips: 0, snaps: [], pendingDist: [], shares: [], ...JSON.parse(fs.readFileSync(STATE, 'utf8')) }; }
  catch { return { budget: 0, claimedTotal: 0, boughtTotal: 0, buys: [], skips: 0, snaps: [], pendingDist: [], shares: [] }; }
}
function saveState(st) { fs.writeFileSync(STATE, JSON.stringify(st, null, 2)); }

const sol = (l) => (Number(l) / LAMPORTS).toFixed(4);
const utc = (d = new Date()) => d.toISOString().slice(11, 16) + ' UTC';
const sv = (d = new Date()) => d.toLocaleTimeString('sv-SE', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit' });
const solscan = (sig) => `https://solscan.io/tx/${sig}`;

let quiet = false;
function log(msg) {
  const line = `[${sv()}] ${msg}`;
  if (!quiet) console.log(line);
  try {
    fs.mkdirSync(LOGDIR, { recursive: true });
    fs.appendFileSync(path.join(LOGDIR, `motor-${new Date().toISOString().slice(0, 7)}.log`), `${new Date().toISOString()} ${msg}\n`);
  } catch { /* logging must never stop the engine */ }
}
function setQuiet(q) { quiet = q; }

// ---------- http ----------
async function getJson(url, headers = {}) {
  const r = await fetch(url, { headers: { accept: 'application/json', ...headers }, signal: AbortSignal.timeout(25000) });
  const text = await r.text();
  let j; try { j = JSON.parse(text); } catch { j = null; }
  if (!r.ok) throw new Error(`${r.status} ${(j && (j.error || j.message)) || text.slice(0, 120)}`);
  return j;
}
async function postJson(url, body, headers = {}) {
  const r = await fetch(url, {
    method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', ...headers },
    body: JSON.stringify(body), signal: AbortSignal.timeout(60000),
  });
  const text = await r.text();
  let j; try { j = JSON.parse(text); } catch { j = null; }
  if (!r.ok) throw new Error(`${r.status} ${(j && (j.error || j.message)) || text.slice(0, 120)}`);
  return j;
}

// ---------- chain ----------
async function buildTx(conn, payer, ixs, microLamports, units = 200000) {
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash('confirmed');
  const msg = new TransactionMessage({
    payerKey: payer.publicKey,
    recentBlockhash: blockhash,
    instructions: [
      ComputeBudgetProgram.setComputeUnitLimit({ units }),
      ComputeBudgetProgram.setComputeUnitPrice({ microLamports }),
      ...ixs,
    ],
  }).compileToV0Message();
  const tx = new VersionedTransaction(msg);
  if (payer.secretKey) tx.sign([payer]);
  return { tx, lastValidBlockHeight };
}

async function sendAndConfirm(conn, tx, lastValidBlockHeight) {
  const raw = tx.serialize();
  const sig = await conn.sendRawTransaction(raw, { skipPreflight: false, maxRetries: 3 });
  const started = Date.now();
  while (Date.now() - started < 90000) {
    await new Promise((r) => setTimeout(r, 2500));
    const { value } = await conn.getSignatureStatuses([sig]);
    const s = value && value[0];
    if (s && s.err) throw new Error(`transaktionen misslyckades (${JSON.stringify(s.err)}) tx ${sig}`);
    if (s && (s.confirmationStatus === 'confirmed' || s.confirmationStatus === 'finalized')) return sig;
    const height = await conn.getBlockHeight('confirmed').catch(() => 0);
    if (height && height > lastValidBlockHeight) break;
    conn.sendRawTransaction(raw, { skipPreflight: true, maxRetries: 0 }).catch(() => {});
  }
  throw new Error(`transaktionen bekräftades inte i tid. Kolla ${solscan(sig)}`);
}

function simSummary(v) {
  if (!v) return { ok: false, error: 'ingen simulering' };
  if (v.err) {
    const logs = (v.logs || []).filter((l) => /error|insufficient|failed/i.test(l)).slice(-3);
    return { ok: false, error: JSON.stringify(v.err), logs };
  }
  return { ok: true, units: v.unitsConsumed };
}

// ---------- steps ----------
function decodeAcc(program, names, data) {
  for (const n of names) { try { return program.coder.accounts.decode(n, data); } catch { /* try next name */ } }
  throw new Error('kunde inte läsa poolkontot');
}
const big = (bn) => BigInt(bn ? bn.toString() : '0');

// Where the creator fees sit right now:
//  vault = already in the creator vaults (pump.fun + PumpSwap), ready to collect
//  curve = left on the coin's bonding curve by newer trades (must be swept first)
//  pool  = left in the coin's PumpSwap pool after graduation (must be swept first)
async function feeState(ctx) {
  const vault = big(await ctx.sdk.getCreatorVaultBalanceBothPrograms(ctx.kp.publicKey));
  const out = { vault, curve: 0n, pool: 0n, bc: null, poolAcc: null, creatorOk: true, mint: null };
  if (ctx.cfg.ownCa) {
    const mint = new PublicKey(ctx.cfg.ownCa);
    out.mint = mint;
    const bc = await ctx.sdk.fetchBondingCurve(mint);
    out.bc = bc;
    out.creatorOk = bc.creator.equals(ctx.kp.publicKey);
    out.curve = big(bc.creatorFee);
    if (bc.complete) {
      const info = await ctx.conn.getAccountInfo(canonicalPumpPoolPda(mint));
      if (info) {
        const pool = decodeAcc(getPumpAmmProgram(ctx.conn), ['Pool', 'pool'], info.data);
        out.poolAcc = pool;
        if (pool.coinCreator && pool.coinCreator.equals(ctx.kp.publicKey)) out.pool = big(pool.creatorFees);
        else out.creatorOk = false;
      }
    }
  }
  out.total = out.vault + (out.creatorOk ? out.curve + out.pool : 0n);
  return out;
}

async function pendingFees(ctx) { return Number((await feeState(ctx)).total); }

async function claimFees(ctx, { dry = false } = {}) {
  const fs0 = await feeState(ctx);
  const pending = Number(fs0.total);
  if (fs0.mint && !fs0.creatorOk) {
    throw new Error('plånboken är inte creator för $ORGANIC (coinen är skapad med holder rewards eller fee sharing, eller med en annan plånbok). Motorn kan då inte hämta avgifterna.');
  }
  if (pending < ctx.cfg.minClaim) return { pending, claimed: 0, skipped: true, parts: fs0 };
  const ixs = [];
  if (fs0.curve > 0n) {
    ixs.push(await PUMP_SDK.sweepCreatorFeeInstruction({ payer: ctx.kp.publicKey, mint: fs0.mint, creator: fs0.bc.creator, quoteMint: fs0.bc.quoteMint }));
  }
  if (fs0.pool > 0n) {
    ixs.push(await PUMP_SDK.sweepPoolCreatorFeeInstruction({ payer: ctx.kp.publicKey, mint: fs0.mint, coinCreator: fs0.poolAcc.coinCreator, quoteMint: fs0.poolAcc.quoteMint }));
  }
  ixs.push(...await ctx.sdk.collectCoinCreatorFeeInstructions(ctx.kp.publicKey, ctx.kp.publicKey));
  const { tx, lastValidBlockHeight } = await buildTx(ctx.conn, ctx.kp, ixs, ctx.cfg.priority);
  if (dry) {
    const sim = await ctx.conn.simulateTransaction(tx, { sigVerify: false, replaceRecentBlockhash: true });
    return { pending, claimed: 0, dry: true, sim: simSummary(sim.value), parts: fs0 };
  }
  const sig = await sendAndConfirm(ctx.conn, tx, lastValidBlockHeight);
  // Every bucket read above is moved in full by this transaction, so the claimed amount is exactly what was pending.
  return { pending, claimed: pending, sig, parts: fs0 };
}

async function getLeader(ctx) {
  const q = ctx.cfg.ownCa ? `?exclude=${encodeURIComponent(ctx.cfg.ownCa)}` : '';
  const board = await getJson(`${ctx.cfg.site}/api/board${q}`);
  const now = Date.now();
  const leader = (board.coins || []).find((c) => c && c.pass && c.id !== ctx.cfg.ownCa
    && c.checks && c.checks.score && c.checks.volume && c.checks.launchpad
    && c.created && now - c.created <= 7 * 864e5) || null;
  return { leader, board };
}

async function buyToken(ctx, mint, lamports, { dry = false } = {}) {
  const headers = ctx.cfg.jupKey ? { 'x-api-key': ctx.cfg.jupKey } : {};
  const qs = new URLSearchParams({ inputMint: SOL_MINT, outputMint: mint, amount: String(lamports), taker: ctx.kp.publicKey.toBase58() });
  const order = await getJson(`${JUP}/order?${qs}`, headers);
  if (!order || !order.transaction) {
    const why = order ? [order.errorCode, order.errorMessage || order.error].filter((x) => x !== undefined && x !== null && x !== '').join(' ') : '';
    throw new Error(`Jupiter kunde inte bygga köpet (${why || 'okänt fel'}). Har plånboken tillräckligt med SOL?`);
  }
  const tx = VersionedTransaction.deserialize(Buffer.from(order.transaction, 'base64'));
  if (dry) {
    const sim = await ctx.conn.simulateTransaction(tx, { sigVerify: false, replaceRecentBlockhash: true });
    return { dry: true, outAmount: order.outAmount, router: order.router, sim: simSummary(sim.value) };
  }
  tx.sign([ctx.kp]);
  const signedTransaction = Buffer.from(tx.serialize()).toString('base64');
  const res = await postJson(`${JUP}/execute`, { signedTransaction, requestId: order.requestId }, headers);
  if (!res || res.status !== 'Success') {
    throw new Error(`köpet gick inte igenom (${res && res.code} ${(res && res.error) || ''})${res && res.signature ? ' tx ' + res.signature : ''}`);
  }
  return { sig: res.signature, outAmount: order.outAmount, router: order.router };
}


// ---------- holder sharing ----------
async function takeSnapshot(ctx, st) {
  if (!ctx.cfg.ownCa) return null;
  const r = await H.snapshot(ctx.conn, st, ctx.cfg.ownCa);
  return r;
}
function roundHolders(ctx, st) {
  return H.eligible(st, { ownCa: ctx.cfg.ownCa, engine: ctx.kp.publicKey.toBase58(), minHold: ctx.cfg.minHold, maxHolders: ctx.cfg.maxHolders, exclude: ctx.cfg.exclude });
}
async function tokenBalance(conn, owner, mint) {
  try {
    const m = new PublicKey(mint), info = await conn.getAccountInfo(m);
    const ata = spl.getAssociatedTokenAddressSync(m, owner, false, info.owner);
    const b = await conn.getTokenAccountBalance(ata, 'confirmed');
    return BigInt(b.value.amount);
  } catch { return 0n; }
}
// Send shares in batches. Returns what was sent and what is left to retry next round.
async function sendShares(ctx, job) {
  const { conn, kp, cfg } = ctx;
  const sent = [], left = [], sigs = [];
  for (let i = 0; i < job.shares.length; i += H.BATCH) {
    const part = job.shares.slice(i, i + H.BATCH).map((x) => ({ owner: x.owner, amount: BigInt(x.amount) }));
    let ok = false;
    for (let attempt = 0; attempt < 2 && !ok; attempt++) {
      try {
        const ixs = H.batchIxs({ mint: job.mint, program: job.program, decimals: job.decimals, from: kp.publicKey.toBase58(), shares: part });
        const { tx, lastValidBlockHeight } = await buildTx(conn, kp, ixs, cfg.priority, 400000);
        const sig = await sendAndConfirm(conn, tx, lastValidBlockHeight);
        sigs.push(sig); sent.push(...part); ok = true;
      } catch (e) {
        if (attempt === 1) { log(`En del av delningen gick inte igenom (${e.message}). Försöker igen nästa runda.`); left.push(...part); }
      }
    }
  }
  return { sent, left, sigs };
}
async function retryPending(ctx, st) {
  const jobs = st.pendingDist || [];
  if (!jobs.length) return;
  const keep = [];
  for (const job of jobs) {
    const r = await sendShares(ctx, job);
    if (r.sent.length) log(`Skickade ${job.symbol} till ${r.sent.length} holders som blev över från förra rundan.`);
    if (r.left.length) keep.push({ ...job, shares: r.left.map((x) => ({ owner: x.owner, amount: x.amount.toString() })) });
  }
  st.pendingDist = keep; saveState(st);
}

// ---------- one hourly run ----------
async function runCycle(ctx, { dry = false } = {}) {
  const { cfg, conn, kp } = ctx;
  const st = loadState();
  const tag = dry ? 'TEST · ' : '';

  // 1. claim
  try {
    const c = await claimFees(ctx, { dry });
    if (c.skipped) log(`${tag}Väntande avgifter: ${sol(c.pending)} SOL. Hämtas när det är minst ${sol(cfg.minClaim)} SOL.`);
    else if (dry) log(`${tag}Väntande avgifter: ${sol(c.pending)} SOL. Hämtningen testad: ${c.sim.ok ? 'fungerar' : 'skulle misslyckas (' + c.sim.error + ')'}.`);
    else {
      const add = Math.floor(c.claimed * cfg.pct / 100);
      st.budget += add; st.claimedTotal += c.claimed; saveState(st);
      log(`Hämtade ${sol(c.claimed)} SOL i avgifter. ${sol(add)} SOL går till köp. ${solscan(c.sig)}`);
    }
  } catch (e) {
    log(`${tag}Kunde inte hämta avgifterna: ${e.message}`);
  }

  // holders: one more snapshot, then finish anything left over from last round
  if (!cfg.ownCa) log(`${tag}Ingen $ORGANIC-CA är inställd, så motorn vet inte vilka holders som ska få coinen. Lägg in CA:n i menyn (val 1).`);
  else {
    try { const r = await takeSnapshot(ctx, st); saveState(st); log(`${tag}Holders just nu: ${r.holders}.`); }
    catch (e) { log(`${tag}Kunde inte läsa holders (${e.message}).`); }
  }
  if (!dry) { try { await retryPending(ctx, st); } catch (e) { log(`Kunde inte skicka restposter: ${e.message}`); } }

  // 2. leader
  let leader;
  try { ({ leader } = await getLeader(ctx)); }
  catch (e) { log(`${tag}Kunde inte läsa topplistan (${e.message}). Försöker igen nästa timme.`); return { ok: false }; }
  if (!leader) {
    if (!dry) { st.skips = (st.skips || 0) + 1; saveState(st); }
    log(`${tag}Ingen ny coin klarar regeln just nu. Avgifterna väntar till nästa timme.`);
    return { ok: true, leader: null };
  }
  log(`${tag}Ledare: ${leader.symbol} · score ${Number(leader.score).toFixed(2)} · $${Math.round(leader.vol).toLocaleString('en-US')} volym senaste timmen`);

  // 3. who shares this round, and what sending to them costs
  const round = cfg.ownCa ? roundHolders(ctx, st) : { list: [], snaps: 0 };
  if (!round.list.length) {
    const why = !cfg.ownCa ? 'ingen CA inställd' : round.snaps < 2 ? 'motorn behöver minst två saldokontroller (de tas var 15:e minut)' : `ingen holder har haft minst ${cfg.minHold.toLocaleString('sv-SE')} $ORGANIC hela timmen`;
    log(`${tag}Ingen att dela med än (${why}). Avgifterna väntar, inget köps den här rundan.`);
    if (!dry) return { ok: true, leader, waiting: true };
  }
  let cost = { lamports: 0, missing: 0 };
  try { cost = await H.sendCost(conn, leader.id, round.list.map((x) => x.owner), cfg.priority); }
  catch (e) { log(`${tag}Kunde inte räkna kostnaden för att dela (${e.message}).`); if (!dry) return { ok: false, leader }; }
  if (round.list.length) log(`${tag}Delas med ${round.list.length} holders (${round.snaps} saldokontroller den här timmen). ${cost.missing} av dem behöver ett nytt konto för coinen, kostnad cirka ${sol(cost.lamports)} SOL.`);

  // 4. amount
  const bal = await conn.getBalance(kp.publicKey);
  let spend = Math.min(st.budget - cost.lamports, bal - cfg.reserve - cost.lamports);
  if (cfg.maxBuy > 0) spend = Math.min(spend, cfg.maxBuy);
  spend = Math.floor(spend);

  if (dry) {
    const amt = spend >= cfg.minBuy ? spend : 10_000_000; // test with 0.01 SOL until the budget is big enough
    if (spend < cfg.minBuy) log(`${tag}Budget ${sol(Math.max(0, st.budget))} SOL räcker inte till minsta köp (${sol(cfg.minBuy)} SOL) plus delningen, så motorn skulle spara till nästa timme. Testar köpet med 0,01 SOL.`);
    try {
      const r = await buyToken(ctx, leader.id, amt, { dry: true });
      log(`${tag}Skulle köpa ${leader.symbol} för ${sol(amt)} SOL via Jupiter. Köpet testat: ${r.sim.ok ? 'fungerar' : 'skulle misslyckas (' + r.sim.error + ')'}.`);
      if (!r.sim.ok && bal < amt + 5_000_000) log(`${tag}Plånboken har ${sol(bal)} SOL, det räcker inte för testköpet. Det är normalt innan avgifter kommit in.`);
    } catch (e) { log(`${tag}Kunde inte testa köpet: ${e.message}`); }
    log(`${tag}Budget att köpa för: ${sol(st.budget)} SOL. Saldo: ${sol(bal)} SOL. Inget skickades.`);
    return { ok: true, leader };
  }

  if (spend < cfg.minBuy) {
    if (bal < cfg.reserve + cfg.minBuy + cost.lamports && st.budget >= cfg.minBuy + cost.lamports) log(`Plånboken har bara ${sol(bal)} SOL. Den behöver minst ${sol(cfg.reserve)} SOL extra för nätverksavgifter.`);
    else log(`Budget ${sol(st.budget)} SOL räcker inte till minsta köp (${sol(cfg.minBuy)} SOL) plus delningen (${sol(cost.lamports)} SOL). Sparar till nästa timme.`);
    return { ok: true, leader };
  }

  // 5. buy
  try {
    const before = await tokenBalance(conn, kp.publicKey, leader.id);
    const r = await buyToken(ctx, leader.id, spend);
    const st2 = loadState();
    st2.budget = Math.max(0, st2.budget - spend); st2.boughtTotal += spend;
    st2.buys = [{ t: Date.now(), mint: leader.id, symbol: leader.symbol, lamports: spend, out: r.outAmount, sig: r.sig }, ...(st2.buys || [])].slice(0, 500);
    saveState(st2);
    log(`KÖPT: ${leader.symbol} för ${sol(spend)} SOL. ${solscan(r.sig)}`);

    // 6. share it with the holders
    await new Promise((res) => setTimeout(res, 4000));
    let got = (await tokenBalance(conn, kp.publicKey, leader.id)) - before;
    if (got <= 0n) got = BigInt(r.outAmount || '0');
    const shares = H.split(got, round.list);
    const job = { t: Date.now(), mint: leader.id, symbol: leader.symbol, program: cost.program, decimals: cost.decimals, shares: shares.map((x) => ({ owner: x.owner, amount: x.amount.toString() })) };
    const balBefore = await conn.getBalance(kp.publicKey);
    const d = await sendShares(ctx, job);
    const spent = Math.max(0, balBefore - (await conn.getBalance(kp.publicKey)));
    const st3 = loadState();
    st3.budget = Math.max(0, st3.budget - spent);
    if (d.left.length) st3.pendingDist = [...(st3.pendingDist || []), { ...job, shares: d.left.map((x) => ({ owner: x.owner, amount: x.amount.toString() })) }];
    st3.shares = [{ t: Date.now(), mint: leader.id, symbol: leader.symbol, holders: d.sent.length, sigs: d.sigs }, ...(st3.shares || [])].slice(0, 500);
    saveState(st3);
    log(`DELAT: ${leader.symbol} skickad till ${d.sent.length} holders (${sol(spent)} SOL i konton och avgifter).${d.left.length ? ` ${d.left.length} försöks igen nästa runda.` : ''}`);
    try {
      fs.mkdirSync(LOGDIR, { recursive: true });
      const csv = path.join(LOGDIR, 'kop.csv');
      if (!fs.existsSync(csv)) fs.writeFileSync(csv, 'tid_utc,coin,mint,sol,tx\n');
      fs.appendFileSync(csv, `${new Date().toISOString()},${leader.symbol},${leader.id},${sol(spend)},${r.sig}\n`);
    } catch { /* ignore */ }
    return { ok: true, leader, sig: r.sig };
  } catch (e) {
    log(`Köpet misslyckades: ${e.message}. Pengarna ligger kvar och används nästa timme.`);
    return { ok: false, leader };
  }
}

// ---------- schedule ----------
function nextTopOfHour(now = Date.now()) {
  const d = new Date(now); d.setUTCMinutes(0, 5, 0); // 5 s past the hour
  if (d.getTime() <= now) d.setUTCHours(d.getUTCHours() + 1);
  return d;
}
async function sleepUntil(t) {
  while (Date.now() < t.getTime()) await new Promise((r) => setTimeout(r, Math.min(30000, t.getTime() - Date.now())));
}

function takeLock() {
  try {
    if (fs.existsSync(LOCK)) {
      const pid = parseInt(fs.readFileSync(LOCK, 'utf8'), 10);
      if (pid && pid !== process.pid) { try { process.kill(pid, 0); return false; } catch { /* stale */ } }
    }
    fs.writeFileSync(LOCK, String(process.pid));
    const free = () => { try { fs.unlinkSync(LOCK); } catch { /* ignore */ } };
    process.on('exit', free);
    process.on('SIGINT', () => { free(); process.exit(0); });
    return true;
  } catch { return true; }
}

function nextQuarter(now = Date.now()) {
  const d = new Date(now); d.setUTCSeconds(5, 0); d.setUTCMinutes(Math.floor(d.getUTCMinutes() / 15) * 15);
  while (d.getTime() <= now) d.setUTCMinutes(d.getUTCMinutes() + 15);
  return d;
}
async function runForever(ctx) {
  if (!takeLock()) { log('Motorn kör redan i ett annat fönster. Stäng det först om du vill starta om.'); return; }
  log(`Motorn startad. Plånbok ${ctx.kp.publicKey.toBase58()}`);
  log(`Köper för ${ctx.cfg.pct}% av avgifterna varje hel timme och delar köpet med holders som haft minst ${ctx.cfg.minHold.toLocaleString('sv-SE')} $ORGANIC hela timmen (topp ${ctx.cfg.maxHolders}). Låt fönstret vara öppet och datorn vaken.`);
  try { const st = loadState(); const r = await takeSnapshot(ctx, st); if (r) { saveState(st); log(`Första saldokontrollen klar: ${r.holders} holders.`); } } catch (e) { log(`Kunde inte läsa holders: ${e.message}`); }
  log(`Nästa köp ${utc(nextTopOfHour())} (${sv(nextTopOfHour())} svensk tid).`);
  for (;;) {
    const next = nextQuarter();
    await sleepUntil(next);
    if (next.getUTCMinutes() === 0) {
      try { await runCycle(ctx); } catch (e) { log(`Oväntat fel: ${e.message}. Motorn fortsätter nästa timme.`); }
      log(`Nästa köp ${utc(nextTopOfHour())} (${sv(nextTopOfHour())} svensk tid).`);
    } else {
      try { const st = loadState(); const r = await takeSnapshot(ctx, st); if (r) saveState(st); } catch (e) { log(`Kunde inte läsa holders: ${e.message}`); }
    }
  }
}

async function status(ctx) {
  const st = loadState();
  const out = { wallet: ctx.kp.publicKey.toBase58() };
  try { out.balance = await ctx.conn.getBalance(ctx.kp.publicKey); } catch (e) { out.balanceError = e.message; }
  try { out.pending = await pendingFees(ctx); } catch (e) { out.pendingError = e.message; }
  try { out.leader = (await getLeader(ctx)).leader; } catch (e) { out.leaderError = e.message; }
  try { if (ctx.cfg.ownCa) { const r = roundHolders(ctx, st); out.holders = r.list.length; out.snaps = r.snaps; } } catch { /* ignore */ }
  return { ...out, state: st, next: nextTopOfHour() };
}

// Read-only end-to-end check against mainnet (no key needed): simulates the fee claim for a coin's real
// creator (sweep + collect) and a Jupiter buy of the current leader.
async function selftest({ creator, coin, rpc, site, amountSol = 0.01, mint } = {}) {
  let ctx = makeContext({ publicKey: creator || '11111111111111111111111111111111' });
  if (rpc) { ctx.conn = new Connection(rpc, 'confirmed'); ctx.sdk = new OnlinePumpSdk(ctx.conn); }
  if (site) ctx.cfg.site = site.replace(/\/+$/, '');
  ctx.cfg.minClaim = 1;
  const out = {};
  if (coin) {
    ctx.cfg.ownCa = coin;
    try {
      const bc = await ctx.sdk.fetchBondingCurve(new PublicKey(coin));
      ctx.kp = { publicKey: bc.creator };
      out.coin = coin; out.curveCreator = bc.creator.toBase58(); out.graduated = bc.complete; out.holderReward = bc.isHolderReward;
    } catch (e) { out.coinError = e.message; }
  }
  out.creator = ctx.kp.publicKey.toBase58();
  try { out.balanceSol = sol(await ctx.conn.getBalance(ctx.kp.publicKey)); } catch (e) { out.balanceError = e.message; }
  try {
    const c = await claimFees(ctx, { dry: true });
    const p = c.parts || {};
    out.fees = { vault: sol(p.vault || 0n), curve: sol(p.curve || 0n), pool: sol(p.pool || 0n), creatorOk: p.creatorOk };
    out.pendingSol = sol(c.pending); out.claimSim = c.sim || 'nothing pending';
  } catch (e) { out.claimError = e.message; }
  try {
    const { leader, board } = await getLeader(ctx);
    out.scanned = board.scanned; out.leader = leader && { symbol: leader.symbol, id: leader.id, score: leader.score };
    const target = mint || (leader && leader.id);
    if (target) {
      const b = await buyToken(ctx, target, Math.round(amountSol * LAMPORTS), { dry: true });
      out.buySim = b.sim; out.buyRouter = b.router; out.buyOut = b.outAmount; out.buyMint = target;
    }
  } catch (e) { out.buyError = e.message; }
  return out;
}

module.exports = {
  DEFAULTS, readEnv, writeEnv, parseKey, loadConfig, makeContext, loadState, saveState,
  pendingFees, feeState, claimFees, getLeader, buyToken, runCycle, runForever, status, selftest,
  nextTopOfHour, sol, utc, sv, log, setQuiet, takeSnapshot, roundHolders, H,
};
