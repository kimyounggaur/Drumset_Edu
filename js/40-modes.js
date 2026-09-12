"use strict";
/* global App, CONFIG, KIT, PHOTO_KIT, PIECE_IDS, GROOVES, GrooveLibrary, InputController, Metronome,
          NoteManager, ScoringSystem, Recorder, GuideMode, GameStateManager, APP_STATES,
          Clock, Countdown, ScheduleQueue, JudgeEngine, planCountIn, planResume,
          parseMeter, sliceGroove, planNextSpeed, normalizeLoopEvents, lockedLoopLength,
          quantizeEvents, $, $$, clamp, toast, layout */

/* ===== Phase 6/8 — curriculum and DSL v2 ===== */
var UNITS = [
  { id:"U1", name:"드럼과 친해지기", goal:"악기 위치와 기본 박", grooves:["first-beat","tom-tour","cymbal-tour","hihat-eighths","alt-hands"] },
  { id:"U2", name:"8비트 기본기", goal:"손발 동시 타격과 킥 변형", grooves:["money-beat","money-var","half-time","ballad-sync","crash-eight"] },
  { id:"U3", name:"하이햇 표현", goal:"오픈 하이햇·라이드 활용", grooves:["open-hat-8","disco","ride-splash"] },
  { id:"U4", name:"16비트와 박자 변화", goal:"16분음표·셔플·3/4·6/8", grooves:["sixteen-groove","sixteen-kick","shuffle","waltz","ballad-68"] },
  { id:"U5", name:"필인", goal:"마디 끝을 채우고 크래쉬로 착지", grooves:["fill-snare-8","tom-fill","fill-16-snare"] },
  { id:"U6", name:"펑크와 마스터", goal:"고스트 노트와 풀 키트", grooves:["ghost-intro","funk-ghost","full-kit"] }
];

const unitByGroove = {};
UNITS.forEach(unit => unit.grooves.forEach(id => { unitByGroove[id] = unit.id; }));

GROOVES.forEach(g => {
  g.meter = g.meter || "4/4";
  g.unit = unitByGroove[g.id] || g.unit || "U1";
  if(g.id === "shuffle") g.desc = "3연음 위에서 통통 튀는 셔플 그루브. 블루스의 단짝!";
  if(g.id === "tom-fill") g.desc = "3마디 반 8비트 + 4마디 3·4박 탐 필인(4→5→6) 후 크래쉬로 복귀!";
  if(g.id === "full-kit") g.tip = "1마디 크래쉬16 → 2마디 스플래쉬+라이드 → 3마디 크래쉬18 → 4마디 3·4박 탐 필인!";
  if(g.id === "first-beat") g.tip = "키보드는 오른손 2번, 왼손 3번이 편해요. (실제 드럼에서 킥은 오른발로 밟아요)";
  if(g.id === "funk-ghost") g.tip = "고스트(연한 칸)는 살짝, 악센트(테두리 칸)는 시원하게! 키보드는 타이밍만, 전자드럼은 세기까지 채점돼요.";
});

const V2_GROOVES = [
  { id:"tom-tour", nameKo:"탐 투어", unit:"U1", tier:1, star:1, bpm:72, meter:"4/4", stepsPerBeat:1, bars:2, loops:4,
    desc:"스네어(3)→스몰탐(4)→미들탐(5)→플로어탐(6)을 한 박씩! 드럼 위치를 손에 익혀요.",
    tip:"소리가 점점 낮아지는 걸 들으며 3·4·5·6을 차례로 눌러요.",
    pattern:{ snare:"x... x...", tomHigh:".x.. .x..", tomMid:"..x. ..x.", tomFloor:"...x ...x" } },
  { id:"cymbal-tour", nameKo:"심벌 투어", unit:"U1", tier:1, star:1, bpm:72, meter:"4/4", stepsPerBeat:1, bars:2, loops:4,
    desc:"크래쉬16(7)→스플래쉬(0)→크래쉬18(8)→라이드(9), 심벌 네 가지의 위치와 소리를 비교해요.",
    tip:"스플래쉬는 짧게 사라지고 라이드는 오래 울려요. 소리 길이를 비교해 보세요.",
    pattern:{ crash16:"x... x...", splash:".x.. .x..", crash18:"..x. ..x.", ride:"...x ...x" } },
  { id:"half-time", nameKo:"하프타임 비트", unit:"U2", tier:2, star:3, bpm:70, meter:"4/4", stepsPerBeat:2, bars:2, loops:4,
    desc:"스네어가 3박에만 들어가 템포가 절반처럼 느껴지는 묵직한 비트.", tip:"하이햇은 그대로 8분음표, 스네어만 3박으로 옮겨요.",
    pattern:{ hihat:"Xxxx Xxxx Xxxx Xxxx", kick:"x... .... x... ..x.", snare:".... X... .... X..." } },
  { id:"ballad-sync", nameKo:"발라드 당김음 킥", unit:"U2", tier:2, star:3, bpm:68, meter:"4/4", stepsPerBeat:2, bars:2, loops:4,
    desc:"3박을 건너뛰고 3박 뒤(3&)에 킥이 당겨 들어오는 팝 발라드 비트.", tip:"'둥- 탁- -둥 탁-' 킥이 반 박 늦게 들어오는 느낌을 입으로 먼저 말해 보세요.",
    pattern:{ hihat:"xxxx xxxx xxxx xxxx", kick:"x... .x.. x... .x..", snare:"..X. ..X. ..X. ..X." } },
  { id:"open-hat-8", nameKo:"오픈 하이햇 8비트", unit:"U3", tier:2, star:3, bpm:90, meter:"4/4", stepsPerBeat:2, bars:2, loops:4,
    desc:"4박 뒤(4&)에서 하이햇을 열어 '츠-' 하고 뿜어 주는 락 비트.", tip:"오픈은 Shift+1(터치: 하이햇 바깥쪽). 다음 박 첫 하이햇이 소리를 닫아 줘요.",
    pattern:{ hihat:"Xxxx xxxo Xxxx xxxo", kick:"x... x... x... x...", snare:"..X. ..X. ..X. ..X." } },
  { id:"disco", nameKo:"디스코 오픈 하이햇", unit:"U3", tier:3, star:3, bpm:108, meter:"4/4", stepsPerBeat:2, bars:2, loops:4,
    desc:"킥은 매 박 '둥둥둥둥', 하이햇은 뒷박마다 열리는 디스코 비트.", tip:"킥(2)은 계속, 오픈 하이햇(Shift+1)은 사이사이! 손발 분리 연습이에요.",
    pattern:{ kick:"x.x. x.x. x.x. x.x.", hihat:".o.o .o.o .o.o .o.o", snare:"..X. ..X. ..X. ..X." } },
  { id:"sixteen-kick", nameKo:"16비트 킥 변형", unit:"U4", tier:3, star:4, bpm:80, meter:"4/4", stepsPerBeat:4, bars:2, loops:4,
    desc:"8분 하이햇 위에 16분 위치의 킥이 섞이는 그루브. 2박 'a'와 3박 '&'의 킥을 정확히!", tip:"'1 e & a'를 소리 내어 세면서 킥 위치를 확인해요. 70%부터 시작하세요.",
    pattern:{ hihat:"x.x.x.x.x.x.x.x. x.x.x.x.x.x.x.x.", kick:"x......x..x..... x......x..x..x..", snare:"....X.......X... ....X.......X..." } },
  { id:"waltz", nameKo:"3/4 왈츠", unit:"U4", tier:2, star:2, bpm:96, meter:"3/4", stepsPerBeat:2, bars:4, loops:3,
    desc:"하나-둘-셋, 세 박자 춤곡. 첫 박은 킥, 둘째·셋째 박은 스네어.", tip:"'쿵-짝-짝'을 입으로 말하면서 쳐 보세요.",
    pattern:{ hihat:"x.x.x. x.x.x. x.x.x. x.x.x.", kick:"x..... x..... x..... x.....", snare:"..x.x. ..x.x. ..x.x. ..x.x." } },
  { id:"ballad-68", nameKo:"6/8 발라드", unit:"U4", tier:3, star:3, bpm:56, meter:"6/8", stepsPerBeat:3, bars:2, loops:4,
    desc:"한 마디를 8분음표 여섯 개로 세는 6/8 발라드. 넷째 8분음표에 스네어!", tip:"메트로놈은 한 마디에 두 번(1과 4)만 울려요. '하나-둘-셋-넷-다섯-여섯'으로 세어요.",
    pattern:{ hihat:"xxxxxx xxxxxx", kick:"x..... x....x", snare:"...X.. ...X.." } },
  { id:"fill-snare-8", nameKo:"스네어 8분 필인", unit:"U5", tier:3, star:3, bpm:90, meter:"4/4", stepsPerBeat:2, bars:4, loops:3,
    desc:"3마디 반 8비트 뒤, 4마디 3·4박을 스네어 8분음표 4개로 채우고 크래쉬로 착지.", tip:"필인 다음 반복의 첫 박은 크래쉬(7)+킥(2)을 함께!",
    pattern:{ crash16:"X... .... .... .... .... .... .... ....", hihat:".xxx Xxxx Xxxx Xxxx Xxxx Xxxx Xxxx ....", kick:"x... x... x... x... x... x... x... ....", snare:"..X. ..X. ..X. ..X. ..X. ..X. ..X. xxxx" } },
  { id:"fill-16-snare", nameKo:"16분 스네어 필인", unit:"U5", tier:4, star:4, bpm:84, meter:"4/4", stepsPerBeat:4, bars:2, loops:4,
    desc:"2마디째 4박을 스네어 16분음표 4개로 채우고 다음 반복 첫 박 크래쉬로 착지.", tip:"'1 e & a' 네 음을 고르게. 속도 70%부터 올려 보세요.",
    pattern:{ crash16:"X............... ................", hihat:"..x.x.x.x.x.x.x. x.x.x.x.x.x.....", kick:"x.......x....... x.......x.......", snare:"....X.......X... ....X.......xxxx" } },
  { id:"ghost-intro", nameKo:"고스트 노트 입문", unit:"U6", tier:3, star:4, bpm:80, meter:"4/4", stepsPerBeat:4, bars:2, loops:4,
    desc:"2박 스네어 바로 앞(1박 'a')에 아주 작은 고스트 노트 하나를 넣어요.", tip:"키보드는 타이밍만 채점해요. 전자드럼을 연결하면 세기까지 채점돼요.",
    pattern:{ hihat:"x.x.x.x.x.x.x.x. x.x.x.x.x.x.x.x.", kick:"x.........x..... x.........x.....", snare:"...gX.......X... ...gX.......X..." } }
];
V2_GROOVES.forEach(g => { if(!GROOVES.some(x => x.id === g.id)) GROOVES.push(g); });

