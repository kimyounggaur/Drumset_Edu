"use strict";
/* global App, CONFIG, KIT, PIECE_IDS, CODE_TO_PIECE, DIFF_TIERS, UNITS, GrooveSelectUI, UIManager, GuideMode,
          NoteManager, SequencerUI, GameStateManager, InputController,
          APP_STATES, Clock, Countdown, planCountIn, estimateOffset, tapTempo,
          parseMeter, countLabels, beatTokens, loadScriptOnce, DRUM_NOTATION,
          cycleCell, setCellValue, importGroove, encodeShare, createBackup, validateBackup, eventsToPattern,
          minutesByDay, streakDays, pieceWeakness, recommendToday, isMastered,
          midiLookup, MIDI_PRESETS, $, $$, clamp, toast, shade, fmtTime, layout, hitPiece */

/* ===== Phase 3/5/6/7/8/9/10 — static UI surfaces ===== */
(function buildV2Markup(){
  $("#home-touch-hint").insertAdjacentHTML("afterend",`
    <div id="home-learning">
      <button class="btn btn-md" id="btn-stats">📈 내 연습 기록</button>
      <div id="home-recommendations" aria-label="오늘의 추천"></div>
    </div>`);
  $("#select-tabs").insertAdjacentHTML("afterend",`<div id="select-units" aria-label="학습 단원"></div>`);
  $("#hud .hud-row").insertAdjacentHTML("afterend",`<div id="hud-mistakes"><span class="hud-chip" id="hud-wrong">오타 0</span><span class="hud-chip" id="hud-extra">추가 0</span></div>`);
  $("#sel-patterns").insertAdjacentHTML("afterend",`<button class="btn btn-sm" id="btn-patterns">패턴 보관함</button>`);
  $("#btn-patterns").insertAdjacentHTML("afterend",`<button class="btn btn-sm" id="btn-convert-groove" disabled>그루브로 변환</button>`);
  $("#bar-top").insertAdjacentHTML("beforeend",`
    <button class="btn btn-sm compact-only" id="btn-tempo-menu" aria-label="템포 조절">♩</button>
    <button class="btn btn-sm compact-only" id="btn-more-menu" aria-label="자유 연주 도구 더보기">⋯</button>`);
  document.body.insertAdjacentHTML("beforeend",`
    <div class="v2-popover" id="tempo-popover" role="dialog" aria-label="템포 조절">
      <button class="btn btn-sm" data-bpm="-5">−5</button><button class="btn btn-sm" data-bpm="-1">−1</button>
      <input type="range" id="compact-bpm" min="40" max="220" value="90" aria-label="메트로놈 템포">
      <button class="btn btn-sm" data-bpm="1">+1</button><button class="btn btn-sm" data-bpm="5">+5</button>
      <button class="btn btn-sm" id="btn-tap-tempo">탭 템포</button>
    </div>
    <div class="v2-popover" id="more-popover" role="dialog" aria-label="자유 연주 도구">
      <button class="btn btn-sm" data-action="clear">지우기</button><button class="btn btn-sm" data-action="save">저장</button>
      <button class="btn btn-sm" data-action="patterns">패턴 보관함</button>
      <label class="v2-label">박자 맞춤 <select id="quantize-grid"><option value="off">끄기</option><option value="2">8분음표</option><option value="4">16분음표</option><option value="3">셋잇단 8분음표</option></select></label>
      <label class="v2-label">강도 <select id="quantize-strength"><option value=".5">50%</option><option value="1">100%</option></select></label>
      <button class="btn btn-sm" data-action="keyguide">키 가이드</button><button class="btn btn-sm" data-action="convert" disabled>그루브로 변환</button>
    </div>`);

  $(".guide-controls").insertAdjacentHTML("afterend",`
    <div id="guide-tools">
      <label class="v2-label" for="guide-speed">속도</label>
      <input type="range" id="guide-speed" min="40" max="120" step="5" value="100">
      <span id="guide-speed-value">♩=90 (100%)</span>
      <button class="v2-chip" id="btn-trainer" aria-pressed="false">템포 트레이너</button>
      <span id="guide-bars"></span><button class="v2-chip" id="btn-bars-clear" hidden>구간 해제</button>
      <span id="role-presets" aria-label="파트 역할 프리셋"></span>
      <button class="v2-chip" id="btn-copy-edit">복사해서 편집</button>
    </div>
    <div class="v2-row" id="guide-view-tools">
      <span class="v2-label">보기</span>
      <button class="v2-chip" data-view="grid" aria-pressed="true">그리드</button>
      <button class="v2-chip" data-view="notation" aria-pressed="false">악보</button>
      <button class="v2-chip" data-view="both" aria-pressed="false">둘 다</button>
      <button class="v2-chip" id="btn-notation-legend">범례</button>
      <button class="v2-chip" id="btn-save-score">악보 저장</button>
    </div>
    <div id="notation-wrap" hidden><div id="notation-view"></div><div id="notation-playhead"></div><div id="notation-counts"></div></div>`);

  const settingsBox=$("#modal-settings .modal-box");
  $("#set-offset").min="-300";$("#set-offset").max="300";
  $("#set-offset").closest(".set-row").querySelector("span").textContent="판정 타이밍 보정 (−: 앞당김 · +: 늦춤)";
  settingsBox.insertAdjacentHTML("beforeend",`
    <div class="v2-section"><h3>연주와 게임</h3>
      <div class="set-row"><span>게임 반주</span><select id="set-game-accomp"><option value="none">카운트인만</option><option value="click">메트로놈</option><option value="guide">메트로놈 + 가이드 연주</option></select></div>
      <div class="set-row"><span>가이드 볼륨</span><input type="range" id="set-guide" min="0" max="100" value="35"><span class="val" id="set-guide-val">35%</span></div>
      <div class="set-row"><span>오픈/클로즈까지 채점</span><label class="switch"><input type="checkbox" id="set-articulation"><span class="sl"></span></label></div>
      <div class="set-row"><span>자유 연주 박자</span><select id="set-meter"><option>4/4</option><option>3/4</option><option>6/8</option></select></div>
      <button class="btn btn-sm" id="btn-auto-calibrate">자동 보정</button>
      <p class="v2-help">블루투스 이어폰을 쓰면 자동 보정을 먼저 해 주세요.</p>
    </div>
    <div class="v2-section"><h3>화면과 소리</h3>
      <div class="set-row"><span>공간감</span><select id="set-reverb"><option value="off">끄기</option><option value="low">약하게</option><option value="mid">보통</option></select></div>
      <div class="set-row"><span>그래픽 품질</span><select id="set-quality"><option value="auto">자동</option><option value="high">높음</option><option value="low">가벼움</option></select></div>
      <div class="set-row"><span>카운팅 표시</span><label class="switch"><input type="checkbox" id="set-counting" checked><span class="sl"></span></label></div>
      <div class="set-row"><span>큰 라벨</span><label class="switch"><input type="checkbox" id="set-large-labels"><span class="sl"></span></label></div>
      <div class="set-row"><span>음성 안내용 알림</span><label class="switch"><input type="checkbox" id="set-sr-bars"><span class="sl"></span></label></div>
      <div class="set-row"><span>순서대로 열기</span><label class="switch"><input type="checkbox" id="set-sequential"><span class="sl"></span></label></div>
    </div>
    <div class="v2-section"><h3>전자드럼과 데이터</h3>
      <div class="v2-row"><button class="btn btn-sm" id="btn-midi-settings">전자드럼(MIDI)</button><button class="btn btn-sm" id="btn-backup">백업·복원</button></div>
      <div class="set-row" id="legacy-data-row" hidden><span>이전 버전 데이터 보관 중</span><button class="btn btn-sm" id="btn-delete-v1">이전 데이터 삭제</button></div>
    </div>
    <p class="v2-help" id="app-version">버전 2.0.0</p>`);

  document.body.insertAdjacentHTML("beforeend",`
    <section class="screen" id="scr-stats"><div class="stats-shell">
      <div class="stats-head"><button class="btn btn-md" id="btn-stats-back">← 홈</button><h2>내 연습 기록</h2><button class="btn btn-md" id="btn-stats-backup">백업·복원</button></div>
      <div class="stats-summary"><div class="stat-card">연속 연습<strong id="stat-streak">0일</strong></div><div class="stat-card">이번 주<strong id="stat-week">0분</strong></div><div class="stat-card">완료한 그루브<strong id="stat-mastered">0개</strong></div></div>
      <div class="chart-card"><h3>최근 14일 연습 시간</h3><svg id="minutes-chart" role="img" aria-label="최근 14일 연습 시간 막대 그래프"></svg></div>
      <div class="v2-grid2"><div class="chart-card"><h3>약한 악기</h3><div id="stats-weakness" class="weakness-list"></div></div><div class="chart-card"><h3>그루브별 기록</h3><div id="stats-grooves" class="groove-history"></div></div></div>
    </div></section>
    <section class="screen" id="scr-editor"><div class="editor-shell">
      <aside class="editor-panel"><h2>내 그루브 만들기</h2><div class="editor-fields" id="editor-fields"></div><p id="editor-error" class="v2-error" aria-live="polite"></p></aside>
      <main class="editor-panel editor-main"><div class="editor-toolbar">
        <button class="btn btn-sm" id="btn-editor-back">← 선택</button><button class="btn btn-sm" id="btn-editor-undo">되돌리기</button><button class="btn btn-sm" id="btn-editor-redo">다시 하기</button>
        <button class="btn btn-sm" id="btn-editor-listen">들어보기</button><button class="btn btn-sm" id="btn-editor-score">악보 보기</button>
        <button class="btn btn-sm btn-primary" id="btn-editor-save">저장</button><button class="btn btn-sm" id="btn-editor-file">파일로 내보내기</button><button class="btn btn-sm" id="btn-editor-link">링크 복사</button>
      </div><div id="editor-instruments" class="v2-row"></div><div id="editor-grid-wrap"><div id="editor-grid"></div></div>
      </main></div></section>

    <div class="modal" id="modal-patterns"><div class="modal-box wide" role="dialog" aria-modal="true" aria-labelledby="title-patterns"><h2 id="title-patterns">패턴 보관함 <button class="modal-x" data-close aria-label="패턴 보관함 닫기">✕</button></h2><div id="pattern-list" class="pattern-list"></div><div class="drop-zone"><button class="btn btn-sm" id="btn-pattern-import">파일에서 가져오기</button><input type="file" id="pattern-file" accept="application/json,.json" hidden><p>JSON 패턴 파일은 200KB까지 불러올 수 있어요.</p></div></div></div>
    <div class="modal" id="modal-calibration"><div class="modal-box medium" role="dialog" aria-modal="true" aria-labelledby="title-calibration"><h2 id="title-calibration">판정 타이밍 자동 보정 <button class="modal-x" data-close aria-label="자동 보정 닫기">✕</button></h2><p id="calibration-guide">카운트인 뒤 16번의 클릭에 맞춰 화면이나 스페이스 키를 두드려 주세요.</p><button class="calibration-pulse" id="calibration-pulse" aria-label="클릭에 맞춰 탭하기">준비</button><p id="calibration-result" class="v2-status"></p><div class="v2-row"><button class="btn btn-primary" id="btn-calibration-start">측정 시작</button><button class="btn" id="btn-calibration-apply" hidden>보정값 적용</button></div></div></div>
    <div class="modal" id="modal-convert"><div class="modal-box small" role="dialog" aria-modal="true" aria-labelledby="title-convert"><h2 id="title-convert">녹음을 그루브로 변환 <button class="modal-x" data-close aria-label="그루브 변환 닫기">✕</button></h2><p class="v2-help">메트로놈에 맞춰 녹음한 패턴을 편집 가능한 그루브로 바꿔요.</p><label class="v2-label" for="convert-spb">한 박 쪼개기</label><select id="convert-spb"><option value="2">8분음표</option><option value="4" selected>16분음표</option><option value="3">셋잇단 8분음표</option></select><div class="v2-row"><button class="btn btn-primary" id="btn-convert-confirm">편집기에서 열기</button></div></div></div>
    <div class="modal" id="modal-midi"><div class="modal-box wide" role="dialog" aria-modal="true" aria-labelledby="title-midi"><h2 id="title-midi">전자드럼(MIDI) <button class="modal-x" data-close aria-label="전자드럼 설정 닫기">✕</button></h2><p id="midi-support" class="v2-help"></p><div class="v2-row"><button class="btn btn-primary" id="btn-midi-connect">연결</button><label>프리셋 <select id="midi-preset"><option value="gm">General MIDI</option><option value="rolandTD">Roland TD</option></select></label><label>채널 <select id="midi-channel"><option value="0">전체</option><option value="10">10</option></select></label><button class="btn" id="btn-midi-reset">프리셋으로 되돌리기</button></div><p id="midi-devices" class="v2-status"></p><div class="midi-monitor" id="midi-monitor">최근 수신 없음</div><div id="midi-map" class="midi-map"></div><div class="v2-section"><label><input type="checkbox" id="midi-score-dyn"> 강약도 채점</label> <label><input type="checkbox" id="midi-mute-app"> 전자드럼 모듈 소리로 듣기</label><button class="btn btn-sm" id="btn-dyn-calibrate">세기 보정</button><p id="midi-calibration" class="v2-status" aria-live="polite"></p></div></div></div>
    <div class="modal" id="modal-legend"><div class="modal-box medium" role="dialog" aria-modal="true" aria-labelledby="title-legend"><h2 id="title-legend"><span id="title-legend-text">드럼 악보 범례</span> <button class="modal-x" data-close aria-label="범례 닫기">✕</button></h2><div id="legend-content"></div></div></div>
    <div class="modal" id="modal-backup"><div class="modal-box medium" role="dialog" aria-modal="true" aria-labelledby="title-backup"><h2 id="title-backup">백업·복원 <button class="modal-x" data-close aria-label="백업 닫기">✕</button></h2><div class="v2-row"><button class="btn btn-primary" id="btn-backup-download">백업 파일 만들기</button><button class="btn" id="btn-backup-import">백업 불러오기</button><button class="btn" id="btn-backup-undo" hidden>복원 되돌리기</button><input type="file" id="backup-file" accept="application/json,.json" hidden></div><p id="backup-preview" class="v2-status"></p><div class="v2-section"><h3>항목별 초기화</h3><div class="v2-row"><button class="btn btn-sm" data-reset="records">기록만</button><button class="btn btn-sm" data-reset="patterns">패턴만</button><button class="btn btn-sm" data-reset="userGrooves">내 그루브만</button><button class="btn btn-sm" data-reset="sessions">연습 로그만</button></div></div></div></div>
    <div class="modal" id="modal-share"><div class="modal-box wide" role="dialog" aria-modal="true" aria-labelledby="title-share"><h2 id="title-share">공유된 그루브 <button class="modal-x" data-close aria-label="공유 그루브 닫기">✕</button></h2><div id="share-preview"></div><div class="v2-row"><button class="btn btn-primary" id="btn-share-save">내 그루브에 저장</button><button class="btn" id="btn-share-practice">바로 연습</button></div></div></div>
    <div class="modal" id="modal-confirm"><div class="modal-box small" role="dialog" aria-modal="true" aria-labelledby="title-confirm"><h2 id="title-confirm">확인</h2><p id="confirm-message"></p><div class="v2-row"><button class="btn btn-primary" id="btn-confirm-ok">확인</button><button class="btn" id="btn-confirm-cancel">취소</button></div></div></div>`);
})();

