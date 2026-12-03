/* Sapphire Star — page logic (own code). Film data extracted from the reference spec:
   pace map, gloss curve, act windows, beats and readouts drive the HUD on the same
   smoothed scroll value the Three.js stage reads. */
(function(){
"use strict";
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const PACE=[[0,0],[.05,.05],[.1,.1],[.14,.13],[.27,.27],[.31,.3],[.41,.41],[.45,.44],[.58,.58],[.62,.61],[.72,.72],[.76,.75],[.86,.86],[.9,.89],[.97,.985],[1,1]];
const GLOSS=[[0,38],[.13,38],[.3,41],[.44,52],[.47,52],[.6,91],[.75,94],[1,94]];
const ACTS=[["arrive","Arrival",0],["foam","Snow foam",.13],["rinse","Rinse",.30],["correct","Correction",.44],["coat","Ceramic",.61],["rain","Water test",.75],["deliver","Delivery",.89]];
const BEATS=[
 {at:[0,.11],eyebrow:"01 / Arrival",lines:["Road film.","*Swirls.*"],body:"Every car comes in looking like this under the right light. We start by measuring it — diagnose first, always."},
 {at:[.17,.29],eyebrow:"02 / Snow foam",lines:["Pink,","*pH neutral.*"],body:"Five minutes of dwell lifts grit off the paint before anything touches it. No sponge, no scratches."},
 {at:[.36,.43],eyebrow:"03 / Rinse",lines:["Top down.","*Touchless.*"],body:"Low pressure, high volume. The foam carries the dirt off with it."},
 {at:[.5,.6],eyebrow:"04 / Correction",lines:["Swirls out.","*Gloss up.*"],body:"Machine polishing levels the clear coat by a few microns, panel by panel, under inspection light."},
 {at:[.65,.74],eyebrow:"05 / Ceramic",lines:["Glass hard.","*Protected.*"],body:"A ceramic layer bonds to the paint and cures indoors. It flashes like oil on water, then disappears."},
 {at:[.8,.88],eyebrow:"06 / Water test",lines:["Rain","*rolls off.*"],body:"Water beads up and leaves, and takes the dirt with it — the coating doing its job."},
 {at:[.94,1.01],eyebrow:"07 / Delivery",lines:["Better","than *new.*"],body:"Gloss measured on the bonnet, tested and cleaned, before the keys go back."}];
const READOUTS=[["Paint depth","118","µm"],["Foam pH","7.0","pH"],["Flow","9.5","L/min"],["Removed","3","µm"],["Hardness","9H",""],["Contact angle","112","°"],["Gloss gain","+56","GU"]];
const TONES=["light","light","dark","light","red","light","light"];
function track(p,tab){if(p<=tab[0][0])return tab[0][1];for(let i=1;i<tab.length;i++){if(p<=tab[i][0]){const[a,b]=tab[i-1],[c,d]=tab[i];return lerp(b,d,(p-a)/(c-a||1));}}return tab[tab.length-1][1];}
function invPace(y){for(let i=1;i<PACE.length;i++){const[a,b]=PACE[i-1],[c,d]=PACE[i];if(y<=d)return d>b?a+(y-b)/(d-b)*(c-a):a;}return 1;}

/* ---------- shared scroll store ---------- */
const film=$("#film");
const store={target:0,value:0,stage:null};
window.SS={store,registerStage(fn){store.stage=fn;}};
function rawProgress(){const h=film.offsetHeight-innerHeight;return clamp(scrollY/Math.max(1,h));}
function onScroll(){store.target=track(rawProgress(),PACE);}
addEventListener("scroll",onScroll,{passive:true});addEventListener("resize",onScroll);onScroll();store.value=store.target;
let curAct=-1,curRead=-1,curBeat=-2;let railItems=[],actItems=[];
let last=performance.now();
function loop(now){const dt=Math.min(.1,(now-last)/1000);last=now;const k=1-Math.exp(-7*dt);store.value+=(store.target-store.value)*k;if(Math.abs(store.target-store.value)<1e-5)store.value=store.target;
 if(store.stage)store.stage(store.value); hud(store.value); requestAnimationFrame(loop);}

/* ---------- HUD ---------- */
const rail=$("#rail"),actcopy=$("#actcopy"),hudEl=$("#hud"),meterEl=$("#meter");
rail.innerHTML=ACTS.map((a,i)=>`<button class="rail-item ui" data-act="${i}"><span class="mono-xxs">${String(i+1).padStart(2,"0")}</span><span class="rail-tick"></span><span class="mono-xxs">${a[1]}</span></button>`).join("");
railItems=$$(".rail-item");
actcopy.innerHTML=BEATS.map((b,i)=>`<div class="actcopy-item" data-beat="${i}"><p class="mono-xs eyebrow"><span class="eyebrow-dot"></span>${b.eyebrow}</p><h2 class="display actcopy-title">${b.lines.map(l=>`<span style="display:block">${l.replace(/\*(.+)\*/,'<em class="em">$1</em>')}</span>`).join("")}</h2><p class="body actcopy-body">${b.body}</p></div>`).join("");
actItems=$$(".actcopy-item");
rail.addEventListener("click",e=>{const b=e.target.closest("[data-act]");if(!b)return;const p=ACTS[+b.dataset.act][2];const h=film.offsetHeight-innerHeight;scrollTo({top:invPace(Math.min(p+.001,.999))*h,behavior:"smooth"});});
function hud(p){
 const solid=scrollY>film.offsetHeight-innerHeight+10;
 if(solid!==hud._s){hud._s=solid;$("#topbar").classList.toggle("is-solid",solid);}
 if(window.SS.filmVisible===false)return; /* after-film: native scroll, zero film work */
 let act=0;for(let i=0;i<ACTS.length;i++)if(p>=ACTS[i][2])act=i;
 if(act!==curAct){curAct=act;
  railItems.forEach((el,i)=>{el.classList.toggle("is-active",i===act);el.classList.toggle("is-past",i<act);});
  hudEl.className="hud tone-"+TONES[act];
  $("#scrollHint").style.opacity=p<.02?"1":"0";
 }
 let beat=-1;for(let i=0;i<BEATS.length;i++)if(p>=BEATS[i].at[0]&&p<=BEATS[i].at[1])beat=i;
 if(beat!==curBeat){curBeat=beat;actItems.forEach((el,i)=>el.classList.toggle("is-on",i===beat));}
 const g=track(p,GLOSS), gi=Math.round(g);
 if(gi!==hud._g){hud._g=gi;$("#meterVal").textContent=gi;$("#meterFill").style.transform=`scaleY(${g/100})`;}
 if(act!==curRead){curRead=act;const r=READOUTS[act];const box=$("#meterRead");box.style.animation="none";void box.offsetWidth;box.style.animation="";$("#readLabel").textContent=r[0];$("#readVal").textContent=r[1];$("#readUnit").textContent=r[2];}
 meterEl.classList.add("is-in");
}

window.SS.filmVisible=true;
const bayV=$("#bayVideo");
if(bayV)new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){const so=bayV.querySelector("source");if(so&&so.dataset.src){so.src=so.dataset.src;bayV.load();}bayV.play().catch(()=>{});}else bayV.pause();}),{rootMargin:"200px"}).observe(bayV);
new IntersectionObserver(es=>es.forEach(e=>{window.SS.filmVisible=e.isIntersecting;}),{rootMargin:"80px"}).observe(film);

