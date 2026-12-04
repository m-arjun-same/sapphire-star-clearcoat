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
function onScroll(){store.target=track(rawProgress(),PACE);const solid=scrollY>film.offsetHeight-innerHeight+10;if(solid!==onScroll._s){onScroll._s=solid;$("#topbar").classList.toggle("is-solid",solid);}}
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
["#steps"].forEach(s=>{const el=$(s);if(el)io2.observe(el);});

/* ---------- tape ---------- */
const TAPE=["Paint protection film","Ceramic coating","Paint correction","Snow foam wash","Interior detail","Gloss measured","Mechanical repair","Body & paint"];
const tapeHTML=TAPE.map(t=>`<span class="tape-item display">${t}<span class="tape-dot"></span></span>`).join("");
$("#tapeTrack").innerHTML=tapeHTML+tapeHTML;

/* ---------- work (Afterhours selected-work grammar) ---------- */
const WORK=[
 {name:"Paint Correction",meta:"Detailing · Machine polish · 2026",img:"media/lambo-polish.jpg",alt:"Machine polishing a sports car panel",stat:"94",unit:"GU",cap:"Gloss at delivery — from 38 GU at arrival",body:"Two-stage machine polishing levels the clear coat by a few microns, panel by panel, until the swirls are gone and the gloss reads where it should."},
 {name:"Ceramic Coating",meta:"Protection · 9H ceramic · 2026",video:"media/detailing.mp4",poster:"media/detailing-poster.jpg",stat:"112",unit:"°",cap:"Water contact angle after coating",body:"A ceramic layer bonds to the paint and cures indoors. Water beads up and leaves — and takes the dirt with it."},
 {name:"Snow Foam Wash",meta:"Wash · pH neutral · 2026",img:"media/foam-brush.jpg",alt:"Brush and foam work around badges and trim",stat:"7.0",unit:"pH",cap:"Foam pH — safe on every finish",body:"Five minutes of dwell lifts grit off the paint before anything touches it. Brush work around the badges and trim, then a touchless rinse."},
 {name:"Final Wipe & Check",meta:"Detailing · Panel check · 2026",img:"media/hood-clean.jpg",alt:"Final wipe across a cleaned bonnet",stat:"3",unit:"µm",cap:"Clear coat levelled, in microns",body:"Every panel is wiped down and checked under the light before the car moves — the last look is the one that counts."},
 {name:"Delivery Gloss",meta:"Detailing · Red, done right · 2026",img:"media/red-polish.jpg",alt:"Polishing a red sports car in the workshop",stat:"+56",unit:"GU",cap:"Gloss gain across the job",body:"Measured on the bonnet at arrival and again at handover — the number is the receipt. This is the demo panel from the film above."}];
$("#workList").innerHTML=WORK.map((w,i)=>`<li class="work-item ${i===0?"is-open":""}">
 <button class="work-row ui" aria-expanded="${i===0}"><span class="mono-xs work-idx">${String(i+1).padStart(2,"0")}</span><span class="hg work-name">${w.name}</span><span class="mono-xs work-meta">${w.meta}</span><i class="plus" aria-hidden="true"></i></button>
 <div class="work-panel"><div><div class="work-inner">
  <div class="work-media">${w.video?`<video muted loop playsinline preload="none" poster="${w.poster}" data-src="${w.video}" aria-label="A detailer cleaning a red car under bright workshop lights"></video>`:`<img src="${w.img}" alt="${w.alt}" loading="lazy"/>`}</div>
  <div class="work-info"><p class="mono-xs dim">The result</p><p class="hg work-stat-v"><span class="reel" data-v="${w.stat}"></span><span class="work-stat-u">${w.unit}</span></p><p class="body dim">${w.cap}</p><p class="body">${w.body}</p><button class="btn btn-red mono-xs" data-book="4">Book this <span class="arrow">→</span></button></div>
 </div></div></div></li>`).join("");