Object.assign(CONFIG, {
  windowCaps:{ goodRatio:0.45, greatRatio:0.30, perfectRatio:0.20, perfectFloorMs:35 },
  strictCombo:{ game:true, practice:false },
  precisionCap:{ threshold:0.80, maxGrade:"B" },
  resumeCountBeats:2,
  lateSkipSec:0.03,
  openHatRingRatio:0.62,
  labelAllowance:0.03,
  seq:{ minCellPx:16 },
  trainer:{ start:0.7, target:1, step:0.05, upAcc:90, downAcc:70, min:0.5, cleanLoopsToFinish:2 },
  reverbLevels:{ off:0, low:0.10, mid:0.20 }
});

GrooveLibrary.prototype._normalize = function(g){
  const meter = g.meter || "4/4";
  const M = parseMeter(meter);
  const allowedSpb = M.compound ? [3,6] : [1,2,3,4];
  if(!allowedSpb.includes(Number(g.stepsPerBeat)) || !(g.bpm >= 40 && g.bpm <= 220) || !(g.bars >= 1 && g.bars <= 16) || !(g.loops >= 1 && g.loops <= 16)){
    console.warn(`[그루브 "${g.id}"] 박자·템포·길이 설정이 범위를 벗어나 제외했어요`); return null;
  }
  const steps = g.bars * M.beatsPerBar * g.stepsPerBeat;
  const pat = {}; let ok = true;
  Object.keys(g.pattern || {}).forEach(pid => {
    if(!KIT[pid]){ console.warn(`[그루브 "${g.id}"] 알 수 없는 악기 "${pid}" → 무시`); return; }
    const s = String(g.pattern[pid]).replace(/[\s|]/g, "");
    if(s.length !== steps){ console.warn(`[그루브 "${g.id}"] "${pid}" 패턴 길이 ${s.length} ≠ ${steps}`); ok = false; }
    if(/[^xXgoO.]/.test(s) || (pid !== "hihat" && /[oO]/.test(s))){ console.warn(`[그루브 "${g.id}"] "${pid}"에 잘못된 패턴 문자가 있어요`); ok = false; }
    pat[pid] = s;
  });
  if(!ok) return null;
  const maxSim = CONFIG.maxSimulByTier[g.tier] || 2;
  let noteCount = 0, worst = 0;
  for(let i=0;i<steps;i++){
    let sim = 0;
    Object.keys(pat).forEach(pid => { if(pat[pid][i] !== "."){ sim++; noteCount++; } });
    worst = Math.max(worst, sim);
  }
  if(worst > maxSim) console.warn(`[그루브 "${g.id}"] 동시 타격 ${worst}개 > 난이도 제한 ${maxSim}개`);
  const loopSec = g.bars * M.beatsPerBar * 60 / g.bpm;
  return Object.assign({}, g, { meter, unit:g.unit || unitByGroove[g.id] || "U1", pattern:pat, steps, noteCount,
    notesTotal:noteCount * g.loops, loopSec, totalSec:loopSec * g.loops,
    usedPieces:PIECE_IDS.filter(p => pat[p] && /[xXgoO]/.test(pat[p])), maxSim:worst });
};
GrooveLibrary.prototype.gainOf = function(ch){ return /[XO]/.test(ch) ? CONFIG.gains.accent : ch === "g" ? CONFIG.gains.ghost : CONFIG.gains.normal; };
GrooveLibrary.prototype.buildNotes = function(g, speed=1){
  const stepMs = this.stepMs(g, speed), notes=[];
  for(let loop=0;loop<g.loops;loop++) for(let i=0;i<g.steps;i++) Object.keys(g.pattern).forEach(pid => {
    const ch=g.pattern[pid][i]; if(ch === ".") return;
    notes.push({ pieceId:pid, timeMs:(loop*g.steps+i)*stepMs, gain:this.gainOf(ch), accent:/[XO]/.test(ch),
      ghost:ch === "g", open:/[oO]/.test(ch), step:i, loop, judged:false, judgment:null });
  });
  return notes.sort((a,b)=>a.timeMs-b.timeMs);
};
GrooveLibrary.prototype.buildLoopEvents = function(g, speed=1){
  const stepSec=this.stepMs(g,speed)/1000, events=[];
  for(let i=0;i<g.steps;i++) Object.keys(g.pattern).forEach(pid=>{
    const ch=g.pattern[pid][i]; if(ch!==".") events.push({timeSec:i*stepSec,pieceId:pid,gain:this.gainOf(ch),open:/[oO]/.test(ch),step:i});
  });
  return {events,loopDur:g.steps*stepSec};
};

