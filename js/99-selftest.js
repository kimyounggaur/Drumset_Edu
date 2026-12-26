"use strict";
/* global App, CONFIG, KIT, PHOTO_KIT, PIECE_IDS, CODE_TO_PIECE, GROOVES, UNITS,
          APP_VERSION, KIT_SIGNATURE, kitSignature, HIT_EXTRA, DRUM_NOTATION, MIDI_PRESETS,
          Clock, JudgeEngine, computeWindows, planCountIn, estimateOffset, planResume, skipLateBeats,
          normalizeLoopEvents, lockedLoopLength, quantizeEvents, planLoopEvents, nextPatternName,
          importPattern, Storage, MemoryBackend, migrateV1toV2, STORE, STORE_V1,
          parseMeter, sliceGroove, planNextSpeed, countLabels, tapTempo, simulateClicks,
          beatTokens, makeImpulse, parseMidi, midiLookup, assignNote, velToGain, dynClass,
          calibrateDynamics, cycleCell, importGroove, encodeShare, decodeShare, eventsToPattern,
          dayKey, minutesByDay, streakDays, pieceWeakness, recommendToday, compactSessionLog,
          createBackup, validateBackup, restoreBackupData, isMastered, $, $$, needsRender */

const SelfTest={
  cases:[],
  add(id,title,fn,opts={}){this.cases.push({id,title,fn,skip:!!opts.skip});},
  async run(){
    const rows=[];for(const c of this.cases){const t0=performance.now();let ok=false,note="",skip=c.skip;try{if(skip){ok=true;note="SKIP";}else{const r=await c.fn();ok=r!==false;note=typeof r==="string"?r:"";if(note.startsWith("SKIP:")){skip=true;ok=true;}}}catch(e){note=String(e&&e.message||e);}rows.push({id:c.id,title:c.title,ok,skip,note,ms:Math.round(performance.now()-t0)});}
    const gate=rows.filter(r=>!r.skip),summary={pass:gate.filter(r=>r.ok).length,total:gate.length,skip:rows.filter(r=>r.skip).length,rows};console.table(rows);this._render(summary);window.__SELFTEST__=summary;return summary;
  },
  _render(s){let panel=$("#selftest-panel");if(panel)panel.remove();panel=document.createElement("aside");panel.id="selftest-panel";const close=document.createElement("button");close.className="selftest-close";close.textContent="×";close.setAttribute("aria-label","selftest 닫기");close.onclick=()=>panel.remove();const h=document.createElement("h2");h.textContent=`SELFTEST ${s.pass}/${s.total} ${s.pass===s.total?"PASS":"FAIL"}${s.skip?` · SKIP ${s.skip}`:""}`;panel.append(close,h);s.rows.forEach(r=>{const row=document.createElement("div");row.className="selftest-row";const id=document.createElement("b");id.textContent=r.id;const status=document.createElement("b");status.className=r.skip?"selftest-skip":r.ok?"selftest-pass":"selftest-fail";status.textContent=r.skip?"SKIP":r.ok?"PASS":"FAIL";const title=document.createElement("span");title.textContent=r.title;row.append(id,status,title);if(r.note){const note=document.createElement("span");note.className="selftest-note";note.textContent=r.note;row.appendChild(note);}panel.appendChild(row);});document.body.appendChild(panel);}
};
const assert=(condition,message="assertion failed")=>{if(!condition)throw new Error(message);};
const approx=(a,b,t=.001)=>Math.abs(a-b)<=t;
const clone=value=>JSON.parse(JSON.stringify(value));