function workVideo(item,play){const v=item.querySelector("video");if(!v)return;if(play){if(!v.src&&v.dataset.src)v.src=v.dataset.src;v.play().catch(()=>{});}else v.pause();}
workVideo($("#workList .work-item"),true);
$("#workList").addEventListener("click",e=>{const r=e.target.closest(".work-row");if(!r)return;const item=r.parentElement,was=item.classList.contains("is-open");
 $$("#workList .work-item").forEach(it=>{it.classList.remove("is-open");it.querySelector(".work-row").setAttribute("aria-expanded","false");workVideo(it,false);});
 if(!was){item.classList.add("is-open");r.setAttribute("aria-expanded","true");workVideo(item,true);$("#workIdx").textContent=String([...item.parentElement.children].indexOf(item)+1).padStart(2,"0");}});

/* ---------- services (expandable rows, "what you get") ---------- */
const SERVICES=[
 ["Mechanical Repair","Engine, gearbox, suspension and brake work — diagnosed first, and only what's needed gets replaced.",["Engine repair & overhaul","Transmission & gearbox","Suspension & shocks","Steering & brakes","Cooling & radiator","Custom & performance exhaust"],"Engine · Gearbox · Brakes"],
 ["Electrical & Diagnostics","Computer diagnostics for warning lights, electrical faults and AC — the cause explained before repair.",["Computer diagnostics","Check-engine & ECU","AC service & repair","Battery & wiring faults","Hybrid & EV repair","Fuel injector cleaning"],"Diagnostics · AC · Hybrid & EV"],
 ["Service & Maintenance","Minor and major service to the manufacturer's schedule, inspections, tyres and fleet care.",["Minor & major service","Annual contracts","Pre-purchase inspection","Tyres, balancing & alignment","Fleet service","Pick-up & drop-off"],"Minor · Major · Fleet"],
 ["Body & Paint","Collision repair, dent removal and paintwork matched to the factory colour.",["Accident & collision repair","Full & partial painting","Dent removal (PDR) & spot painting","Caliper painting","Body kits","Classic restoration & flood repair"],"Collision · Paint · PDR"],
 ["Detailing & Protection","PPF, ceramic coating and machine polishing that keep paint glossy against the Dubai sun and sand.",["Paint protection film (PPF)","Ceramic coating","Machine polishing","Interior & exterior detailing","Headlight restoration","Wheel & rim restoration"],"PPF · Ceramic · Polishing"],
 ["Interior & Upholstery","Leather repair and recolouring, custom upholstery and deep cleaning back to showroom condition.",["Leather repair & recolouring","Custom upholstery","Roof lining & carpets","Deep interior cleaning"],"Leather · Upholstery · Deep clean"]];
$("#svcList").innerHTML=SERVICES.map((s,i)=>`<li class="acc-item ${i===0?"is-open":""}">
 <button class="acc-row ui" aria-expanded="${i===0}"><span class="mono-xs acc-n">[ ${String(i+1).padStart(2,"0")} ]</span><span class="hg acc-name">${s[0]}</span><span class="body acc-one">${s[1]}</span><i class="plus" aria-hidden="true"></i></button>
 <div class="acc-panel"><div><div class="acc-inner"><p class="mono-xs get-label">What you get</p><ul class="get-list">${s[2].map(g=>`<li>${g}</li>`).join("")}</ul><button class="btn btn-ghost mono-xs acc-book" data-book="${i}">Book ${s[0].toLowerCase()} <span class="arrow">→</span></button></div></div></div></li>`).join("");
$("#svcList").addEventListener("click",e=>{const r=e.target.closest(".acc-row");if(!r)return;const item=r.parentElement,was=item.classList.contains("is-open");
 $$("#svcList .acc-item").forEach(it=>{it.classList.remove("is-open");it.querySelector(".acc-row").setAttribute("aria-expanded","false");});
 if(!was){item.classList.add("is-open");r.setAttribute("aria-expanded","true");}});