/* ===== Phase 1 — single hit route and adaptive judgment ===== */
function syncScoringFromEngine(){
  const e = App.notes && App.notes.engine, s = App.scoring;
  if(!e || !s) return;
  s._v2Engine=e; s.score=e.score; s.combo=e.combo; s.maxCombo=e.maxCombo;
  s.counts={perfect:e.stats.perfect,great:e.stats.great,good:e.stats.good,miss:e.stats.miss};
  s.judged=s.counts.perfect+s.counts.great+s.counts.good+s.counts.miss;
  s.totalNotes=e.notes.length; s.perPiece=e.perPiece;
}

const legacyScoringReset = ScoringSystem.prototype.reset;
ScoringSystem.prototype.reset = function(groove, opts={}){ legacyScoringReset.call(this,groove,opts); this._v2Engine=null; };
ScoringSystem.prototype.accuracy = function(){ return this._v2Engine ? this._v2Engine.accuracy() : (this.judged ? Math.round((this.counts.perfect+this.counts.great*.7+this.counts.good*.4)/this.judged*1000)/10 : 100); };
ScoringSystem.prototype.grade = function(){ return this._v2Engine ? this._v2Engine.grade() : "D"; };
ScoringSystem.prototype.result = function(){
  const e=this._v2Engine, acc=this.accuracy(), grade=this.grade();
  const precision=e?Math.round(e.precision()*1000)/10:100;
  const counts=e?{perfect:e.stats.perfect,great:e.stats.great,good:e.stats.good,miss:e.stats.miss}:{...this.counts};
  const wrong=e?e.stats.wrong:0, extra=e?e.stats.extra:0;
  let feedback;
  if(precision<80) feedback=`칠 곳만 정확히 쳐 보세요 — 오타 ${wrong}회`;
  else if(counts.miss===0&&acc>=99) feedback="완벽 그 자체! 풀 퍼펙트 드러머의 탄생 🎉";
  else if(grade==="S") feedback="환상적인 그루브! 거의 모든 타이밍이 정확했어요 🔥";
  else if(grade==="A") feedback="아주 좋아요! 박자가 몸에 붙기 시작했어요 👏";
  else if(grade==="B") feedback="좋은 흐름! 조금만 더 일정하게 유지해 보세요 💪";
  else feedback="천천히 구간을 나눠 다시 연습해 보세요 🥁";
  return {score:e?e.score:this.score,maxCombo:e?e.maxCombo:this.maxCombo,acc,precision,grade,counts,
    wrong,extra,artMismatch:e?e.stats.artMismatch||0:0,dynMiss:e?e.stats.dynMiss||0:0,perPiece:e?e.perPiece:this.perPiece,
    total:e?e.notes.length:this.totalNotes,practice:this.practice,feedback,weakest:this.weakestPiece()};
};

NoteManager.prototype.start = function(groove,t0Audio,{practice=false,speed=1}={}){
  this.groove=groove; this.notes=App.library.buildNotes(groove,speed); this.t0=t0Audio; this.practice=practice; this.speed=speed;
  this.engine=new JudgeEngine(this.notes,{mult:practice?CONFIG.practiceWindowMult:1,activeFromMs:-Infinity,
    strict:practice?CONFIG.strictCombo.practice:CONFIG.strictCombo.game});
  if(!practice && this.notes[0]) this.engine.activeFromMs=-this.notes[0].win.good;
  this.windows={perfect:CONFIG.windows.perfect,great:CONFIG.windows.great,good:this.engine.maxGood||CONFIG.windows.good};
  this.active=true; this.finished=false; this.popups=[]; this.spawnIdx=0;
  this.totalMs=this.notes.length?this.notes[this.notes.length-1].timeMs:0;
  this.durationMs=groove.loopSec*1000*(speed?1/speed:1)*groove.loops;
  App.scoring.reset(groove,{practice}); syncScoringFromEngine();
};
NoteManager.prototype.nowMs = function(){ return (Clock.heardNow()-this.t0)*1000; };
NoteManager.prototype.stop = function(){ this.active=false; this.notes=[]; this.popups=[]; this.engine=null; };
NoteManager.prototype.judgeHit = function(pieceId,heardSec,opts={}){
  if(!this.active||!this.engine) return null;
  const heard=Number.isFinite(heardSec)?heardSec:Clock.eventToHeard(opts.evtTs);
  const tMs=(heard-this.t0)*1000+(App.progress.settings.inputOffsetMs||0);
  const r=this.engine.hit(pieceId,tMs,{open:!!opts.open,velocity:opts.velocity,source:opts.source||"key",
    scoreDynamics:!!(App.progress.midi&&App.progress.midi.scoreDynamics),dyn:App.progress.midi&&App.progress.midi.dyn,
    scoreArticulation:!!App.progress.settings.scoreArticulation});
  syncScoringFromEngine();
  if(r.kind==="note"){
    this.popup(pieceId,r.judgment); App.particles.emitJudgment(pieceId,r.judgment);
    if(this.onJudge) this.onJudge(r.note,r.judgment,r);
    if(/[?&]debug=1/.test(location.search)){ App.debugDeltas ||= []; App.debugDeltas.push(r.deltaMs); App.debugDeltas=App.debugDeltas.slice(-20); }
  }else if(r.kind==="wrong"){
    this.popups.push({x:App.kit.geom(pieceId).cx,y:App.kit.geom(pieceId).cy-App.kit.geom(pieceId).r-6,j:"wrong",age:0});
  }
  App.ui.updateHUD(); return r;
};
NoteManager.prototype.update = function(){
  if(!this.active||!this.engine) return;
  const expired=this.engine.expire(this.nowMs());
  expired.forEach(n=>{this.popup(n.pieceId,"miss");App.particles.emitJudgment(n.pieceId,"miss");if(this.onJudge)this.onJudge(n,"miss",{kind:"note",note:n,judgment:"miss"});});
  syncScoringFromEngine(); if(expired.length) App.ui.updateHUD();
  const now=this.nowMs();
  if(!this.practice&&now>=0&&this.groove){
    const beats=parseMeter(this.groove.meter).beatsPerBar,barMs=beats*60000/(this.groove.bpm*(this.speed||1));
    announceBar("game",Math.floor(now/barMs));
  }
  if(!this.finished&&Number.isFinite(this.totalMs)&&now>this.totalMs+(this.engine.maxGood||180)+600&&!this.notes.some(n=>!n.judged)){
    this.finished=true; if(this.onFinish)this.onFinish();
  }
  this.popups.forEach(p=>p.age+=App.dt); this.popups=this.popups.filter(p=>p.age<.65);
};