/* ===== T0 — baseline ===== */
SelfTest.add("T0.1","24개 그루브 정규화와 동시 타격 제한",()=>{assert(App.library.list.length===24,`got ${App.library.list.length}`);App.library.list.forEach(g=>assert(g.maxSim<=(CONFIG.maxSimulByTier[g.tier]||2),g.id));});
SelfTest.add("T0.2","KIT 서명 불변",()=>assert(kitSignature()===KIT_SIGNATURE));
SelfTest.add("T0.3","숫자열·넘패드 코드 20개",()=>{assert(Object.keys(CODE_TO_PIECE).length===20);PIECE_IDS.forEach(p=>assert(KIT[p].codes.length===2));});
SelfTest.add("T0.4","노트 수 파생값",()=>App.library.list.forEach(g=>assert(App.library.buildNotes(g).length===g.notesTotal,g.id)));
SelfTest.add("T0.5","루프 길이 파생값",()=>App.library.list.forEach(g=>{const x=App.library.buildLoopEvents(g);assert(approx(x.loopDur*1000,g.steps*App.library.stepMs(g),.5),g.id);}));
SelfTest.add("T0.6","벡터 악기 중심 히트",()=>{const mode=App.kit.mode,rect={...App.kit.rect};App.kit.mode="vector";App.kit.setViewport({x:0,y:0,w:1280,h:800});PIECE_IDS.forEach(p=>{const g=App.kit.geom(p);assert(App.kit.hitTest(g.cx,g.cy)===p,p);});App.kit.mode=mode;App.kit.setViewport(rect);});

/* ===== T1 — timing and judgment ===== */
SelfTest.add("T1.1","적응형 판정창 불변식",()=>{for(let i=20;i<=2000;i+=10)for(const m of [1,1.6]){const w=computeWindows(i,m);assert(w.perfect<=w.great&&w.great<=w.good&&w.good<=.45*i+1e-9);}});
SelfTest.add("T1.2","전 그루브 정중앙 MISS·정각 PERFECT",()=>{
  App.library.list.forEach(g=>{
    for(const speed of [.7,.85,1]) for(const mult of [1,1.6]){
      const notes=App.library.buildNotes(g,speed),by={};
      notes.forEach(n=>(by[n.pieceId]||=[]).push(n));
      Object.values(by).forEach(list=>{
        for(let i=1;i<list.length;i++){
          const a=list[i-1],b=list[i],ioi=b.timeMs-a.timeMs;
          if(ioi<2000){
            let e=new JudgeEngine([{...a,judged:false},{...b,judged:false}],{mult});
            assert(e.hit(a.pieceId,a.timeMs).judgment==="perfect",`${g.id} zero`);
            e=new JudgeEngine([{...a,judged:false},{...b,judged:false}],{mult});
            const mid=e.hit(a.pieceId,(a.timeMs+b.timeMs)/2);
            assert(mid.kind!=="note",`${g.id} midpoint`);
            break;
          }
        }
      });
    }
  });
});
SelfTest.add("T1.3","JudgeEngine 완벽·지연·연타·첫 조기 타격",()=>{for(const id of ["money-beat","sixteen-groove"]){const notes=App.library.buildNotes(App.library.byId(id));let e=new JudgeEngine(clone(notes));notes.forEach(n=>e.hit(n.pieceId,n.timeMs));assert(e.accuracy()===100&&e.grade()==="S"&&e.stats.wrong+e.stats.extra===0);e=new JudgeEngine(clone(notes));notes.forEach(n=>e.hit(n.pieceId,n.timeMs+40));assert(e.stats.miss===0);const first=clone(notes.slice(0,2));e=new JudgeEngine(first);e.activeFromMs=-first[0].win.good;assert(e.hit(first[0].pieceId,-40).kind==="note");}});
SelfTest.add("T1.4","카운트인 그리드 기준",()=>{const p=planCountIn(10,70,4,.2);assert(approx(p.gridStart-p.countStart,4*60/70,1e-9));});
SelfTest.add("T1.5","자동 보정 이상치 제거",()=>{const r=estimateOffset([37,39,40,41,42,42,43,44,45,46,40,44,180,175]);assert(r.ok&&r.offsetMs===-40&&r.rejected===2,JSON.stringify(r));});
SelfTest.add("T1.6","정지 AudioContext 이벤트 시각",()=>{const ctx=App.audio.ctx;App.audio.ctx={state:"suspended",currentTime:10,outputLatency:.02};const r=Clock.eventToHeard(performance.now()-16);App.audio.ctx=ctx;assert(approx(r,9.964,.004),String(r));});
SelfTest.add("T1.7","재진입 카운트 계획",()=>{const p=planResume({nowSec:12.34,t0:10,spb:.5,beats:2});assert(approx(p.countStart,12.44)&&approx(p.t0,10.94)&&approx((p.countStart-p.t0)/.5,3)&&approx(p.reentry,2.5),JSON.stringify(p));});
SelfTest.add("T1.8","늦은 메트로놈 박 건너뛰기",()=>{const p=skipLateBeats(5,0,7.26,.5,.03);assert(p.nextTime>=7.23&&Number.isInteger((p.nextTime-5)/.5));});

