{
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const pad=n=>String(n).padStart(2,"0");
const CFG=window.ORGANIC||{};
const API=(CFG.api||"").replace(/\/$/,"");
document.querySelectorAll("[data-minbuy]").forEach(e=>e.textContent=CFG.minBuy||1);
const esc=v=>String(v??"").replace(/[&<>"]/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[m]));
const usd2=n=>n>=1000?"$"+Math.round(n).toLocaleString("en-US"):"$"+n.toFixed(2);
const usdK=n=>n>=1e6?"$"+(n/1e6).toFixed(2)+"M":n>=1e3?"$"+(n/1e3).toFixed(1)+"K":"$"+Math.round(n);
const age=ms=>{const m=Math.round(ms/6e4);return m<60?`${m}m`:m<2880?`${Math.floor(m/60)}h ${pad(m%60)}m`:`${Math.floor(m/1440)}d ${Math.floor(m%1440/60)}h`};
const ageS=ms=>{const h=ms/36e5;return h<1?Math.max(1,Math.round(ms/6e4))+"m":h<48?Math.floor(h)+"h":Math.floor(h/24)+"d"};
const short=w=>w?w.slice(0,4)+"…"+w.slice(-4):"";
const shareX=(text,path)=>`https://x.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(location.origin+path)}`;
const reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
const WAIT='<svg viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="4.3"/><path d="M6 3.9V6l1.4 1"/></svg>';
const OK='<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.4 6.3l2.3 2.3 4.9-5.2"/></svg>',NO='<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3.3 3.3l5.4 5.4M8.7 3.3l-5.4 5.4"/></svg>';
const rolls=new WeakMap();
function roll(el,to,dec=2,suf=""){if(!el)return;const from=rolls.get(el)??0;rolls.set(el,to);if(reduce||from===to){el.textContent=to.toFixed(dec)+suf;return}
 const t0=performance.now(),f=t=>{const p=Math.max(0,Math.min(1,(t-t0)/900)),e=1-Math.pow(1-p,3);el.textContent=(from+(to-from)*e).toFixed(dec)+suf;if(p<1)requestAnimationFrame(f)};requestAnimationFrame(f)}
function avatar(el,c){el.textContent="";if(c.icon){const i=new Image();i.alt="";i.referrerPolicy="no-referrer";i.onerror=()=>{el.textContent=(c.symbol||"?").slice(0,3)};i.src=c.icon;el.appendChild(i)}else el.textContent=(c.symbol||"?").slice(0,3)}
const coinUrl=id=>"https://jup.ag/tokens/"+id;

$$(".tabs button").forEach(b=>b.addEventListener("click",()=>{$$(".tabs button").forEach(x=>x.setAttribute("aria-selected",x===b));$$("[data-view]").forEach(v=>v.hidden=v.dataset.view!==b.dataset.tab)}));
const nav=$("[data-nav]"),NL=$$('.navl a[href^="#"]'),NS=NL.map(a=>$(a.getAttribute("href")));
// The header underline follows the section in view; the hero counts as the live table.
const onScroll=()=>{nav.classList.toggle("on",scrollY>8);let k=0;NS.forEach((sec,i)=>{if(sec&&sec.getBoundingClientRect().top<innerHeight*.45)k=i});NL.forEach((a,i)=>a.classList.toggle("on",i===k))};
addEventListener("scroll",onScroll,{passive:true});onScroll();

const WIN=120e3,LAG=6e3,ROWS=5,KEEP=9*60e3,BOT=new Set(["bundler","sniper","insider","bot"]);
let board=null,lanes=[],buf=new Map(),first=true,feedSeen=new Set();
function classify(list){const by=new Map();for(const t of list){if(!by.has(t.w))by.set(t.w,[]);by.get(t.w).push(t)}
 for(const a of by.values()){a.sort((x,y)=>x.t-y.t);let lo=0,hi=0;for(let i=0;i<a.length;i++){while(a[i].t-a[lo].t>3e5)lo++;while(hi<a.length&&a[hi].t-a[i].t<=3e5)hi++;
  const t=a[i];const tag=t.mev?"MEV":t.tags.find(x=>BOT.has(x));t.bot=!!tag||(hi-lo)>=3;t.why=tag||((hi-lo)>=3?"repeat wallet":"")}}}

async function loadBoard(){try{const r=await fetch(API+"/api/board"+(CFG.ca?"?exclude="+CFG.ca:""),{cache:"no-store"});if(!r.ok)throw 0;board=await r.json();render()}catch(e){}}
function render(){
 const cs=board.coins,pass=cs.filter(c=>c.pass),L=pass[0]||cs[0];
 const tv=board.agg?board.agg.vol:cs.reduce((a,c)=>a+c.vol,0),to=board.agg?board.agg.org:cs.reduce((a,c)=>a+c.org,0);
 if(tv){const p=(tv-to)/tv*100,el=$('[data-f="hpct"]');if(el){if(el.textContent==="Most")el.textContent="0.0%";roll(el,p,1,"%")}$$('[data-f="bpct"]').forEach(e=>e.textContent=p.toFixed(1)+"%")}
 $$('[data-f="scan2"],[data-f="scanned2"]').forEach(e=>e.textContent=board.scanned||cs.length);
 $('[data-f="passing"]').textContent=pass.length;
 $$('[data-n="sym"]').forEach(e=>e.textContent=pass[0]?pass[0].symbol:"nothing passes yet");
 if(L){$("[data-lead]").classList.remove("wait");
  avatar($('[data-l="av"]'),L);$('[data-l="sym"]').textContent=L.symbol;$('[data-l="tag"]').textContent=L.pass?"Buys next":"Best so far";
  $('[data-l="meta"]').textContent=`MC ${usdK(L.mcap||0)} · ${(L.holders||0).toLocaleString("en-US")} holders`;
  roll($('[data-l="score"]'),L.score);$('[data-l="arc"]').style.strokeDasharray=`${L.score} 100`;
  const ck=(k,t)=>`<span class="ck ${k?"ok":"no"}">${k?OK:NO}${t}</span>`;
  $('[data-l="checks"]').innerHTML=ck(true,`${ageS(Date.now()-L.created)} old`)+ck(L.checks.score,`score ${L.score.toFixed(0)}`)+ck(L.checks.volume,`${usdK(L.vol)} / 1h`)+ck(L.checks.launchpad,L.launchpad||"no launchpad")}
 const top=cs.slice(0,ROWS);if(top.map(c=>c.id).join()!==lanes.map(l=>l.c.id).join())buildLanes(top);else top.forEach((c,i)=>{lanes[i].c=c;$(".s",lanes[i].el).textContent=c.score.toFixed(2)});
 $("[data-lb]").innerHTML="";cs.slice(0,8).forEach((c,i)=>{const d=document.createElement("div");d.className="lbr"+(c.pass?"":" no");
  d.innerHTML=`<span class="n">${pad(i+1)}</span><span class="coin" style="gap:10px"><span class="av sm"></span><span class="t" style="font-weight:500"></span></span><span><span class="track tr"><i style="width:${Math.max(1,c.share)}%"></i></span></span><span class="sc">${c.score.toFixed(2)}</span>`;
  avatar($(".av",d),c);$(".t",d).textContent=c.symbol+(c.pass?"":" · fails");$("[data-lb]").appendChild(d)});
 renderTable(cs);renderSlots();
}
function buildLanes(top){const box=$("[data-lanes]");box.innerHTML="";lanes=top.map(c=>{const el=document.createElement("div");el.className="lane";
 el.innerHTML=`<div class="ll"><span class="av sm"></span><span class="t"></span><span class="s"></span></div><div class="lc"><canvas></canvas></div>`;
 avatar($(".av",el),c);$(".t",el).textContent=c.symbol;$(".s",el).textContent=c.score.toFixed(2);box.appendChild(el);const l={c,el,cv:$("canvas",el)};ro.observe(l.cv);return l});first=true;poll()}
const ro=new ResizeObserver(es=>es.forEach(e=>{const l=lanes.find(x=>x.cv===e.target);if(!l)return;const d=Math.min(2,devicePixelRatio||1);l.W=e.contentRect.width;l.H=e.contentRect.height;l.cv.width=Math.round(l.W*d);l.cv.height=Math.round(l.H*d);l.ctx=l.cv.getContext("2d");l.ctx.setTransform(d,0,0,d,0,0)}));

async function poll(){if(!lanes.length)return;const ms=lanes.map(l=>l.c.id);
 try{const r=await fetch(`${API}/api/txs?mints=${ms.join(",")}&limit=${first?100:50}`,{cache:"no-store"});if(!r.ok)throw 0;const j=await r.json();first=false;
  for(const m of ms){if(!buf.has(m))buf.set(m,new Map());const b=buf.get(m);for(const t of(j.txs[m]||[]))if(!b.has(t.id)){t.m=m;b.set(t.id,t)}
   const cut=Date.now()-KEEP;for(const[k,t]of b)if(t.t<cut)b.delete(k);classify([...b.values()])}}catch(e){}}
const feed=$("[data-feed]");
function updFeed(){const now=Date.now()-LAG;const all=[];for(const l of lanes){const b=buf.get(l.c.id);if(b)for(const t of b.values())if(t.t<=now&&now-t.t<WIN)all.push([t,l.c])}
 all.sort((a,b)=>b[0].t-a[0].t);const top=all.slice(0,3);
 const ids=top.map(([t])=>t.id).join();if(ids===updFeed.ids)return;updFeed.ids=ids;
 feed.innerHTML="";for(const[t,c]of top){const d=document.createElement("div");d.className="fr"+(t.bot?" bot":"");if(feedSeen.has(t.id))d.style.animation="none";feedSeen.add(t.id);
  d.innerHTML=`<span class="side ${t.b?"buy":""}">${t.b?"Buy":"Sell"}</span><span class="fw"><span class="av sm"></span><span class="c"></span><span class="w"></span></span><span class="fu"></span><span class="ft ${t.bot?"b":""}"></span>`;
  avatar($(".av",d),c);$(".c",d).textContent=c.symbol;$(".w",d).textContent=short(t.w);$(".fu",d).textContent=usd2(t.usd);
  $(".ft",d).textContent=t.bot?t.why:`${Math.max(1,Math.round((Date.now()-t.t)/1e3))}s ago`;feed.appendChild(d)}
 if(!top.length)feed.innerHTML=`<div class="fr" style="animation:none;color:var(--ink3)">Waiting for the first trades…</div>`}

function frame(){const now=Date.now()-LAG;
 for(const l of lanes){const x=l.ctx;if(!x||!l.W)continue;const W=l.W,H=l.H,cy=H/2;x.clearRect(0,0,W,H);
  x.fillStyle="rgba(220,240,228,.05)";for(let s=3e4;s<WIN;s+=3e4)x.fillRect(Math.round(W-s/WIN*W),0,1,H);
  const b=buf.get(l.c.id);if(!b)continue;
  for(const t of b.values()){const a=now-t.t;if(a<0||a>WIN)continue;const px=W-a/WIN*W,r=1.4+Math.log10(1+t.usd)*1.35,dy=(t.b?-1:1)*(3+Math.log10(1+t.usd)*2.6);
   let col;if(t.bot){const f=Math.min(1,a/1500);col=`rgba(237,243,239,${(.9-.72*f).toFixed(3)})`}else col=t.b?"#a0eba3":"rgba(237,243,239,.82)";
   x.beginPath();x.arc(px,cy+dy,r,0,6.2832);x.fillStyle=col;x.fill();
   if(!t.bot&&t.b&&a<1200){x.beginPath();x.arc(px,cy+dy,r+3+a/240,0,6.2832);x.strokeStyle=`rgba(160,235,163,${(.45*(1-a/1200)).toFixed(3)})`;x.lineWidth=1;x.stroke()}}}
 updFeed();requestAnimationFrame(frame)}
requestAnimationFrame(frame);

const NAMES={score:"score",volume:"volume",launchpad:"launchpad"};
function renderTable(cs){
 const tb=$("[data-table]");tb.innerHTML="";const li=cs.findIndex(x=>x.pass);
 cs.forEach((c,i)=>{const tr=document.createElement("tr");tr.className=i===li?"lead1":c.pass?"":"fail";const url=coinUrl(c.id);
  const fails=Object.entries(c.checks).filter(([k,v])=>!v).map(([k])=>NAMES[k]).join(", ");
  tr.innerHTML=`<td class="rk">${pad(i+1)}</td><td><span class="cc"><span class="av sm"></span><span><a class="t" target="_blank" rel="noopener"></a> <small class="lp"></small></span></span></td>
   <td class="sb"><div class="track"><i style="width:${Math.max(1,c.share)}%"></i></div><span><b class="ms">Score ${c.score.toFixed(2)} · </b>${c.share.toFixed(1)} % organic · ${usdK(c.org)}</span></td>
   <td class="num vol">${usdK(c.vol)}</td><td class="num age">${age(Date.now()-c.created)}</td><td class="num scr">${c.score.toFixed(2)}</td>
   <td class="vd"><span class="chip ${i===li?"top":c.pass?"ok":""}">${i===li?"Buys next":c.pass?"Passes":c.pending?"Not scored yet":"Fails: "+fails}</span></td>`;
  const a=$(".t",tr);a.href=url;a.textContent=c.symbol;avatar($(".av",tr),c);$(".lp",tr).textContent=c.launchpad||"";
  tr.addEventListener("click",e=>{if(!e.target.closest("a"))window.open(url,"_blank","noopener")});tb.appendChild(tr)});
 if(!cs.length)tb.innerHTML=`<tr><td colspan="7" style="color:var(--ink3)">No new coins on Jupiter’s lists right now.</td></tr>`;
 const d=new Date(board.at);$('[data-f="tabat"]').textContent=`Updated ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} UTC`;
 const f=board.funnel;if(f){const max=Math.max(1,f.scanned);
  for(const k of["scanned","fresh","score","volume","pass"]){const v=f[k]??0;roll($(`[data-fv="${k}"]`),v,0);const i=$(`[data-fn="${k}"]`);if(i)i.style.width=Math.max(3,Math.sqrt(v/max)*100)+"%"}
  roll($('[data-big="pass"]'),f.pass??0,0);$('[data-big="scanned"]').textContent=f.scanned}
}

let buys=null;
async function loadBuys(){if(!CFG.engine)return;try{const r=await fetch(`${API}/api/buys?w=${CFG.engine}`,{cache:"no-store"});if(!r.ok)throw 0;const j=await r.json();if(!j.buys)throw 0;buys=j;renderSlots.key=null;renderSlots()}catch(e){}}
const isToday=t=>new Date(t).toISOString().slice(0,10)===new Date().toISOString().slice(0,10);
const hm=t=>{const d=new Date(t);return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`};
const day=t=>new Date(t).toLocaleDateString("en-US",{month:"short",day:"numeric",timeZone:"UTC"});
const when=t=>isToday(t)?hm(t):`${day(t)} · ${hm(t)}`;
const tok=n=>n>=1e9?(n/1e9).toFixed(2)+"B":n>=1e6?(n/1e6).toFixed(2)+"M":n>=1e3?(n/1e3).toFixed(1)+"K":n.toFixed(0);
const doneRow=(b,i)=>`<div class="slot done"><span class="t">${hm(b.t)}${isToday(b.t)?"":`<small>${day(b.t)}</small>`}</span><span class="c"><span class="av sm" data-bav="${i}"></span><span><b>${esc(b.symbol)}</b> <small>${b.shared?`sent to ${b.shared.holders} holders`:`${tok(b.tokens)} tokens`}</small></span></span><span class="a">${b.sol.toFixed(3)} SOL</span><span class="x"><a href="https://solscan.io/tx/${esc(b.sig)}" target="_blank" rel="noopener"><span class="xl">View tx</span><span class="xs">${b.sol.toFixed(3)} SOL</span> ↗</a><a class="shx" href="${shareX(`$ORGANIC just bought $${b.symbol} with ${b.sol.toFixed(2)} SOL in creator fees and sent it to its holders. It only buys the new coin real people are buying.`,"/b/"+b.sig)}" target="_blank" rel="noopener">Share</a></span></div>`;
function renderSlots(){const box=$("[data-buys]");if(!box)return;const n=new Date(),L=board?board.coins.find(c=>c.pass):null,done=(buys&&buys.buys)||[];
 const key=n.getUTCHours()+"|"+(board?(L?L.id:"none"):"wait")+"|"+done.length+":"+(done[0]?done[0].sig:"");if(key===renderSlots.key)return;renderSlots.key=key;
 const sub=!board?"reading Jupiter…":L?"leads right now":"nothing passes yet";let h="";
 const nowRow=hh=>`<div class="slot now"><span class="t">${hh}</span><span class="c">${L?'<span class="av sm" data-sav></span>':""}<span><b data-ssym>${L?"":"—"}</b> <small>${sub}</small></span></span><span class="a">—</span><span class="x"><span class="pill">in <b data-cd>--:--</b></span></span></div>`;
 if(done.length){h=nowRow(pad((n.getUTCHours()+1)%24)+":00")+done.slice(0,8).map(doneRow).join("")}
 else for(let k=1;k<=4;k++){const hh=pad((n.getUTCHours()+k)%24)+":00";
  h+=k===1?nowRow(hh):`<div class="slot sch"><span class="t">${hh}</span><span class="c">Picked at ${hh}</span><span class="a">—</span><span class="x">Scheduled</span></div>`}
 box.innerHTML=h;if(L){avatar($("[data-sav]",box),L);$("[data-ssym]",box).textContent=L.symbol}
 done.slice(0,8).forEach((b,i)=>{const el=$(`[data-bav="${i}"]`,box);if(el)avatar(el,b)});
 const note=$(".lnote");if(note&&CFG.engine){const w=`<a href="https://solscan.io/account/${esc(CFG.engine)}" target="_blank" rel="noopener">${short(CFG.engine)} ↗</a>`;
  note.innerHTML=done.length?`${done.length} buy${done.length>1?"s":""} · ${buys.boughtSol} SOL spent · ${buys.sharedHolders||0} holder payouts · ${buys.claimedSol} SOL in fees claimed · engine wallet ${w}`:`No buys yet. Every buy is read straight from the engine wallet ${w}.`}
 const hb=$("[data-hbuys]");if(hb){if(done.length){hb.innerHTML=`<div class="hbl">${done.slice(0,5).map((b,i)=>`<a class="hb" href="https://solscan.io/tx/${esc(b.sig)}" target="_blank" rel="noopener"><span class="av sm" data-hbav="${i}"></span><b>${esc(b.symbol)}</b><span>${b.sol.toFixed(3)} SOL</span><small>${when(b.t)}</small></a>`).join("")}</div>`;done.slice(0,5).forEach((b,i)=>{const el=$(`[data-hbav="${i}"]`,hb);if(el)avatar(el,b)})}}
 tick()}

function tick(){const n=new Date();const c=$("[data-clock]");if(c)c.textContent=`${pad(n.getUTCHours())}:${pad(n.getUTCMinutes())}:${pad(n.getUTCSeconds())} UTC`;
 const nx=new Date(Date.UTC(n.getUTCFullYear(),n.getUTCMonth(),n.getUTCDate(),n.getUTCHours()+1)),left=Math.max(0,Math.floor((nx-n)/1e3)),cd=`${pad(Math.floor(left/60))}:${pad(left%60)}`;
 $$("[data-cd]").forEach(e=>e.textContent=cd);$$("[data-nexth]").forEach(e=>e.textContent=`${pad(nx.getUTCHours())}:00`);
 if(n.getUTCHours()!==tick.h){tick.h=n.getUTCHours();renderSlots()}}
renderSlots();setInterval(tick,1000);
loadBoard();setInterval(loadBoard,2e4);setInterval(poll,2500);
loadBuys();setInterval(loadBuys,6e4);
document.addEventListener("visibilitychange",()=>{if(!document.hidden){loadBoard();poll()}});

// Check any coin against the rule
{const f=$("[data-chk]"),out=$("[data-chr]");
 const row=(ok,name,val,lim)=>`<div class="chx ${ok===null?"wait":ok?"ok":"no"}"><span class="i">${ok===null?WAIT:ok?OK:NO}</span><span class="n">${name}</span><span class="v">${val}</span><span class="l">${lim}</span></div>`;
 async function run(ca,hero){out.hidden=false;out.innerHTML=`<div class="chm">Checking on Jupiter…</div>`;const say=m=>{out.innerHTML=`<div class="chm">${m}</div>`;if(hero)hero.innerHTML=`<div class="hm">${m}</div>`};if(hero){hero.hidden=false;hero.innerHTML=`<div class="hm">Checking on Jupiter…</div>`}
  try{const r=await fetch(`${API}/api/check?mint=${encodeURIComponent(ca)}`);const j=await r.json();
   if(j.error){say(esc(j.error));return}
   if(!j.found){say("Jupiter doesn’t know this coin yet.");return}
   const c=j.coin,k=j.checks,pend=!!j.pending,fails=[!k.fresh&&"age",!pend&&!k.score&&"score",!k.volume&&"volume",!k.launchpad&&"launch"].filter(Boolean);
   const verdict=j.pass?"Passes the rule":pend&&!fails.length?"Not scored yet":(pend?"Not scored yet · ":"")+(fails.length?"Fails: "+fails.join(", "):"");
   let note="";
   if(j.pass&&board){const passing=board.coins.filter(x=>x.pass&&x.id!==CFG.ca);const rank=passing.filter(x=>x.id!==c.id&&x.score>c.score).length+1;
    note=rank===1?`Highest score that passes right now. It’s next in line for $ORGANIC’s next buy unless something beats it.`:`Passes, and ranks #${rank} right now. Only #1 gets bought.`}
   else if(j.pass)note="Passes every check.";
   else if(pend&&!fails.length)note=`Too new to judge. Jupiter hasn’t given it an organic score yet${c.traders?` (${c.traders.toLocaleString("en-US")} traders so far)`:""}. Check again in a little while: $ORGANIC only buys once it scores 55 or more.`;
   else if(pend)note=`Not scored by Jupiter yet, and it doesn’t pass: ${fails.join(", ")}.`;
   else note=`Doesn’t pass: ${fails.join(", ")}. $ORGANIC won’t buy it.`;
   const sym="$"+c.symbol,stext=j.pass?`${sym} passes the $ORGANIC rule. Organic score ${c.score.toFixed(0)} on Jupiter: real people are buying it.`:pend&&!fails.length?`${sym} is too new for Jupiter’s organic score. $ORGANIC waits for real buyers before it buys.`:pend?`${sym} isn’t scored by Jupiter yet, and it doesn’t pass the $ORGANIC rule.`:`${sym} scores ${c.score.toFixed(0)} on Jupiter’s organic score. It doesn’t pass the $ORGANIC rule.`,surl=shareX(stext,"/c/"+c.id);
   out.innerHTML=`<div class="chc"><span class="av" data-chav></span><div class="cn"><b>${esc(c.symbol)}</b><small>${esc(c.name||"")}${c.launchpad?" · "+esc(c.launchpad):""}${c.mcap?" · MC "+usdK(c.mcap):""}</small></div><span class="chip ${j.pass?"top":""}">${verdict}</span></div>
    <div class="chl">${row(k.fresh,"New",c.ageMs!=null?age(c.ageMs)+" old":"unknown age","≤ 7 days")}${pend?row(null,"Real buyers","not scored yet","≥ 55"):row(k.score,"Real buyers","score "+c.score.toFixed(2),"≥ 55")}${row(k.volume,"Actually traded",usd2(c.vol)+" / 1 h","≥ $20K")}${row(k.launchpad,"A real launch",c.excluded.length?esc(c.excluded[0])+" token":c.launchpad?esc(c.launchpad):"no launchpad","launchpad")}</div>
    <p class="chn">${note} <a href="https://jup.ag/tokens/${esc(c.id)}" target="_blank" rel="noopener">Open on Jupiter ↗</a><a class="shr" href="${surl}" target="_blank" rel="noopener">Share this check ↗</a></p>`;
   avatar($("[data-chav]",out),c);
   if(hero){const mini=(ok,t)=>`<span class="${ok===null?"wait":ok?"ok":"no"}">${ok===null?WAIT:ok?OK:NO}${t}</span>`;
    hero.innerHTML=`<div class="hr1"><span class="av sm" data-hav></span><b>${esc(c.symbol)}</b><span class="chip ${j.pass?"top":""}">${j.pass?"Real buyers · passes":verdict}</span></div><div class="hr2">${mini(k.fresh,c.ageMs!=null?age(c.ageMs)+" old":"age ?")}${pend?mini(null,"not scored yet"):mini(k.score,"score "+c.score.toFixed(0))}${mini(k.volume,usdK(c.vol)+" / 1h")}${mini(k.launchpad,c.launchpad||"no launchpad")}</div><div class="hr3">${note.replace(/<[^>]+>/g,"")}<a href="#check">Full check ↓</a><a href="${surl}" target="_blank" rel="noopener">Share ↗</a></div>`;
    avatar($("[data-hav]",hero),c)}}
  catch(e){say("Couldn’t reach Jupiter. Try again in a moment.")}}
 const hf=$("[data-hck]"),hr=$("[data-hres]");
 if(hf){const go=()=>{const ca=hf.ca.value.trim();if(ca){if(f)f.ca.value=ca;run(ca,hr)}};hf.addEventListener("submit",e=>{e.preventDefault();go()});
  hf.ca.addEventListener("paste",()=>setTimeout(()=>{if(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(hf.ca.value.trim()))go()},0))}
 if(f){f.addEventListener("submit",e=>{e.preventDefault();const ca=f.ca.value.trim();if(ca)run(ca)});
  f.ca.addEventListener("paste",()=>setTimeout(()=>{const ca=f.ca.value.trim();if(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(ca))run(ca)},0))}
 // A shared check link (/c/<mint>) lands here as ?ca=<mint> and runs the check straight away.
 const q=(new URLSearchParams(location.search).get("ca")||"").trim();
 if(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(q)){if(hf)hf.ca.value=q;if(f)f.ca.value=q;Promise.race([board?0:loadBoard(),new Promise(r=>setTimeout(r,3000))]).then(()=>run(q,hr))}}
// Launch settings: the CA shows in the hero and the closing band, the X link in the header and footer.
if(CFG.ca){$$("[data-ca],[data-hca]").forEach(b=>b.hidden=false);
 $$("[data-cav]").forEach(c=>{c.textContent=c.closest("[data-hca]")?short(CFG.ca):CFG.ca;c.title=CFG.ca});
 $$("[data-copy]").forEach(btn=>{const lab=btn.querySelector("span")||btn,orig=lab.textContent;
  btn.addEventListener("click",async()=>{let ok=true;try{await navigator.clipboard.writeText(CFG.ca)}catch(err){ok=false}
   lab.textContent=ok?"Copied":"Copy failed, select the address";btn.classList.toggle("done",ok);clearTimeout(btn._t);btn._t=setTimeout(()=>{lab.textContent=orig;btn.classList.remove("done")},1800)})});
 $$('a[href="https://pump.fun"]').forEach(a=>a.href="https://pump.fun/coin/"+CFG.ca)}
if(/^https:\/\/(x|twitter)\.com\/\w+/.test(CFG.x||"")){$$("[data-xlink]").forEach(a=>{a.href=CFG.x;a.hidden=false})}

// Particle wave along the bottom of the hero: a dotted landscape seen in perspective. Decoration only;
// drawn once when motion is reduced, paused when off screen, about 30 frames a second otherwise.
{const cv=$("[data-wave]");if(cv){const x=cv.getContext("2d"),still=matchMedia("(prefers-reduced-motion: reduce)").matches;let W=0,H=0,NX=330,vis=true,last=0;
 const size=()=>{const dpr=Math.min(1.5,devicePixelRatio||1);W=cv.clientWidth;H=cv.clientHeight;NX=W<700?200:330;cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);x.setTransform(dpr,0,0,dpr,0,0)};
 const NZ=70,ZN=3.2,ZF=10,CY=.6,AMP=.5;
 const hgt=(u,Z,t)=>AMP*(.6*Math.sin(11.5*u+.8*Z+t*.22)+.4*Math.sin(5.3*u-1.2*Z+1.7+t*.16)+.15*Math.sin(23*u+1.7*Z-t*.3));
 const light=u=>.25+.9*(Math.exp(-(((u-.23)/.16)**2))+.85*Math.exp(-(((u-.97)/.12)**2)));
 function draw(t){x.clearRect(0,0,W,H);const f=W*.6,y0=H*.73;
  for(let k=0;k<NZ;k++){const Z=ZF-k*(ZF-ZN)/(NZ-1),s=.8+1.1*ZN/Z,spread=1+(ZF/Z-1)*.09,depth=(Z-ZN)/(ZF-ZN);
   for(let i=0;i<NX;i++){const u=(i+(k%2)*.5)/(NX-1),lift=.75*Math.max(0,.3-u)/.3+.38*Math.max(0,u-.78)/.22;
    const Y=hgt(u,Z,t)+lift*depth,sx=W/2+(u-.5)*W*1.05*spread,sy=y0+f*(CY-Y)/Z;
    if(sy<-2||sy>H+2||sx<-2||sx>W+2)continue;const hi=Math.min(1,Math.max(0,(Y/AMP+.45)/1.5));
    const a=(.07+.95*hi*hi*hi)*light(u)*(1-.6*(sy/H)**2)*(.3+.7*depth);if(a<.016)continue;
    x.fillStyle=`rgba(${Math.round(70+100*hi)},${Math.round(160+80*hi)},${Math.round(95+75*hi)},${Math.min(1,a).toFixed(3)})`;x.fillRect(sx,sy,s,s)}}}
 const loop=n=>{if(vis&&n-last>32){last=n;draw(n/1e3)}requestAnimationFrame(loop)};
 size();addEventListener("resize",()=>{size();draw(performance.now()/1e3)});
 if(still)draw(0);else{new IntersectionObserver(e=>{vis=e[0].isIntersecting}).observe(cv);requestAnimationFrame(loop)}}}
}
