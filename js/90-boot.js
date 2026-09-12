"use strict";
/* global App, ASSETS, CONFIG, KIT, PHOTO_KIT, GROOVES, PIECE_IDS, AssetLoader,
          UIManager, APP_STATES, importGroove, decodeShare, $, $$, layout,
          updateFrame, renderFrame, frame, clamp, needsRender, toast */

/* ===== Phase 0/10 — release identity and immutable KIT signature ===== */
var APP_VERSION="2.0.0";
var KIT_SIGNATURE="hihat:1:Digit1+Numpad1:0.115:0.565:0.082:#E6B83C:2|kick:2:Digit2+Numpad2:0.5:0.295:0.15:#C62828:1|snare:3:Digit3+Numpad3:0.3:0.645:0.1:#ECEFF1:1|tomHigh:4:Digit4+Numpad4:0.415:0.43:0.082:#EF5350:1|tomMid:5:Digit5+Numpad5:0.585:0.43:0.088:#E53935:1|tomFloor:6:Digit6+Numpad6:0.7:0.645:0.115:#D32F2F:1|crash16:7:Digit7+Numpad7:0.19:0.23:0.105:#F4C542:2|crash18:8:Digit8+Numpad8:0.815:0.215:0.118:#F1B93B:2|ride:9:Digit9+Numpad9:0.885:0.48:0.13:#E0A82E:2|splash:0:Digit0+Numpad0:0.335:0.13:0.058:#F7D154:3";
function kitSignature(){return PIECE_IDS.map(id=>{const k=KIT[id];return [id,k.keyLabel,k.codes.join("+"),k.x,k.y,k.r,k.color,k.z].join(":");}).join("|");}

/* ===== Phase 4 — manifest with no speculative network failures ===== */
ASSETS.images={
  homeHero:{src:"assets/img/kit-topview-1000.webp",fallback:"assets/img/kit-flat.png",enabled:true,load:"idle"},
  skinPhoto:{src:"assets/img/kit-topview-1448.webp",fallback:"assets/img/kit-flat.png",enabled:true,load:"onDemand"}
};
ASSETS.audio={
  kick:{src:"assets/sfx/kick.wav",enabled:false},snare:{src:"assets/sfx/snare.wav",enabled:false},hihat:{src:"assets/sfx/hihat-closed.wav",enabled:false},
  hihatOpen:{src:"assets/sfx/hihat-open.wav",enabled:false},tomHigh:{src:"assets/sfx/tom-high.wav",enabled:false},tomMid:{src:"assets/sfx/tom-mid.wav",enabled:false},
  tomFloor:{src:"assets/sfx/tom-floor.wav",enabled:false},crash16:{src:"assets/sfx/crash-16.wav",enabled:false},crash18:{src:"assets/sfx/crash-18.wav",enabled:false},
  ride:{src:"assets/sfx/ride.wav",enabled:false},splash:{src:"assets/sfx/splash.wav",enabled:false}
};