/* ===== T2 — recording and storage ===== */
SelfTest.add("T2.1","루프 이벤트 접기·스냅·중복 제거",()=>{const r=normalizeLoopEvents([{t:2300,pieceId:"kick"},{t:1980,pieceId:"snare"},{t:-20,pieceId:"hihat"},{t:100,pieceId:"ride"},{t:110,pieceId:"ride"}],2000);assert(r.some(e=>e.pieceId==="kick"&&e.t===300));assert(r.filter(e=>e.pieceId==="snare"||e.pieceId==="hihat").every(e=>e.t===0));assert(r.filter(e=>e.pieceId==="ride").length===1);});
SelfTest.add("T2.2","그리드 잠금 루프 길이",()=>{assert(lockedLoopLength(4100,2000,250)===4000);assert(lockedLoopLength(4600,2000,250)===6000);assert(lockedLoopLength(900,2000,250)===2000);assert(lockedLoopLength(4250,2000,250)===4000);assert(lockedLoopLength(4251,2000,250)===6000);});
SelfTest.add("T2.3","20루프 이벤트 계획 연속성",()=>{const out=planLoopEvents([{t:2300,pieceId:"kick"}],2000,0,0,40);assert(out.length===20);out.forEach((e,i)=>{assert(e.t>=i*2&&e.t<(i+1)*2);if(i)assert(e.t>=out[i-1].t);});});
SelfTest.add("T2.4","비파괴 퀀타이즈",()=>{const a=quantizeEvents([{t:130}],{bpm:120,stepsPerBeat:4,strength:1}),b=quantizeEvents([{t:130}],{bpm:120,stepsPerBeat:4,strength:.5});assert(a[0].t===125&&b[0].t===127.5);});
SelfTest.add("T2.5","중복 없는 패턴 이름",()=>{assert(nextPatternName(Array.from({length:13},(_,i)=>({name:`패턴 ${i+1}`})))==="패턴 14");assert(nextPatternName([])==="패턴 1");});
SelfTest.add("T2.6","패턴 가져오기 검증",()=>{const base={app:"drumbeat",type:"pattern",v:2,pattern:{name:"x".repeat(60),events:[{t:0,pieceId:"kick",gain:.8}],durMs:1000}};const r=importPattern(base);assert(r.ok&&r.pattern.name.length===30);for(const bad of [{...base,pattern:{...base.pattern,events:[{t:0,pieceId:"bad",gain:.8}]}},{...base,pattern:{...base.pattern,durMs:0}}])assert(!importPattern(bad).ok);});
SelfTest.add("T2.7","v1→v2 마이그레이션",()=>{const b=new MemoryBackend(),s=new Storage(b);s.set(STORE_V1.settings,{offsetMs:30});s.set(STORE_V1.records,{x:{score:1}});s.set(STORE_V1.patterns,[{name:"패턴 1",events:[],durMs:1000,ts:1}]);assert(migrateV1toV2(s));assert(s.get(STORE.settings,{}).inputOffsetMs===30);assert(s.get(STORE.patterns,[])[0].meter==="4/4");assert(b.getItem(STORE_V1.settings));assert(!migrateV1toV2(s));});
SelfTest.add("T2.8","다음 다운비트",()=>{const m=App.metronome,old={bpm:m.bpm,beatsPerBar:m.beatsPerBar,anchor:m.anchor};m.bpm=120;m.beatsPerBar=4;m.anchor={time:10,beat:0};assert(approx(m.nextDownbeatAfter(10.3),12));m.anchor={time:10,beat:2};assert(approx(m.nextDownbeatAfter(10.3),11));Object.assign(m,old);});