/* ---------- loader ---------- */
const loader=$("#loader");let loadP=0,loaderDone=false;
addEventListener("ss-load",e=>{if(loaderDone)return;loadP=Math.max(loadP,e.detail||0);const v=$("#loaderVal"),b=$("#loaderBar");if(v)v.textContent=Math.round(loadP*94);if(b)b.style.transform=`scaleX(${loadP})`;});
addEventListener("ss-ready",()=>{if(loaderDone)return;loaderDone=true;const v=$("#loaderVal"),b=$("#loaderBar");if(v)v.textContent=94;if(b)b.style.transform="scaleX(1)";setTimeout(()=>loader.classList.add("is-out"),350);setTimeout(()=>loader.remove(),1400);});
setTimeout(()=>{if(!loaderDone)addEventListener.length&&dispatchEvent(new Event("ss-ready"));},9000); /* failsafe: never a stuck loader */

/* ---------- reveals ---------- */
const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add("is-in");io.unobserve(e.target);}}),{threshold:.18});
$$(".reveal").forEach(el=>{el.querySelectorAll(".reveal-line").forEach((l,i)=>l.style.setProperty("--i",i));io.observe(el);});
const io2=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add("is-in");io2.unobserve(e.target);}}),{threshold:.12});
["#svcList","#steps","#ba"].forEach(s=>{const el=$(s);if(el)io2.observe(el);});