const legacyNoteDraw = NoteManager.prototype.draw;
NoteManager.prototype.draw = function(ctx){
  const wrongStyle=window.JUDGE_STYLE&&window.JUDGE_STYLE.wrong;
  if(typeof JUDGE_STYLE!=="undefined"&&!JUDGE_STYLE.wrong) JUDGE_STYLE.wrong={text:"오타",color:"#6b7178"};
  legacyNoteDraw.call(this,ctx);
};

function beginModeSession({mode,grooveId=null,speed=null,bars=null,roles=null}){
  const context={
    mode,grooveId,speed:Number.isFinite(speed)?speed:null,
    bars:Array.isArray(bars)?bars.slice():null,
    roles:roles?{...roles}:null,
    startedAt:Date.now(),sources:new Set(),closed:false
  };
  App.sessionStartedAt=context.startedAt;
  App.sessionSources=context.sources;
  return context;
}

function finishModeSession(context,{result=null,mode,speed,bars,roles}={}){
  if(!context||context.closed)return null;
  context.closed=true;
  const settings=result&&result.practiceSettings;
  const details={
    grooveId:context.grooveId,
    mode:mode||context.mode,
    result:result||{},
    speed:Number.isFinite(speed)?speed:settings&&Number.isFinite(settings.speed)?settings.speed:context.speed,
    bars:bars!==undefined?bars:settings&&settings.bars!==undefined?settings.bars:context.bars,
    roles:roles!==undefined?roles:settings&&settings.roles!==undefined?settings.roles:context.roles,
    startedAt:context.startedAt,
    sources:context.sources
  };
  if(App.sessions&&typeof App.sessions.finish==="function"){
    const activeStartedAt=App.sessionStartedAt,activeSources=App.sessionSources;
    const saved=App.sessions.finish(details);
    if(activeSources!==context.sources){
      App.sessionStartedAt=activeStartedAt;
      App.sessionSources=activeSources;
    }
    return saved;
  }
  if(App.sessionSources===context.sources){
    App.sessionStartedAt=null;
    App.sessionSources=new Set();
  }
  return null;
}

function beginFreeplaySession(){
  if(App.freeplaySession&&!App.freeplaySession.closed)return App.freeplaySession;
  resetBarAnnouncement("freeplay");
  App.freeplaySession=beginModeSession({mode:"freeplay"});
  return App.freeplaySession;
}

function finishFreeplaySession(){
  const context=App.freeplaySession;
  App.freeplaySession=null;
  return finishModeSession(context);
}

function announceScreenReader(message){
  const live=$("#sr-status");if(!live||!message)return;
  live.textContent=String(message);
}

function resetBarAnnouncement(channel,initial=null){
  App.srBarAnnouncements ||= {};
  if(initial===null)delete App.srBarAnnouncements[channel];
  else App.srBarAnnouncements[channel]=initial;
}

function announceBar(channel,index,label=index+1){
  if(!App.progress||!App.progress.settings.srBarAnnouncements||index<0)return;
  App.srBarAnnouncements ||= {};
  if(App.srBarAnnouncements[channel]===index)return;
  App.srBarAnnouncements[channel]=index;
  announceScreenReader(String(label)+"마디");
}

function saveFullSpeedFollow(grooveId,accuracy){
  if(!grooveId||!Number.isFinite(accuracy)||!App.progress)return;
  App.progress.records ||= {};
  const previous=App.progress.records[grooveId]||{},best=Math.max(Number(previous.followAcc100)||0,accuracy);
  App.progress.records[grooveId]={...previous,followAcc100:best};
  if(typeof App.progress.saveRecords==="function")App.progress.saveRecords();
}

const legacyCountdownUpdate=Countdown.update;
Countdown.update=function(){
  const current=this.cd,previousIndex=current&&current.lastIdx,wasFired=current&&current.fired;
  const changed=legacyCountdownUpdate.call(this);
  if(current&&current.lastIdx!==previousIndex&&current.lastIdx>=0&&!current.fired)announceScreenReader("카운트 "+String(current.words[current.lastIdx]||current.lastIdx+1));
  if(current&&!wasFired&&current.fired)announceScreenReader("시작");
  return changed;
};

const legacyMetronomeDrain=Metronome.prototype.drainVisuals;
Metronome.prototype.drainVisuals=function(){
  const events=legacyMetronomeDrain.call(this);
  if(App.state&&App.state.current===APP_STATES.FREEPLAY){
    const beatsPerBar=Math.max(1,this.beatsPerBar||4);
    events.forEach(event=>{if(Number.isFinite(event.beat)&&event.beat%beatsPerBar===0)announceBar("freeplay",Math.floor(event.beat/beatsPerBar));});
  }
  return events;
};

hitPiece = function(pieceId,source="key",gain=CONFIG.gains.normal,opts={}){
  if(!KIT[pieceId]) return;
  const nowP=performance.now(), last=hitPiece._last[pieceId]||-1e9;
  if(nowP-last<CONFIG.debounceMs) return; hitPiece._last[pieceId]=nowP;
  if(App.calibrationSession&&App.calibrationSession.active){ App.calibrationSession.tap(opts.evtTs); return; }
  const heard=Number.isFinite(opts.heardTime)?opts.heardTime:Clock.eventToHeard(opts.evtTs);
  const st=App.state.current; let g=gain;
  if(st==="freeplay"&&source!=="loop") g*=1+(Math.random()*.08-.04);
  if(!opts.silent) App.audio.play(pieceId,{gain:g,open:!!opts.open});
  App.kit.triggerHitAnim(pieceId,g); App.particles.emitHit(pieceId,g); App.ui.flashPad(pieceId,!!opts.open);
  const routed={...opts,source,heardTime:heard,open:!!opts.open};
  if(st==="freeplay") App.recorder.onHit(pieceId,g,heard,routed);
  else if(st==="grooveGuide") App.guide.onPlayerHit(pieceId,heard,routed);
  else if(st==="gamePlaying"||st==="gameCountdown") App.notes.judgeHit(pieceId,heard,routed);
  const trackedSource=source==="pad"?"touch":source;
  if(["key","touch","midi"].includes(trackedSource)){
    App.sessionSources ||= new Set(); App.sessionSources.add(trackedSource);
  }
};
hitPiece._last={};