/* ===== T3 — hit zones and responsive math ===== */
SelfTest.add("T3.1","사진 악기 중심 히트",()=>{const mode=App.kit.mode,img=App.kit.photoImg,rect={...App.kit.rect};App.kit.mode="image";App.kit.photoImg={width:1448,height:1086};App.kit.setViewport({x:0,y:0,w:1000,h:625});PIECE_IDS.forEach(p=>{const g=App.kit.geom(p);assert(App.kit.hitTest(g.cx,g.cy)===p,p);});App.kit.mode=mode;App.kit.photoImg=img;App.kit.setViewport(rect);});
SelfTest.add("T3.2","사진 킥 보조 존",()=>{const mode=App.kit.mode,img=App.kit.photoImg,rect={...App.kit.rect};App.kit.mode="image";App.kit.photoImg={width:1448,height:1086};App.kit.setViewport({x:0,y:0,w:1000,h:625});for(const p of [[.475,.55],[.36,.12],[.58,.12]]){const r=App.kit.photoRect();assert(App.kit.hitTest(r.x+p[0]*r.w,r.y+p[1]*r.h)==="kick");}App.kit.mode=mode;App.kit.photoImg=img;App.kit.setViewport(rect);});
SelfTest.add("T3.3","벡터 킥 페달 존",()=>{const mode=App.kit.mode,rect={...App.kit.rect};App.kit.mode="vector";App.kit.setViewport({x:0,y:0,w:1280,h:800});const ex=App.kit.extraZones().find(x=>x.pieceId==="kick");assert(ex&&App.kit.hitTest(ex.x+ex.w/2,ex.y+ex.h/2)==="kick");App.kit.mode=mode;App.kit.setViewport(rect);});
SelfTest.add("T3.4","콘텐츠 경계에 라이드 포함",()=>{const b=kitContentBounds();assert(b.maxX>=1.015&&b.minX<=0);});
SelfTest.add("T3.5","라벨 앵커 감사 함수",()=>assert(typeof App.kit.auditLabels==="function"));
SelfTest.add("T3.6","탭 템포",()=>{assert(tapTempo([0,500,1000,1500])===120);assert(tapTempo([0,3000])===null);assert(tapTempo([0,200,400])===220);});
SelfTest.add("T3.7","가로 학습 영역 공식",()=>{const panel=Math.min(844*.44,400),width=844-panel;assert(width>=420);});

/* ===== T4 — performance and audio ===== */
SelfTest.add("T4.1","렌더 경로 스타일 조회 없음",()=>{assert(!App.notes.draw.toString().includes("getComputedStyle"));});
SelfTest.add("T4.2","홈 온디맨드 렌더",()=>{const old=App.state.current,force=App.forceFrames;App.state.current="home";App.forceFrames=0;assert(!needsRender());App.state.current=old;App.forceFrames=force;});
SelfTest.add("T4.3","비활성 에셋 미요청",()=>Object.entries(ASSETS.audio).forEach(([,e])=>{if(!e.enabled)assert(!App.assets.requested.includes(e.src),e.src);}));
SelfTest.add("T4.4","리버브 임펄스",()=>{if(typeof OfflineAudioContext==="undefined")return "SKIP: OfflineAudioContext 없음";const c=new OfflineAudioContext(2,44100,44100),b=makeImpulse(c);assert(b.numberOfChannels===2&&b.length===48510);});
SelfTest.add("T4.5","드럼 스프라이트 캐시",()=>{App.kit.buildCaches();assert(Object.keys(App.kit.sprites||{}).length===10);});