/* ---------- tape ---------- */
const TAPE=["Paint protection film","Ceramic coating","Paint correction","Snow foam wash","Interior detail","Gloss measured","Mechanical repair","Body & paint"];
const tapeHTML=TAPE.map(t=>`<span class="tape-item display">${t}<span class="tape-dot"></span></span>`).join("");
$("#tapeTrack").innerHTML=tapeHTML+tapeHTML;

/* ---------- services ---------- */
const SERVICES=[
 ["Mechanical Repair","Engine, gearbox, suspension and brake work. We diagnose the fault first and only replace what's needed.","Engine · Gearbox · Brakes"],
 ["Electrical & Diagnostics","Computer diagnostics for warning lights, electrical faults and AC problems — cause explained before repair.","Diagnostics · AC · Hybrid & EV"],
 ["Service & Maintenance","Minor and major service to the manufacturer's schedule, inspections, tyres, fleet care and pick-up & drop-off.","Minor · Major · Fleet"],
 ["Body & Paint","Collision repair, dent removal and paintwork matched to the factory colour, plus body kits and restorations.","Collision · Paint · PDR"],
 ["Detailing & Protection","PPF, ceramic coating and machine polishing that keep paint glossy and protected from the Dubai sun and sand.","PPF · Ceramic · Polishing"],
 ["Interior & Upholstery","Leather repair and recolouring, custom upholstery and deep cleaning back to showroom condition.","Leather · Upholstery · Deep clean"]];
$("#svcList").innerHTML=SERVICES.map((s,i)=>`<li class="svc" style="transition-delay:${i*70}ms"><button class="svc-row ui" data-svc="${i}"><span class="mono-xs svc-n">${String(i+1).padStart(2,"0")}</span><span class="display svc-name">${s[0]}</span><span class="body svc-body">${s[1]}</span><span class="svc-tag"><span class="mono-xxs dim">${s[2]}</span></span><span class="svc-go mono-xs">Book <span class="arrow">→</span></span></button></li>`).join("");

/* ---------- booking ---------- */
let selSvc=4,selSize=0;
const SIZES=[["Coupe / sedan",1],["SUV / truck",1.25],["Van / 3-row",1.35]];
$("#svcChips").innerHTML=SERVICES.map((s,i)=>`<button type="button" class="chip ${i===selSvc?"is-on":""}" data-s="${i}"><span class="chip-name">${s[0]}</span><span class="mono-xxs" style="opacity:.65">${s[2]}</span></button>`).join("");
$("#sizeChips").innerHTML=SIZES.map((s,i)=>`<button type="button" class="chip ${i===selSize?"is-on":""}" data-z="${i}"><span class="chip-name">${s[0]}</span></button>`).join("");
function pick(container,attr,fn){container.addEventListener("click",e=>{const b=e.target.closest(`[${attr}]`);if(!b)return;container.querySelectorAll(".chip").forEach(c=>c.classList.remove("is-on"));b.classList.add("is-on");fn(+b.dataset[attr.slice(5,-1)]);});}
$("#svcChips").addEventListener("click",e=>{const b=e.target.closest("[data-s]");if(!b)return;selSvc=+b.dataset.s;$$("#svcChips .chip").forEach((c,i)=>c.classList.toggle("is-on",i===selSvc));});
$("#sizeChips").addEventListener("click",e=>{const b=e.target.closest("[data-z]");if(!b)return;selSize=+b.dataset.z;$$("#sizeChips .chip").forEach((c,i)=>c.classList.toggle("is-on",i===selSize));});
$("#svcList").addEventListener("click",e=>{const b=e.target.closest("[data-svc]");if(!b)return;selSvc=+b.dataset.svc;$$("#svcChips .chip").forEach((c,i)=>c.classList.toggle("is-on",i===selSvc));document.getElementById("book").scrollIntoView({behavior:"smooth"});});
$("#bookForm").addEventListener("submit",e=>{e.preventDefault();const f=new FormData(e.target);
 const text=`Hi Sapphire Star, I'd like to book: ${SERVICES[selSvc][0]} (${SIZES[selSize][0]}). Name: ${f.get("name")||""}. Car: ${f.get("car")||"-"}. ${f.get("msg")||""}`;
 open(`https://wa.me/971509880659?text=${encodeURIComponent(text)}`,"_blank");
 $("#bookDone").hidden=false;});