InputController.prototype._onKey = function(e){
  if(e.code==="Escape"||e.key==="Escape"){e.preventDefault();App.state.onEscape();return;}
  if(e.ctrlKey||e.altKey||e.metaKey) return;
  if(/^(INPUT|TEXTAREA|SELECT)$/.test(e.target&&e.target.tagName)||e.target&&e.target.isContentEditable) return;
  if(e.repeat){if(CODE_TO_PIECE[e.code])e.preventDefault();return;}
  const st=App.state.current;
  if(e.code==="Enter"||e.code==="NumpadEnter"){App.state.onEnter(e);return;}
  const pid=CODE_TO_PIECE[e.code]; if(!pid)return;
  e.preventDefault(); const opts={evtTs:e.timeStamp,open:pid==="hihat"&&e.shiftKey};
  const go=()=>{if(this.playStates.has(App.state.current)||$("#modal-help").classList.contains("open"))hitPiece(pid,"key",CONFIG.gains.normal,opts);};
  if(!App.audio.ready){App.bootAudio().then(go);return;} go();
};
InputController.prototype._onPointer = function(e){
  if(e.button!==undefined&&e.button!==0&&e.pointerType==="mouse")return;
  if(!this.playStates.has(App.state.current))return;
  const r=this.canvas.getBoundingClientRect(),px=(e.clientX-r.left)*(this.canvas.width/App.dpr/r.width),py=(e.clientY-r.top)*(this.canvas.height/App.dpr/r.height);
  const pid=App.kit.hitTest(px,py); if(!pid)return; e.preventDefault();
  const g=App.kit.geom(pid),open=pid==="hihat"&&Math.hypot(px-g.cx,py-g.cy)/g.r>CONFIG.openHatRingRatio;
  const go=()=>hitPiece(pid,"touch",CONFIG.gains.normal,{evtTs:e.timeStamp,open});
  if(!App.audio.ready)App.bootAudio().then(go);else go();
};

/* ===== Phase 2 — grid-aligned recording ===== */
Recorder.prototype.onHit = function(pieceId,gain,heard,opts={}){
  if(!this.recording)return;
  const hitTime=Number.isFinite(heard)?heard:Clock.heardNow();
  if(this.waiting&&hitTime<this.startT)return;
  if(this.waiting)this.waiting=false;
  const t=hitTime-this.startT;
  if(t<0)return;
  this.events.push({t:t*1000,pieceId,gain,open:!!opts.open,source:opts.source||"key"}); App.ui.updateRecInfo();
};
Recorder.prototype.toggleRecord = function(){
  if(this.recording){this.stopRecord();return;}
  if(!App.audio.ready)return toast("먼저 화면을 한 번 클릭하거나 터치해 주세요");
  this.stopLoop();this.recording=true;this.events=[];this.durMs=0;this.quantize=null;
  if(App.metronome.isOn&&App.metronome.bpm){
    this.gridLocked=true;this.bpm=App.metronome.bpm;this.meter=App.metronome.meter||"4/4";
    this.startT=App.metronome.nextDownbeatAfter(App.audio.now()+.05);this.waiting=true;
    toast("다음 마디 첫 박부터 녹음해요");
  }else{this.gridLocked=false;this.bpm=null;this.meter="4/4";this.startT=Clock.heardNow();this.waiting=false;toast("녹음을 시작했어요");}
  $("#btn-rec").classList.add("recording");$("#btn-rec").textContent="■ 녹음 중";App.ui.updateRecInfo();
};
Recorder.prototype.stopRecord = function(){
  if(!this.recording)return;this.recording=false;this.waiting=false;
  const raw=Math.max(0,(Clock.heardNow()-this.startT)*1000);
  if(this.gridLocked){const bpb=parseMeter(this.meter).beatsPerBar,barMs=bpb*60000/this.bpm;this.durMs=lockedLoopLength(raw,barMs,30000/this.bpm);}
  else this.durMs=Math.max(raw,400);
  this.events=normalizeLoopEvents(this.events,this.durMs);$("#btn-rec").classList.remove("recording");$("#btn-rec").textContent="● 녹음";
  toast(this.events.length?`녹음 완료 (${this.events.length}타, ${Math.round(this.durMs/100)/10}초)`:"녹음 종료 (기록 없음)");App.ui.updateRecInfo();
};
Recorder.prototype.playEvents = function(){
  let evs=this.events.map(e=>({...e}));if(this.gridLocked&&this.quantize)evs=quantizeEvents(evs,{bpm:this.bpm,stepsPerBeat:this.quantize.stepsPerBeat,strength:this.quantize.strength});
  return normalizeLoopEvents(evs,this.durMs);
};
Recorder.prototype.toggleLoop = function(){
  if(this.playing){this.stopLoop();return;}if(this.recording)this.stopRecord();if(!this.events.length)return toast("재생할 녹음이 없어요. 녹음부터 해 주세요");
  const evs=this.playEvents().map(e=>({timeSec:e.t/1000,pieceId:e.pieceId,gain:e.gain,open:e.open}));
  this._sched().start(evs,this.durMs/1000,{loops:Infinity});this.playing=true;$("#btn-loop").classList.add("toggled");$("#btn-loop").textContent="⏹ 정지";App.ui.updateRecInfo();
};
Recorder.prototype.save = function(){
  if(!this.events.length)return toast("저장할 녹음이 없어요");
  const name=App.progress.savePattern(this.events,this.durMs,{bpm:this.bpm,meter:this.meter,gridLocked:this.gridLocked,quantize:this.quantize});
  if(name){App.ui.refreshPatternList();toast(`“${name}” 패턴을 저장했어요`);return;}
  const reason=App.progress.lastSaveError||"패턴을 저장하지 못했어요";
  if(App.progress.lastSaveCode==="pattern-limit"&&App.ui&&typeof App.ui.openPatternLibrary==="function")App.ui.openPatternLibrary(reason);
  else toast(reason,5000);
};
Recorder.prototype.load = function(indexOrId){
  const p=typeof indexOrId==="string"?App.progress.patterns.find(x=>x.id===indexOrId):App.progress.patterns[indexOrId];if(!p)return;
  this.stopLoop();this.events=p.events.map(e=>({...e}));this.durMs=p.durMs;this.bpm=p.bpm;this.meter=p.meter||"4/4";this.gridLocked=!!p.gridLocked;this.quantize=p.quantize||null;
  toast(`“${p.name}” 패턴을 불러왔어요`);App.ui.updateRecInfo();
};