window.addEventListener("drumbeat:io-notice",event=>{const message=event.detail&&event.detail.message;if(message)toast(message,5000);});

/* ===== Accessibility dialog primitives ===== */
function trapTab(e){
  if(e.key!=="Tab")return;const items=[...e.currentTarget.querySelectorAll("button,[href],input,select,textarea,[tabindex]:not([tabindex='-1'])")].filter(el=>!el.disabled&&el.offsetParent!==null);
  if(!items.length)return;const first=items[0],last=items[items.length-1];
  if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
}
function openV2Dialog(selector,opener=document.activeElement){
  const modal=$(selector);if(!modal)return;modal._returnFocus=opener;modal.classList.add("open");const box=modal.querySelector(".modal-box");
  if(box){box.addEventListener("keydown",trapTab);requestAnimationFrame(()=>{const first=box.querySelector("button,input,select,textarea,[tabindex]:not([tabindex='-1'])");if(first)first.focus();});}
}
function closeV2Dialog(selector){
  const modal=$(selector);if(!modal)return;modal.classList.remove("open");const box=modal.querySelector(".modal-box");if(box)box.removeEventListener("keydown",trapTab);const dismiss=modal._dismiss;modal._dismiss=null;if(dismiss)dismiss(false);if(modal._returnFocus&&document.contains(modal._returnFocus))modal._returnFocus.focus();
}
function confirmV2(message){
  return new Promise(resolve=>{const modal=$("#modal-confirm");if(modal._dismiss)modal._dismiss(false);modal._dismiss=resolve;$("#confirm-message").textContent=message;openV2Dialog("#modal-confirm");
    const finish=value=>{modal._dismiss=null;closeV2Dialog("#modal-confirm");resolve(value);};$("#btn-confirm-ok").onclick=()=>finish(true);$("#btn-confirm-cancel").onclick=()=>finish(false);});
}
window.trapTab=trapTab;

/* ===== UIManager integration ===== */
UIManager.prototype._buildPadbar=function(){
  const bar=$("#padbar");bar.innerHTML="";const defs=[{pid:"hihat",open:false},{pid:"hihat",open:true},...PIECE_IDS.slice(1).map(pid=>({pid,open:false}))];
  defs.forEach(({pid,open})=>{const k=KIT[pid],b=document.createElement("button");b.className="pad-btn";b.style.background=`linear-gradient(180deg,${shade(k.color,-.55)},#2c3036)`;
    const num=document.createElement("span");num.className="num";num.textContent=k.keyLabel+(open?"○":"");const nm=document.createElement("span");nm.className="nm";nm.textContent=open?"오픈 하이햇":k.nameKo;b.append(num,nm);
    b.addEventListener("pointerdown",async e=>{e.preventDefault();if(!App.audio.ready)await App.bootAudio();hitPiece(pid,"touch",CONFIG.gains.normal,{evtTs:e.timeStamp,open});});bar.appendChild(b);this._padBtns[open?"hihatOpen":pid]=b;});
};
UIManager.prototype.flashPad=function(pid,open=false){const b=this._padBtns[open?"hihatOpen":pid]||this._padBtns[pid];if(!b||!document.body.classList.contains("portrait-pad"))return;b.classList.add("lit");setTimeout(()=>b.classList.remove("lit"),110);};

const legacySyncScreensV2=UIManager.prototype.syncScreens;
UIManager.prototype.syncScreens=function(){legacySyncScreensV2.call(this);const st=App.state.current;$("#scr-stats").classList.toggle("active",st==="stats");$("#scr-editor").classList.toggle("active",st==="editor");if(st==="home")this.renderRecommendations();if(st==="stats")this.renderStats();};
UIManager.prototype.maybePortraitToast=function(){if(this._portraitToastShown)return;const playable=["freeplay","grooveGuide","gamePlaying","gameCountdown"].includes(App.state.current);if(playable&&innerHeight>innerWidth*1.05){this._portraitToastShown=true;toast("세로 화면에서는 아래 패드로 연주할 수 있어요",3000);}};

const legacyUiBindV2=UIManager.prototype._bind;
UIManager.prototype._bind=function(){legacyUiBindV2.call(this);this._bindV2();};
UIManager.prototype._bindV2=function(){
  const self=this;
  $("#btn-stats").onclick=()=>{App.state.current="stats";App.state.payload=null;self.syncScreens();layout();};
  $("#btn-stats-back").onclick=()=>App.state.set(APP_STATES.HOME);$("#btn-stats-backup").onclick=e=>openV2Dialog("#modal-backup",e.currentTarget);
  $("#btn-patterns").onclick=e=>self.openPatternLibrary("",e.currentTarget);
  $("#sel-patterns").hidden=true;
  $("#btn-tempo-menu").onclick=()=>$("#tempo-popover").classList.toggle("open");$("#metro-bpm-label").onclick=()=>{if(document.body.classList.contains("compact-ui"))$("#tempo-popover").classList.toggle("open");};
  $("#btn-more-menu").onclick=()=>$("#more-popover").classList.toggle("open");
  $("#tempo-popover").querySelectorAll("[data-bpm]").forEach(b=>b.onclick=()=>self.setFreeBpm(parseInt($("#metro-bpm").value,10)+Number(b.dataset.bpm)));
  $("#compact-bpm").oninput=e=>self.setFreeBpm(Number(e.target.value));let taps=[];$("#btn-tap-tempo").onclick=()=>{taps.push(performance.now());const bpm=tapTempo(taps);if(bpm){self.setFreeBpm(bpm);$("#btn-tap-tempo").textContent=`${bpm} BPM`;}};
  $("#more-popover").querySelector('[data-action="clear"]').onclick=()=>App.recorder.clear();$("#more-popover").querySelector('[data-action="save"]').onclick=()=>App.recorder.save();
  $("#more-popover").querySelector('[data-action="patterns"]').onclick=()=>{$("#more-popover").classList.remove("open");self.openPatternLibrary();};
  $("#more-popover").querySelector('[data-action="keyguide"]').onclick=()=>$("#btn-keyguide").click();
  const openConvert=e=>{if(!App.recorder.gridLocked||!App.recorder.events.length)return toast("메트로놈에 맞춰 녹음한 패턴만 그루브로 바꿀 수 있어요");openV2Dialog("#modal-convert",e&&e.currentTarget||document.activeElement);};$("#btn-convert-groove").onclick=openConvert;$("#more-popover").querySelector('[data-action="convert"]').onclick=openConvert;$("#btn-convert-confirm").onclick=()=>self.convertRecording();
  $("#quantize-grid").onchange=e=>{if(!App.recorder.gridLocked){e.target.value="off";toast("메트로놈을 켜고 녹음하면 박자 맞춤을 쓸 수 있어요");return;}App.recorder.quantize=e.target.value==="off"?null:{stepsPerBeat:Number(e.target.value),strength:Number($("#quantize-strength").value)};};
  $("#quantize-strength").onchange=e=>{if(App.recorder.quantize)App.recorder.quantize.strength=Number(e.target.value);};
  $("#guide-speed").oninput=e=>App.guide.setSpeed(Number(e.target.value)/100);[...document.querySelectorAll(".speed-btns button")].forEach(b=>b.onclick=()=>App.guide.setSpeed(Number(b.dataset.spd)));
  $("#btn-trainer").onclick=()=>self.mutateGuide(()=>{App.guide.trainer=!App.guide.trainer;if(App.guide.trainer)App.guide.speed=CONFIG.trainer.start;});
  $("#btn-bars-clear").onclick=()=>self.mutateGuide(()=>{App.guide.bars=null;});
  $("#btn-copy-edit").onclick=()=>self.openEditor(App.guide.groove);
  $("#guide-view-tools").querySelectorAll("[data-view]").forEach(b=>b.onclick=()=>self.setGuideView(b.dataset.view));
  $("#btn-notation-legend").onclick=e=>{self.renderLegend();openV2Dialog("#modal-legend",e.currentTarget);};$("#btn-save-score").onclick=()=>self.notation&&self.notation.save();
  $("#btn-auto-calibrate").onclick=e=>{openV2Dialog("#modal-calibration",e.currentTarget);self.resetCalibration();};$("#btn-calibration-start").onclick=()=>self.startCalibration();$("#calibration-pulse").onclick=e=>App.calibrationSession&&App.calibrationSession.tap(e.timeStamp);
  $("#btn-calibration-apply").onclick=()=>{if(self._calibrationValue==null)return;App.progress.settings.inputOffsetMs=self._calibrationValue;App.progress.saveSettings();$("#set-offset").value=self._calibrationValue;$("#set-offset-val").textContent=`${self._calibrationValue}ms`;closeV2Dialog("#modal-calibration");toast("판정 타이밍 보정을 적용했어요");};
  $("#btn-midi-settings").onclick=e=>{self.renderMidiSettings();openV2Dialog("#modal-midi",e.currentTarget);};$("#btn-midi-connect").onclick=async()=>{try{await App.midi.connect();self.renderMidiSettings();toast("전자드럼을 연결했어요");}catch(err){self.showMidiError(err);}};
  $("#midi-preset").onchange=e=>{App.midi.setPreset(e.target.value);self.renderMidiSettings();};$("#midi-channel").onchange=e=>App.midi.setChannel(Number(e.target.value));
  $("#btn-midi-reset").onclick=()=>{App.midi.resetPreset();self.renderMidiSettings();};$("#midi-score-dyn").onchange=e=>App.midi.patch({scoreDynamics:e.target.checked});$("#midi-mute-app").onchange=e=>App.midi.patch({muteAppSound:e.target.checked});
  $("#btn-dyn-calibrate").onclick=()=>{if(!App.midi||!App.midi.access)return toast("먼저 전자드럼을 연결해 주세요");App.midi.startDynamicsCalibration();};
  $("#btn-backup").onclick=e=>openV2Dialog("#modal-backup",e.currentTarget);$("#btn-backup-download").onclick=()=>self.downloadBackup();$("#btn-backup-import").onclick=()=>$("#backup-file").click();$("#backup-file").onchange=e=>self.importBackupFile(e.target.files[0]);
  $("#btn-backup-undo").onclick=()=>{const result=App.progress.undoBackupRestore&&App.progress.undoBackupRestore();if(result&&result.ok){$("#btn-backup-undo").hidden=true;$("#backup-preview").textContent="복원 전 데이터로 되돌렸어요.";self.renderRecommendations();}else toast(result&&result.reason||"되돌릴 백업 복원이 없어요");};
  $("#modal-backup").querySelectorAll("[data-reset]").forEach(b=>b.onclick=async()=>{if(await confirmV2(`${b.textContent} 초기화할까요?`)){App.progress.resetSection(b.dataset.reset);self.renderStats();toast("선택한 데이터를 초기화했어요");}});
  $("#btn-pattern-import").onclick=()=>$("#pattern-file").click();$("#pattern-file").onchange=e=>self.importPatternFile(e.target.files[0]);
  $("#btn-editor-back").onclick=()=>{if(App.editor)App.editor.stopPreview();App.state.set(APP_STATES.GROOVE_SELECT,{purpose:"guide"});};$("#btn-editor-undo").onclick=()=>App.editor.undo();$("#btn-editor-redo").onclick=()=>App.editor.redo();
  $("#btn-editor-save").onclick=()=>App.editor.save();$("#btn-editor-file").onclick=()=>App.editor.exportFile();$("#btn-editor-link").onclick=()=>App.editor.copyLink();$("#btn-editor-listen").onclick=()=>App.editor.preview();$("#btn-editor-score").onclick=()=>App.editor.showScore();
  $("#btn-res-retry").onclick=()=>{const p=App.state.payload;if(p.from==="guide"){const ps=p.practiceSettings||p.result.practiceSettings||{};App.state.set(APP_STATES.GROOVE_GUIDE,{groove:p.groove,practiceSettings:ps});setTimeout(()=>App.guide.follow(),0);}else App.state.set(APP_STATES.GAME_COUNTDOWN,{groove:p.groove});};
  $("#btn-res-practice").onclick=()=>{const p=App.state.payload,ps=p.practiceSettings||p.result.practiceSettings||{};App.state.set(APP_STATES.GROOVE_GUIDE,{groove:p.groove,practiceSettings:ps});};
  $("#set-offset").oninput=e=>{App.progress.settings.inputOffsetMs=Number(e.target.value);App.progress.saveSettings();$("#set-offset-val").textContent=`${e.target.value}ms`;};
  $("#metro-bpm").oninput=e=>self.setFreeBpm(Number(e.target.value));
  document.addEventListener("keydown",e=>{if(App.state.current!=="editor"||!e.ctrlKey||e.altKey)return;if(e.key.toLowerCase()!=="z")return;e.preventDefault();if(e.shiftKey)App.editor.redo();else App.editor.undo();});
  this.bindSettingsV2();
  document.querySelectorAll(".modal").forEach(m=>{const x=m.querySelector("[data-close]");if(x)x.onclick=()=>closeV2Dialog("#"+m.id);m.addEventListener("pointerdown",e=>{if(e.target===m&&m.id!=="modal-pause")closeV2Dialog("#"+m.id);});});
};

