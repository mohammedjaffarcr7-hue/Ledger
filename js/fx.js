/* ============================================================
   fx.js — micro-interactions for Ledger. Exposes window.FX.
   Non-invasive: auto-enhances elements by selector; app.js calls
   a few helpers (hold, busy, skel, heart, shake) where it needs them.
   ============================================================ */
(function(){
"use strict";
const reduce = window.matchMedia("(prefers-reduced-motion:reduce)");
const fine   = window.matchMedia("(pointer:fine)");
const raf = f => requestAnimationFrame(f);
const clamp = (n,a,b)=>Math.max(a,Math.min(b,n));

/* last pointer location, for origin-aware reveals */
const last = {x:innerWidth/2, y:innerHeight/2};
addEventListener("pointerdown", e=>{ last.x=e.clientX; last.y=e.clientY; }, {passive:true, capture:true});

/* ---------- 4. Pill glide ---------- */
function glide(group){
  if(!group || group.__fxGlide) return; group.__fxGlide=true;
  const el=document.createElement("span"); el.className="fx-glide"; el.setAttribute("aria-hidden","true");
  group.insertBefore(el, group.firstChild);
  const place=(pop)=>{
    const on=group.querySelector('[aria-pressed="true"]');
    if(!on || !group.offsetWidth){ el.style.opacity="0"; return; }
    el.style.opacity="1";
    el.style.width=on.offsetWidth+"px"; el.style.height=on.offsetHeight+"px";
    el.style.setProperty("--gx", on.offsetLeft+"px");
    el.style.transform=`translate(${on.offsetLeft}px,${on.offsetTop}px)`;
    if(pop && !reduce.matches){ el.classList.remove("fx-glide-pop"); void el.offsetWidth; el.classList.add("fx-glide-pop"); }
  };
  new MutationObserver(()=>place(true)).observe(group,{attributes:true,attributeFilter:["aria-pressed"],subtree:true});
  if(window.ResizeObserver) new ResizeObserver(()=>place(false)).observe(group);
  addEventListener("resize",()=>place(false));
  raf(()=>raf(()=>place(false)));
}
function initPills(root){ (root||document).querySelectorAll(".seg,.modes,.ranges").forEach(glide); }

/* ---------- 3. Magnetic button (fine pointer only) ---------- */
let magEl=null;
function magReset(el){ if(!el) return; el.classList.remove("fx-mag-active"); el.style.transform=""; }
if(fine.matches){
  document.addEventListener("pointerover", e=>{
    const el=e.target.closest(".btn.primary,.fab,.hero-btn"); if(!el||el.disabled) return;
    magEl=el; el.classList.add("fx-mag");
  });
  document.addEventListener("pointermove", e=>{
    if(!magEl) return;
    const r=magEl.getBoundingClientRect(), cx=r.left+r.width/2, cy=r.top+r.height/2;
    const dx=e.clientX-cx, dy=e.clientY-cy, dist=Math.hypot(dx,dy), pull=Math.max(r.width,r.height)*0.9;
    if(dist>pull){ magReset(magEl); magEl=null; return; }
    magEl.classList.add("fx-mag-active");
    magEl.style.transform=`translate(${dx*0.28}px,${dy*0.34}px)`;
  });
  document.addEventListener("pointerout", e=>{ if(magEl && e.target===magEl){ magReset(magEl); magEl=null; } });
}

/* ---------- 2. Hold to confirm ---------- */
function hold(el, onDone, opts){
  if(!el || el.__fxHold) return; el.__fxHold=true;
  const ms=(opts&&opts.ms)||650;
  el.classList.add("fx-hold");
  const txt=(el.textContent||"Delete").trim();
  el.innerHTML='<span class="fx-hold-fill" aria-hidden="true"></span><span class="fx-hold-label"></span>';
  el.querySelector(".fx-hold-label").textContent=txt;
  let t0=0, rafId=0, firing=false;
  const set=p=>el.style.setProperty("--fxp",p);
  const reset=()=>{ el.classList.remove("fx-holding"); set(0); cancelAnimationFrame(rafId); };
  const tick=()=>{ const p=clamp((performance.now()-t0)/ms,0,1); set(p); if(p>=1){ fire(); return; } rafId=raf(tick); };
  const fire=()=>{ if(firing) return; firing=true;
    try{ navigator.vibrate&&navigator.vibrate(30); }catch(_){}
    Promise.resolve(onDone()).finally(()=>{ firing=false; reset(); });
  };
  const start=e=>{ if(el.disabled) return; e.preventDefault(); t0=performance.now(); el.classList.add("fx-holding");
    if(reduce.matches){ fire(); return; } rafId=raf(tick); };
  const end=()=>{ if(firing) return; reset(); };
  el.addEventListener("pointerdown",start);
  el.addEventListener("pointerup",end);
  el.addEventListener("pointerleave",end);
  el.addEventListener("pointercancel",end);
  el.addEventListener("keydown",e=>{ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); fire(); } });
}