/* ===== Phase 5 — practice session ===== */
class PracticeSession {
  constructor({groove,bars=null,roles=null,trainer=null,speed=1}){
    this.original=groove;this.bars=Array.isArray(bars)?bars.slice():null;this.groove=this.bars?sliceGroove(groove,this.bars[0],this.bars[1]):groove;
    this.roles=roles?{...roles}:Object.fromEntries(this.groove.usedPieces.map(p=>[p,"me"]));this.trainer=trainer?{...trainer}:null;this.speed=speed;
    this.loopIndex=0;this.loopStartMs=0;this.clean=0;this.active=false;this.speeds=[];this.loopStarts=[];
    this.scheduledThrough=-1;this.evaluatedThrough=-1;this.plannedSpeed=speed;this.lastAccuracy=null;this.bestFullSpeedAccuracy=null;
  }
  _forRole(role){
    const pattern={};Object.entries(this.groove.pattern).forEach(([p,s])=>{if((this.roles[p]||"me")===role)pattern[p]=s;});
    return App.library._normalize({...this.groove,pattern,loops:1,id:this.groove.id+"#"+role});
  }
  start(){
    const bpm=this.groove.bpm*this.speed,M=parseMeter(this.groove.meter),p=planCountIn(App.audio.now(),bpm,M.beatsPerBar,.2);
    this.t0=p.gridStart;this.active=true;this.queue=new ScheduleQueue(App.audio);this.queue.start();
    App.metronome.stop();App.metronome.bpm=bpm;App.metronome.beatsPerBar=M.beatsPerBar;App.metronome.start({at:p.countStart,beat:0});
    this._firstLoop();Countdown.begin({...p,onGo:()=>{}});return p;
  }
  _firstLoop(){
    const me=this._forRole("me");
    if(!me||!me.noteCount){
      const silent=App.library._normalize({...this.groove,pattern:{},loops:1,id:this.groove.id+"#silent"});
      App.notes.start(silent||{...this.groove,pattern:{},usedPieces:[],notesTotal:0,loopSec:this.groove.loopSec,loops:1},this.t0,{practice:true,speed:this.speed});
    }else App.notes.start(me,this.t0,{practice:true,speed:this.speed});
    App.notes.totalMs=Infinity;App.notes.durationMs=Infinity;App.notes.onFinish=null;this._tagLoop(App.notes.notes,0,0);this._enqueueApp(0,this.speed,0);
    this.speeds[0]=this.speed;this.loopStarts[0]=0;this.scheduledThrough=0;
  }
  _tagLoop(notes,index,start){notes.forEach(n=>{n.practiceLoop=index;n.timeMs+=start;});}
  _enqueueApp(index,speed,startMs){
    const g=this._forRole("app");if(!g)return;const built=App.library.buildLoopEvents(g,speed);
    this.queue.enqueue(built.events.map(e=>({...e,t:this.t0+startMs/1000+e.timeSec,practiceLoop:index})));
  }
  _loopMs(speed){return this.groove.steps*60000/(this.groove.bpm*speed)/this.groove.stepsPerBeat;}
  _loopEnd(index){return this.loopStarts[index]+this._loopMs(this.speeds[index]);}
  _loopNotes(index){return App.notes.notes.filter(n=>n.practiceLoop===index);}
  _accuracy(index,{judgedOnly=false}={}){
    const all=this._loopNotes(index),ns=judgedOnly?all.filter(n=>n.judged):all;if(!ns.length)return this.trainer?0:100;
    const w=ns.reduce((a,n)=>a+(n.judgment==="perfect"?1:n.judgment==="great"?.7:n.judgment==="good"?.4:0),0);return w/ns.length*100;
  }
  _readyToEvaluate(index,now){
    /* 트레이너는 다음 루프를 예약하기 전에 현재 루프의 이미 판정된 타격으로 속도를 확정한다. */
    if(this.trainer)return now>=this._loopEnd(index)-400;
    const ns=this._loopNotes(index);
    if(!ns.length)return now>=this._loopEnd(index);
    const fallback=App.notes.engine&&App.notes.engine.maxGood||CONFIG.windows.good*CONFIG.practiceWindowMult;
    const deadline=ns.reduce((latest,n)=>Math.max(latest,n.timeMs+(n.win&&n.win.good||fallback)),-Infinity);
    return now>deadline&&ns.every(n=>n.judged);
  }
  _scheduleNext(speed){
    const previous=this.scheduledThrough,nextIndex=previous+1,nextStart=this._loopEnd(previous),me=this._forRole("me");
    if(me){
      const notes=App.library.buildNotes(me,speed);this._tagLoop(notes,nextIndex,nextStart);
      App.notes.engine.appendNotes(notes,CONFIG.practiceWindowMult);App.notes.notes=App.notes.engine.notes;
    }
    this._enqueueApp(nextIndex,speed,nextStart);
    if(App.metronome.setTempoAt)App.metronome.setTempoAt(this.t0+nextStart/1000,this.groove.bpm*speed);
    this.speeds[nextIndex]=speed;this.loopStarts[nextIndex]=nextStart;this.scheduledThrough=nextIndex;
    App.notes.totalMs=Infinity;App.notes.durationMs=Infinity;syncScoringFromEngine();
    if(this.trainer&&this.lastAccuracy!==null&&App.ui&&App.ui.updatePracticeStatus)App.ui.updatePracticeStatus(speed,this.lastAccuracy,this.trainer);
  }
  _syncActiveLoop(now){
    let index=0;
    while(index<this.scheduledThrough&&now>=this.loopStarts[index+1])index++;
    this.loopIndex=index;this.loopStartMs=this.loopStarts[index]||0;
    if(now>=0){
      const speed=this.speeds[index]||this.speed,barMs=parseMeter(this.groove.meter).beatsPerBar*60000/(this.groove.bpm*speed);
      announceBar("practice",index*this.groove.bars+Math.max(0,Math.floor((now-this.loopStartMs)/barMs)));
    }
  }
  update(){
    if(!this.active)return null;
    const now=App.notes.nowMs();this._syncActiveLoop(now);
    let index=this.evaluatedThrough+1;
    while(index<=this.scheduledThrough&&this._readyToEvaluate(index,now)){
      const speed=this.speeds[index],acc=this._accuracy(index,{judgedOnly:!!this.trainer}),next=this.trainer?planNextSpeed(speed,acc,this.trainer):speed;
      this.evaluatedThrough=index;this.lastAccuracy=acc;this.plannedSpeed=next;
      if(!this.trainer&&speed>=1&&this._loopNotes(index).length)this.bestFullSpeedAccuracy=Math.max(this.bestFullSpeedAccuracy||0,acc);
      if(this.trainer&&speed>=this.trainer.target&&acc>=this.trainer.upAcc)this.clean++;else if(this.trainer)this.clean=0;
      const imminent=index<this.scheduledThrough?this.speeds[index+1]:next;
      if(App.ui&&App.ui.updatePracticeStatus)App.ui.updatePracticeStatus(imminent,acc,this.trainer);
      if(this.trainer&&this.clean>=this.trainer.cleanLoopsToFinish)return this.finish(true);
      index++;
    }
    /* 변경된 속도가 바로 다음 루프에 들어가도록 트레이너는 속도 결정 시점과 같은 400ms 리드로 예약한다. */
    const lookAhead=this.trainer?400:Math.max(CONFIG.approachMs,400);let guard=0;
    while(this.active&&now>=this._loopEnd(this.scheduledThrough)-lookAhead&&guard++<8)this._scheduleNext(this.plannedSpeed);
    this._syncActiveLoop(now);
    return null;
  }
  finish(mastered=false){
    if(!this.active)return null;this.active=false;if(this.queue)this.queue.stop();App.metronome.stop();
    const now=App.notes.nowMs(),activeIndex=mastered&&this.evaluatedThrough>=0?this.evaluatedThrough:(this._syncActiveLoop(now),this.loopIndex);
    const finalSpeed=this.speeds[activeIndex]||this.speed,maxReachedSpeed=Math.max(...this.speeds.slice(0,activeIndex+1),this.speed),res=App.scoring.result();
    res.total=Object.values(res.counts||{}).reduce((sum,count)=>sum+(Number(count)||0),0);
    res.practice=true;res.practiceSettings={speed:finalSpeed,bars:this.bars?this.bars.slice():null,roles:{...this.roles},trainer:!!this.trainer};res.mastered=mastered;
    if(this.trainer&&App.progress.updateTrainerRecord)App.progress.updateTrainerRecord(this.original.id,{speed:maxReachedSpeed});
    if(!this.trainer&&Number.isFinite(this.bestFullSpeedAccuracy))saveFullSpeedFollow(this.original.id,this.bestFullSpeedAccuracy);
    return res;
  }
  stop(){this.active=false;if(this.queue)this.queue.stop();App.metronome.stop();}
}
window.PracticeSession=PracticeSession;