UIManager.prototype.setFreeBpm=function(v){v=clamp(Math.round(v),40,220);$("#metro-bpm").value=v;$("#compact-bpm").value=v;$("#metro-bpm-label").textContent=`♩ = ${v}`;if(App.metronome.setBpm)App.metronome.setBpm(v);else App.metronome.bpm=v;};
const legacyRecInfoV2=UIManager.prototype.updateRecInfo;
UIManager.prototype.updateRecInfo=function(){legacyRecInfoV2.call(this);const ready=!!(App.recorder.gridLocked&&App.recorder.events.length);$("#btn-convert-groove").disabled=!ready;const compact=$("#more-popover").querySelector('[data-action="convert"]');if(compact)compact.disabled=!ready;};
UIManager.prototype.convertRecording=function(){
  const r=App.recorder;if(!r.gridLocked||!r.events.length||!r.bpm)return toast("메트로놈에 맞춰 녹음한 패턴만 그루브로 바꿀 수 있어요");
  const stepsPerBeat=Number($("#convert-spb").value),meter=r.meter||"4/4",M=parseMeter(meter),barMs=M.beatsPerBar*60000/r.bpm,bars=clamp(Math.round(r.durMs/barMs)||1,1,8),pattern=eventsToPattern(r.playEvents?r.playEvents():r.events,{bpm:r.bpm,meter,stepsPerBeat,bars});
  const draft={id:null,nameKo:"자유 연주 녹음",unit:"USER",tier:2,star:2,bpm:r.bpm,meter,stepsPerBeat,bars,loops:4,desc:"자유 연주에서 녹음한 패턴이에요.",tip:"빈 칸과 강약을 다듬은 뒤 저장해 보세요.",pattern};
  r.stopLoop();closeV2Dialog("#modal-convert");this.openEditor(draft);
};
UIManager.prototype.mutateGuide=function(mutation){
  if(!App.guide||!App.guide.groove)return;const active=App.guide.mode;
  if(active!=="idle")App.guide.stopAll();mutation();App.sequencer.build(App.guide.groove);this.syncGuideControls();
  if(active==="listen")App.guide.listen();else if(active==="follow")App.guide.follow();
};
UIManager.prototype.syncGuideControls=function(){
  const g=App.guide.groove;if(!g)return;$("#guide-speed").value=Math.round(App.guide.speed*100);$("#guide-speed-value").textContent=`♩=${Math.round(g.bpm*App.guide.speed)} (${Math.round(App.guide.speed*100)}%)`;
  $$(".speed-btns button").forEach(b=>b.classList.toggle("active",Number(b.dataset.spd)===App.guide.speed));$("#btn-trainer").setAttribute("aria-pressed",String(!!App.guide.trainer));
  const bars=$("#guide-bars");bars.innerHTML="";for(let i=1;i<=g.bars;i++){const b=document.createElement("button");b.className="v2-chip bar-chip";b.textContent=`${i}마디`;b.setAttribute("aria-pressed",String(!!App.guide.bars&&i>=App.guide.bars[0]&&i<=App.guide.bars[1]));b.onclick=e=>this.mutateGuide(()=>{if(!App.guide.bars)App.guide.bars=[i,i];else if(e.shiftKey||App.guide.bars[0]===App.guide.bars[1])App.guide.bars=[Math.min(App.guide.bars[0],i),Math.max(App.guide.bars[0],i)];else App.guide.bars=[i,i];});bars.appendChild(b);}$("#btn-bars-clear").hidden=!App.guide.bars;
  const roleWrap=$("#role-presets");roleWrap.innerHTML="";[["전부 내가","all"],["킥만 내가","kick"],["손만 내가","hands"],["하이햇만 내가","hihat"]].forEach(([label,key])=>{const b=document.createElement("button");b.className="v2-chip";b.textContent=label;b.onclick=()=>this.mutateGuide(()=>{g.usedPieces.forEach(p=>{App.guide.roles[p]=key==="all"?"me":key==="kick"?(p==="kick"?"me":"app"):key==="hands"?(p==="kick"?"app":"me"):(p==="hihat"?"me":"app");});});roleWrap.appendChild(b);});
  if(App.sequencer&&App.sequencer.roleButtons)Object.entries(App.sequencer.roleButtons).forEach(([pid,b])=>{const role=App.guide.roles[pid]||"me";b.dataset.role=role;b.textContent=role==="me"?"🥁 내가":role==="app"?"🔊 앱이":"🔇 끄기";b.onclick=()=>this.mutateGuide(()=>{App.guide.roles[pid]={me:"app",app:"off",off:"me"}[App.guide.roles[pid]||"me"];});});
};
UIManager.prototype.updatePracticeStatus=function(speed,acc,trainer){if(App.guide&&App.guide.groove)$("#guide-status").textContent=trainer?`이번 루프 ${Math.round(acc)}% · 다음 속도 ${Math.round(speed*100)}%`:`따라하기 ${Math.round(speed*100)}%`;};

UIManager.prototype.bindSettingsV2=function(){
  const save=(id,key,read=e=>e.target.value,after=null)=>{$(id).onchange=e=>{App.progress.settings[key]=read(e);App.progress.saveSettings();if(after)after(App.progress.settings[key]);};};
  save("#set-game-accomp","gameAccomp");save("#set-articulation","scoreArticulation",e=>e.target.checked);save("#set-meter","meter",e=>e.target.value,v=>{App.metronome.meter=v;App.metronome.beatsPerBar=parseMeter(v).beatsPerBar;});
  save("#set-reverb","reverb",e=>e.target.value,v=>App.audio.setReverb&&App.audio.setReverb(v));save("#set-quality","quality",e=>e.target.value,v=>{App.quality=v==="auto"?"high":v;layout();});
  save("#set-counting","counting",e=>e.target.checked,()=>{if(App.guide&&App.guide.groove)App.sequencer.build(App.guide.groove);});
  save("#set-large-labels","largeLabels",e=>e.target.checked,()=>{if(App.kit.buildCaches)App.kit.buildCaches();});save("#set-sr-bars","srBarAnnouncements",e=>e.target.checked);save("#set-sequential","sequentialUnlock",e=>e.target.checked);
  $("#set-guide").oninput=e=>{const v=Number(e.target.value)/100;App.progress.settings.volumes.guide=v;App.progress.saveSettings();$("#set-guide-val").textContent=`${e.target.value}%`;};
  $("#btn-delete-v1").onclick=async()=>{if(await confirmV2("이전 버전 데이터만 삭제할까요? 현재 기록에는 영향이 없어요.")){App.progress.deleteV1&&App.progress.deleteV1();$("#legacy-data-row").hidden=true;toast("이전 버전 데이터를 삭제했어요");}};
};

const legacyOpenSettingsV2=UIManager.prototype.openSettings;
UIManager.prototype.openSettings=function(){
  legacyOpenSettingsV2.call(this);const s=App.progress.settings;
  $("#set-offset").value=s.inputOffsetMs||0;$("#set-offset-val").textContent=`${s.inputOffsetMs||0}ms`;$("#set-game-accomp").value=s.gameAccomp||"click";
  $("#set-guide").value=Math.round((s.volumes.guide==null?.35:s.volumes.guide)*100);$("#set-guide-val").textContent=`${$("#set-guide").value}%`;
  $("#set-articulation").checked=!!s.scoreArticulation;$("#set-meter").value=s.meter||"4/4";$("#set-reverb").value=s.reverb||"low";$("#set-quality").value=s.quality||"auto";
  $("#set-counting").checked=s.counting!==false;$("#set-large-labels").checked=!!s.largeLabels;$("#set-sr-bars").checked=!!s.srBarAnnouncements;$("#set-sequential").checked=!!s.sequentialUnlock;
  $("#app-version").textContent=`버전 ${window.APP_VERSION||"2.0.0"}`;$("#legacy-data-row").hidden=!(App.progress.hasV1&&App.progress.hasV1());
  closeV2Dialog("#modal-settings");openV2Dialog("#modal-settings");
};
UIManager.prototype.closeModal=function(selector){closeV2Dialog(selector);};

