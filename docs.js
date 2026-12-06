// Docs page: clock, launch settings from config.js, and the section rail.
{const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const CFG=Object.assign({ca:"",x:"",engine:"",minBuy:1},window.ORGANIC||{});
const short=w=>w?w.slice(0,4)+"…"+w.slice(-4):"",pad=n=>String(n).padStart(2,"0");
$$("[data-minbuy]").forEach(e=>e.textContent=String(+CFG.minBuy||1));
const clock=$("[data-clock]"),tick=()=>{const n=new Date();if(clock)clock.textContent=`${pad(n.getUTCHours())}:${pad(n.getUTCMinutes())}:${pad(n.getUTCSeconds())} UTC`};tick();setInterval(tick,1000);
const nav=$("[data-nav]");addEventListener("scroll",()=>nav.classList.toggle("on",scrollY>8),{passive:true});
if(CFG.ca){$$("[data-hca]").forEach(b=>b.hidden=false);$$("[data-ca-none]").forEach(b=>b.hidden=true);$$("[data-needs-ca]").forEach(b=>b.hidden=false);$$("[data-cav]").forEach(c=>{c.textContent=short(CFG.ca);c.title=CFG.ca});$$("[data-cafull]").forEach(c=>c.textContent=CFG.ca);
 $$("[data-copy]").forEach(btn=>{const lab=btn.querySelector("span")||btn,orig=lab.textContent;btn.addEventListener("click",async()=>{let ok=true;try{await navigator.clipboard.writeText(CFG.ca)}catch(e){ok=false}
  lab.textContent=ok?"Copied":"Copy failed, select the address";btn.classList.toggle("done",ok);clearTimeout(btn._t);btn._t=setTimeout(()=>{lab.textContent=orig;btn.classList.remove("done")},1800)})});
 $$('a[href="https://pump.fun"]').forEach(a=>a.href="https://pump.fun/coin/"+CFG.ca)}
if(/^https:\/\/(x|twitter)\.com\/\w+/.test(CFG.x||""))$$("[data-xlink]").forEach(a=>{a.href=CFG.x;a.hidden=false});
if(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(CFG.engine||"")){$$("[data-engine]").forEach(a=>{a.href="https://solscan.io/account/"+CFG.engine;a.textContent=short(CFG.engine)+" ↗";a.hidden=false});$$("[data-engine-none]").forEach(e=>e.hidden=true)}
const links=$$("[data-dnav] a"),secs=links.map(a=>$(a.getAttribute("href")));
const spy=()=>{let k=0;secs.forEach((s,i)=>{if(s&&s.getBoundingClientRect().top<innerHeight*.3)k=i});links.forEach((a,i)=>a.classList.toggle("on",i===k));
 const on=links[k];if(on&&getComputedStyle(on.parentNode).flexDirection==="row")on.parentNode.scrollTo({left:on.offsetLeft-20,behavior:"smooth"})};
addEventListener("scroll",spy,{passive:true});spy()}