AssetLoader.prototype.loadAll=async function(onProgress){
  this.images={};this.audioData={};this.requested=[];const eagerImages=Object.entries(ASSETS.images).filter(([,e])=>e.enabled&&e.load==="eager"),audios=Object.entries(ASSETS.audio).filter(([,e])=>e.enabled);this.total=eagerImages.length+audios.length;this.done=0;
  const tick=label=>{this.done++;if(onProgress)onProgress(this.total?this.done/this.total:1,label);};
  await Promise.all([...eagerImages.map(([k,e])=>this.loadImageAsset(k,e).then(()=>tick(e.src))),...audios.map(([k,e])=>this.fetchAudioAsset(k,e).then(()=>tick(e.src)))]);
  const idle=()=>Object.entries(ASSETS.images).filter(([,e])=>e.enabled&&e.load==="idle").forEach(([k,e])=>this.loadImageAsset(k,e));
  if(window.requestIdleCallback)requestIdleCallback(idle,{timeout:600});else setTimeout(idle,200);this._report();
};
AssetLoader.prototype.loadImageAsset=function(key,entry){
  if(this.images[key])return Promise.resolve(this.images[key]);const attempt=src=>new Promise((resolve,reject)=>{const img=new Image();this.requested.push(src);img.onload=()=>resolve(img);img.onerror=()=>reject(new Error(src));img.src=src;});
  return attempt(entry.src).catch(()=>entry.fallback&&entry.fallback!==entry.src?attempt(entry.fallback):Promise.reject(new Error(entry.src))).then(img=>{this.images[key]=img;
    if(key==="homeHero"){const hero=$("#home-hero-img");if(hero){hero.style.display="";hero.src=img.src;requestAnimationFrame(()=>hero.classList.add("loaded"));}}
    if(key==="skinPhoto"){const opt=$("#opt-render-image");if(opt){opt.disabled=false;opt.textContent="실사 이미지";}}
    return img;}).catch(()=>null);
};
AssetLoader.prototype.fetchAudioAsset=async function(key,entry){if(!entry.enabled)return null;this.requested.push(entry.src);try{const r=await fetch(entry.src);if(!r.ok)throw new Error(String(r.status));this.audioData[key]=await r.arrayBuffer();return this.audioData[key];}catch(e){return null;}};
AssetLoader.prototype.loadOnDemand=async function(key){const entry=ASSETS.images[key];if(!entry||!entry.enabled)return null;return this.loadImageAsset(key,entry);};
AssetLoader.prototype._report=function(){
  console.groupCollapsed("%c[드럼 비트] 에셋 준비","font-weight:bold;color:#c62828");Object.entries(ASSETS.images).forEach(([k,e])=>console.log(`${e.enabled?"•":"○"} 이미지 ${k}: ${e.load}`));Object.entries(ASSETS.audio).forEach(([k,e])=>{if(e.enabled)console.log(`• 샘플 ${k}: ${this.audioData[k]?"준비됨":"합성음 폴백"}`);});console.info("샘플이 없어도 Web Audio 합성음으로 모든 악기가 동작합니다.");console.groupEnd();
};

const legacyApplyRenderV2=UIManager.prototype.applyRenderMode;
UIManager.prototype.applyRenderMode=async function(){
  const s=App.progress.settings;if(s.renderMode==="image"&&!App.assets.images.skinPhoto){const opt=$("#opt-render-image");if(opt){opt.disabled=true;opt.textContent="실사 이미지 (불러오는 중…)";}await App.assets.loadOnDemand("skinPhoto");}
  const img=App.assets.images.skinPhoto||App.assets.images.homeHero;App.kit.setMode(s.renderMode,img);if(s.renderMode==="image"&&!img)toast("실사 이미지를 불러오지 못해 벡터 드럼으로 보여 드려요");if(App.kit.buildCaches)App.kit.buildCaches();App.forceFrames=2;
};

/* ===== Phase 4 — demand-driven frame loop and automatic quality ===== */
frame=function(t){
  const delta=clamp((t-(App._lastFrameTime||t))/1000,0,.05);App._lastFrameTime=t;App.dt=delta;App.frameSamples ||= [];App.frameSamples.push(delta*1000);if(App.frameSamples.length>120)App.frameSamples.shift();App._styleReadsCurrent=0;updateFrame();
  const draw=typeof needsRender==="function"?needsRender():true;if(draw)renderFrame();App._lastStyleReads=App._styleReadsCurrent||0;
  if((App.progress&&App.progress.settings.quality||"auto")==="auto"&&App.frameSamples.length===120&&["freeplay","grooveGuide","gameCountdown","gamePlaying"].includes(App.state.current)){
    const sorted=[...App.frameSamples].sort((a,b)=>a-b),p95=sorted[Math.floor(sorted.length*.95)];if(p95>22&&App.quality!=="low"){App.quality="low";App.dprCap=1.5;if(App.audio&&App.audio.setReverb)App.audio.setReverb("off");toast("화면이 버벅여서 가벼운 모드로 바꿨어요. 설정에서 바꿀 수 있어요",3500);layout();}
  }
  requestAnimationFrame(frame);
};