const legacyHudV2=UIManager.prototype.updateHUD;
UIManager.prototype.updateHUD=function(){legacyHudV2.call(this);const e=App.notes&&App.notes.engine;if(!e)return;$("#hud-wrong").textContent=`오타 ${e.stats.wrong}`;$("#hud-extra").textContent=`추가 ${e.stats.extra}`;};
UIManager.prototype.updateProgress=function(){
  if(!App.notes.active)return;const p=App.notes.progress();$("#hud-prog-fill").style.width=`${(p*100).toFixed(1)}%`;const g=App.notes.groove;if(!g)return;const totalBars=g.bars*g.loops,bar=clamp(Math.floor(p*totalBars)+1,1,totalBars),host=$("#hud-bars"),left=document.createElement("span"),right=document.createElement("span");left.textContent=`마디 ${bar} / ${totalBars}`;right.textContent=`${g.nameKo} · ♩=${g.bpm}`;host.replaceChildren(left,right);
};
const legacyResultV2=UIManager.prototype.renderResult;
UIManager.prototype.renderResult=function(payload){
  const name=String(payload.groove.nameKo||"");legacyResultV2.call(this,{...payload,groove:{...payload.groove,nameKo:""}});const r=payload.result,tier=DIFF_TIERS.find(x=>x.tier===payload.groove.tier)||DIFF_TIERS[0],summary=$("#result-groove"),title=document.createElement("b"),badge=document.createElement("span"),stars=document.createElement("span");
  title.textContent=name;badge.className=`badge ${tier.cls}`;badge.textContent=tier.nameKo;stars.className="stars";stars.style.color="var(--gold)";stars.textContent="★".repeat(clamp(Number(payload.groove.star)||0,0,5));summary.replaceChildren(title,document.createTextNode(" "),badge,document.createTextNode(" "),stars);
  if(r.practice){const practice=document.createElement("span");practice.className="badge practice";practice.textContent="연습";summary.append(document.createTextNode(" "),practice);}
  let precision=$("#result-precision");if(!precision){precision=document.createElement("div");precision.id="result-precision";precision.className="result-precision";$("#result-judges").after(precision);}precision.innerHTML="";
  [`정밀도 ${r.precision==null?100:r.precision}%`,`오타 ${r.wrong||0}`,`추가 ${r.extra||0}`,`오픈·클로즈 틀림 ${r.artMismatch||0}`].forEach(label=>{const s=document.createElement("span");s.className="judge-chip";s.textContent=label;precision.appendChild(s);});
  let context=$("#result-context");if(!context){context=document.createElement("div");context.id="result-context";context.className="result-context";precision.after(context);}const ps=payload.practiceSettings||r.practiceSettings;
  context.textContent=ps?`${Math.round((ps.speed||1)*100)}%${ps.bars?` · 마디 ${ps.bars[0]}–${ps.bars[1]}`:""}${ps.trainer?" · 템포 트레이너":""}`:"";
  $("#sr-status").textContent=`${payload.groove.nameKo} 연주 결과. 등급 ${r.grade}, 정확도 ${r.acc}퍼센트, 정밀도 ${r.precision==null?100:r.precision}퍼센트`;
};

/* ===== Phase 8 — safe curriculum selection UI ===== */
GrooveSelectUI.prototype.open=function(payload){
  this.payload=payload||this.payload||"game";this.view=this.view||"units";this.unit=this.unit||"U1";this.tier=this.tier||0;
  $("#select-title").textContent=this.payload==="guide"?"그루브 배우기":"리듬 게임";$("#select-sub").textContent=this.payload==="guide"?"단원을 골라 듣고, 파트를 나눠 천천히 연습해 보세요":"난이도에 맞는 그루브를 골라 도전하세요";
  this._renderTabs();this._renderUnits();this._renderCards();const list=this._visibleGrooves();if(!list.some(g=>g.id===this.selectedId))this.selectedId=list[0]&&list[0].id;if(this.selectedId)this.select(this.selectedId);
};
GrooveSelectUI.prototype._renderTabs=function(){
  const wrap=$("#select-tabs");wrap.innerHTML="";[["단원별","units"],["난이도별","difficulty"],["내 그루브","mine"]].forEach(([label,view])=>{const b=document.createElement("button");b.className="tab"+(this.view===view?" active":"");b.textContent=label;b.onclick=()=>{this.view=view;this._renderTabs();this._renderUnits();this._renderCards();const first=this._visibleGrooves()[0];if(first)this.select(first.id);};wrap.appendChild(b);});
  if(this.view==="difficulty")DIFF_TIERS.forEach(t=>{const b=document.createElement("button");b.className="tab"+(this.tier===t.tier?" active":"");b.textContent=t.nameKo;b.onclick=()=>{this.tier=t.tier;this._renderTabs();this._renderCards();const f=this._visibleGrooves()[0];if(f)this.select(f.id);};wrap.appendChild(b);});
  const add=document.createElement("button");add.className="tab";add.textContent="＋ 새 그루브";add.onclick=()=>App.ui.openEditor(null);wrap.appendChild(add);
};
GrooveSelectUI.prototype._renderUnits=function(){
  const wrap=$("#select-units");wrap.innerHTML="";wrap.hidden=this.view!=="units";if(wrap.hidden)return;
  UNITS.forEach(unit=>{const mastered=unit.grooves.filter(id=>{const record=App.progress.records[id];return record&&["A","S"].includes(record.grade);}).length,b=document.createElement("button");b.className="v2-chip unit-tab"+(this.unit===unit.id?" active":"");
    const title=document.createElement("b");title.textContent=`${unit.id} ${unit.name}`;const goal=document.createElement("small");goal.textContent=unit.goal;const prog=document.createElement("div");prog.className="unit-progress";const fill=document.createElement("span");fill.style.width=`${unit.grooves.length?mastered/unit.grooves.length*100:0}%`;prog.appendChild(fill);b.append(title,goal,prog);b.onclick=()=>{this.unit=unit.id;this._renderUnits();this._renderCards();const f=this._visibleGrooves()[0];if(f)this.select(f.id);};wrap.appendChild(b);});
};
GrooveSelectUI.prototype._visibleGrooves=function(){const list=App.library.list||[];if(this.view==="mine")return list.filter(g=>String(g.id).startsWith("user-"));if(this.view==="difficulty")return list.filter(g=>g.tier===this.tier);return list.filter(g=>g.unit===this.unit);};
GrooveSelectUI.prototype._isLocked=function(g){if(!App.progress.settings.sequentialUnlock||String(g.id).startsWith("user-"))return false;const unit=UNITS.find(u=>u.id===g.unit),idx=unit?unit.grooves.indexOf(g.id):-1;if(idx<=0)return false;const prev=App.progress.records[unit.grooves[idx-1]];return !prev||!["B","A","S"].includes(prev.grade);};
GrooveSelectUI.prototype._renderCards=function(){
  const wrap=$("#select-cards");wrap.innerHTML="";const list=this._visibleGrooves();if(!list.length){const p=document.createElement("p");p.className="placeholder";p.textContent=this.view==="mine"?"아직 만든 그루브가 없어요. 새 그루브를 만들어 보세요.":"이 조건에 맞는 그루브가 없어요.";wrap.appendChild(p);return;}
  list.forEach(g=>{const t=DIFF_TIERS.find(x=>x.tier===g.tier),rec=App.progress.records[g.id],locked=this._isLocked(g),card=document.createElement("button");card.type="button";card.className="gcard"+(g.id===this.selectedId?" selected":"")+(locked?" locked":"");card.dataset.id=g.id;
    const unit=document.createElement("div");unit.className="unit-name";const u=UNITS.find(x=>x.id===g.unit);unit.textContent=u?`${u.id} · ${u.name}`:"내 그루브";const h=document.createElement("h3");h.textContent=(locked?"🔒 ":"")+g.nameKo;const meta=document.createElement("div");meta.className="meta";
    const badge=document.createElement("span");badge.className=`badge ${t?t.cls:"tier2"}`;badge.textContent=t?t.nameKo:"사용자";const stars=document.createElement("span");stars.className="stars";stars.textContent="★".repeat(g.star)+"☆".repeat(5-g.star);const bpm=document.createElement("span");bpm.textContent=`${g.meter||"4/4"} · ♩=${g.bpm}`;meta.append(badge,stars,bpm);const best=document.createElement("div");best.className="best";best.textContent=rec?`최고 ${rec.grade} · ${rec.score.toLocaleString()}점 · 정확도 ${rec.acc}%`:"아직 기록 없음";card.append(unit,h,meta,best);card.onclick=()=>{if(locked)return toast("앞 그루브에서 B 이상을 받으면 열려요");this.select(g.id);};wrap.appendChild(card);});
};
GrooveSelectUI.prototype.select=function(id){
  this.stopPreview();this.selectedId=id;$$("#select-cards .gcard").forEach(c=>c.classList.toggle("selected",c.dataset.id===id));const g=App.library.byId(id);if(!g)return;const det=$("#select-detail");det.innerHTML="";
  const h=document.createElement("h3");h.id="detail-name";h.textContent=g.nameKo;const desc=document.createElement("p");desc.id="detail-desc";desc.textContent=g.desc||"";const stats=document.createElement("div");stats.id="detail-stats";[[`♩=${g.bpm}`,"템포"],[g.meter||"4/4","박자"],[String(g.notesTotal),"노트"],[`${g.usedPieces.length}개`,"악기"]].forEach(([v,l])=>{const d=document.createElement("div");d.className="stat";const b=document.createElement("b");b.textContent=v;const s=document.createElement("span");s.textContent=l;d.append(b,s);stats.appendChild(d);});
  const cv=document.createElement("canvas");cv.id="detail-preview";cv.width=560;cv.height=172;const tip=document.createElement("div");tip.id="detail-tip";tip.textContent=`💡 ${g.tip||""}`;const record=document.createElement("div");record.id="detail-record";const rec=App.progress.records[g.id];record.textContent=rec?`내 최고 기록 ${rec.grade} · ${rec.score.toLocaleString()}점 · 정확도 ${rec.acc}%`:"아직 기록이 없어요. 첫 도전을 해볼까요?";
  const buttons=document.createElement("div");buttons.className="detail-btns";const prev=document.createElement("button");prev.className="btn btn-md";prev.id="btn-preview";prev.textContent="🔊 미리듣기";const row=document.createElement("div");row.className="row";const guide=document.createElement("button");guide.id="btn-detail-guide";guide.className="btn btn-lg"+(this.payload==="guide"?" btn-primary":"");guide.textContent="🎵 그루브 배우기";const game=document.createElement("button");game.id="btn-detail-game";game.className="btn btn-lg"+(this.payload==="game"?" btn-primary":"");game.textContent="🎮 게임 시작";row.append(guide,game);buttons.append(prev,row);
  if(String(g.id).startsWith("user-")){const edit=document.createElement("button");edit.className="btn btn-md";edit.textContent="편집";edit.onclick=()=>App.ui.openEditor(g);buttons.appendChild(edit);}det.append(h,desc,stats,cv,tip,record,buttons);this.drawPreview(0);prev.onclick=()=>this.togglePreview();guide.onclick=()=>{this.stopPreview();App.state.set(APP_STATES.GROOVE_GUIDE,{groove:g});};game.onclick=()=>{this.stopPreview();App.state.set(APP_STATES.GAME_COUNTDOWN,{groove:g});};
};

