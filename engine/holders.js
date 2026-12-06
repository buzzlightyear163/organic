// Holder sharing: every round, the tokens ORGANIC buys are sent on to $ORGANIC holders, split by holdings.
//
// Who gets a share:
//  - normal wallets only (not the bonding curve, the pool or any other program account), never the engine
//  - their lowest $ORGANIC balance across the snapshots of the last hour must be at least MIN_HOLD
//  - the largest MAX_HOLDERS of them, ranked by that lowest balance
// Taking the lowest balance of the hour means buying right before a round and selling right after earns nothing.

const { PublicKey } = require('@solana/web3.js');
const spl = require('@solana/spl-token');

const BATCH = 5; // recipients per transaction (create account + transfer each)
const SNAP_EVERY = 15 * 60 * 1000;

// Every holder of a mint with its total balance (raw units), straight from the chain.
async function holderBalances(conn, mint) {
  const m = new PublicKey(mint);
  const info = await conn.getAccountInfo(m);
  if (!info) throw new Error('hittar inte $ORGANIC på kedjan (fel CA?)');
  const program = info.owner;
  const filters = [{ memcmp: { offset: 0, bytes: m.toBase58() } }];
  if (program.equals(spl.TOKEN_PROGRAM_ID)) filters.push({ dataSize: 165 });
  const accs = await conn.getProgramAccounts(program, { filters, dataSlice: { offset: 32, length: 40 }, commitment: 'confirmed' });
  const by = new Map();
  for (const a of accs) {
    const d = a.account.data;
    const owner = new PublicKey(d.subarray(0, 32)).toBase58();
    const amt = d.readBigUInt64LE(32);
    if (amt > 0n) by.set(owner, (by.get(owner) || 0n) + amt);
  }
  const mintInfo = spl.unpackMint(m, info, program);
  return { by, decimals: mintInfo.decimals, program: program.toBase58(), accounts: accs.length };
}

// Save one snapshot into the state (kept as strings so it fits in JSON), drop ones older than 70 minutes.
async function snapshot(conn, st, ownCa, now = Date.now()) {
  const { by, decimals } = await holderBalances(conn, ownCa);
  const bal = {};
  for (const [k, v] of by) bal[k] = v.toString();
  st.snaps = [...(st.snaps || []).filter((s) => now - s.t < 70 * 60 * 1000 && s.mint === ownCa), { t: now, mint: ownCa, decimals, bal }];
  return { holders: by.size, decimals };
}

const onCurve = (addr) => { try { return PublicKey.isOnCurve(new PublicKey(addr).toBytes()); } catch { return false; } };

// Who is in this round, and with what weight (their lowest balance across the hour's snapshots).
function eligible(st, { ownCa, engine, minHold, maxHolders, exclude = [] }) {
  const snaps = (st.snaps || []).filter((s) => s.mint === ownCa);
  if (!snaps.length) return { list: [], snaps: 0 };
  const decimals = snaps[snaps.length - 1].decimals;
  const min = BigInt(Math.round(minHold)) * 10n ** BigInt(decimals);
  const skip = new Set([engine, ...exclude].filter(Boolean));
  const owners = Object.keys(snaps[snaps.length - 1].bal);
  const list = [];
  for (const o of owners) {
    if (skip.has(o) || !onCurve(o)) continue;
    let low = null;
    for (const s of snaps) { const v = BigInt(s.bal[o] || '0'); if (low === null || v < low) low = v; }
    if (low >= min) list.push({ owner: o, weight: low });
  }
  list.sort((a, b) => (b.weight > a.weight ? 1 : b.weight < a.weight ? -1 : 0));
  return { list: list.slice(0, maxHolders), snaps: snaps.length, decimals };
}

// What it costs to send a mint to these owners: new token accounts plus transaction fees (lamports).
async function sendCost(conn, mint, owners, priority) {
  if (!owners.length) return { lamports: 0, missing: 0, rent: 0, program: null };
  const m = new PublicKey(mint);
  const info = await conn.getAccountInfo(m);
  const program = info.owner;
  const mintInfo = spl.unpackMint(m, info, program);
  const len = spl.getAccountLenForMint(mintInfo);
  const rent = await conn.getMinimumBalanceForRentExemption(len);
  const atas = owners.map((o) => spl.getAssociatedTokenAddressSync(m, new PublicKey(o), false, program));
  let missing = 0;
  for (let i = 0; i < atas.length; i += 100) {
    const got = await conn.getMultipleAccountsInfo(atas.slice(i, i + 100));
    missing += got.filter((a) => !a).length;
  }
  const txs = Math.ceil(owners.length / BATCH);
  const perTx = 5000 + Math.ceil((400000 * priority) / 1e6);
  return { lamports: missing * rent + txs * perTx, missing, rent, txs, program: program.toBase58(), decimals: mintInfo.decimals };
}

// Split an amount by weight. Rounding dust stays with the engine.
function split(total, list) {
  const sum = list.reduce((s, x) => s + x.weight, 0n);
  if (sum === 0n) return [];
  return list.map((x) => ({ owner: x.owner, amount: (total * x.weight) / sum })).filter((x) => x.amount > 0n);
}

// Instructions for one batch: make sure each holder has an account for the coin, then send their share.
function batchIxs({ mint, program, decimals, from, shares }) {
  const m = new PublicKey(mint), prog = new PublicKey(program), payer = new PublicKey(from);
  const src = spl.getAssociatedTokenAddressSync(m, payer, false, prog);
  const ixs = [];
  for (const s of shares) {
    const owner = new PublicKey(s.owner);
    const dst = spl.getAssociatedTokenAddressSync(m, owner, false, prog);
    ixs.push(spl.createAssociatedTokenAccountIdempotentInstruction(payer, dst, owner, m, prog));
    ixs.push(spl.createTransferCheckedInstruction(src, m, dst, payer, s.amount, decimals, [], prog));
  }
  return ixs;
}

module.exports = { BATCH, SNAP_EVERY, holderBalances, snapshot, eligible, sendCost, split, batchIxs, onCurve };