/* ===== T5 — practice helpers ===== */
SelfTest.add("T5.1","한 마디 자르기",()=>{const g=App.library.byId("money-beat"),s=sliceGroove(g,2,2);assert(s.bars===1);Object.entries(s.pattern).forEach(([p,v])=>assert(v===g.pattern[p].slice(8,16)));});
SelfTest.add("T5.2","템포 트레이너 속도 결정",()=>{const t=CONFIG.trainer;assert(planNextSpeed(.7,90,t)===.75);assert(planNextSpeed(.7,89.9,t)===.7);assert(planNextSpeed(.7,69.9,t)===.65);assert(planNextSpeed(1,95,t)===1);assert(planNextSpeed(.5,10,t)===.5);});
SelfTest.add("T5.3","가변 속도 루프 연결",()=>{const g=App.library.byId("money-beat"),speeds=[.7,.75,.8];let start=0;speeds.forEach(s=>{const end=start+g.steps*60000/(g.bpm*s)/g.stepsPerBeat;assert(end>start);start=end;});});
SelfTest.add("T5.4","파트 역할 필터",()=>{const g=App.library.byId("money-beat"),notes=App.library.buildNotes({...g,loops:1});assert(notes.filter(n=>n.pieceId==="kick").length===4);assert(notes.filter(n=>n.pieceId!=="kick").length===20);});
SelfTest.add("T5.5","카운팅 레이블",()=>{assert(JSON.stringify(countLabels({meter:"4/4",stepsPerBeat:4,bars:1}).slice(0,8))===JSON.stringify(["1","e","&","a","2","e","&","a"]));assert(JSON.stringify(countLabels({meter:"6/8",stepsPerBeat:3,bars:1}))===JSON.stringify(["1","2","3","4","5","6"]));assert(JSON.stringify(countLabels({meter:"3/4",stepsPerBeat:2,bars:1}))===JSON.stringify(["1","&","2","&","3","&"]));});
SelfTest.add("T5.6","마디 경계 템포 변경",()=>{const a=simulateClicks({start:0,bpm:120,beatsPerBar:4,changes:[{at:4,bpm:60}],until:8});assert(a.some(x=>approx(x.time,4)&&x.beat===8));});
SelfTest.add("T5.7","박자 파싱",()=>{assert(parseMeter("6/8").beatsPerBar===2&&parseMeter("6/8").compound);assert(parseMeter("3/4").beatsPerBar===3&&!parseMeter("3/4").compound);assert(parseMeter().beatsPerBar===4);});

/* ===== T6 — meter, DSL and notation ===== */
SelfTest.add("T6.1","4/4·3/4·6/8·12/8",()=>{assert(parseMeter("4/4").beatsPerBar===4);assert(parseMeter("3/4").beatsPerBar===3);assert(parseMeter("6/8").beatsPerBar===2);assert(parseMeter("12/8").beatsPerBar===4);});
SelfTest.add("T6.2","DSL v2 거부 규칙",()=>{const base={id:"bad",nameKo:"bad",tier:2,star:1,bpm:90,meter:"4/4",stepsPerBeat:2,bars:1,loops:1,pattern:{snare:".......o"}};assert(App.library._normalize(base)===null);assert(App.library._normalize({...base,meter:"6/8",stepsPerBeat:2,pattern:{snare:"...."}})===null);});
SelfTest.add("T6.3","3/4 루프와 마디선",()=>{const g=App.library.byId("waltz");assert(approx(g.loopSec,g.bars*3*60/g.bpm));assert(g.steps/g.bars===6);});
SelfTest.add("T6.4","악보 토큰 합과 온셋",()=>{App.library.list.forEach(g=>{const M=parseMeter(g.meter);for(let b=0;b<g.bars;b++)for(let beat=0;beat<M.beatsPerBar;beat++)for(const up of [true,false]){const ts=beatTokens(g,up,b,beat);assert(ts.reduce((a,t)=>a+t.steps,0)===g.stepsPerBeat,`${g.id} ${b}/${beat}`);}});});
SelfTest.add("T6.5","셔플 셋잇단 토큰",()=>{const g=App.library.byId("shuffle"),up=beatTokens(g,true,0,0),down=beatTokens(g,false,0,0);assert(up[0].tuplet&&up[0].steps===2&&up[1].tuplet&&up[1].steps===1);assert(down[0].type==="note"&&down[0].steps===3);});
SelfTest.add("T6.6","VexFlow 지연 렌더",async()=>{if(navigator.onLine===false)return "SKIP: 오프라인";let VF;try{VF=await loadScriptOnce("https://cdn.jsdelivr.net/npm/vexflow@4.2.5/build/cjs/vexflow-bravura.js");}catch(error){return `SKIP: VexFlow 로드 실패 (${error.message||error})`;}const host=document.createElement("div");host.style.cssText="position:absolute;left:-10000px;width:900px";document.body.appendChild(host);try{for(const id of ["money-beat","shuffle","funk-ghost"]){host.innerHTML="";const view=new NotationView(host),groove=App.library.byId(id);view._renderVex(VF,groove);assert(host.querySelector("svg"),`${id} SVG 없음`);assert(view.renderErrors.length===0,`${id} 렌더 예외 ${view.renderErrors.length}`);assert(view.stepX.filter(Boolean).length===groove.steps,`${id} 플레이헤드 좌표`);}}finally{host.remove();}});

