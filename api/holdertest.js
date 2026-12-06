// Temporary preview-only check of holder sharing against mainnet. Not on main.
import H from './_holders.cjs';
import { Connection, PublicKey, TransactionMessage, VersionedTransaction, ComputeBudgetProgram } from '@solana/web3.js';

export async function GET(req) {
  const u = new URL(req.url, 'https://x.test');
  const mint = u.searchParams.get('mint');
  const rpc = u.searchParams.get('rpc') || 'https://solana-rpc.publicnode.com';
  const out = { mint, rpc };
  try {
    const conn = new Connection(rpc, 'confirmed');
    const t0 = Date.now();
    const hb = await H.holderBalances(conn, mint);
    out.snapshotMs = Date.now() - t0; out.program = hb.program; out.decimals = hb.decimals; out.accounts = hb.accounts; out.holders = hb.by.size;
    const bal = {}; for (const [k, v] of hb.by) bal[k] = v.toString();
    const st = { snaps: [{ t: 1, mint, decimals: hb.decimals, bal }, { t: 2, mint, decimals: hb.decimals, bal }] };
    const minHold = Number(u.searchParams.get('min') || 1000000);
    const r = H.eligible(st, { ownCa: mint, engine: '', minHold, maxHolders: 100 });
    out.eligible = r.list.length;
    out.top = r.list.slice(0, 5).map((x) => ({ owner: x.owner, tokens: (Number(x.weight) / 10 ** hb.decimals).toFixed(0) }));
    const offCurve = [...hb.by.keys()].filter((o) => !H.onCurve(o)).length; out.programOwnedHolders = offCurve;
    const owners = r.list.map((x) => x.owner);
    const send = u.searchParams.get('send') || mint; // the coin being shared (the round's buy)
    out.send = send;
    const cost = await H.sendCost(conn, send, owners, 100000);
    out.cost = { missing: cost.missing, rentLamports: cost.rent, txs: cost.txs, totalSol: cost.lamports / 1e9 };
    // simulate one batch: the biggest eligible holder sends a tiny amount to the next five
    if (r.list.length >= 2) {
      let from = r.list[0].owner, recips = r.list.slice(1, 6);
      if (send !== mint) {
        const sb = await H.holderBalances(conn, send);
        from = [...sb.by.entries()].filter(([o]) => H.onCurve(o)).sort((a, b) => (b[1] > a[1] ? 1 : -1))[0][0];
        recips = r.list.slice(0, 5);
        out.simSender = from;
      }
      const shares = H.split(BigInt(5 * 1000), recips);
      const ixs = H.batchIxs({ mint: send, program: cost.program, decimals: cost.decimals, from, shares });
      const { blockhash } = await conn.getLatestBlockhash('confirmed');
      const msg = new TransactionMessage({ payerKey: new PublicKey(from), recentBlockhash: blockhash, instructions: [ComputeBudgetProgram.setComputeUnitLimit({ units: 400000 }), ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 100000 }), ...ixs] }).compileToV0Message();
      const tx = new VersionedTransaction(msg);
      out.txBytes = tx.serialize().length;
      const sim = await conn.simulateTransaction(tx, { sigVerify: false, replaceRecentBlockhash: true });
      out.sim = { err: sim.value.err, units: sim.value.unitsConsumed, logs: (sim.value.logs || []).slice(-6) };
    }
  } catch (e) { out.error = String(e && e.message || e); }
  return new Response(JSON.stringify(out, null, 2), { headers: { 'content-type': 'application/json' } });
}