/* ===== Pattern library and calibration ===== */
function downloadJson(name,data){const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name.replace(/[\\/:*?"<>|]/g,"_");a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
UIManager.prototype.openPatternLibrary=function(message,trigger){
  this.renderPatternLibrary();
  if(message){const note=document.createElement("p");note.className="v2-status pattern-limit";note.setAttribute("role","alert");note.textContent=message;$("#pattern-list").prepend(note);}
  openV2Dialog("#modal-patterns",trigger);
};
UIManager.prototype.renderPatternLibrary=function(){
  const wrap=$("#pattern-list");wrap.innerHTML="";if(!App.progress.patterns.length){const p=document.createElement("p");p.className="v2-status";p.textContent="저장한 패턴이 없어요.";wrap.appendChild(p);return;}
  App.progress.patterns.forEach(p=>{const row=document.createElement("div");row.className="pattern-row";const input=document.createElement("input");input.maxLength=30;input.value=p.name;input.setAttribute("aria-label","패턴 이름");input.onchange=()=>{const result=App.progress.renamePattern(p.id,input.value);if(!result.ok)toast(result.reason);this.renderPatternLibrary();};const meta=document.createElement("div");meta.className="pattern-meta";meta.textContent=`${p.events.length}타 · ${Math.round(p.durMs/100)/10}초${p.bpm?` · ♩=${p.bpm}`:""}`;const actions=document.createElement("div");actions.className="pattern-actions";
    [["불러오기",()=>{App.recorder.load(p.id);closeV2Dialog("#modal-patterns");}],["삭제",async()=>{if(await confirmV2(`“${p.name}” 패턴을 삭제할까요?`)){const result=App.progress.deletePattern(p.id);if(result.ok){this.renderPatternLibrary();toast("삭제했어요 · 5초 안에 되돌릴 수 있어요",5000);}else toast(result.reason);}}],["파일로 내보내기",()=>downloadJson(`드럼비트_패턴_${p.name}.json`,{app:"drumbeat",type:"pattern",v:2,pattern:p})]].forEach(([label,fn])=>{const b=document.createElement("button");b.className="btn btn-sm";b.textContent=label;b.onclick=fn;actions.appendChild(b);});row.append(input,meta,actions);wrap.appendChild(row);});
  if(App.progress.patternUndo){const undo=document.createElement("button");undo.className="btn btn-sm";undo.textContent="마지막 삭제 되돌리기";undo.onclick=()=>{const result=App.progress.undoPatternDelete();if(!result.ok)toast(result.reason);this.renderPatternLibrary();};wrap.appendChild(undo);}
};
UIManager.prototype.importPatternFile=async function(file){if(!file)return;try{const text=await file.text(),r=App.progress.importPattern(text,file.size);if(!r.ok)throw new Error(r.reason);this.renderPatternLibrary();toast(`“${r.pattern.name}” 패턴을 가져왔어요`);}catch(e){toast(`패턴을 가져오지 못했어요 — ${e.message}`);}finally{$("#pattern-file").value="";}};
UIManager.prototype.resetCalibration=function(){this._calibrationValue=null;$("#calibration-pulse").textContent="준비";$("#calibration-result").textContent="";$("#btn-calibration-apply").hidden=true;App.calibrationSession={active:false,errors:[],tap:()=>{}};};
UIManager.prototype.startCalibration=function(){
  if(!App.audio.ready){App.bootAudio().then(()=>this.startCalibration());return;}const bpm=90,spb=60/bpm,p=planCountIn(App.audio.now(),bpm,4,.2),times=Array.from({length:16},(_,i)=>p.gridStart+i*spb),pulse=$("#calibration-pulse");
  App.metronome.stop();App.metronome.bpm=bpm;App.metronome.beatsPerBar=4;App.metronome.start({at:p.countStart,beat:0});App.metronome.stopAt(times[times.length-1]+spb*.2);Countdown.begin(p);$("#sr-status").textContent="자동 보정 카운트다운을 시작합니다";
  const session={active:true,errors:[],times,tap:evtTs=>{const heard=Clock.eventToHeard(evtTs),near=times.reduce((a,b)=>Math.abs(b-heard)<Math.abs(a-heard)?b:a,times[0]),err=(heard-near)*1000;if(Math.abs(err)<spb*500){session.errors.push(err);pulse.classList.remove("hit");void pulse.offsetWidth;pulse.classList.add("hit");pulse.textContent=`${session.errors.length}/16`;}}};App.calibrationSession=session;
  const check=()=>{if(!session.active)return;if(Clock.heardNow()>=times[times.length-1]+spb){session.active=false;const r=estimateOffset(session.errors);if(r.ok){this._calibrationValue=r.offsetMs;$("#calibration-result").textContent=`평균 ${Math.abs(r.meanErrorMs)}ms ${r.meanErrorMs>=0?"늦게":"빠르게"} 치고 있어요 → 보정값 ${r.offsetMs}ms`;$("#btn-calibration-apply").hidden=false;}else $("#calibration-result").textContent=`측정하지 못했어요 — ${r.reason}. 다시 측정해 주세요.`;return;}requestAnimationFrame(check);};requestAnimationFrame(check);
};
window.addEventListener("keydown",e=>{if($("#modal-calibration").classList.contains("open")&&e.code==="Space"){e.preventDefault();App.calibrationSession&&App.calibrationSession.tap(e.timeStamp);}});

/* ===== Phase 7 — MIDI settings UI ===== */
UIManager.prototype.showMidiError=function(error){
  const code=error&&error.message||String(error);let msg="전자드럼을 연결하지 못했어요. 케이블과 브라우저 권한을 확인해 주세요.";
  if(code.includes("unsupported"))msg="이 브라우저는 전자드럼 연결을 지원하지 않아요. 크롬이나 엣지를 사용해 주세요.";
  else if(location.protocol==="file:")msg="전자드럼 연결은 로컬 서버나 배포 주소에서 열어 주세요.";
  else if(code.toLowerCase().includes("denied")||code.toLowerCase().includes("security"))msg="주소창의 사이트 설정에서 MIDI 권한을 허용해 주세요.";
  $("#midi-support").textContent=msg;toast(msg,4200);
};
UIManager.prototype.renderMidiSettings=function(){
  const availability=App.midi&&App.midi.availability?App.midi.availability():{ok:false,reason:"전자드럼 기능을 준비하지 못했어요"},supported=availability.ok,cfg=App.midi&&App.midi.snapshot?App.midi.snapshot():App.progress.midi||{},connected=!!(App.midi&&App.midi.access);
  $("#btn-midi-connect").disabled=!supported;$("#btn-dyn-calibrate").disabled=!connected;$("#midi-score-dyn").disabled=!connected;
  $("#midi-support").textContent=supported?"USB로 연결한 전자드럼의 패드를 직접 연주하고 강약까지 채점할 수 있어요":availability.reason;
  $("#midi-preset").value=cfg.preset||"gm";$("#midi-channel").value=String(cfg.channel||0);$("#midi-score-dyn").checked=!!cfg.scoreDynamics;$("#midi-mute-app").checked=!!cfg.muteAppSound;
  const devices=connected?App.midi.devices():[];$("#midi-devices").textContent=devices.length?`연결됨: ${devices.map(device=>`${device.manufacturer?device.manufacturer+" ":""}${device.name}`).join(", ")}`:"연결된 장치가 없어요";
  const calibration=App.midi&&App.midi.dynamicsCalibrationSnapshot?App.midi.dynamicsCalibrationSnapshot():null;
  if(calibration){const label={soft:"약하게 4번",normal:"보통 세기로 4번",hard:"세게 4번"}[calibration.stage],done=(calibration[calibration.stage]||[]).length;$("#midi-calibration").textContent=`${label} 쳐 주세요 · ${done}/4`;}
  const map=$("#midi-map");map.innerHTML="";
  const targets=[...PIECE_IDS.map(pieceId=>({key:pieceId,pieceId,name:KIT[pieceId].nameKo})),{key:"hihatOpen",pieceId:"hihat",name:"오픈 하이햇"}];
  targets.forEach(target=>{const row=document.createElement("div");row.className="midi-map-row";const name=document.createElement("b");name.textContent=target.name;const nums=document.createElement("span");nums.textContent=(cfg.map&&cfg.map[target.key]||[]).join(", ")||"—";const learn=document.createElement("button");learn.className="btn btn-sm";learn.textContent=App.midi&&App.midi.learnTarget===target.key?"패드를 쳐 주세요":"학습";learn.setAttribute("aria-pressed",String(App.midi&&App.midi.learnTarget===target.key));learn.onclick=()=>{if(!connected)return toast("먼저 전자드럼을 연결해 주세요");App.midi.learn(target.key,(note)=>{this.renderMidiSettings();toast(`${target.name}에 MIDI ${note}번을 지정했어요`);});this.renderMidiSettings();};row.append(name,nums,learn);map.appendChild(row);});
  if(App.midi){
    App.midi.onMonitor=(message,input,hit)=>{$("#midi-monitor").textContent=`${input&&input.name||"MIDI"} · 노트 ${message.note??"-"} · 세기 ${message.vel??message.value??"-"} · 채널 ${message.ch}${hit?` · ${KIT[hit.pieceId].nameKo}${hit.open?"(오픈)":""}`:" · 매핑 없음"}`;};
    if(!this._midiUnsubscribe)this._midiUnsubscribe=App.midi.subscribe(detail=>this.onMidiEvent(detail));
  }
};
UIManager.prototype.onMidiEvent=function(detail){
  const type=detail&&detail.type;if(!type)return;
  if(["statechange","connected","disconnected","learned","learning-cancelled"].includes(type)&&$("#modal-midi").classList.contains("open"))this.renderMidiSettings();
  if(type==="learning")$("#midi-calibration").textContent="학습할 전자드럼 패드를 쳐 주세요 · Esc로 취소";
  if(type==="learning-cancelled")$("#midi-calibration").textContent="MIDI 학습을 취소했어요.";
  if(type==="dynamics-calibration"){
    const value=detail.value||{},label={soft:"약하게 4번",normal:"보통 세기로 4번",hard:"세게 4번"}[value.stage]||"패드를";$("#midi-calibration").textContent=`${label} 쳐 주세요 · ${(value[value.stage]||[]).length}/4`;
  }
  if(type==="dynamics-calibration-complete"){
    const value=detail.value||{};$("#midi-calibration").textContent=value.ok?`보정 완료 · 고스트 ≤ ${value.ghostMax}, 악센트 ≥ ${value.accentMin}`:`보정 실패 · ${value.reason||"세기 차이를 다시 확인해 주세요"}`;toast($("#midi-calibration").textContent,4200);
  }
  if(type==="dynamics-calibration-cancelled")$("#midi-calibration").textContent="세기 보정을 취소했어요.";
};

/* ===== Phase 9 — backup, statistics and recommendations ===== */
UIManager.prototype._backupData=function(){return {settings:App.progress.settings,records:App.progress.records,patterns:App.progress.patterns,userGrooves:App.progress.userGrooves||[],sessions:App.progress.sessions||[],midi:App.progress.midi,trainerRecords:App.progress.trainerRecords||{}};};
UIManager.prototype.downloadBackup=function(){const backup=App.progress.createBackup&&App.progress.createBackup()||createBackup(this._backupData());downloadJson(`드럼비트_백업_${new Date().toISOString().slice(0,10)}.json`,backup);toast("백업 파일을 만들었어요");};
UIManager.prototype.importBackupFile=async function(file){
  if(!file)return;try{const raw=await file.text(),checked=App.io&&App.io.backup?App.io.backup.validate(raw):validateBackup(raw,{maxBytes:5*1024*1024});if(!checked.ok)throw new Error(checked.reason);const data=checked.backup.data,counts=Object.entries(data).map(([k,v])=>`${k} ${Array.isArray(v)?v.length:Object.keys(v||{}).length}`).join(" · ");$("#backup-preview").textContent=`불러올 내용: ${counts}`;
    if(await confirmV2("현재 데이터를 백업 파일의 내용으로 덮어쓸까요? 5분 동안 되돌릴 수 있어요.")){const restored=App.io&&App.io.backup?App.io.backup.restore(checked):App.progress.restoreBackup(data);if(!restored||!restored.ok)throw new Error(restored&&restored.reason||"백업을 저장하지 못했어요");$("#btn-backup-undo").hidden=false;$("#backup-preview").textContent=`복원 완료: ${counts} · 5분 안에 되돌릴 수 있어요.`;setTimeout(()=>{$("#btn-backup-undo").hidden=true;},5*60*1000);toast("백업을 복원했어요 · 5분 안에 되돌릴 수 있어요",5000);this.renderRecommendations();}}
  catch(e){toast(`백업을 불러오지 못했어요 — ${e.message}`);}finally{$("#backup-file").value="";}
};
UIManager.prototype.renderRecommendations=function(){
  const wrap=$("#home-recommendations");if(!wrap||!App.progress||!App.library)return;const recs=recommendToday({grooves:App.library.list,units:UNITS,records:App.progress.records,trainerRecords:App.progress.trainerRecords||{},sessions:App.progress.sessions||[],nowTs:Date.now()});wrap.innerHTML="";
  recs.forEach(rec=>{const g=rec.groove||App.library.byId(rec.grooveId||rec.id);if(!g)return;const b=document.createElement("button");b.className="recommend-card";const title=document.createElement("b");title.textContent=g.nameKo;const reason=document.createElement("span");reason.textContent=rec.reason||"다음 단계예요";b.append(title,reason);b.onclick=()=>{App.state.set(APP_STATES.GROOVE_GUIDE,{groove:g});};wrap.appendChild(b);});
};
UIManager.prototype.renderStats=function(){
  if(!App.progress)return;const sessions=App.progress.sessions||[],days=minutesByDay(sessions,14,Date.now()),week=minutesByDay(sessions,7,Date.now()).reduce((a,d)=>a+d.minutes,0),mastered=App.library.list.filter(g=>isMastered(g.id,App.progress.records,App.progress.trainerRecords||{})).length;
  $("#stat-streak").textContent=`${streakDays(sessions,Date.now())}일`;$("#stat-week").textContent=`${Math.round(week)}분`;$("#stat-mastered").textContent=`${mastered}개`;
  const svg=$("#minutes-chart"),W=900,H=180,pad=28,max=Math.max(10,...days.map(d=>d.minutes));svg.setAttribute("viewBox",`0 0 ${W} ${H}`);svg.innerHTML="";
  days.forEach((d,i)=>{const group=document.createElementNS("http://www.w3.org/2000/svg","g"),bw=(W-pad*2)/days.length-5,x=pad+i*((W-pad*2)/days.length),bh=Math.max(2,d.minutes/max*120),rect=document.createElementNS(svg.namespaceURI,"rect");rect.setAttribute("x",x);rect.setAttribute("y",H-34-bh);rect.setAttribute("width",bw);rect.setAttribute("height",bh);rect.setAttribute("rx",4);rect.setAttribute("fill",i===days.length-1?"#c62828":"#e0a82e");const val=document.createElementNS(svg.namespaceURI,"text");val.setAttribute("x",x+bw/2);val.setAttribute("y",H-38-bh);val.setAttribute("text-anchor","middle");val.setAttribute("font-size","10");val.textContent=Math.round(d.minutes);const lab=document.createElementNS(svg.namespaceURI,"text");lab.setAttribute("x",x+bw/2);lab.setAttribute("y",H-15);lab.setAttribute("text-anchor","middle");lab.setAttribute("font-size","9");lab.textContent=d.day.slice(5);group.append(rect,val,lab);svg.appendChild(group);});
  const weak=$("#stats-weakness");weak.innerHTML="";const weakness=pieceWeakness(sessions,{lastN:10,minTotal:8});if(!weakness.length){const p=document.createElement("p");p.className="v2-status";p.textContent="조금 더 연습하면 악기별 성공률이 보여요.";weak.appendChild(p);}weakness.forEach(w=>{const pid=w.pieceId||w.id,rate=Math.round((w.rate??w.successRate??0)*100),row=document.createElement("div");row.className="metric-row";const name=document.createElement("span");name.textContent=KIT[pid]?KIT[pid].nameKo:pid;const track=document.createElement("div");track.className="metric-track";const fill=document.createElement("div");fill.className="metric-fill";fill.style.width=`${rate}%`;track.appendChild(fill);const pct=document.createElement("b");pct.textContent=`${rate}%`;const go=document.createElement("button");go.className="btn btn-sm";go.textContent="연습";go.onclick=()=>{const g=App.library.list.find(x=>x.usedPieces.includes(pid));if(g)App.state.set(APP_STATES.GROOVE_GUIDE,{groove:g});};row.append(name,track,pct,go);weak.appendChild(row);});
  const histories=$("#stats-grooves");histories.innerHTML="";
  const recentByGroove=id=>sessions.filter(session=>session.grooveId===id&&Number.isFinite(session.acc)).slice(-10).map(session=>clamp(Number(session.acc),0,100));
  const sparkline=(values,name)=>{
    const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.classList.add("spark");svg.setAttribute("viewBox","0 0 100 30");svg.setAttribute("role","img");svg.setAttribute("aria-label",values.length?`${name} 최근 정확도 ${values.map(Math.round).join(", ")}퍼센트`: `${name} 최근 정확도 기록 없음`);
    const base=document.createElementNS(svg.namespaceURI,"line");base.setAttribute("x1","2");base.setAttribute("x2","98");base.setAttribute("y1","28");base.setAttribute("y2","28");base.setAttribute("stroke","#bbb4a9");svg.appendChild(base);
    if(values.length){const points=values.map((value,index)=>`${values.length===1?50:2+index*96/(values.length-1)},${27-value*.24}`).join(" "),line=document.createElementNS(svg.namespaceURI,"polyline");line.setAttribute("points",points);line.setAttribute("fill","none");line.setAttribute("stroke","#9f1f1f");line.setAttribute("stroke-width","2.5");line.setAttribute("stroke-linecap","round");line.setAttribute("stroke-linejoin","round");svg.appendChild(line);}
    return svg;
  };
  const ids=new Set([...Object.keys(App.progress.records||{}),...Object.keys(App.progress.trainerRecords||{}),...sessions.map(session=>session.grooveId).filter(Boolean)]);
  [...ids].map(id=>{
    const record=App.progress.records[id]||{},trainer=(App.progress.trainerRecords||{})[id]||{},latestSession=sessions.filter(session=>session.grooveId===id).at(-1),latest=Math.max(record.last||0,trainer.updatedAt||0,latestSession&&latestSession.ts||0);
    return {id,record,trainer,latest,groove:App.library.byId(id)};
  }).filter(item=>item.groove).sort((a,b)=>b.latest-a.latest).slice(0,20).forEach(item=>{
    const {id,record,trainer,groove}=item,rawSpeed=Number(trainer.maxSpeed??trainer.speed??0),speed=rawSpeed>2?rawSpeed/100:rawSpeed,values=recentByGroove(id);
    const row=document.createElement("div");row.className="metric-row groove-metric";
    const name=document.createElement("span");name.textContent=groove.nameKo;
    const detail=document.createElement("div"),summary=document.createElement("b"),track=document.createElement("div"),fill=document.createElement("div");track.className="metric-track";fill.className="metric-fill";fill.style.width=`${clamp(record.acc||0,0,100)}%`;track.appendChild(fill);summary.textContent=`게임 ${record.grade||"—"} · 최고 ${Math.round(record.acc||0)}% · 템포 ${Math.round(speed*100)}%`;detail.append(summary,track);
    const recent=sparkline(values,groove.nameKo),go=document.createElement("button");go.className="btn btn-sm";go.textContent="연습";go.onclick=()=>App.state.set(APP_STATES.GROOVE_GUIDE,{groove});
    row.append(name,detail,recent,go);histories.appendChild(row);
  });
  if(!histories.children.length){const empty=document.createElement("p");empty.className="v2-status";empty.textContent="첫 연습을 마치면 그루브별 기록과 정확도 추이가 여기에 쌓여요.";histories.appendChild(empty);}
};

/* ===== Phase 6 — VexFlow notation with an offline grid fallback ===== */
const VEXFLOW_URL="https://cdn.jsdelivr.net/npm/vexflow@4.2.5/build/cjs/vexflow-bravura.js";
class NotationView {
  constructor(container="#notation-view"){this.container=typeof container==="string"?$(container):container;this.groove=null;this.stepX=[];this.rowAnchors=[];this.lastRow=-1;this.renderErrors=[];}
  async render(groove){
    this.groove=groove;if(!this.container)return;this.container.innerHTML="";const loading=document.createElement("p");loading.className="notation-fallback";loading.textContent="악보를 준비하고 있어요…";this.container.appendChild(loading);
    try{const VF=await loadScriptOnce(VEXFLOW_URL);this._renderVex(VF,groove);}catch(e){this._renderFallback(groove);toast("악보 엔진을 불러오지 못해 그리드로 보여 드려요. 인터넷 연결을 확인해 주세요",3600);}
    this._renderCounts(groove);
  }
  _duration(token,g){if(token.tuplet)return token.steps===2?"q":"8";const M=parseMeter(g.meter),key=(M.compound?"compound-":"simple-")+g.stepsPerBeat;return DUR[key][token.steps]||"16";}
  _renderVex(VF,g){
    this.container.innerHTML="";
    const width=Math.max(560,this.container.clientWidth||720),perRow=width>=640?2:1,staveW=(width-24)/perRow,rowH=120,height=Math.ceil(g.bars/perRow)*rowH+12;
    const renderer=new VF.Renderer(this.container,VF.Renderer.Backends.SVG);renderer.resize(width,height);
    const ctx=renderer.getContext(),M=parseMeter(g.meter),stepsPerBar=M.beatsPerBar*g.stepsPerBeat,ranges=[];
    this.stepX=[];this.rowAnchors=[];this.lastRow=-1;this.renderErrors=[];
    for(let bar=0;bar<g.bars;bar++){
      const col=bar%perRow,row=Math.floor(bar/perRow),x=8+col*staveW,y=8+row*rowH;
      const stave=new VF.Stave(x,y,staveW-8);if(col===0)stave.addClef("percussion");if(bar===0)stave.addTimeSignature(g.meter||"4/4");stave.setContext(ctx).draw();
      const voices=[];
      [true,false].forEach(up=>{
        const notes=[],tuplets=[];
        for(let beat=0;beat<M.beatsPerBar;beat++){
          const tokens=beatTokens(g,up,bar,beat),tuple=[];
          tokens.forEach(token=>{
            const duration=this._duration(token,g),isRest=token.type!=="note";
            let note;
            if(!up&&isRest){
              note=new VF.GhostNote({duration});
            }else{
              const keys=isRest?["b/4"]:token.hits.map(hit=>{const notation=DRUM_NOTATION[hit.pieceId];return notation.key+(notation.head?`/${notation.head}`:"");});
              note=new VF.StaveNote({keys,duration:duration+(isRest?"r":""),clef:"percussion",stem_direction:up?1:-1});
              if(duration.endsWith("d")&&VF.Dot)VF.Dot.buildAndAttach([note],{all:true});
              if(!isRest)token.hits.forEach((hit,index)=>{
                if(/[XO]/.test(hit.ch))note.addModifier(new VF.Articulation("a>").setPosition(up?VF.Modifier.Position.ABOVE:VF.Modifier.Position.BELOW),index);
                if(/[oO]/.test(hit.ch))note.addModifier(new VF.Articulation("ah").setPosition(VF.Modifier.Position.ABOVE),index);
                if(hit.ch==="g"&&VF.Parenthesis){
                  note.addModifier(new VF.Parenthesis(VF.Modifier.Position.LEFT),index);
                  note.addModifier(new VF.Parenthesis(VF.Modifier.Position.RIGHT),index);
                }
              });
            }
            note.__step=token.start;notes.push(note);if(token.tuplet)tuple.push(note);
          });
          if(tuple.length&&up)tuplets.push(new VF.Tuplet(tuple,{num_notes:3,notes_occupied:2}));
        }
        const voice=new VF.Voice({num_beats:M.num,beat_value:M.den}).setMode(VF.Voice.Mode.SOFT).addTickables(notes);
        voices.push({voice,notes,tuplets,up});
      });
      try{
        const allVoices=voices.map(value=>value.voice);
        new VF.Formatter().joinVoices(allVoices).format(allVoices,stave.getNoteEndX()-stave.getNoteStartX()-10);
        ranges.push({bar,row,y,start:stave.getNoteStartX(),end:stave.getNoteEndX()});
        voices.forEach(value=>{
          value.voice.draw(ctx,stave);
          const beamNotes=value.notes.filter(note=>!(VF.GhostNote&&note instanceof VF.GhostNote));
          VF.Beam.generateBeams(beamNotes,{groups:[new VF.Fraction(M.compound?3:1,M.compound?8:4)],stem_direction:value.up?1:-1,beam_rests:false}).forEach(beam=>beam.setContext(ctx).draw());
          value.tuplets.forEach(tuplet=>tuplet.setContext(ctx).draw());
          value.notes.forEach(note=>{if(Number.isFinite(note.__step))this.stepX[note.__step]={x:note.getAbsoluteX(),y,row};});
        });
      }catch(error){this.renderErrors.push(error);console.warn("[악보] 마디 렌더 폴백",error);}
    }
    ranges.forEach(range=>{
      const first=range.bar*stepsPerBar,last=first+stepsPerBar;
      const points=[{step:first,x:range.start},...Object.entries(this.stepX).map(([step,pos])=>({step:Number(step),x:pos.x})).filter(point=>point.step>=first&&point.step<last),{step:last,x:range.end}]
        .sort((a,b)=>a.step-b.step).filter((point,index,list)=>!index||point.step!==list[index-1].step);
      for(let index=0;index<points.length-1;index++){
        const a=points[index],b=points[index+1],span=Math.max(1,b.step-a.step);
        for(let step=a.step;step<b.step;step++)this.stepX[step]={x:a.x+(b.x-a.x)*(step-a.step)/span,y:range.y,row:range.row};
      }
    });
  }
  _renderFallback(g){this.container.innerHTML="";const p=document.createElement("p");p.className="notation-fallback";p.textContent="오프라인에서는 카운팅 그리드로 악보를 대신해요.";this.container.appendChild(p);const grid=document.createElement("div");grid.style.display="grid";grid.style.gridTemplateColumns=`repeat(${Math.min(g.steps,32)},minmax(18px,1fr))`;countLabels(g).slice(0,32).forEach((v,i)=>{const c=document.createElement("span");c.className="v2-chip";c.textContent=v||"·";c.title=`${i+1}번째 칸`;grid.appendChild(c);});this.container.appendChild(grid);}
  _renderCounts(g){const el=this.container.id==="notation-view"?$("#notation-counts"):null;if(!el)return;el.innerHTML="";if(App.progress.settings.counting===false)return;countLabels(g).forEach(v=>{const s=document.createElement("span");s.textContent=v||"·";el.appendChild(s);});}
  playhead(step){const p=this.stepX[step],line=$("#notation-playhead");if(!line||!p)return;line.style.transform=`translateX(${p.x}px)`;line.style.top=`${p.y+8}px`;line.style.height="100px";if(p.row!==this.lastRow){this.lastRow=p.row;line.scrollIntoView({block:"nearest",inline:"nearest",behavior:App.progress.settings.reducedMotion?"auto":"smooth"});}}
  save(){const svg=this.container&&this.container.querySelector("svg");if(!svg)return toast("먼저 악보를 열어 주세요");const blob=new Blob([new XMLSerializer().serializeToString(svg)],{type:"image/svg+xml"}),a=document.createElement("a"),name=String(this.groove.nameKo||"그루브").replace(/[\\/:*?\"<>|]+/g,"_");a.href=URL.createObjectURL(blob);a.download=`드럼비트_${name}.svg`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
}
window.NotationView=NotationView;
UIManager.prototype.setGuideView=function(view){App.progress.settings.guideView=view;App.progress.saveSettings();const grid=$("#seq-wrap"),notation=$("#notation-wrap");grid.hidden=view==="notation";notation.hidden=view==="grid";$$("#guide-view-tools [data-view]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.view===view)));if(view!=="grid"){this.notation ||=new NotationView();this.notation.render(App.guide.groove);}};
UIManager.prototype.renderLegend=function(){$("#title-legend-text").textContent="드럼 악보 범례";const wrap=$("#legend-content");wrap.innerHTML="";const order=["splash","crash18","crash16","hihat","ride","tomHigh","tomMid","snare","tomFloor","kick"];order.forEach(pid=>{const row=document.createElement("div");row.className="pattern-row";const n=document.createElement("b");n.textContent=KIT[pid].nameKo;const key=document.createElement("span");key.textContent=`${DRUM_NOTATION[pid].key.toUpperCase()} · ${DRUM_NOTATION[pid].head?"x 음표머리":"일반 음표머리"} · ${DRUM_NOTATION[pid].up?"기둥 위":"기둥 아래"}`;row.append(n,key);wrap.appendChild(row);});};

const legacyGuideEnterView=GuideMode.prototype.enter;
GuideMode.prototype.enter=function(groove,options){const result=legacyGuideEnterView.call(this,groove,options);if(App.ui)App.ui.setGuideView(App.progress.settings.guideView||"grid");return result;};

const legacyJudgeDynamicsV2=NoteManager.prototype.judgeHit;
NoteManager.prototype.judgeHit=function(pieceId,heardSec,options){const result=legacyJudgeDynamicsV2.call(this,pieceId,heardSec,options);if(result&&result.dynMismatch&&result.message){const popup=this.popups&&this.popups[this.popups.length-1];if(popup)popup.hint=result.message;const now=performance.now();if(!this._dynHintAt||now-this._dynHintAt>600){this._dynHintAt=now;toast(result.message,1300);$("#sr-status").textContent=result.message;}}return result;};
const legacyDrawDynamicsV2=NoteManager.prototype.draw;
NoteManager.prototype.draw=function(ctx){legacyDrawDynamicsV2.call(this,ctx);for(const popup of this.popups||[]){if(!popup.hint)continue;const life=clamp(1-popup.age/.65,0,1),y=popup.y-(1-life)*34+20;ctx.save();ctx.globalAlpha=clamp(life*1.4,0,1);ctx.font=`700 ${Math.max(11,App.kit.rect.w*.012)}px ${App.font||"sans-serif"}`;ctx.textAlign="center";ctx.textBaseline="middle";ctx.lineWidth=3;ctx.strokeStyle="rgba(255,255,255,.92)";ctx.strokeText(popup.hint,popup.x,y);ctx.fillStyle="#1f2125";ctx.fillText(popup.hint,popup.x,y);ctx.restore();}};

const legacyOpenHelpV2=UIManager.prototype.openHelp;
UIManager.prototype.openHelp=function(){const opener=document.activeElement;legacyOpenHelpV2.call(this);$("#modal-help").classList.remove("open");openV2Dialog("#modal-help",opener);};

const legacyInputKeyEditorV2=InputController.prototype._onKey;
InputController.prototype._onKey=function(event){
  const target=event.target,typing=/^(INPUT|TEXTAREA|SELECT)$/.test(target&&target.tagName)||target&&target.isContentEditable,pieceId=CODE_TO_PIECE[event.code];
  if(App.state.current==="editor"&&!typing&&!event.repeat&&!event.ctrlKey&&!event.altKey&&!event.metaKey&&pieceId&&!document.querySelector(".modal.open")){
    event.preventDefault();const options={evtTs:event.timeStamp,open:pieceId==="hihat"&&event.shiftKey},play=()=>hitPiece(pieceId,"key",CONFIG.gains.normal,options);if(App.audio.ready)play();else App.bootAudio().then(play);return;
  }
  return legacyInputKeyEditorV2.call(this,event);
};

/* ===== Phase 8 — groove editor, JSON and link sharing ===== */
class GrooveEditor {
  constructor(ui){this.ui=ui;this.model=null;this.history=[];this.future=[];this.scheduler=null;this.selectedCell=null;this.longPress=null;}
  open(base){
    this.stopPreview();const blank={id:null,nameKo:"나의 그루브",unit:"USER",tier:2,star:2,bpm:90,meter:"4/4",stepsPerBeat:2,bars:1,loops:4,desc:"내가 만든 드럼 그루브예요.",tip:"천천히 들으며 한 칸씩 채워 보세요.",pattern:{hihat:"........",kick:"........",snare:"........"}};
    this.model=base?{...base,id:String(base.id).startsWith("user-")?base.id:null,nameKo:String(base.id).startsWith("user-")?base.nameKo:`${base.nameKo} 복사`,pattern:Object.fromEntries(Object.entries(base.pattern).map(([p,s])=>[p,String(s)]))}:blank;
    this.history=[];this.future=[];this._buildFields();this._buildInstrumentChips();this.renderGrid();this.validate();
  }
  _field(label,id,type,value,opts=[]){const lab=document.createElement("label");lab.textContent=label;let el;if(type==="select"){el=document.createElement("select");opts.forEach(([v,t])=>{const o=document.createElement("option");o.value=v;o.textContent=t;el.appendChild(o);});}else if(type==="textarea")el=document.createElement("textarea");else{el=document.createElement("input");el.type=type;}
    el.id=id;el.value=value;lab.appendChild(el);return {lab,el};}
  _buildFields(){
    const wrap=$("#editor-fields");wrap.innerHTML="";const defs=[
      ["이름","edit-name","text",this.model.nameKo],["난이도","edit-tier","select",this.model.tier,[[1,"입문"],[2,"초급"],[3,"중급"],[4,"고급"]]],["별","edit-star","number",this.model.star],
      ["템포","edit-bpm","number",this.model.bpm],["박자","edit-meter","select",this.model.meter,[["4/4","4/4"],["3/4","3/4"],["6/8","6/8"]]],
      ["한 박 쪼개기","edit-spb","select",this.model.stepsPerBeat,[[1,"4분"],[2,"8분"],[3,"셋잇단"],[4,"16분"],[6,"6분할"]]],["마디","edit-bars","number",this.model.bars],["반복","edit-loops","number",this.model.loops],
      ["설명","edit-desc","textarea",this.model.desc||""],["팁","edit-tip","textarea",this.model.tip||""]];
    defs.forEach(d=>{const {lab,el}=this._field(...d);wrap.appendChild(lab);if(el.type==="text")el.maxLength=30;if(el.id==="edit-desc"||el.id==="edit-tip")el.maxLength=120;if(el.id==="edit-bpm"){el.min=40;el.max=220;}if(el.id==="edit-star"){el.min=1;el.max=5;}if(el.id==="edit-bars"||el.id==="edit-loops"){el.min=1;el.max=8;}const live=el.tagName==="TEXTAREA"||el.type==="text";if(live){el.addEventListener("focus",()=>{el._historyCaptured=false;});el.addEventListener("input",()=>{if(!el._historyCaptured){this.pushHistory();el._historyCaptured=true;}this._readFields(false);});el.addEventListener("change",()=>this._readFields(false));}else el.addEventListener("change",()=>this._readFields(true));});
  }
  _readFields(structural){
    if(structural)this.pushHistory();const oldSteps=this.steps();this.model.nameKo=$("#edit-name").value.slice(0,30);this.model.tier=Number($("#edit-tier").value);this.model.star=clamp(Number($("#edit-star").value)||1,1,5);this.model.bpm=clamp(Number($("#edit-bpm").value)||90,40,220);this.model.meter=$("#edit-meter").value;this.model.stepsPerBeat=Number($("#edit-spb").value);this.model.bars=clamp(Number($("#edit-bars").value)||1,1,8);this.model.loops=clamp(Number($("#edit-loops").value)||1,1,8);this.model.desc=$("#edit-desc").value.slice(0,120);this.model.tip=$("#edit-tip").value.slice(0,120);
    const M=parseMeter(this.model.meter),allowed=M.compound?[3,6]:[1,2,3,4];if(!allowed.includes(this.model.stepsPerBeat)){this.model.stepsPerBeat=M.compound?3:2;$("#edit-spb").value=this.model.stepsPerBeat;}
    const next=this.steps();if(structural&&oldSteps!==next){Object.keys(this.model.pattern).forEach(p=>{const s=this.model.pattern[p];this.model.pattern[p]=(s+".".repeat(next)).slice(0,next);});this.renderGrid();}this.validate();
  }
  steps(){return this.model.bars*parseMeter(this.model.meter).beatsPerBar*this.model.stepsPerBeat;}
  pushHistory(){this.history.push(JSON.stringify(this.model));if(this.history.length>50)this.history.shift();this.future=[];}
  undo(){if(!this.history.length)return;this.future.push(JSON.stringify(this.model));this.model=JSON.parse(this.history.pop());this._buildFields();this._buildInstrumentChips();this.renderGrid();this.validate();}
  redo(){if(!this.future.length)return;this.history.push(JSON.stringify(this.model));this.model=JSON.parse(this.future.pop());this._buildFields();this._buildInstrumentChips();this.renderGrid();this.validate();}
  _buildInstrumentChips(){const wrap=$("#editor-instruments");wrap.innerHTML="";PIECE_IDS.forEach(pid=>{const lab=document.createElement("label");lab.className="v2-chip";const ck=document.createElement("input");ck.type="checkbox";ck.checked=Object.prototype.hasOwnProperty.call(this.model.pattern,pid);ck.onchange=()=>{this.pushHistory();if(ck.checked)this.model.pattern[pid]=".".repeat(this.steps());else delete this.model.pattern[pid];this.renderGrid();this.validate();};lab.append(ck,document.createTextNode(` ${KIT[pid].nameKo}`));wrap.appendChild(lab);});}
  renderGrid(){
    const grid=$("#editor-grid"),steps=this.steps(),M=parseMeter(this.model.meter),perBar=M.beatsPerBar*this.model.stepsPerBeat;grid.innerHTML="";grid.style.gridTemplateColumns=`120px repeat(${steps},28px)`;
    const corner=document.createElement("div");corner.className="edit-label";corner.textContent="악기 / 칸";grid.appendChild(corner);for(let i=0;i<steps;i++){const n=document.createElement("div");n.className="seq-count";n.textContent=i%this.model.stepsPerBeat===0?String(Math.floor((i%perBar)/this.model.stepsPerBeat)+1):countLabels(this.model)[i]||"·";n.title=`${Math.floor(i/perBar)+1}마디 ${i%perBar+1}칸`;grid.appendChild(n);}
    PIECE_IDS.filter(p=>this.model.pattern[p]!=null).forEach(pid=>{const lab=document.createElement("div");lab.className="edit-label";lab.textContent=`${KIT[pid].keyLabel} ${KIT[pid].nameKo}`;grid.appendChild(lab);for(let i=0;i<steps;i++){const c=document.createElement("button");c.type="button";c.className="edit-cell";c.dataset.pid=pid;c.dataset.step=i;c.dataset.ch=this.model.pattern[pid][i]||".";c.textContent=c.dataset.ch;c.setAttribute("aria-label",`${KIT[pid].nameKo} ${i+1}번째 칸 ${c.dataset.ch}`);c.onclick=()=>this.changeCell(pid,i,cycleCell(c.dataset.ch,pid));c.oncontextmenu=e=>{e.preventDefault();this.changeCell(pid,i,".");};c.onkeydown=e=>this.cellKey(e,pid,i);c.addEventListener("pointerdown",()=>{this.longPress=setTimeout(()=>this.changeCell(pid,i,"."),550);});["pointerup","pointerleave","pointercancel"].forEach(t=>c.addEventListener(t,()=>clearTimeout(this.longPress)));grid.appendChild(c);}});
  }
  changeCell(pid,step,ch){this.pushHistory();const a=this.model.pattern[pid].split("");a[step]=setCellValue(ch,pid);this.model.pattern[pid]=a.join("");this.renderGrid();this.validate();const c=$("#editor-grid").querySelector(`[data-pid="${pid}"][data-step="${step}"]`);if(c)c.focus();}
  cellKey(e,pid,step){const cells=[...$("#editor-grid").querySelectorAll(".edit-cell")],idx=cells.indexOf(e.currentTarget);if(e.key==="ArrowRight"||e.key==="ArrowDown"||e.key==="ArrowLeft"||e.key==="ArrowUp"){e.preventDefault();const d=e.key==="ArrowRight"?1:e.key==="ArrowLeft"?-1:e.key==="ArrowDown"?this.steps():-this.steps();const n=cells[idx+d];if(n)n.focus();return;}if(["x","X","g","o","O","."].includes(e.key)){e.preventDefault();this.changeCell(pid,step,e.key);}}
  draft(){return {...this.model,id:this.model.id||`draft-${Date.now().toString(36)}`,unit:this.model.unit||"USER",pattern:{...this.model.pattern}};}
  validate(){
    const d=this.draft(),M=parseMeter(d.meter),steps=this.steps();let error="";if(!d.nameKo.trim())error="이름을 입력해 주세요.";else if((M.compound&&![3,6].includes(d.stepsPerBeat))||(!M.compound&&![1,2,3,4].includes(d.stepsPerBeat)))error="이 박자에서 사용할 수 없는 쪼개기예요.";else if(Object.values(d.pattern).some(s=>s.length!==steps))error="패턴 길이가 맞지 않아요.";else if(Object.entries(d.pattern).some(([p,s])=>p!=="hihat"&&/[oO]/.test(s)))error="오픈 표시는 하이햇에서만 쓸 수 있어요.";else if(!Object.values(d.pattern).some(s=>/[xXgoO]/.test(s)))error="한 칸 이상 노트를 넣어 주세요.";
    const max=CONFIG.maxSimulByTier[d.tier]||2;for(let i=0;i<steps&&!error;i++){const sim=Object.values(d.pattern).filter(s=>s[i]!==".").length;if(sim>max){error=`${i+1}번째 칸은 동시 타격 ${sim}개예요. 이 난이도는 최대 ${max}개까지예요.`;$("#editor-grid").querySelectorAll(`[data-step="${i}"]`).forEach(c=>c.classList.add("invalid"));}}
    $("#editor-error").textContent=error;return !error;
  }
  normalized(){if(!this.validate())return null;return App.library._normalize({...this.draft(),id:this.model.id||`user-${Date.now().toString(36)}`,unit:"USER"});}
  save(){const g=this.normalized();if(!g)return toast("빨간 표시와 안내를 먼저 고쳐 주세요");const stored={...g,id:this.model.id||g.id};delete stored.steps;delete stored.noteCount;delete stored.notesTotal;delete stored.loopSec;delete stored.totalSec;delete stored.usedPieces;delete stored.maxSim;const saved=App.progress.saveUserGroove(stored);if(!saved)return toast(App.progress.lastSaveError||"그루브를 저장하지 못했어요");this.stopPreview();this.model.id=saved.id;const n=App.library._normalize(saved),idx=App.library.list.findIndex(x=>x.id===saved.id);if(idx>=0)App.library.list[idx]=n;else App.library.list.push(n);toast("내 그루브에 저장했어요");App.state.set(APP_STATES.GROOVE_SELECT,{purpose:"guide"});App.select.view="mine";App.select.open("guide");}
  exportFile(){const g=this.normalized();if(g)downloadJson(`드럼비트_그루브_${g.nameKo}.json`,{app:"drumbeat",type:"groove",v:2,groove:g});}
  async copyLink(){const g=this.normalized();if(!g)return;const payload={app:"drumbeat",type:"groove",v:2,groove:g};let link;if(App.io&&App.io.share){const result=App.io.share.makeLink(g);if(!result.ok)return toast(result.reason);link=result.url;}else{if(location.protocol==="file:")return toast("링크 공유는 로컬 서버나 배포 주소에서 사용해 주세요");link=location.origin+location.pathname+"#g="+encodeShare(payload);if(link.length>2000)return toast("링크가 너무 길어요. 파일로 공유해 주세요");}try{await navigator.clipboard.writeText(link);toast("공유 링크를 복사했어요");}catch(e){toast("링크를 복사하지 못했어요. 파일로 공유해 주세요");}}
  preview(){const g=this.normalized();if(!g)return;if(this.scheduler&&this.scheduler.playing){this.stopPreview();return;}App.bootAudio().then(()=>{this.scheduler ||=new LoopScheduler(App.audio);const e=App.library.buildLoopEvents({...g,loops:1},1);this.scheduler.start(e.events,e.loopDur,{loops:2});$("#btn-editor-listen").textContent="정지";});}
  stopPreview(){if(this.scheduler)this.scheduler.stop();const b=$("#btn-editor-listen");if(b)b.textContent="들어보기";}
  showScore(){const g=this.normalized();if(!g)return;$("#title-legend-text").textContent="내 그루브 악보 미리보기";const wrap=$("#legend-content");wrap.innerHTML="";const n=new NotationView(wrap);n.render(g);openV2Dialog("#modal-legend",$("#btn-editor-score"));}
}
window.GrooveEditor=GrooveEditor;
UIManager.prototype.openEditor=function(base){if(App.guide)App.guide.stopAll();App.state.current="editor";App.state.payload={base};this.syncScreens();layout();App.editor ||=new GrooveEditor(this);App.editor.open(base);};

/* Groove import control */
(function addGrooveImport(){const input=document.createElement("input");input.type="file";input.accept="application/json,.json";input.hidden=true;input.id="groove-file";$("#scr-select").appendChild(input);input.onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const r=importGroove(await f.text(),{maxBytes:100*1024});if(!r.ok)throw new Error(r.reason);const saved=App.progress.saveUserGroove({...r.groove,id:`user-${Date.now().toString(36)}`});if(!saved)throw new Error(App.progress.lastSaveError||"그루브를 저장하지 못했어요");App.select.view="mine";App.select.open(App.select.payload);toast("그루브 파일을 가져왔어요");}catch(err){toast(`그루브를 가져오지 못했어요 — ${err.message}`);}finally{input.value="";}};})();

const legacyRenderTabsImport=GrooveSelectUI.prototype._renderTabs;
GrooveSelectUI.prototype._renderTabs=function(){legacyRenderTabsImport.call(this);const b=document.createElement("button");b.className="tab";b.textContent="파일 가져오기";b.onclick=()=>$("#groove-file").click();$("#select-tabs").appendChild(b);};

/* Shared groove preview is rendered with textContent only. */
UIManager.prototype.showSharedGroove=function(groove){
  const wrap=$("#share-preview");wrap.innerHTML="";const h=document.createElement("h3");h.textContent=groove.nameKo;const p=document.createElement("p");p.textContent=`${groove.meter||"4/4"} · ♩=${groove.bpm} · ${groove.bars}마디 · ${groove.desc||""}`;const tools=document.createElement("div");tools.className="v2-row";const gridButton=document.createElement("button"),scoreButton=document.createElement("button");gridButton.className="btn btn-sm";gridButton.textContent="그리드";scoreButton.className="btn btn-sm";scoreButton.textContent="악보";tools.append(gridButton,scoreButton);const grid=document.createElement("pre");grid.style.overflow="auto";grid.textContent=Object.entries(groove.pattern).map(([pid,s])=>`${KIT[pid]?KIT[pid].nameKo:pid.padEnd(8)}  ${s}`).join("\n");const score=document.createElement("div");score.className="shared-score";score.hidden=true;wrap.append(h,p,tools,grid,score);gridButton.setAttribute("aria-pressed","true");scoreButton.setAttribute("aria-pressed","false");gridButton.onclick=()=>{grid.hidden=false;score.hidden=true;gridButton.setAttribute("aria-pressed","true");scoreButton.setAttribute("aria-pressed","false");};scoreButton.onclick=()=>{grid.hidden=true;score.hidden=false;gridButton.setAttribute("aria-pressed","false");scoreButton.setAttribute("aria-pressed","true");this._sharedNotation||=new NotationView(score);this._sharedNotation.container=score;this._sharedNotation.render(groove);};this._sharedGroove=groove;
  $("#btn-share-save").onclick=()=>{const saved=App.progress.saveUserGroove({...groove,id:`user-${Date.now().toString(36)}`});if(!saved)return toast(App.progress.lastSaveError||"그루브를 저장하지 못했어요");closeV2Dialog("#modal-share");toast("공유 그루브를 내 그루브에 저장했어요");};$("#btn-share-practice").onclick=()=>{const n=App.library._normalize({...groove,id:`shared-${Date.now().toString(36)}`});if(!n)return toast("공유 그루브를 열지 못했어요");if(!App.library.byId(n.id))App.library.list.push(n);closeV2Dialog("#modal-share");App.state.set(APP_STATES.GROOVE_GUIDE,{groove:n});};openV2Dialog("#modal-share");
};

/* Keep notation and count rows on the same playhead. */
const legacySeqPlayheadV2=SequencerUI.prototype.playhead;
SequencerUI.prototype.playhead=function(step){
  legacySeqPlayheadV2.call(this,step);if(App.ui&&App.ui.notation)App.ui.notation.playhead(step);
  if(!App.progress.settings.srBarAnnouncements||!App.notes||!App.notes.active||!App.notes.groove)return;
  const groove=App.notes.groove,M=parseMeter(groove.meter),perBar=M.beatsPerBar*groove.stepsPerBeat,bar=Math.floor(step/perBar),key=`${groove.id}:${App.notes.t0}`;
  if(this._srKey!==key){this._srKey=key;this._srBar=bar;this._srLoop=0;return;}
  if(bar===this._srBar)return;const previousBar=this._srBar,previousLoop=this._srLoop;if(bar<previousBar)this._srLoop++;
  const from=previousBar*perBar,to=from+perBar,notes=(App.notes.engine&&App.notes.engine.notes||App.notes.notes||[]).filter(note=>note.step>=from&&note.step<to&&(note.practiceLoop??note.loop??0)===previousLoop),weights={perfect:1,great:.7,good:.4,miss:0};
  if(notes.length){const accuracy=Math.round(notes.reduce((sum,note)=>sum+(weights[note.judgment]||0),0)/notes.length*100);$("#sr-status").textContent=`${previousBar+1}마디 정확도 ${accuracy}퍼센트`;}
  this._srBar=bar;
};

const legacyCountdownBeginV2=Countdown.begin.bind(Countdown);
Countdown.begin=function(options){$("#sr-status").textContent="카운트다운을 시작합니다";return legacyCountdownBeginV2(options);};

/* Additional result/state keyboard flow. */
const legacyStateEscapeV2=GameStateManager.prototype.onEscape;
GameStateManager.prototype.onEscape=function(){
  if($("#modal-midi").classList.contains("open")&&App.midi&&App.midi.learnTarget){App.midi.cancelLearn();App.ui.renderMidiSettings();return;}
  const opened=[...document.querySelectorAll(".modal.open")].filter(m=>m.id!=="modal-pause");if(opened.length){closeV2Dialog("#"+opened[opened.length-1].id);return;}
  if(this.current==="stats"){this.set(APP_STATES.HOME);return;}if(this.current==="editor"){if(App.editor)App.editor.stopPreview();this.set(APP_STATES.GROOVE_SELECT,{purpose:"guide"});return;}legacyStateEscapeV2.call(this);
};

const legacyStateSetDialogV2=GameStateManager.prototype.set;
GameStateManager.prototype.set=function(state,payload){
  const wasPaused=this.current===APP_STATES.PAUSED,result=legacyStateSetDialogV2.call(this,state,payload);
  if(state===APP_STATES.PAUSED){$("#modal-pause").classList.remove("open");openV2Dialog("#modal-pause");}
  else if(wasPaused){
    closeV2Dialog("#modal-pause");
    if(state===APP_STATES.GAME_COUNTDOWN){this._resumeFocusPending=true;requestAnimationFrame(()=>$("#countdown").focus({preventScroll:true}));}
    else requestAnimationFrame(()=>{const target=state===APP_STATES.GROOVE_SELECT?$("#btn-select-back"):$("#stage");if(target){if(target===$("#stage"))target.tabIndex=-1;target.focus({preventScroll:true});}});
  }
  if(state===APP_STATES.GAME_PLAYING&&this._resumeFocusPending){this._resumeFocusPending=false;requestAnimationFrame(()=>$("#btn-pause").focus({preventScroll:true}));}
  return result;
};
const legacyResumeGameDialogV2=GameStateManager.prototype.resumeGame;
GameStateManager.prototype.resumeGame=async function(){
  if(this.current!==APP_STATES.PAUSED)return;this._resumeFocusPending=true;const result=await legacyResumeGameDialogV2.call(this);closeV2Dialog("#modal-pause");
  if(this.current===APP_STATES.GAME_COUNTDOWN)requestAnimationFrame(()=>$("#countdown").focus({preventScroll:true}));return result;
};
