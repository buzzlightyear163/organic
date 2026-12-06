// TEMPORARY: read-only mainnet check of the engine (simulated claim + simulated Jupiter buy). No keys. Removed after testing.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
export const config = { maxDuration: 60 };
export default async function handler(req, res) {
  const u = new URL(req.url, 'http://x');
  const creator = u.searchParams.get('creator');
  if (!creator && !u.searchParams.get("coin")) { res.status(400).json({ error: "creator or coin required" }); return; }
  try {
    const M = require('../engine/motor.js');
    M.setQuiet(true);
    const out = await M.selftest({ creator, coin: u.searchParams.get("coin") || undefined, rpc: u.searchParams.get('rpc') || undefined, site: 'https://organic-rust-five.vercel.app', mint: u.searchParams.get('mint') || undefined, amountSol: parseFloat(u.searchParams.get('sol') || '0.01') });
    res.status(200).json(out);
  } catch (e) { res.status(500).json({ error: String(e && e.stack || e) }); }
}