/* ---------- 6. Button to progress ---------- */
function busy(btn, on, done){
  if(!btn) return;
  if(on){ btn.classList.remove("fx-done-tick"); btn.classList.add("fx-prog"); btn.disabled=true; btn.style.setProperty("--p","35%");
    clearTimeout(btn.__fxP); btn.__fxP=setTimeout(()=>btn.style.setProperty("--p","75%"),400);
    return;
  }
  clearTimeout(btn.__fxP); btn.classList.remove("fx-prog"); btn.style.removeProperty("--p");
  if(done && !reduce.matches){
    btn.classList.add("fx-done-tick");
    setTimeout(()=>{ btn.classList.remove("fx-done-tick"); btn.disabled=false; }, 650);
  } else { btn.disabled=false; }
}

/* ---------- 9. Velocity tilt ---------- */
function tilt(container){
  if(!container || container.__fxTilt) return; container.__fxTilt=true;
  let lastX=container.scrollLeft, lastT=performance.now(), rid=0;
  const apply=v=>{ const deg=clamp(v*0.06,-14,14);
    for(const c of container.children){ if(c.classList) c.style.transform=`perspective(700px) rotateY(${deg}deg)`; }
  };
  const settle=()=>{ for(const c of container.children){ if(c.classList) c.style.transform=""; } };
  container.addEventListener("scroll",()=>{
    if(reduce.matches) return;
    const now=performance.now(), dx=container.scrollLeft-lastX, dt=Math.max(1,now-lastT);
    for(const c of container.children) if(c.classList) c.classList.add("fx-tilt-item");
    apply(dx/dt*16); lastX=container.scrollLeft; lastT=now;
    clearTimeout(rid); rid=setTimeout(settle,90);
  },{passive:true});
}

/* ---------- 8. Search expand ---------- */
const SEARCH_ICO='<svg class="fx-search-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>';
function searchExpand(input){
  if(!input || input.__fxSearch) return; input.__fxSearch=true;
  const wrap=document.createElement("div"); wrap.className="fx-search fx-collapsed";
  input.parentNode.insertBefore(wrap, input); wrap.appendChild(input);
  wrap.insertAdjacentHTML("afterbegin", SEARCH_ICO);
  const expand=()=>{ wrap.classList.remove("fx-collapsed"); setTimeout(()=>input.focus(),10); };
  const maybeCollapse=()=>{ if(!input.value.trim()) wrap.classList.add("fx-collapsed"); };
  wrap.querySelector(".fx-search-ico").addEventListener("click",expand);
  input.addEventListener("focus",()=>wrap.classList.remove("fx-collapsed"));
  input.addEventListener("blur",maybeCollapse);
  // start expanded if it already has a value
  if(input.value.trim()) wrap.classList.remove("fx-collapsed");
}

/* ---------- 7. Origin-aware reveal: watch the scrim ---------- */
function originAware(scrim){
  if(!scrim || scrim.__fxOrigin) return; scrim.__fxOrigin=true; scrim.classList.add("fx-origin");
  new MutationObserver(()=>{
    if(scrim.classList.contains("in")){
      scrim.style.setProperty("--ox", clamp(last.x/innerWidth*100,0,100)+"%");
      scrim.style.setProperty("--oy", clamp(last.y/innerHeight*100,0,100)+"%");
    }
  }).observe(scrim,{attributes:true,attributeFilter:["class"]});
}