/* ---------- book dialog ---------- */
const dlg=$("#bookDlg");let dlgSvc=4;
const CHIPS=SERVICES.map(s=>[s[0],s[3]]);CHIPS.push(["Not sure yet","Tell us the symptoms"]);
$("#dlgChips").innerHTML=CHIPS.map((c,i)=>`<button type="button" class="chip ${i===dlgSvc?"is-on":""}" data-c="${i}"><span class="chip-name">${c[0]}</span><span class="mono-xxs">${c[1]}</span></button>`).join("");
function syncChips(){$$("#dlgChips .chip").forEach((c,i)=>c.classList.toggle("is-on",i===dlgSvc));}
$("#dlgChips").addEventListener("click",e=>{const b=e.target.closest("[data-c]");if(!b)return;dlgSvc=+b.dataset.c;syncChips();});
function openBook(i){dlgSvc=(i==null?4:i);syncChips();if(!dlg.open)dlg.showModal();}
document.addEventListener("click",e=>{const b=e.target.closest("[data-book]");if(b)openBook(+b.dataset.book);});
$("#dlgClose").addEventListener("click",()=>dlg.close());
dlg.addEventListener("click",e=>{if(e.target===dlg)dlg.close();});
$("#dlgForm").addEventListener("submit",e=>{e.preventDefault();const f=new FormData(e.target);
 const text=`Hi Sapphire Star, I'd like to book: ${CHIPS[dlgSvc][0]}. Name: ${f.get("name")||""}. Phone: ${f.get("phone")||""}. Car: ${f.get("car")||"-"}. ${f.get("msg")||""}`;
 open(`https://wa.me/971509880659?text=${encodeURIComponent(text)}`,"_blank");
 $("#dlgDone").hidden=false;});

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

/* ---------- nav / top / clock ---------- */
document.addEventListener("click",e=>{const b=e.target.closest("[data-goto]");if(b)document.getElementById(b.dataset.goto)?.scrollIntoView({behavior:"smooth"});});
$$(".to-top").forEach(b=>b.addEventListener("click",()=>scrollTo({top:0,behavior:"smooth"})));
const clk=$("#dubaiClock");
if(clk){const tick=()=>{clk.textContent=new Date().toLocaleTimeString("en-GB",{timeZone:"Asia/Dubai",hour12:false})+" GST";};tick();setInterval(tick,1000);}

/* ---------- digit reels ---------- */
$$(".reel").forEach(r=>{const v=r.dataset.v;r.innerHTML=[...v].map((ch,i)=>/\d/.test(ch)?`<span class="dcol"><span class="dstack" style="--d:${ch};--i:${i}">${"0123456789".split("").map(d=>`<i>${d}</i>`).join("")}</span></span>`:`<span>${ch}</span>`).join("");});
const ioR=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add("roll");ioR.unobserve(e.target);}}),{threshold:.4});
$$(".reel").forEach(r=>ioR.observe(r));

/* ---------- let's talk: per-letter rise ---------- */
const tt=$("#talkTitle");
if(tt){tt.innerHTML=[...tt.textContent].map((c,i)=>`<span class="tl-mask"><span style="--i:${i}">${c===" "?"&nbsp;":c}</span></span>`).join("");
 new IntersectionObserver((es,o)=>es.forEach(e=>{if(e.isIntersecting){$("#talk").classList.add("is-in");o.disconnect();}}),{threshold:.35}).observe(tt);}

requestAnimationFrame(loop);

/* ---------- custom cursor ---------- */
if(matchMedia("(pointer:fine)").matches){document.body.classList.add("has-cursor");const dot=$(".cursor-dot"),ring=$(".cursor-ring");let mx=0,my=0,rx=0,ry=0;
 addEventListener("pointermove",e=>{mx=e.clientX;my=e.clientY;dot.style.transform=`translate(${mx}px,${my}px)`;ring.classList.toggle("on-ui",!!e.target.closest(".ui,a,button"));});
 (function cur(){rx+=(mx-rx)*.16;ry+=(my-ry)*.16;ring.style.transform=`translate(${rx}px,${ry}px)`;requestAnimationFrame(cur);})();}
})();