/* ===== Audio recovery, reduced motion and boot-time wiring ===== */
UIManager.prototype.showAudioBanner=function(){let b=$("#audio-banner");if(!b){b=document.createElement("button");b.id="audio-banner";b.textContent="소리가 멈췄어요 · 눌러서 다시 켜기";b.onclick=async()=>{try{await App.audio.ctx.resume();this.hideAudioBanner();toast("소리를 다시 켰어요");}catch(e){toast("소리를 켜지 못했어요. 화면을 다시 눌러 주세요");}};document.body.appendChild(b);}b.hidden=false;};
UIManager.prototype.hideAudioBanner=function(){const b=$("#audio-banner");if(b)b.hidden=true;};

function installDebugTools(){
  const timing=document.createElement("pre"),perf=document.createElement("pre"),controls=document.createElement("div"),stress=document.createElement("button"),peak=document.createElement("span");
  timing.id="timing-debug";perf.id="perf-debug";controls.id="debug-controls";stress.className="btn btn-sm";stress.textContent="오디오 스트레스 테스트";peak.id="debug-audio-peak";peak.textContent="피크: 대기";controls.append(stress,peak);document.body.append(timing,perf,controls);
  const nativeGetComputedStyle=window.getComputedStyle.bind(window);window.getComputedStyle=function(){App._styleReadsCurrent=(App._styleReadsCurrent||0)+1;return nativeGetComputedStyle(...arguments);};
  const refresh=()=>{const ctx=App.audio&&App.audio.ctx,samples=App.frameSamples||[],sorted=samples.slice().sort((a,b)=>a-b),avg=samples.length?samples.reduce((a,b)=>a+b,0)/samples.length:0,p95=sorted.length?sorted[Math.min(sorted.length-1,Math.floor(sorted.length*.95))]:0,deltas=(App.debugDeltas||[]).slice(-20),deltaAvg=deltas.length?deltas.reduce((a,b)=>a+b,0)/deltas.length:0,deltaStd=deltas.length?Math.sqrt(deltas.reduce((sum,value)=>sum+(value-deltaAvg)**2,0)/deltas.length):0;
    timing.textContent=`state ${App.state&&App.state.current||"—"}\nctx ${ctx?ctx.currentTime.toFixed(3):"—"} s · heard ${ctx?Clock.heardNow().toFixed(3):"—"} s\noutput ${(Clock.outputLatency()*1000).toFixed(1)} ms · base ${ctx&&ctx.baseLatency?`${(ctx.baseLatency*1000).toFixed(1)} ms`:"—"}\ninput ${App.progress&&App.progress.settings.inputOffsetMs||0} ms · buses ${App.audio&&App.audio._sessionBuses?App.audio._sessionBuses.size:0}\nΔms [${deltas.map(value=>Math.round(value)).join(", ")||"—"}]\n평균 ${deltaAvg.toFixed(1)} ms · 표준편차 ${deltaStd.toFixed(1)} ms`;
    perf.textContent=`FPS ${avg?(1000/avg).toFixed(1):"—"}\nframe avg ${avg.toFixed(2)} ms · p95 ${p95.toFixed(2)} ms\nparticles ${App.particles&&App.particles.parts?App.particles.parts.length:0} · draws ${App.drawCount||0}\ngetComputedStyle/frame ${App._lastStyleReads||0} · quality ${App.quality||"high"}`;};
  setInterval(refresh,500);refresh();
  stress.onclick=async()=>{stress.disabled=true;peak.textContent="피크: 측정 중…";try{await App.bootAudio();const audio=App.audio,ctx=audio.ctx;if(!audio.debugAnalyser){audio.debugAnalyser=ctx.createAnalyser();audio.debugAnalyser.fftSize=2048;audio.masterGain.disconnect();audio.masterGain.connect(audio.debugAnalyser);audio.debugAnalyser.connect(ctx.destination);}const analyser=audio.debugAnalyser,data=new Float32Array(analyser.fftSize),start=ctx.currentTime+.06,end=start+.65;for(let burst=0;burst<3;burst++)PIECE_IDS.forEach(pid=>audio.play(pid,{gain:CONFIG.gains.accent,when:start+burst*.12,open:pid==="hihat"&&burst===0}));let max=0;await new Promise(resolve=>{const read=()=>{analyser.getFloatTimeDomainData(data);for(const value of data)max=Math.max(max,Math.abs(value));if(ctx.currentTime<end)requestAnimationFrame(read);else resolve();};read();});const db=20*Math.log10(Math.max(max,1e-6));peak.textContent=`피크: ${db.toFixed(1)} dBFS ${db<0?"· PASS":"· 확인 필요"}`;}catch(e){peak.textContent=`측정 실패: ${e.message}`;}finally{stress.disabled=false;}};
}