/* ---------- 10. Liquid heart ---------- */
const HEART='<svg viewBox="0 0 24 24" aria-hidden="true"><defs><clipPath id="fxh%ID%"><path d="M12 21s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 4C19.5 16.4 12 21 12 21z"/></clipPath></defs>'+
  '<path d="M12 21s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 4C19.5 16.4 12 21 12 21z" fill="none" stroke="currentColor" stroke-width="2"/>'+
  '<g clip-path="url(#fxh%ID%)"><rect class="fx-heart-liquid" x="0" y="0" width="24" height="24" fill="currentColor"/></g></svg>';
let heartId=0;
function heartSVG(){ return HEART.replace(/%ID%/g, (++heartId).toString()); }

/* ---------- 5. Skeletons ---------- */
const skel = {
  rows(n){ let s=""; for(let i=0;i<(n||4);i++) s+=`<div class="fx-skel-row"><div class="fx-skel fx-skel-dot"></div><div class="fx-skel-lines"><div class="fx-skel fx-skel-line" style="width:${60+((i*23)%30)}%"></div><div class="fx-skel fx-skel-line" style="width:${30+((i*17)%25)}%"></div></div></div>`; return s; },
  hero(){ return `<div class="fx-skel fx-skel-hero"></div>`; },
  cards(n){ let s=""; for(let i=0;i<(n||2);i++) s+=`<div class="fx-skel fx-skel-card" style="min-width:230px;flex:0 0 230px"></div>`; return s; },
  lines(n){ let s=""; for(let i=0;i<(n||3);i++) s+=`<div class="fx-skel fx-skel-line" style="height:16px;margin:10px 0;width:${90-i*15}%"></div>`; return s; }
};

/* ---------- shake to report ---------- */
let shakeCb=null, shaking=false, lastShake=0, prev={x:null,y:null,z:null};
function onMotion(e){
  const a=e.accelerationIncludingGravity||e.acceleration; if(!a) return;
  if(prev.x!==null){
    const d=Math.abs((a.x||0)-prev.x)+Math.abs((a.y||0)-prev.y)+Math.abs((a.z||0)-prev.z);
    const now=Date.now();
    if(d>42 && now-lastShake>1500){ lastShake=now; if(shakeCb) shakeCb(); }
  }
  prev={x:a.x||0,y:a.y||0,z:a.z||0};
}
function startShake(){ if(shaking) return; shaking=true; window.addEventListener("devicemotion",onMotion); }
function needsMotionPermission(){ return typeof DeviceMotionEvent!=="undefined" && typeof DeviceMotionEvent.requestPermission==="function"; }
function enableShake(cb){
  shakeCb=cb;
  if(needsMotionPermission()){
    return DeviceMotionEvent.requestPermission().then(r=>{ if(r==="granted"){ startShake(); return true; } return false; }).catch(()=>false);
  }
  startShake(); return Promise.resolve(true);
}

/* ---------- init ---------- */
function init(){
  initPills(document);
  document.querySelectorAll(".scrim").forEach(originAware);
  const lq=document.getElementById("lQ"); if(lq) searchExpand(lq);
  const strip=document.getElementById("ovAccts"); if(strip) tilt(strip);
  // re-enhance pills inside sheets whenever one opens (they may lay out late)
  document.querySelectorAll(".sheet").forEach(sh=>{
    new MutationObserver(()=>{ if(sh.classList.contains("in")) initPills(sh); }).observe(sh,{attributes:true,attributeFilter:["class"]});
  });
}
if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",init); else init();

window.FX = { hold, busy, skel, heartSVG, tilt, initPills, enableShake, needsMotionPermission,
  isShaking:()=>shaking, setShakeHandler:cb=>{shakeCb=cb;} };
})();
