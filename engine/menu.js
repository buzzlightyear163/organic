'use strict';
// Simple Swedish menu for the ORGANIC engine. Started by start.bat.
const readline = require('readline');
const M = require('./motor');

const line = '─'.repeat(58);

function ask(q) {
  return new Promise((res) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(q, (a) => { rl.close(); res((a || '').trim()); });
  });
}

// Input that shows * instead of the key.
function askHidden(q) {
  return new Promise((res) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    let muted = false;
    rl._writeToOutput = (s) => {
      if (!muted) return rl.output.write(s);
      if (s.includes('\n') || s.includes('\r')) rl.output.write('\n');
      else rl.output.write('*');
    };
    rl.question(q, (a) => { rl.close(); res((a || '').trim()); });
    muted = true;
  });
}

function header() {
  console.log('');
  console.log(line);
  console.log('  ORGANIC · köpmotor');
  console.log('  Hämtar dina creator fees varje timme, köper den nya coinen');
  console.log('  med flest riktiga köpare och skickar den till $ORGANIC-holders.');
  console.log(line);
}

async function setup() {
  console.log('');
  console.log('  1. Öppna Phantom på plånboken som skapar $ORGANIC.');
  console.log('  2. Inställningar → Hantera konton → välj kontot → Visa privat nyckel.');
  console.log('  3. Kopiera nyckeln och klistra in här (högerklick klistrar in).');
  console.log('  Nyckeln sparas bara i den här mappen på din dator och skickas aldrig någonstans.');
  console.log('');
  const key = await askHidden('  Privat nyckel: ');
  let kp;
  try { kp = M.parseKey(key); } catch (e) { console.log('\n  ' + e.message); return; }
  console.log(`\n  Plånbok: ${kp.publicKey.toBase58()}`);
  const cur = M.readEnv();
  console.log('');
  console.log('  Har du en egen RPC-länk (till exempel från Helius)? Den gör motorn stabilare.');
  const rpc = await ask(`  RPC-länk (Enter = ${cur.RPC_URL === M.DEFAULTS.RPC_URL ? 'gratis publik' : 'behåll nuvarande'}): `);
  const ca = await ask(`  CA för $ORGANIC (Enter = ${cur.OWN_CA ? 'behåll ' + cur.OWN_CA.slice(0, 6) + '…' : 'inte lanserad än'}): `);
  console.log('');
  console.log('  Minsta köp: avgifterna sparas tills det finns minst så här mycket, så att varje köp märks.');
  const mb = await ask(`  Minsta köp i SOL (Enter = ${cur.MIN_BUY_SOL || '1'}): `);
  const mbOk = mb && Number.isFinite(parseFloat(mb.replace(',', '.'))) ? mb.replace(',', '.') : (cur.MIN_BUY_SOL || '1');
  console.log('');
  console.log('  Holders: coinen som köps skickas till de största holders som haft minst så här');
  console.log('  många $ORGANIC hela timmen. Tryck bara Enter om du inte vill ändra något.');
  const mh = await ask(`  Minsta innehav i $ORGANIC (Enter = ${Number(cur.MIN_HOLD || 1000000).toLocaleString('sv-SE')}): `);
  const mx = await ask(`  Max antal holders per runda (Enter = ${cur.MAX_HOLDERS || '100'}): `);
  const whole = (v, d) => { const n = parseInt(String(v || '').replace(/[\s,.]/g, ''), 10); return Number.isFinite(n) && n >= 0 ? String(n) : d; };
  M.writeEnv({
    PRIVATE_KEY: key,
    RPC_URL: rpc || cur.RPC_URL,
    OWN_CA: ca || cur.OWN_CA,
    MIN_BUY_SOL: mbOk,
    MIN_HOLD: whole(mh, cur.MIN_HOLD || '1000000'),
    MAX_HOLDERS: whole(mx, cur.MAX_HOLDERS || '100'),
  });
  if ((mh && whole(mh, '') !== '1000000') || (mx && whole(mx, '') !== '100')) console.log('\n  Du ändrade holder-reglerna. Säg till Claude så att sajten visar samma siffror.');
  console.log('');
  console.log('  Sparat. Skicka plånboksadressen ovan till Claude, så kopplas köploggen på sajten till den.');
  console.log('  Kör sedan "Testkörning" för att se att allt fungerar.');
}