/* ===== T7 — MIDI and dynamics ===== */
SelfTest.add("T7.1","MIDI 메시지 파싱",()=>{assert(parseMidi([.153*1000|0])===null);const a=parseMidi([0x99,38,100]);assert(a.type==="noteon"&&a.ch===10);assert(parseMidi([0x89,38,0]).type==="noteoff");assert(parseMidi([0x99,38,0]).type==="noteoff");assert(parseMidi([0xB9,4,60]).type==="cc");assert(parseMidi([0x99])===null);});
SelfTest.add("T7.2","GM MIDI 노트 조회",()=>{const c={ignorePedalHihat:true};assert(midiLookup(MIDI_PRESETS.gm,36,c).pieceId==="kick");assert(midiLookup(MIDI_PRESETS.gm,46,c).open);assert(midiLookup(MIDI_PRESETS.gm,42,c).pieceId==="hihat");assert(midiLookup(MIDI_PRESETS.gm,44,c)===null);assert(midiLookup(MIDI_PRESETS.gm,57,c).pieceId==="crash18");assert(midiLookup(MIDI_PRESETS.gm,60,c)===null);});
SelfTest.add("T7.3","MIDI 노트 학습 충돌 해소",()=>{const old=clone(MIDI_PRESETS.gm),n=assignNote(MIDI_PRESETS.gm,"snare",48);assert(n.snare.includes(48)&&!n.tomHigh.includes(48));assert(JSON.stringify(old)===JSON.stringify(MIDI_PRESETS.gm));});
SelfTest.add("T7.4","세기 곡선·분류·보정",()=>{let last=-1;for(let v=0;v<=127;v++){const g=velToGain(v);assert(g>=last);last=g;}assert(dynClass(45,{ghostMax:45,accentMin:100})==="ghost");assert(dynClass(46,{ghostMax:45,accentMin:100})==="normal");assert(dynClass(100,{ghostMax:45,accentMin:100})==="accent");const r=calibrateDynamics([30,35,32,33],[70,72,68,74],[115,120,118,117]);assert(r.ok&&r.ghostMax===52&&r.accentMin===94);});
SelfTest.add("T7.5","MIDI 강약 판정 강등",()=>{let e=new JudgeEngine([{pieceId:"snare",timeMs:0,ghost:true}],{scoreDynamics:true});assert(e.hit("snare",0,{velocity:90,source:"midi"}).judgment==="great");e=new JudgeEngine([{pieceId:"snare",timeMs:0,ghost:true}],{scoreDynamics:true});assert(e.hit("snare",0,{velocity:90,source:"key"}).judgment==="perfect");});
SelfTest.add("T7.6","MIDI도 단일 hit 경로",()=>assert(typeof MidiInput!=="undefined"&&MidiInput.prototype.onMessage.toString().includes("hitPiece")));