GuideMode.prototype.enter = function(groove,opts={}){
  opts=(App.state&&App.state.payload&&App.state.payload.practiceSettings)||opts||{};
  this.groove=groove;this.speed=opts.speed||this.speed||1;this.bars=opts.bars||null;this.trainer=!!opts.trainer;
  this.roles=opts.roles||Object.fromEntries(groove.usedPieces.map(p=>[p,"me"]));this.mode="idle";this.session=null;
  App.sequencer.build(groove);$("#guide-title").textContent=`${groove.nameKo} · ${groove.meter||"4/4"} · ♩=${groove.bpm}`;
  if(App.ui&&App.ui.syncGuideControls)App.ui.syncGuideControls();this._status("들어보기로 익힌 뒤, 원하는 파트만 나눠 연습해 보세요");
};
GuideMode.prototype.setSpeed = function(s){
  const next=clamp(Math.round(s*20)/20,.4,1.2),mode=this.mode,changed=next!==this.speed;this.speed=next;
  if(App.ui&&App.ui.syncGuideControls)App.ui.syncGuideControls();
  if(!changed)return;
  if(mode==="listen"){this.stopAll();this._startListen();}
  else if(mode==="follow"){this.stopAll();this._startFollow();}
};
GuideMode.prototype._beginSessionLog = function(mode,speed){
  this._sessionLog=beginModeSession({mode,grooveId:this.groove&&this.groove.id,speed,bars:this.bars,roles:this.roles});
};
GuideMode.prototype._finishSessionLog = function(result=null){
  const context=this._sessionLog;this._sessionLog=null;
  return finishModeSession(context,{result});
};
GuideMode.prototype.stopAll = function({result=null,log=true}={}){
  const previousMode=this.mode;let finalResult=result;
  if(previousMode==="follow"&&this.session&&this.session.active&&!finalResult)finalResult=this.session.finish(false);
  if(this.scheduler)this.scheduler.stop();if(this.session)this.session.stop();if(App.notes){App.notes.stop();App.notes.onJudge=null;App.notes.onFinish=null;}App.metronome.stop();if(typeof Countdown!=="undefined")Countdown.cancel();
  if(log)this._finishSessionLog(finalResult);
  this.session=null;App.sequencer.clearPlayhead();this.mode="idle";$("#btn-listen").textContent="▶ 들어보기";$("#btn-follow").classList.remove("toggled");
  return finalResult;
};
GuideMode.prototype._startListen = function(){
  if(!App.audio.ready){toast("먼저 화면을 한 번 클릭하거나 터치해 주세요");return false;}
  resetBarAnnouncement("listen");
  this.mode="listen";const g=this.bars?sliceGroove(this.groove,this.bars[0],this.bars[1]):this.groove,roles={...this.roles};
  const pattern={};Object.entries(g.pattern).forEach(([p,s])=>{if((roles[p]||"me")!=="off")pattern[p]=s;});const play=App.library._normalize({...g,pattern,loops:1,id:g.id+"#listen"});
  if(!this.scheduler)this.scheduler=new LoopScheduler(App.audio);const b=App.library.buildLoopEvents(play,this.speed);
  this.scheduler.start(b.events,b.loopDur,{loops:Infinity,metroBeats:true,bpm:g.bpm*this.speed,beatsPerBar:parseMeter(g.meter).beatsPerBar});
  this._beginSessionLog("listen",this.speed);$("#btn-listen").textContent="⏹ 정지";this._status("듣는 중 · ♩="+Math.round(g.bpm*this.speed)+" ("+Math.round(this.speed*100)+"%)");
  return true;
};
GuideMode.prototype.listen = function(){
  const was=this.mode==="listen";this.stopAll();if(was){this._status("정지했어요");return;}this._startListen();
};
GuideMode.prototype._startFollow = function(){
  if(!App.audio.ready){toast("먼저 화면을 한 번 클릭하거나 터치해 주세요");return false;}
  resetBarAnnouncement("practice",0);
  this.mode="follow";$("#btn-follow").classList.add("toggled");
  const startSpeed=this.trainer?CONFIG.trainer.start:this.speed;
  this.session=new PracticeSession({groove:this.groove,bars:this.bars,roles:this.roles,trainer:this.trainer?{...CONFIG.trainer,target:1}:null,speed:startSpeed});
  this.session.start();this._beginSessionLog(this.trainer?"trainer":"follow",startSpeed);
  App.notes.onJudge=(n,j)=>App.sequencer.flash(n.pieceId,n.step,j!=="miss");this._status(this.trainer?"템포 트레이너 · 정확도 90% 이상이면 다음 루프가 5% 빨라져요":"따라하기 · 내가 맡은 파트만 채점해요");
  return true;
};
GuideMode.prototype.follow = function(){
  const was=this.mode==="follow";if(was){const res=this.stopAll();if(res)App.state.set(APP_STATES.RESULT,{groove:this.groove,result:res,from:"guide",practiceSettings:res.practiceSettings});return;}
  this.stopAll();this._startFollow();
};
GuideMode.prototype.onPlayerHit = function(pieceId,heard,opts){if(this.mode==="follow")App.notes.judgeHit(pieceId,heard,opts);};
GuideMode.prototype.update = function(){
  const g=this.bars?sliceGroove(this.groove,this.bars[0],this.bars[1]):this.groove;if(!g)return;
  if(this.mode==="listen"&&this.scheduler&&this.scheduler.playing){
    this.scheduler.drainVisuals().forEach(e=>{App.kit.triggerHitAnim(e.pieceId,e.gain);App.particles.emitHit(e.pieceId,e.gain*.6);});
    const pos=this.scheduler.posMs();if(pos>=0){App.sequencer.playhead(Math.floor(pos/App.library.stepMs(g,this.speed))%g.steps);const barMs=parseMeter(g.meter).beatsPerBar*60000/(g.bpm*this.speed);announceBar("listen",Math.floor(pos/barMs));}
  }else if(this.mode==="follow"&&App.notes.active){
    App.notes.update();const completed=this.session&&this.session.update();
    if(completed){
      this.stopAll({result:completed});
      App.state.set(APP_STATES.RESULT,{groove:this.groove,result:completed,from:"guide",practiceSettings:completed.practiceSettings});
      return;
    }
    const now=App.notes.nowMs();if(now>=0){const sp=this.session?this.session.speeds[this.session.loopIndex]||this.speed:this.speed;const local=now-(this.session?this.session.loopStartMs:0);App.sequencer.playhead(Math.floor(local/App.library.stepMs(g,sp))%g.steps);}
    App.metronome.drainVisuals();
  }
};