/* ---------- FAQ ---------- */
const FAQ=[
 ["Do you diagnose before you repair?","Yes. We find the root cause before we touch anything, and we only replace what actually needs replacing. You hear the cause before we start."],
 ["Do I get the price before work starts?","Yes. You get our findings, your options and the full cost in writing before any work begins — nothing starts until you approve it."],
 ["What parts do you fit?","Genuine and OEM parts that meet the manufacturer's specification, so your car performs as it was built to."],
 ["Do you offer pick-up and drop-off?","Yes — pick-up and drop-off is part of our service & maintenance, alongside fleet service and annual service contracts."],
 ["Is there a recovery service?","Yes, a 24-hour recovery service is available. Call +971 50 988 0659 any time."],
 ["Which cars do you work on?","From daily drivers to supercars — luxury, performance and everyday cars, including hybrid and EV repair."]];
$("#faqList").innerHTML=FAQ.map((f,i)=>`<li class="faq-item ${i===0?"is-open":""}"><button class="faq-q ui" aria-expanded="${i===0}"><span class="mono-xs dim">${String(i+1).padStart(2,"0")}</span><span class="faq-q-text">${f[0]}</span><i class="faq-icon" aria-hidden="true"></i></button><div class="faq-a"><div><p class="body">${f[1]}</p></div></div></li>`).join("");
$("#faqList").addEventListener("click",e=>{const q=e.target.closest(".faq-q");if(!q)return;const item=q.parentElement,open=item.classList.contains("is-open");$$(".faq-item").forEach(it=>{it.classList.remove("is-open");it.querySelector(".faq-q").setAttribute("aria-expanded","false");});if(!open){item.classList.add("is-open");q.setAttribute("aria-expanded","true");}});

/* ---------- BA slider ---------- */
const baFrame=$("#baFrame");let baPos=.5;
function setBA(x){const r=baFrame.getBoundingClientRect();baPos=clamp((x-r.left)/r.width,.03,.97);$("#baLine").style.left=(baPos*100)+"%";const before=baFrame.querySelector(".ba-before");if(before)before.style.clipPath=`inset(0 ${(1-baPos)*100}% 0 0)`;}
baFrame.addEventListener("pointerdown",e=>{baFrame.setPointerCapture(e.pointerId);setBA(e.clientX);});
baFrame.addEventListener("pointermove",e=>{if(e.buttons)setBA(e.clientX);});
addEventListener("ss-captures",e=>{const{before,after}=e.detail;$("#baWait")?.remove();
 const mk=(src,cls,alt)=>{const img=document.createElement("img");img.className="ba-img "+cls;img.src=src;img.alt=alt;img.draggable=false;baFrame.prepend(img);return img;};
 mk(after,"","Panel after correction and ceramic coating");
 const b=mk(before,"ba-before","Panel before correction: hazy, swirled clear coat");b.style.clipPath=`inset(0 ${(1-baPos)*100}% 0 0)`;});

/* ---------- nav / top ---------- */
$("#topnav").addEventListener("click",e=>{const b=e.target.closest("[data-goto]");if(b)document.getElementById(b.dataset.goto)?.scrollIntoView({behavior:"smooth"});});
$("#toTop").addEventListener("click",()=>scrollTo({top:0,behavior:"smooth"}));

requestAnimationFrame(loop);

/* ---------- custom cursor ---------- */
if(matchMedia("(pointer:fine)").matches){document.body.classList.add("has-cursor");const dot=$(".cursor-dot"),ring=$(".cursor-ring");let mx=0,my=0,rx=0,ry=0;
 addEventListener("pointermove",e=>{mx=e.clientX;my=e.clientY;dot.style.transform=`translate(${mx}px,${my}px)`;ring.classList.toggle("on-ui",!!e.target.closest(".ui,a,button"));});
 (function cur(){rx+=(mx-rx)*.16;ry+=(my-ry)*.16;ring.style.transform=`translate(${rx}px,${ry}px)`;requestAnimationFrame(cur);})();}
})();