window.addEventListener("drumbeat:sw-update",event=>{
  const message=event.detail&&event.detail.message?event.detail.message:"새 버전이 준비됐어요 · 새로고침";
  toast(message,5000);
});

document.addEventListener("DOMContentLoaded",()=>{
  if(kitSignature()!==KIT_SIGNATURE)console.error("[KIT] 절대 변경 금지 값이 바뀌었습니다");
  const debug=/[?&](debug|selftest)=1/.test(location.search),debugTools=/[?&]debug=1/.test(location.search);if(debug){window.App=App;window.__DRUM={CONFIG,KIT,PHOTO_KIT,GROOVES,PIECE_IDS};}if(debugTools)installDebugTools();
  App.font=getComputedStyle(document.body).fontFamily;App.quality=(App.progress&&App.progress.settings.quality)==="low"?"low":"high";App.dprCap=App.quality==="low"?1.5:2;App.forceFrames=2;App.frameSamples=[];App.drawCount=0;
  if(App.progress&&App.progress.settings){
    const settings=App.progress.settings;
    const meter=parseMeter(settings.meter||"4/4");
    App.metronome.meter=meter.label;
    App.metronome.beatsPerBar=meter.beatsPerBar;
    document.body.classList.toggle("reduced-motion",!!settings.reducedMotion);
  }
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>{App.font=getComputedStyle(document.body).fontFamily;if(App.kit&&App.kit.buildCaches)App.kit.buildCaches();App.forceFrames=2;});
  const media=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)");if(media){const change=e=>{if(!App.progress.settings.reducedMotionUserSet){App.progress.settings.reducedMotion=e.matches;document.body.classList.toggle("reduced-motion",e.matches);}};if(media.addEventListener)media.addEventListener("change",change);else media.addListener(change);}
  if($("#set-motion"))$("#set-motion").addEventListener("change",()=>{App.progress.settings.reducedMotionUserSet=true;App.progress.saveSettings();});
  if(App.progress&&App.progress.userGrooves){App.progress.userGrooves.forEach(g=>{if(!App.library.byId(g.id)){const n=App.library._normalize(g);if(n)App.library.list.push(n);}});}
  if(App.ui){App.ui.notation=new NotationView();App.ui.renderRecommendations();}
  if(App.midi)App.midi.ui=App.ui;
  if(location.hash.startsWith("#g=")){try{const decoded=decodeShare(location.hash.slice(3)),checked=importGroove(decoded);if(!checked.ok)throw new Error(checked.reason);setTimeout(()=>App.ui.showSharedGroove(checked.groove),0);}catch(e){toast(`공유 그루브를 열지 못했어요 — ${e.message}`,4000);}try{history.replaceState(null,"",location.pathname+location.search);}catch(e){}}
});