async function test() {
  let ctx; try { ctx = M.makeContext(); } catch (e) { console.log('\n  ' + e.message); return; }
  console.log('\n  Testkörning: läser allt på riktigt men skickar ingenting.\n');
  await M.runCycle(ctx, { dry: true });
}

async function showStatus() {
  let ctx; try { ctx = M.makeContext(); } catch (e) { console.log('\n  ' + e.message); return; }
  console.log('\n  Hämtar status…');
  const s = await M.status(ctx);
  const st = s.state;
  console.log('');
  console.log(`  Plånbok:            ${s.wallet}`);
  console.log(`  Saldo:              ${s.balance != null ? M.sol(s.balance) + ' SOL' : 'kunde inte läsas (' + s.balanceError + ')'}`);
  console.log(`  Väntande avgifter:  ${s.pending != null ? M.sol(s.pending) + ' SOL' : 'kunde inte läsas (' + s.pendingError + ')'}`);
  console.log(`  Budget för köp:     ${M.sol(st.budget)} SOL`);
  console.log(`  Hämtat totalt:      ${M.sol(st.claimedTotal)} SOL`);
  console.log(`  Köpt totalt:        ${M.sol(st.boughtTotal)} SOL i ${st.buys.length} köp`);
  console.log(`  Ledare just nu:     ${s.leader ? s.leader.symbol + ' (score ' + Number(s.leader.score).toFixed(2) + ')' : s.leaderError ? 'kunde inte läsas' : 'ingen klarar regeln'}`);
  console.log(`  Holders som får:    ${s.holders != null ? s.holders + ' (av ' + s.snaps + ' saldokontroller den här timmen)' : 'ingen CA inställd än'}`);
  const sh = st.shares || [];
  console.log(`  Utdelat totalt:     ${sh.length} rundor, ${sh.reduce((n, x) => n + (x.holders || 0), 0)} utskick till holders`);
  if ((st.pendingDist || []).length) console.log(`  Väntar på omskick:  ${st.pendingDist.reduce((n, j) => n + (j.shares || []).length, 0)} holders (skickas nästa runda)`);
  console.log(`  Nästa köp:          ${M.utc(s.next)} (${M.sv(s.next)} svensk tid)`);
  if (st.buys.length) {
    console.log('\n  Senaste köpen:');
    for (const b of st.buys.slice(0, 5)) console.log(`   ${new Date(b.t).toISOString().slice(0, 16).replace('T', ' ')} UTC  ${b.symbol.padEnd(10)} ${M.sol(b.lamports)} SOL`);
  }
}

async function start() {
  let ctx; try { ctx = M.makeContext(); } catch (e) { console.log('\n  ' + e.message); return; }
  console.log('\n  Motorn körs nu. Stäng fönstret eller tryck Ctrl+C för att stoppa.\n');
  await M.runForever(ctx);
}

(async () => {
  for (;;) {
    header();
    const env = M.readEnv();
    console.log(env.PRIVATE_KEY ? '  Plånbok: inställd' : '  Plånbok: inte inställd än (välj 1)');
    console.log('');
    console.log('  1  Ställ in plånbok');
    console.log('  2  Testkörning (skickar ingenting)');
    console.log('  3  Starta motorn');
    console.log('  4  Status');
    console.log('  0  Avsluta');
    console.log('');
    const a = await ask('  Välj: ');
    try {
      if (a === '1') await setup();
      else if (a === '2') await test();
      else if (a === '3') { await start(); }
      else if (a === '4') await showStatus();
      else if (a === '0') process.exit(0);
    } catch (e) { console.log('\n  Fel: ' + e.message); }
    await ask('\n  Tryck Enter för att gå tillbaka till menyn…');
  }
})();