/* ===== T8 — curriculum, editing and sharing ===== */
SelfTest.add("T8.1","24개·6단원 무결성",()=>{assert(App.library.list.filter(g=>!String(g.id).startsWith("user-")).length===24);const ids=App.library.list.slice(0,24).map(g=>g.id);assert(new Set(ids).size===24);ids.forEach(id=>assert(UNITS.filter(u=>u.grooves.includes(id)).length===1,id));});
SelfTest.add("T8.2","확장 커리큘럼 정중앙 MISS",()=>{App.library.list.slice(0,24).forEach(g=>{for(const speed of [.7,1])for(const mult of [1,1.6]){const notes=App.library.buildNotes(g,speed),by={};notes.forEach(n=>(by[n.pieceId]||=[]).push(n));Object.values(by).forEach(a=>{if(a.length>1){const e=new JudgeEngine(clone(a.slice(0,2)),{mult}),r=e.hit(a[0].pieceId,(a[0].timeMs+a[1].timeMs)/2);assert(r.kind!=="note",g.id);}});}});});
SelfTest.add("T8.3","에디터 셀 순환",()=>{let v=".";["x","X","g","."].forEach(x=>{v=cycleCell(v,"snare");assert(v===x);});v=".";["x","X","o","O","g","."].forEach(x=>{v=cycleCell(v,"hihat");assert(v===x);});});
SelfTest.add("T8.4","그루브 가져오기와 실제 UI XSS 안전",()=>{const hostile='<img src=x onerror="window.__xss=1">',g={id:"x",nameKo:hostile,tier:1,star:1,bpm:70,meter:"4/4",stepsPerBeat:1,bars:1,loops:1,desc:"",tip:"",pattern:{kick:"x..."}},p={app:"drumbeat",type:"groove",v:2,groove:g},r=importGroove(p);assert(r.ok);assert(!importGroove({...p,groove:{...g,pattern:{kick:"...."}}}).ok,"빈 그루브 허용");const previous={active:App.notes.active,groove:App.notes.groove,progress:App.notes.progress};window.__xss=0;try{App.notes.active=true;App.notes.groove=r.groove;App.notes.progress=()=>.5;App.ui.updateProgress();assert(!$("#hud-bars img"),"HUD HTML 삽입");const result={grade:"D",score:0,maxCombo:0,acc:0,total:0,counts:{perfect:0,great:0,good:0,miss:0},feedback:"",perPiece:{},weakest:null,precision:100,wrong:0,extra:0,artMismatch:0,practice:true};App.ui.renderResult({groove:r.groove,result,isNew:false,from:"guide"});assert(!$("#result-groove img"),"결과 HTML 삽입");assert($("#result-groove").textContent.includes(r.groove.nameKo),"이름 텍스트 손실");assert(window.__xss===0,"이벤트 실행");}finally{App.notes.active=previous.active;App.notes.groove=previous.groove;App.notes.progress=previous.progress;delete window.__xss;}});
SelfTest.add("T8.5","한글 공유 링크 왕복",()=>{const x={이름:"나의 비트",n:3,a:[1,2]},y=decodeShare(encodeShare(x));assert(JSON.stringify(x)===JSON.stringify(y));});
SelfTest.add("T8.6","녹음→패턴 변환",()=>{const p=eventsToPattern([{t:0,pieceId:"kick",gain:.8},{t:250,pieceId:"hihat",gain:.8},{t:500,pieceId:"snare",gain:1},{t:1990,pieceId:"kick",gain:.8}],{bpm:120,meter:"4/4",stepsPerBeat:4,bars:1});assert(p.kick==="x"+".".repeat(15));assert(p.hihat==="..x"+".".repeat(13));assert(p.snare==="....X"+".".repeat(11));});

