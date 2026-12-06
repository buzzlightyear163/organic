// Check any coin against the rule, live from Jupiter.
export const config = { runtime: 'edge' };

import { judge, MINT } from './_jup.js';

const json = (o, status = 200, cache = 'public, s-maxage=20, stale-while-revalidate=40') =>
  new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': cache } });

export default async function handler(req) {
  const mint = (new URL(req.url).searchParams.get('mint') || '').trim();
  if (!MINT.test(mint)) return json({ error: 'That does not look like a Solana contract address.' }, 400, 'no-store');
  let d;
  try { d = await judge(mint); } catch { return json({ error: 'Jupiter did not answer. Try again in a moment.' }, 502, 'no-store'); }
  return json(d || { found: false, mint });
}