/* ===== Phase 1 — game count-in, accompaniment and pause resume ===== */
startGame = async function(groove){
  const token=(App.gameStartToken||0)+1;App.gameStartToken=token;
  await App.bootAudio();
  if(App.gameStartToken!==token||!App.audio.ready||!App.state||App.state.current!==APP_STATES.GAME_COUNTDOWN||!App.state.payload||App.state.payload.groove!==groove)return;
  App.audio.stopAll(.15);App.sessionStartedAt=Date.now();App.sessionSources=new Set();resetBarAnnouncement("game",0);
  const M=parseMeter(groove.meter),p=planCountIn(App.audio.now(),groove.bpm,M.beatsPerBar,.35),acc=App.progress.settings.gameAccomp||"click";
  App.metronome.stop();App.metronome.bpm=groove.bpm;App.metronome.beatsPerBar=M.beatsPerBar;App.metronome.start({at:p.countStart,beat:0});
  if(acc==="none")App.metronome.stopAt(p.gridStart+.01);
  App.notes.start(groove,p.gridStart,{practice:false});App.notes.onFinish=finishGame;App.notes.onJudge=null;
  if(acc==="guide"){
    App.guidePlayer ||= new LoopScheduler(App.audio);const ev=App.library.buildLoopEvents(groove,1);
    App.guidePlayer.start(ev.events,ev.loopDur,{loops:groove.loops,at:p.gridStart,gain:App.progress.settings.volumes.guide||.35});
  }
  Countdown.begin({...p,onGo:()=>{if(App.gameStartToken===token&&App.state.current===APP_STATES.GAME_COUNTDOWN)App.state.set(APP_STATES.GAME_PLAYING);}});App.ui.updateHUD();$("#hud-prog-fill").style.width="0%";
};
updateCountdown = function(){Countdown.update();};
finishGame = function(){
  const groove=App.notes.groove,res=App.scoring.result();let isNew=false;if(!res.practice)isNew=App.progress.updateRecord(groove.id,res);
  if(App.sessions)App.sessions.finish({grooveId:groove.id,mode:res.practice?"follow":"game",result:res,speed:1,bars:null,roles:null});
  App.state.set(APP_STATES.RESULT,{groove,result:res,isNew,from:res.practice?"guide":"game"});
};

const legacyStateSet=GameStateManager.prototype.set;
GameStateManager.prototype.set=function(state,payload=null){
  const previous=this.current;
  if(previous===APP_STATES.GAME_COUNTDOWN&&state!==APP_STATES.GAME_PLAYING){
    App.gameStartToken=(App.gameStartToken||0)+1;Countdown.cancel();
    if(state!==APP_STATES.PAUSED){App.sessionStartedAt=null;App.sessionSources=new Set();}
  }
  if(previous===APP_STATES.FREEPLAY&&state!==APP_STATES.FREEPLAY)finishFreeplaySession();
  if(state===APP_STATES.PAUSED){App.metronome.stop();if(App.guidePlayer)App.guidePlayer.stop();Countdown.cancel();this._pausedAt=App.notes&&App.notes.t0?{t0:App.notes.t0,groove:App.notes.groove}:null;}
  if((this.current===APP_STATES.GAME_PLAYING||this.current===APP_STATES.GAME_COUNTDOWN)&&![APP_STATES.GAME_PLAYING,APP_STATES.GAME_COUNTDOWN,APP_STATES.PAUSED,APP_STATES.RESULT].includes(state)){
    App.metronome.stop();if(App.guidePlayer)App.guidePlayer.stop();
  }
  const result=legacyStateSet.call(this,state,payload);
  if(state===APP_STATES.FREEPLAY&&previous!==APP_STATES.FREEPLAY)beginFreeplaySession();
  return result;
};
GameStateManager.prototype.resumeGame=async function(){
  if(this.current!==APP_STATES.PAUSED||!App.notes.groove)return;if(App.audio.ctx)await App.audio.ctx.resume();
  const g=App.notes.groove,spb=60/g.bpm,p=planResume({nowSec:App.audio.now(),t0:App.notes.t0,spb,beats:CONFIG.resumeCountBeats});App.notes.t0=p.t0;
  const acc=App.progress.settings.gameAccomp||"click";App.metronome.stop();if(acc!=="none"){App.metronome.bpm=g.bpm;App.metronome.beatsPerBar=parseMeter(g.meter).beatsPerBar;App.metronome.start({at:p.countStart,beat:Math.round((p.countStart-p.t0)/spb)});}
  if(acc==="guide"){App.guidePlayer ||= new LoopScheduler(App.audio);const ev=App.library.buildLoopEvents(g,1);App.guidePlayer.start(ev.events,ev.loopDur,{loops:g.loops,at:p.t0,gain:App.progress.settings.volumes.guide||.35});}
  this.current=APP_STATES.GAME_COUNTDOWN;this.payload={groove:g,resume:true};$("#modal-pause").classList.remove("open");App.ui.syncScreens();layout();
  Countdown.begin({countStart:p.countStart,spb,beats:CONFIG.resumeCountBeats,words:["둘","하나"],onGo:()=>this.set(APP_STATES.GAME_PLAYING)});
};

document.addEventListener("visibilitychange",function(){
  if(!document.hidden){if(App.state&&App.state.current===APP_STATES.FREEPLAY)beginFreeplaySession();if(App.ui&&App.ui._returnToast){toast(App.ui._returnToast);App.ui._returnToast="";}return;}
  if(!App.state)return;const st=App.state.current;
  if(st===APP_STATES.GAME_PLAYING)App.state.set(APP_STATES.PAUSED);
  else if(st===APP_STATES.GAME_COUNTDOWN){Countdown.cancel();App.state.set(APP_STATES.GROOVE_SELECT,{purpose:"game"});}
  else if(st===APP_STATES.GROOVE_GUIDE&&App.guide.mode!=="idle"){App.guide.stopAll();App.ui._returnToast="탭을 벗어나 연습을 멈췄어요";}
  else if(st===APP_STATES.FREEPLAY){
    finishFreeplaySession();
    if(App.metronome.isOn||App.recorder.playing||App.recorder.recording){if(App.recorder.recording)App.recorder.stopRecord();App.recorder.stopLoop();App.metronome.stop();App.ui._returnToast="백그라운드에서 재생을 멈췄어요";}
  }
});
window.addEventListener("pagehide",()=>{
  if(!App.state)return;
  if(App.state.current===APP_STATES.GAME_PLAYING)App.state.set(APP_STATES.PAUSED);
  else if(App.state.current===APP_STATES.GROOVE_GUIDE&&App.guide.mode!=="idle")App.guide.stopAll();
  else if(App.state.current===APP_STATES.FREEPLAY)finishFreeplaySession();
});