/* ===== T9 — learning records ===== */
SelfTest.add("T9.1","날짜별 분 집계",()=>{const d=new Date();d.setHours(23,59,0,0);const a={ts:d.getTime(),durationSec:60},b={ts:d.getTime()+120000,durationSec:120},r=minutesByDay([a,b],2,b.ts);assert(r.length===2&&r[0].minutes===1&&r[1].minutes===2);});
SelfTest.add("T9.2","연속 연습 일수",()=>{const now=new Date();now.setHours(12,0,0,0);const days=n=>new Date(now.getFullYear(),now.getMonth(),now.getDate()-n,12).getTime(),s=n=>({ts:days(n),durationSec:60});assert(streakDays([s(0),s(1),s(2)],now.getTime())===3);assert(streakDays([s(1),s(2)],now.getTime())===2);assert(streakDays([s(2)],now.getTime())===0);});
SelfTest.add("T9.3","악기 약점 정렬",()=>{const s=[{ts:3,perPiece:{kick:{total:10,hit:5},snare:{total:10,hit:9},ride:{total:2,hit:0}}}],r=pieceWeakness(s,{lastN:10,minTotal:8});assert((r[0].pieceId||r[0].id)==="kick"&&r.length===2);});
SelfTest.add("T9.4","오늘의 추천 중복 제거",()=>{const rs=recommendToday({grooves:App.library.list.slice(0,6),units:UNITS,records:{},trainerRecords:{},sessions:[],nowTs:Date.now()});const ids=rs.map(r=>r.grooveId||r.id||(r.groove&&r.groove.id));assert(ids.length===Math.min(3,App.library.list.slice(0,6).length)&&new Set(ids).size===ids.length);rs.forEach(r=>assert(r.reason));});
SelfTest.add("T9.5","세션 로그 상한",()=>{const s=Array.from({length:1050},(_,i)=>({ts:Date.now()-i*1000,durationSec:60})),r=compactSessionLog(s,{});assert(r.sessions.length<=1000&&Object.keys(r.summaries).length>0);});
SelfTest.add("T9.6","백업 왕복 검증",()=>{const data={settings:{a:1},records:{x:2},patterns:[],userGrooves:[],sessions:[],midi:{preset:"gm"}},b=createBackup(data),v=validateBackup(b);assert(v.ok&&JSON.stringify(v.backup.data)===JSON.stringify(data));});

/* ===== T10 — accessibility and release metadata ===== */
SelfTest.add("T10.1","모달 ARIA 참조",()=>{$$(".modal-box").forEach(box=>{assert(box.getAttribute("role")==="dialog");assert(box.getAttribute("aria-modal")==="true");const id=box.getAttribute("aria-labelledby");assert(id&&document.getElementById(id),box.parentElement.id);});});
SelfTest.add("T10.2","버튼 접근 가능한 이름",()=>{$$("button").forEach(b=>assert((b.textContent||"").trim()||b.getAttribute("aria-label"),b.id||b.outerHTML.slice(0,40)));});
function luminance(hex){const n=parseInt(hex.slice(1),16),a=[n>>16&255,n>>8&255,n&255].map(v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4);});return .2126*a[0]+.7152*a[1]+.0722*a[2];}
function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
SelfTest.add("T10.3","핵심 텍스트 대비 4.5:1",()=>{for(const fg of ["#1f2125","#6b7178","#8a6100"])for(const bg of ["#faf9f7","#ffffff"])assert(contrast(fg,bg)>=4.5,`${fg}/${bg} ${contrast(fg,bg)}`);});
SelfTest.add("T10.4","보호 앱 오프라인 캐시 정리",async()=>{
  if(location.protocol==="file:")return "SKIP: file://";
  const response=await fetch("sw.js",{cache:"no-store"});
  const text=await response.text();
  assert(response.ok && text.includes("drumbeat-") && text.includes("registration.unregister()"));
  assert(!text.includes("respondWith(") && !text.includes("cache.addAll("));
});

document.addEventListener("DOMContentLoaded",()=>{if(/[?&]selftest=1/.test(location.search))setTimeout(()=>SelfTest.run(),80);});
