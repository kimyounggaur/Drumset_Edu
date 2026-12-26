"use strict";

/* global App, CONFIG, PIECE_IDS, ProgressManager, APP_STATES, hitPiece,
          Storage, MemoryBackend, DRUM_STORE_V1_KEYS, DRUM_STORE_KEYS,
          migrateV1toV2, importPattern, nextPatternName, normalizeLoopEvents,
          MIDI_PRESETS, parseMidi, midiLookup, assignNote, velToGain,
          calibrateDynamics,
          encodeShare, decodeShare, importGroove,
          dayKey, minutesByDay, streakDays, pieceWeakness, isMastered,
          recommendToday, compactSessionLog, appendSessionLog,
          createBackup, backupPreview, validateBackup, restoreBackupData,
          resetStoredSection, GROOVES, UNITS */

/* ================================================================
   I/O helpers — 저장소, 파일, 브라우저 기능의 안전한 경계
   ================================================================ */

(function installIO(){
  const LIMITS = Object.freeze({
    patterns: 50,
    userGrooves: 100,
    sessions: 1000,
    sessionFoldBatch: 200,
    patternBytes: 200 * 1024,
    grooveBytes: 100 * 1024,
    backupBytes: 5 * 1024 * 1024,
    patternUndoMs: 5000,
    backupUndoMs: 5 * 60 * 1000,
    recentMidi: 20
  });

  const IO_KEYS = Object.freeze(Object.assign({}, DRUM_STORE_KEYS, {
    trainerRecords: DRUM_STORE_KEYS.trainerRecords || "drumbeat.v2.trainerRecords"
  }));

  function clone(value, fallback){
    try{ return value == null ? fallback : JSON.parse(JSON.stringify(value)); }
    catch(error){ return fallback; }
  }

  function isObject(value){
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
  }

  function finite(value, fallback){
    return Number.isFinite(Number(value)) ? Number(value) : fallback;
  }

  function clampNumber(value, min, max, fallback){
    const number = finite(value, fallback);
    return Math.max(min, Math.min(max, number));
  }

  function cleanName(value, maxLength, fallback){
    const text = String(value == null ? "" : value)
      .replace(/[\u0000-\u001f\u007f-\u009f]/g, "")
      .trim();
    return (text || fallback || "").slice(0, maxLength);
  }

  function safeFilePart(value, fallback){
    return cleanName(value, 50, fallback)
      .replace(/[\\/:*?"<>|]/g, "_")
      .replace(/\s+/g, " ")
      .trim() || fallback;
  }

  function saveFailure(progress, fallback){
    const last = progress && progress.storage && progress.storage.lastError;
    return last && last.message || fallback;
  }

  function utf8Length(text){
    if(typeof TextEncoder === "function") return new TextEncoder().encode(text).length;
    return unescape(encodeURIComponent(text)).length;
  }

  function uniqueId(prefix, list){
    const used = new Set((Array.isArray(list) ? list : []).map(item => item && item.id));
    let id = prefix + Date.now().toString(36);
    let suffix = 0;
    while(used.has(id)){
      suffix++;
      id = prefix + Date.now().toString(36) + "_" + suffix;
    }
    return id;
  }

  function emit(name, detail){
    if(typeof document === "undefined" || typeof CustomEvent !== "function") return;
    document.dispatchEvent(new CustomEvent(name, { detail: detail }));
  }

  function makeFileResult(filename, payload){
    const text = JSON.stringify(payload, null, 2);
    return {
      filename: filename,
      mime: "application/json;charset=utf-8",
      text: text,
      bytes: utf8Length(text),
      blob: typeof Blob === "function"
        ? new Blob([text], { type: "application/json;charset=utf-8" })
        : null,
      payload: payload
    };
  }

  function defaultSettings(){
    const prefersReduced = Boolean(
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
    const volumes = Object.assign(
      { master: 0.9, sfx: 1, metronome: 0.6, guide: 0.35 },
      CONFIG && CONFIG.volumes || {}
    );
    if(!Number.isFinite(volumes.guide)) volumes.guide = 0.35;
    return {
      volumes: volumes,
      renderMode: CONFIG && CONFIG.renderMode || "vector",
      keyguide: true,
      inputOffsetMs: 0,
      gameAccomp: "click",
      reverb: "low",
      graphicsQuality: "auto",
      quality: "auto",
      showCounting: true,
      counting: true,
      notationView: "grid",
      guideView: "grid",
      scoreArticulation: false,
      freeplayMeter: "4/4",
      meter: "4/4",
      compoundSubClicks: false,
      practice: { speed: 1, bars: null, roles: null, trainer: null },
      sequentialUnlock: false,
      reducedMotion: prefersReduced,
      reducedMotionUserSet: false,
      voiceAnnouncements: false,
      srBarAnnouncements: false,
      largeLabels: false
    };
  }

  function mergeSettings(raw){
    const defaults = defaultSettings();
    const source = isObject(raw) ? raw : {};
    const result = Object.assign({}, defaults, source);
    result.volumes = Object.assign({}, defaults.volumes, isObject(source.volumes) ? source.volumes : {});
    result.practice = Object.assign({}, defaults.practice, isObject(source.practice) ? source.practice : {});
    const oldOffset = Number.isFinite(source.offsetMs) ? source.offsetMs : defaults.inputOffsetMs;
    result.inputOffsetMs = clampNumber(source.inputOffsetMs, -300, 300, oldOffset);
    result.gameAccomp = ["none", "click", "guide"].includes(result.gameAccomp) ? result.gameAccomp : "click";
    result.reverb = ["off", "low", "mid"].includes(result.reverb) ? result.reverb : "low";
    result.graphicsQuality = ["auto", "high", "low"].includes(result.graphicsQuality)
      ? result.graphicsQuality : "auto";
    result.quality = ["auto", "high", "low"].includes(result.quality)
      ? result.quality : result.graphicsQuality;
    result.notationView = ["grid", "score", "both"].includes(result.notationView)
      ? result.notationView : "grid";
    result.guideView = ["grid", "notation", "both"].includes(result.guideView)
      ? result.guideView : "grid";
    result.freeplayMeter = ["4/4", "3/4", "6/8"].includes(result.freeplayMeter)
      ? result.freeplayMeter : "4/4";
    result.meter = ["4/4", "3/4", "6/8"].includes(result.meter)
      ? result.meter : result.freeplayMeter;
    Object.defineProperty(result, "offsetMs", {
      configurable: true,
      enumerable: false,
      get: function(){ return this.inputOffsetMs; },
      set: function(value){ this.inputOffsetMs = clampNumber(value, -300, 300, 0); }
    });
    return result;
  }

  function midiMapFromPreset(name){
    const preset = MIDI_PRESETS[name] || MIDI_PRESETS.gm || {};
    return clone(preset, {});
  }

  function normalizeMidiConfig(raw){
    const source = isObject(raw) ? raw : {};
    const preset = Object.prototype.hasOwnProperty.call(MIDI_PRESETS, source.preset)
      ? source.preset : "gm";
    const baseMap = midiMapFromPreset(preset);
    const supplied = isObject(source.map) ? source.map : {};
    const map = {};
    const keys = new Set(Object.keys(baseMap).concat(Object.keys(supplied)));
    keys.add("hihatOpen");
    for(const key of keys){
      const list = Array.isArray(supplied[key]) ? supplied[key] : baseMap[key] || [];
      map[key] = [...new Set(list
        .map(Number)
        .filter(note => Number.isInteger(note) && note >= 0 && note <= 127))];
    }
    return {
      preset: preset,
      map: map,
      channel: Number.isInteger(Number(source.channel))
        ? Math.max(0, Math.min(16, Number(source.channel))) : 0,
      dyn: {
        ghostMax: Math.round(clampNumber(source.dyn && source.dyn.ghostMax, 1, 125, 45)),
        accentMin: Math.round(clampNumber(source.dyn && source.dyn.accentMin, 2, 127, 100))
      },
      scoreDynamics: Boolean(source.scoreDynamics),
      ignorePedalHihat: source.ignorePedalHihat !== false,
      muteAppSound: Boolean(source.muteAppSound)
    };
  }

  function createStorageFacade(){
    const notices = [];
    let backend;
    let persistent = true;
    try{
      backend = window.localStorage;
      const probe = "__drumbeat_storage_probe__";
      backend.setItem(probe, "1");
      backend.removeItem(probe);
    }catch(error){
      persistent = false;
      backend = new MemoryBackend();
      notices.push({
        code: "storage-unavailable",
        message: "이 브라우저에서는 기록이 저장되지 않아요"
      });
    }
    const storage = new Storage(backend, {
      onError: function(message, error){
        const notice = { code: "storage-write-failed", message: message, error: error || null };
        notices.push(notice);
        emit("drumbeat:io-notice", notice);
      }
    });
    return { storage: storage, backend: backend, persistent: persistent, notices: notices };
  }

  function normalizeLoadedPattern(source, now){
    if(!isObject(source)) return null;
    const envelope = { app: "drumbeat", type: "pattern", v: 2, pattern: source };
    const checked = importPattern(envelope, { now: now, maxBytes: LIMITS.patternBytes });
    if(!checked.ok) return null;
    const pattern = checked.pattern;
    pattern.id = typeof source.id === "string" && source.id
      ? source.id : pattern.id;
    pattern.createdAt = Number.isFinite(source.createdAt)
      ? source.createdAt : Number.isFinite(source.ts) ? source.ts : now;
    pattern.updatedAt = Number.isFinite(source.updatedAt)
      ? source.updatedAt : pattern.createdAt;
    return pattern;
  }

  function normalizeLoadedGroove(source, now){
    if(!isObject(source)) return null;
    const checked = importGroove(
      { app: "drumbeat", type: "groove", v: 2, groove: source },
      { now: now, maxBytes: LIMITS.grooveBytes }
    );
    if(!checked.ok) return null;
    if(typeof source.id === "string" && source.id) checked.groove.id = source.id;
    return checked.groove;
  }

  /* ================================================================
     Pattern and user-groove repositories
     ================================================================ */

  class PatternRepository {
    constructor(progress){
      this.progress = progress;
      this.deleted = null;
      this.deletedTimer = null;
      const now = Date.now();
      const normalized = [];
      for(const source of progress.patterns || []){
        const pattern = normalizeLoadedPattern(source, now);
        if(pattern) normalized.push(pattern);
      }
      progress.patterns = normalized;
      progress.savePatterns();
    }

    list(){
      return clone(this.progress.patterns, []);
    }

    get(idOrIndex){
      const list = this.progress.patterns;
      if(Number.isInteger(idOrIndex)) return list[idOrIndex] || null;
      return list.find(pattern => pattern.id === idOrIndex) || null;
    }

    add(input, durMs, metadata){
      if(this.progress.patterns.length >= LIMITS.patterns){
        return {
          ok: false,
          code: "pattern-limit",
          reason: "보관함이 가득 찼어요. 지울 패턴을 골라 주세요"
        };
      }
      let source;
      if(Array.isArray(input)){
        source = Object.assign({
          name: nextPatternName(this.progress.patterns),
          events: input,
          durMs: durMs,
          bpm: null,
          meter: "4/4",
          gridLocked: false,
          quantize: null
        }, isObject(metadata) ? metadata : {});
      }else{
        source = Object.assign({}, isObject(input) ? input : {});
        if(!source.name) source.name = nextPatternName(this.progress.patterns);
      }
      const now = Date.now();
      source.id = uniqueId("pat_", this.progress.patterns);
      source.createdAt = Number.isFinite(source.createdAt) ? source.createdAt : now;
      source.updatedAt = now;
      if(Number.isFinite(source.durMs) && Array.isArray(source.events)){
        source.events = normalizeLoopEvents(source.events, source.durMs);
      }
      const checked = importPattern(
        { app: "drumbeat", type: "pattern", v: 2, pattern: source },
        { now: now, maxBytes: LIMITS.patternBytes }
      );
      if(!checked.ok) return checked;
      checked.pattern.id = source.id;
      checked.pattern.createdAt = source.createdAt;
      checked.pattern.updatedAt = now;
      this.progress.patterns.push(checked.pattern);
      if(!this.progress.savePatterns()){
        this.progress.patterns.pop();
        return { ok: false, reason: saveFailure(this.progress, "패턴을 저장하지 못했어요") };
      }
      return { ok: true, pattern: clone(checked.pattern, null) };
    }

    rename(idOrIndex, name){
      const pattern = this.get(idOrIndex);
      if(!pattern) return { ok: false, reason: "이름을 바꿀 패턴을 찾을 수 없어요" };
      const next = cleanName(name, 30, pattern.name);
      if(!next) return { ok: false, reason: "패턴 이름을 입력해 주세요" };
      const previous = pattern.name;
      pattern.name = next;
      pattern.updatedAt = Date.now();
      if(!this.progress.savePatterns()){
        pattern.name = previous;
        return { ok: false, reason: saveFailure(this.progress, "패턴 이름을 저장하지 못했어요") };
      }
      return { ok: true, pattern: clone(pattern, null) };
    }

    remove(idOrIndex){
      const list = this.progress.patterns;
      const index = Number.isInteger(idOrIndex)
        ? idOrIndex : list.findIndex(pattern => pattern.id === idOrIndex);
      if(index < 0 || index >= list.length) return { ok: false, reason: "삭제할 패턴을 찾을 수 없어요" };
      const pattern = list.splice(index, 1)[0];
      if(!this.progress.savePatterns()){
        list.splice(index, 0, pattern);
        return { ok: false, reason: saveFailure(this.progress, "패턴을 삭제하지 못했어요") };
      }
      clearTimeout(this.deletedTimer);
      this.deleted = { pattern: pattern, index: index, expiresAt: Date.now() + LIMITS.patternUndoMs };
      this.deletedTimer = setTimeout(() => { this.deleted = null; }, LIMITS.patternUndoMs);
      return { ok: true, pattern: clone(pattern, null), undoUntil: this.deleted.expiresAt };
    }

    undoDelete(){
      const item = this.deleted;
      if(!item || Date.now() > item.expiresAt){
        this.deleted = null;
        return { ok: false, reason: "되돌릴 수 있는 시간이 지났어요" };
      }
      if(this.progress.patterns.length >= LIMITS.patterns){
        return { ok: false, reason: "보관함이 가득 차서 되돌릴 수 없어요" };
      }
      this.progress.patterns.splice(
        Math.max(0, Math.min(item.index, this.progress.patterns.length)),
        0,
        item.pattern
      );
      if(!this.progress.savePatterns()){
        this.progress.patterns.splice(this.progress.patterns.indexOf(item.pattern), 1);
        return { ok: false, reason: saveFailure(this.progress, "삭제한 패턴을 되돌리지 못했어요") };
      }
      clearTimeout(this.deletedTimer);
      this.deleted = null;
      return { ok: true, pattern: clone(item.pattern, null) };
    }

    export(idOrIndex){
      const pattern = this.get(idOrIndex);
      if(!pattern) return { ok: false, reason: "내보낼 패턴을 찾을 수 없어요" };
      const payload = {
        app: "drumbeat",
        type: "pattern",
        v: 2,
        pattern: clone(pattern, {})
      };
      return Object.assign(
        { ok: true },
        makeFileResult("드럼비트_패턴_" + safeFilePart(pattern.name, "패턴") + ".json", payload)
      );
    }

    import(input){
      if(this.progress.patterns.length >= LIMITS.patterns){
        return {
          ok: false,
          code: "pattern-limit",
          reason: "보관함이 가득 찼어요. 지울 패턴을 골라 주세요"
        };
      }
      const checked = importPattern(input, {
        now: Date.now(),
        maxBytes: LIMITS.patternBytes
      });
      if(!checked.ok) return checked;
      checked.pattern.id = uniqueId("pat_", this.progress.patterns);
      checked.pattern.events = normalizeLoopEvents(
        checked.pattern.events,
        checked.pattern.durMs
      );
      this.progress.patterns.push(checked.pattern);
      if(!this.progress.savePatterns()){
        this.progress.patterns.pop();
        return { ok: false, reason: saveFailure(this.progress, "가져온 패턴을 저장하지 못했어요") };
      }
      return { ok: true, pattern: clone(checked.pattern, null) };
    }

    async importFile(file){
      if(!file || typeof file.text !== "function"){
        return { ok: false, reason: "패턴 파일을 읽을 수 없어요" };
      }
      if(Number(file.size) > LIMITS.patternBytes){
        return { ok: false, reason: "파일 크기가 너무 커요" };
      }
      try{ return this.import(await file.text()); }
      catch(error){ return { ok: false, reason: "패턴 파일을 읽을 수 없어요" }; }
    }

    clear(){
      const previous = clone(this.progress.patterns, []);
      this.progress.patterns = [];
      if(!this.progress.savePatterns()){
        this.progress.patterns = previous;
        return { ok: false, reason: saveFailure(this.progress, "패턴을 초기화하지 못했어요") };
      }
      return { ok: true, previous: previous };
    }
  }

  class UserGrooveRepository {
    constructor(progress){
      this.progress = progress;
      const now = Date.now();
      const normalized = [];
      for(const source of progress.userGrooves || []){
        const groove = normalizeLoadedGroove(source, now);
        if(groove) normalized.push(groove);
      }
      progress.userGrooves = normalized;
      progress.saveUserGrooves();
    }

    list(){
      return clone(this.progress.userGrooves, []);
    }

    get(idOrIndex){
      const list = this.progress.userGrooves;
      if(Number.isInteger(idOrIndex)) return list[idOrIndex] || null;
      return list.find(groove => groove.id === idOrIndex) || null;
    }

    add(source){
      if(this.progress.userGrooves.length >= LIMITS.userGrooves){
        return { ok: false, reason: "내 그루브는 100개까지 저장할 수 있어요" };
      }
      const envelope = typeof source === "string" || source && source.app === "drumbeat"
        ? source
        : { app: "drumbeat", type: "groove", v: 2, groove: source };
      const checked = importGroove(envelope, {
        now: Date.now(),
        maxBytes: LIMITS.grooveBytes
      });
      if(!checked.ok) return checked;
      checked.groove.id = uniqueId("user-", this.progress.userGrooves);
      this.progress.userGrooves.push(checked.groove);
      if(!this.progress.saveUserGrooves()){
        this.progress.userGrooves.pop();
        return { ok: false, reason: saveFailure(this.progress, "그루브를 저장하지 못했어요") };
      }
      if(App.io && App.io.progress === this.progress) App.io.syncLibrary();
      return { ok: true, groove: clone(checked.groove, null) };
    }

    update(id, source){
      const index = this.progress.userGrooves.findIndex(groove => groove.id === id);
      if(index < 0) return { ok: false, reason: "수정할 그루브를 찾을 수 없어요" };
      const checked = importGroove(
        { app: "drumbeat", type: "groove", v: 2, groove: source },
        { now: Date.now(), maxBytes: LIMITS.grooveBytes }
      );
      if(!checked.ok) return checked;
      checked.groove.id = id;
      const previous = this.progress.userGrooves[index];
      this.progress.userGrooves[index] = checked.groove;
      if(!this.progress.saveUserGrooves()){
        this.progress.userGrooves[index] = previous;
        return { ok: false, reason: saveFailure(this.progress, "그루브 변경 내용을 저장하지 못했어요") };
      }
      if(App.io && App.io.progress === this.progress) App.io.syncLibrary();
      return { ok: true, groove: clone(checked.groove, null) };
    }

    remove(idOrIndex){
      const list = this.progress.userGrooves;
      const index = Number.isInteger(idOrIndex)
        ? idOrIndex : list.findIndex(groove => groove.id === idOrIndex);
      if(index < 0 || index >= list.length) return { ok: false, reason: "삭제할 그루브를 찾을 수 없어요" };
      const groove = list.splice(index, 1)[0];
      if(!this.progress.saveUserGrooves()){
        list.splice(index, 0, groove);
        return { ok: false, reason: saveFailure(this.progress, "그루브를 삭제하지 못했어요") };
      }
      if(App.io && App.io.progress === this.progress) App.io.syncLibrary();
      return { ok: true, groove: clone(groove, null) };
    }

    export(idOrIndex){
      const groove = this.get(idOrIndex);
      if(!groove) return { ok: false, reason: "내보낼 그루브를 찾을 수 없어요" };
      const payload = {
        app: "drumbeat",
        type: "groove",
        v: 2,
        groove: clone(groove, {})
      };
      return Object.assign(
        { ok: true },
        makeFileResult("드럼비트_그루브_" + safeFilePart(groove.nameKo, "그루브") + ".json", payload)
      );
    }

    import(input){
      return this.add(input);
    }

    async importFile(file){
      if(!file || typeof file.text !== "function"){
        return { ok: false, reason: "그루브 파일을 읽을 수 없어요" };
      }
      if(Number(file.size) > LIMITS.grooveBytes){
        return { ok: false, reason: "파일 크기가 너무 커요" };
      }
      try{ return this.import(await file.text()); }
      catch(error){ return { ok: false, reason: "그루브 파일을 읽을 수 없어요" }; }
    }

    clear(){
      const previous = clone(this.progress.userGrooves, []);
      this.progress.userGrooves = [];
      if(!this.progress.saveUserGrooves()){
        this.progress.userGrooves = previous;
        return { ok: false, reason: saveFailure(this.progress, "내 그루브를 초기화하지 못했어요") };
      }
      if(App.io && App.io.progress === this.progress) App.io.syncLibrary();
      return { ok: true, previous: previous };
    }
  }

  /* ================================================================
     Session log and statistics facade
     ================================================================ */

  class SessionLog {
    constructor(progress){
      this.progress = progress;
      this.reload();
    }

    reload(){
      const meta = isObject(this.progress.meta) ? this.progress.meta : {};
      const compacted = compactSessionLog(
        Array.isArray(this.progress.sessions) ? this.progress.sessions : [],
        isObject(meta.summaries) ? meta.summaries : {},
        { max: LIMITS.sessions, batch: LIMITS.sessionFoldBatch }
      );
      this.progress.sessions = compacted.sessions;
      this.progress.meta = Object.assign({}, meta, { summaries: compacted.summaries });
      this.progress.saveSessions();
      this.progress.saveMeta();
      return this.list();
    }

    list(){
      return clone(this.progress.sessions, []);
    }

    summaries(){
      return clone(this.progress.meta && this.progress.meta.summaries || {}, {});
    }

    add(session){
      const source = isObject(session) ? session : {};
      const item = {
        ts: Number.isFinite(source.ts) ? source.ts : Date.now(),
        grooveId: source.grooveId == null ? null : String(source.grooveId).slice(0, 80),
        mode: ["game", "follow", "listen", "freeplay", "trainer"].includes(source.mode)
          ? source.mode : "freeplay",
        speed: Number.isFinite(source.speed) ? source.speed : null,
        bars: clone(source.bars, null),
        roles: clone(source.roles, null),
        acc: Number.isFinite(source.acc) ? source.acc : null,
        precision: Number.isFinite(source.precision) ? source.precision : null,
        grade: typeof source.grade === "string" ? source.grade.slice(0, 2) : null,
        counts: clone(source.counts, null),
        perPiece: clone(source.perPiece, null),
        durationSec: finite(source.durationSec, 0),
        source: ["key", "touch", "midi", "mixed"].includes(source.source)
          ? source.source : "mixed"
      };
      const meta = isObject(this.progress.meta) ? this.progress.meta : {};
      const result = appendSessionLog(
        this.progress.sessions,
        item,
        isObject(meta.summaries) ? meta.summaries : {},
        { max: LIMITS.sessions, batch: LIMITS.sessionFoldBatch }
      );
      if(!result.added){
        return { ok: true, added: false, discarded: true, reason: "10초 미만 세션은 기록하지 않아요" };
      }
      const previousSessions = this.progress.sessions;
      const previousMeta = this.progress.meta;
      this.progress.sessions = result.sessions;
      this.progress.meta = Object.assign({}, meta, { summaries: result.summaries });
      if(!this.progress.saveSessions() || !this.progress.saveMeta()){
        this.progress.sessions = previousSessions;
        this.progress.meta = previousMeta;
        return { ok: false, reason: "연습 기록을 저장하지 못했어요" };
      }
      emit("drumbeat:session-added", clone(item, null));
      return { ok: true, added: true, session: clone(item, null) };
    }

    finish(details){
      const source = isObject(details) ? details : {};
      const result = isObject(source.result) ? source.result : {};
      const started = Number.isFinite(source.startedAt)
        ? source.startedAt : Number.isFinite(App.sessionStartedAt) ? App.sessionStartedAt : Date.now();
      const sources = source.sources instanceof Set
        ? Array.from(source.sources)
        : App.sessionSources instanceof Set ? Array.from(App.sessionSources) : [];
      const inputSource = sources.length === 1 && ["key", "touch", "midi"].includes(sources[0])
        ? sources[0] : "mixed";
      const saved = this.add({
        ts: Number.isFinite(source.ts) ? source.ts : Date.now(),
        grooveId: source.grooveId,
        mode: source.mode,
        speed: source.speed,
        bars: source.bars,
        roles: source.roles,
        acc: Number.isFinite(source.acc) ? source.acc : result.acc,
        precision: Number.isFinite(source.precision) ? source.precision : result.precision,
        grade: source.grade || result.grade,
        counts: source.counts || result.counts,
        perPiece: source.perPiece || result.perPiece,
        durationSec: Number.isFinite(source.durationSec)
          ? source.durationSec : Math.max(0, (Date.now() - started) / 1000),
        source: source.source || inputSource
      });
      App.sessionStartedAt = null;
      App.sessionSources = new Set();
      return saved;
    }

    clear(){
      const previous = this.list();
      const previousMeta = clone(this.progress.meta, {});
      this.progress.sessions = [];
      this.progress.meta = Object.assign({}, this.progress.meta || {}, { summaries: {} });
      if(!this.progress.saveSessions() || !this.progress.saveMeta()){
        this.progress.sessions = previous;
        this.progress.meta = previousMeta;
        this.progress.saveSessions();
        this.progress.saveMeta();
        return { ok: false, reason: "연습 로그를 초기화하지 못했어요" };
      }
      return {
        ok: true,
        previous: previous,
        previousSummaries: previousMeta.summaries || {}
      };
    }

    minutes(days, nowTs){
      return minutesByDay(this.progress.sessions, days, nowTs == null ? Date.now() : nowTs);
    }

    streak(nowTs){
      return streakDays(this.progress.sessions, nowTs == null ? Date.now() : nowTs);
    }

    weakness(options){
      return pieceWeakness(this.progress.sessions, options || {});
    }

    mastered(grooveId){
      return isMastered(grooveId, this.progress.records, this.progress.trainerRecords);
    }

    recommend(options){
      const source = options || {};
      return recommendToday({
        grooves: source.grooves || (typeof GROOVES !== "undefined" ? GROOVES : []),
        units: source.units || (typeof UNITS !== "undefined" ? UNITS : []),
        records: source.records || this.progress.records,
        trainerRecords: source.trainerRecords || this.progress.trainerRecords,
        sessions: source.sessions || this.progress.sessions,
        nowTs: source.nowTs == null ? Date.now() : source.nowTs
      });
    }
  }

  /* ================================================================
     Web MIDI — DOM을 만지지 않고 상태와 이벤트만 제공
     ================================================================ */

  class MidiInput {
    constructor(progress){
      this.progress = progress;
      this.access = null;
      this.inputs = new Set();
      this.recent = [];
      this.learnTarget = null;
      this.learnCallback = null;
      this.onMonitor = null;
      this.dynamicsCalibration = null;
      this.listeners = new Set();
      this.config = normalizeMidiConfig(progress && progress.midi);
      if(progress) progress.midi = this.config;
    }

    availability(){
      if(typeof navigator === "undefined" || typeof navigator.requestMIDIAccess !== "function"){
        return {
          ok: false,
          code: "unsupported",
          reason: "이 브라우저는 전자드럼 연결을 지원하지 않아요 (크롬·엣지 권장)"
        };
      }
      if(typeof location !== "undefined" && location.protocol === "file:"){
        return {
          ok: false,
          code: "file-protocol",
          reason: "전자드럼은 로컬 서버나 배포 주소에서 열어 주세요"
        };
      }
      if(typeof window !== "undefined" && !window.isSecureContext){
        return {
          ok: false,
          code: "insecure-context",
          reason: "전자드럼은 HTTPS 또는 localhost 주소에서 열어 주세요"
        };
      }
      return { ok: true };
    }

    async connect(){
      const available = this.availability();
      if(!available.ok){
        const unavailable = new Error(available.code + ": " + available.reason);
        unavailable.code = available.code;
        unavailable.reason = available.reason;
        throw unavailable;
      }
      try{
        this.access = await navigator.requestMIDIAccess({ sysex: false });
        this.access.onstatechange = event => {
          this.bindInputs();
          this._notify({ type: "statechange", event: event, devices: this.devices() });
        };
        this.bindInputs();
        const result = { ok: true, devices: this.devices() };
        this._notify({ type: "connected", devices: result.devices });
        return result;
      }catch(error){
        const denied = error && (error.name === "NotAllowedError" || error.name === "SecurityError");
        const code = denied ? "permission-denied" : "connect-failed";
        const reason = denied
          ? "주소창의 사이트 설정에서 MIDI 권한을 허용해 주세요"
          : "전자드럼에 연결하지 못했어요. 케이블과 장치 전원을 확인해 주세요";
        const failure = new Error(code + ": " + reason);
        failure.code = code;
        failure.reason = reason;
        failure.cause = error;
        throw failure;
      }
    }

    bindInputs(){
      if(!this.access) return [];
      const next = new Set();
      for(const input of this.access.inputs.values()){
        next.add(input);
        input.onmidimessage = event => this.onMessage(event, input);
      }
      for(const input of this.inputs){
        if(!next.has(input)) input.onmidimessage = null;
      }
      this.inputs = next;
      return this.devices();
    }

    disconnect(){
      for(const input of this.inputs) input.onmidimessage = null;
      this.inputs.clear();
      if(this.access) this.access.onstatechange = null;
      this.access = null;
      this.learnTarget = null;
      this.learnCallback = null;
      this.dynamicsCalibration = null;
      this._notify({ type: "disconnected", devices: [] });
      return { ok: true };
    }

    devices(){
      if(!this.access) return [];
      return Array.from(this.access.inputs.values()).map(input => ({
        id: input.id,
        name: input.name || "MIDI 입력",
        manufacturer: input.manufacturer || "",
        state: input.state || "",
        connection: input.connection || ""
      }));
    }

    onMessage(event, input){
      const message = parseMidi(event && event.data);
      if(!message) return null;
      const mapped = message.type === "noteon"
        ? midiLookup(this.config.map, message.note, this.config) : null;
      const monitor = {
        ts: Date.now(),
        deviceId: input && input.id || "",
        deviceName: input && input.name || "",
        message: clone(message, null),
        mapped: clone(mapped, null)
      };
      this.recent.unshift(monitor);
      if(this.recent.length > LIMITS.recentMidi) this.recent.length = LIMITS.recentMidi;
      if(typeof this.onMonitor === "function"){
        try{ this.onMonitor(clone(message, null), input || null, clone(mapped, null)); }
        catch(error){ console.warn("[MIDI] 모니터 콜백을 실행하지 못했어요", error); }
      }
      this._notify({ type: "message", value: clone(monitor, null) });
      if(message.type !== "noteon") return { kind: "ignored", message: message };
      if(this.config.channel && message.ch !== this.config.channel){
        return { kind: "channel-filtered", message: message };
      }

      if(this.learnTarget){
        const target = this.learnTarget;
        const callback = this.learnCallback;
        this.learnTarget = null;
        this.learnCallback = null;
        this.config.map = assignNote(this.config.map, target, message.note);
        this._save();
        const learned = { target: target, note: message.note, map: clone(this.config.map, {}) };
        this._notify({ type: "learned", value: learned });
        if(typeof callback === "function"){
          try{ callback(message.note, learned); }
          catch(error){ console.warn("[MIDI] 학습 완료 콜백을 실행하지 못했어요", error); }
        }
        return { kind: "learned", value: learned };
      }

      if(this.dynamicsCalibration){
        return this._captureDynamics(message.vel);
      }

      if(!mapped) return { kind: "unmapped", message: message };
      if(typeof hitPiece !== "function") return { kind: "unavailable", message: message };
      hitPiece(mapped.pieceId, "midi", velToGain(message.vel), {
        evtTs: event.timeStamp,
        velocity: message.vel,
        open: Boolean(mapped.open),
        silent: Boolean(this.config.muteAppSound)
      });
      return { kind: "hit", hit: mapped, message: message };
    }

    learn(target, callback){
      const allowed = new Set(PIECE_IDS.concat(["hihatOpen"]));
      if(!allowed.has(target)) return { ok: false, reason: "학습할 악기를 찾을 수 없어요" };
      this.learnTarget = target;
      this.learnCallback = typeof callback === "function" ? callback : null;
      this._notify({ type: "learning", target: target });
      return { ok: true, target: target };
    }

    cancelLearn(){
      const target = this.learnTarget;
      this.learnTarget = null;
      this.learnCallback = null;
      this._notify({ type: "learning-cancelled", target: target });
      return { ok: true, target: target };
    }

    startDynamicsCalibration(){
      this.dynamicsCalibration = {
        stage: "soft",
        soft: [],
        normal: [],
        hard: []
      };
      const state = this.dynamicsCalibrationSnapshot();
      this._notify({ type: "dynamics-calibration", value: state });
      return { ok: true, calibration: state };
    }

    cancelDynamicsCalibration(){
      this.dynamicsCalibration = null;
      this._notify({ type: "dynamics-calibration-cancelled" });
      return { ok: true };
    }

    dynamicsCalibrationSnapshot(){
      return clone(this.dynamicsCalibration, null);
    }

    _captureDynamics(velocity){
      const calibration = this.dynamicsCalibration;
      if(!calibration) return { kind: "unavailable" };
      calibration[calibration.stage].push(velocity);
      if(calibration[calibration.stage].length >= 4){
        if(calibration.stage === "soft") calibration.stage = "normal";
        else if(calibration.stage === "normal") calibration.stage = "hard";
        else{
          const result = calibrateDynamics(calibration.soft, calibration.normal, calibration.hard);
          if(result.ok){
            this.config.dyn = {
              ghostMax: result.ghostMax,
              accentMin: result.accentMin
            };
            this._save();
          }
          this.dynamicsCalibration = null;
          this._notify({ type: "dynamics-calibration-complete", value: result });
          return { kind: "dynamics-calibration-complete", value: result };
        }
      }
      const state = this.dynamicsCalibrationSnapshot();
      this._notify({ type: "dynamics-calibration", value: state });
      return { kind: "dynamics-calibration", value: state };
    }

    setPreset(name){
      if(!Object.prototype.hasOwnProperty.call(MIDI_PRESETS, name)){
        return { ok: false, reason: "MIDI 프리셋을 찾을 수 없어요" };
      }
      this.config.preset = name;
      this.config.map = midiMapFromPreset(name);
      return this._save()
        ? { ok: true, config: this.snapshot() }
        : { ok: false, reason: "MIDI 프리셋을 저장하지 못했어요" };
    }

    resetPreset(){
      return this.setPreset(this.config.preset || "gm");
    }

    setChannel(channel){
      this.config.channel = Math.max(0, Math.min(16, Math.round(finite(channel, 0))));
      this._save();
      return this.config.channel;
    }

    patch(values){
      const next = Object.assign({}, this.config, isObject(values) ? values : {});
      if(values && values.map) next.map = values.map;
      if(values && values.dyn) next.dyn = Object.assign({}, this.config.dyn, values.dyn);
      this.config = normalizeMidiConfig(next);
      this._save();
      return this.snapshot();
    }

    snapshot(){
      return clone(this.config, {});
    }

    monitor(){
      return clone(this.recent, []);
    }

    subscribe(listener){
      if(typeof listener !== "function") return function(){};
      this.listeners.add(listener);
      return () => this.listeners.delete(listener);
    }

    _save(){
      if(!this.progress) return false;
      this.progress.midi = normalizeMidiConfig(this.config);
      this.config = this.progress.midi;
      return this.progress.saveMidi();
    }

    _notify(detail){
      for(const listener of this.listeners){
        try{ listener(detail); }
        catch(error){ console.warn("[MIDI] 구독 콜백을 실행하지 못했어요", error); }
      }
      emit("drumbeat:midi", detail);
      const eventType = detail && typeof detail.type === "string"
        ? detail.type.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-")
        : "";
      if(eventType) emit("drumbeat:midi-" + eventType, detail);
    }
  }

  /* ================================================================
     Groove share hash — UI는 반환 데이터/이벤트를 소비한다
     ================================================================ */

  class ShareIO {
    constructor(io){
      this.io = io;
      this.pending = null;
    }

    payload(groove){
      const checked = importGroove(
        { app: "drumbeat", type: "groove", v: 2, groove: groove },
        { now: Date.now(), maxBytes: LIMITS.grooveBytes }
      );
      if(!checked.ok) return checked;
      return {
        ok: true,
        payload: { app: "drumbeat", type: "groove", v: 2, groove: checked.groove }
      };
    }

    makeLink(groove, baseUrl){
      const built = this.payload(groove);
      if(!built.ok) return built;
      let base = baseUrl;
      if(!base){
        if(typeof location === "undefined" || location.protocol === "file:"){
          return { ok: false, reason: "공유 링크는 로컬 서버나 배포 주소에서 만들어 주세요" };
        }
        base = location.origin + location.pathname;
      }
      const link = String(base).split("#")[0] + "#g=" + encodeShare(built.payload);
      if(link.length > 2000){
        return { ok: false, reason: "링크가 너무 길어요. 파일로 공유해 주세요" };
      }
      return { ok: true, url: link, payload: built.payload };
    }

    readHash(hashValue){
      const hash = String(hashValue == null
        ? (typeof location !== "undefined" ? location.hash : "")
        : hashValue);
      if(!hash.startsWith("#g=")) return { ok: false, empty: true, reason: "공유된 그루브가 없어요" };
      try{
        const envelope = decodeShare(hash.slice(3));
        const checked = importGroove(envelope, {
          now: Date.now(),
          maxBytes: LIMITS.grooveBytes
        });
        if(!checked.ok) return checked;
        this.pending = {
          groove: checked.groove,
          envelope: envelope,
          hash: hash
        };
        return { ok: true, groove: clone(checked.groove, null), payload: clone(envelope, null) };
      }catch(error){
        return { ok: false, reason: "공유 링크의 그루브를 읽을 수 없어요" };
      }
    }

    consumeHash(options){
      const clear = !options || options.clear !== false;
      const result = this.readHash();
      if(result.ok && clear) this.clearHash();
      return result;
    }

    clearHash(){
      if(typeof history !== "undefined" && typeof location !== "undefined"){
        try{ history.replaceState(null, document.title, location.pathname + location.search); }
        catch(error){}
      }
    }

    accept(){
      if(!this.pending) return { ok: false, reason: "저장할 공유 그루브가 없어요" };
      const result = this.io.userGrooves.add(this.pending.envelope);
      if(result.ok){
        this.pending = null;
        this.clearHash();
      }
      return result;
    }

    dismiss(){
      this.pending = null;
      this.clearHash();
      return { ok: true };
    }
  }

  /* ================================================================
     Backup and restore — 덮어쓰기 직전 상태를 5분 보관
     ================================================================ */

  class BackupIO {
    constructor(io){
      this.io = io;
      this.progress = io.progress;
      this.undoState = null;
      this.undoTimer = null;
    }

    create(){
      const data = this._data();
      const backup = createBackup(data, Date.now());
      backup.data.trainerRecords = clone(data.trainerRecords, {});
      return backup;
    }

    export(){
      const backup = this.create();
      return Object.assign(
        { ok: true },
        makeFileResult("드럼비트_백업_" + dayKey(backup.createdAt) + ".json", backup)
      );
    }

    validate(input){
      const base = validateBackup(input, { maxBytes: LIMITS.backupBytes });
      if(!base.ok) return base;
      let raw;
      try{ raw = typeof input === "string" ? JSON.parse(input) : input; }
      catch(error){ return { ok: false, reason: "백업 JSON 파일을 읽을 수 없어요" }; }
      const trainer = raw && raw.data && raw.data.trainerRecords;
      if(trainer != null && !isObject(trainer)){
        return { ok: false, reason: "trainerRecords 데이터가 올바르지 않아요" };
      }
      if(base.data.patterns.length > LIMITS.patterns){
        return { ok: false, reason: "백업의 패턴이 50개를 넘어요" };
      }
      if(base.data.userGrooves.length > LIMITS.userGrooves){
        return { ok: false, reason: "백업의 내 그루브가 100개를 넘어요" };
      }
      if(base.data.sessions.length > 10000){
        return { ok: false, reason: "백업의 연습 로그가 너무 많아요" };
      }
      const patterns = [];
      for(let index = 0; index < base.data.patterns.length; index++){
        const source = base.data.patterns[index];
        const checked = importPattern(
          { app: "drumbeat", type: "pattern", v: 2, pattern: source },
          { now: Date.now(), maxBytes: LIMITS.patternBytes }
        );
        if(!checked.ok){
          return {
            ok: false,
            reason: String(index + 1) + "번째 패턴이 올바르지 않아요 — " + checked.reason
          };
        }
        checked.pattern.id = typeof source.id === "string" && source.id
          ? source.id : uniqueId("pat_", patterns);
        checked.pattern.createdAt = Number.isFinite(source.createdAt)
          ? source.createdAt : checked.pattern.createdAt;
        checked.pattern.updatedAt = Number.isFinite(source.updatedAt)
          ? source.updatedAt : checked.pattern.updatedAt;
        patterns.push(checked.pattern);
      }
      const grooves = [];
      for(let index = 0; index < base.data.userGrooves.length; index++){
        const source = base.data.userGrooves[index];
        const checked = importGroove(
          { app: "drumbeat", type: "groove", v: 2, groove: source },
          { now: Date.now(), maxBytes: LIMITS.grooveBytes }
        );
        if(!checked.ok){
          return {
            ok: false,
            reason: String(index + 1) + "번째 내 그루브가 올바르지 않아요 — " + checked.reason
          };
        }
        checked.groove.id = typeof source.id === "string" && source.id
          ? source.id : uniqueId("user-", grooves);
        grooves.push(checked.groove);
      }
      for(let index = 0; index < base.data.sessions.length; index++){
        const session = base.data.sessions[index];
        if(!isObject(session) || !Number.isFinite(session.ts) || !Number.isFinite(session.durationSec)){
          return { ok: false, reason: String(index + 1) + "번째 연습 로그가 올바르지 않아요" };
        }
      }
      base.data.settings = mergeSettings(base.data.settings);
      base.data.patterns = patterns;
      base.data.userGrooves = grooves;
      base.data.midi = normalizeMidiConfig(base.data.midi);
      base.data.trainerRecords = clone(trainer, {});
      base.backup.data = clone(base.data, {});
      base.counts = Object.assign({}, base.counts, {
        trainerRecords: Object.keys(base.data.trainerRecords).length
      });
      return base;
    }

    preview(input){
      const checked = this.validate(input);
      if(!checked.ok) return checked;
      return { ok: true, counts: checked.counts, createdAt: checked.backup.createdAt };
    }

    restore(input){
      const checked = input && input.ok && input.data ? input : this.validate(input);
      if(!checked.ok) return checked;
      const previous = this.create();
      const restored = restoreBackupData(this.progress.storage, checked, IO_KEYS);
      if(!restored.ok) return restored;
      if(!this.progress.storage.set(IO_KEYS.trainerRecords, checked.data.trainerRecords || {})){
        const rollback = restoreBackupData(this.progress.storage, previous, IO_KEYS);
        const trainerRolledBack = this.progress.storage.set(IO_KEYS.trainerRecords, previous.data.trainerRecords || {});
        return { ok: false, reason: rollback.ok && trainerRolledBack
          ? "템포 달성 기록을 저장하지 못해 이전 데이터로 되돌렸어요"
          : "템포 달성 기록을 저장하지 못했고 이전 데이터도 완전히 되돌리지 못했어요" };
      }
      this._reloadProgress();
      clearTimeout(this.undoTimer);
      this.undoState = {
        backup: previous,
        expiresAt: Date.now() + LIMITS.backupUndoMs
      };
      this.undoTimer = setTimeout(() => { this.undoState = null; }, LIMITS.backupUndoMs);
      emit("drumbeat:backup-restored", { counts: checked.counts, undoUntil: this.undoState.expiresAt });
      return {
        ok: true,
        counts: checked.counts,
        undoUntil: this.undoState.expiresAt
      };
    }

    undo(){
      const state = this.undoState;
      if(!state || Date.now() > state.expiresAt){
        this.undoState = null;
        return { ok: false, reason: "복원을 되돌릴 수 있는 5분이 지났어요" };
      }
      const checked = this.validate(state.backup);
      if(!checked.ok) return checked;
      const current = this.create();
      const restored = restoreBackupData(this.progress.storage, checked, IO_KEYS);
      if(!restored.ok) return restored;
      if(!this.progress.storage.set(IO_KEYS.trainerRecords, checked.data.trainerRecords || {})){
        const rollback = restoreBackupData(this.progress.storage, current, IO_KEYS);
        const trainerRolledBack = this.progress.storage.set(IO_KEYS.trainerRecords, current.data.trainerRecords || {});
        return { ok: false, reason: rollback.ok && trainerRolledBack
          ? "이전 데이터를 되돌리지 못해 현재 데이터로 복구했어요"
          : "이전 데이터를 되돌리지 못했고 현재 데이터도 완전히 복구하지 못했어요" };
      }
      this._reloadProgress();
      clearTimeout(this.undoTimer);
      this.undoState = null;
      emit("drumbeat:backup-undone", {});
      return { ok: true };
    }

    canUndo(){
      return Boolean(this.undoState && Date.now() <= this.undoState.expiresAt);
    }

    reset(field){
      if(field === "trainerRecords"){
        const previous = clone(this.progress.trainerRecords, {});
        if(!this.progress.storage.set(IO_KEYS.trainerRecords, {})){
          return { ok: false, reason: "템포 달성 기록을 초기화하지 못했어요" };
        }
        this.progress.trainerRecords = {};
        return { ok: true, previous: previous };
      }
      if(field === "sessions") return this.io.sessions.clear();
      const result = resetStoredSection(this.progress.storage, field, IO_KEYS);
      if(result.ok) this._reloadField(field);
      return result;
    }

    async importFile(file){
      if(!file || typeof file.text !== "function"){
        return { ok: false, reason: "백업 파일을 읽을 수 없어요" };
      }
      if(Number(file.size) > LIMITS.backupBytes){
        return { ok: false, reason: "백업 파일 크기가 너무 커요" };
      }
      try{ return this.validate(await file.text()); }
      catch(error){ return { ok: false, reason: "백업 파일을 읽을 수 없어요" }; }
    }

    _data(){
      return {
        settings: clone(this.progress.settings, {}),
        records: clone(this.progress.records, {}),
        patterns: clone(this.progress.patterns, []),
        userGrooves: clone(this.progress.userGrooves, []),
        sessions: clone(this.progress.sessions, []),
        midi: clone(this.progress.midi, {}),
        trainerRecords: clone(this.progress.trainerRecords, {})
      };
    }

    _reloadField(field){
      const arrayField = ["patterns", "userGrooves", "sessions"].includes(field);
      this.progress[field] = this.progress.storage.get(IO_KEYS[field], arrayField ? [] : {});
      if(field === "settings") this.progress.settings = mergeSettings(this.progress.settings);
      if(field === "midi"){
        this.progress.midi = normalizeMidiConfig(this.progress.midi);
        this.io.midi.config = this.progress.midi;
      }
      if(field === "sessions") this.io.sessions.reload();
      if(field === "userGrooves") this.io.syncLibrary();
    }

    _reloadProgress(){
      const progress = this.progress;
      progress.settings = mergeSettings(progress.storage.get(IO_KEYS.settings, {}));
      progress.records = progress.storage.get(IO_KEYS.records, {});
      progress.patterns = progress.storage.get(IO_KEYS.patterns, []);
      progress.userGrooves = progress.storage.get(IO_KEYS.userGrooves, []);
      progress.sessions = progress.storage.get(IO_KEYS.sessions, []);
      progress.midi = normalizeMidiConfig(progress.storage.get(IO_KEYS.midi, {}));
      progress.trainerRecords = progress.storage.get(IO_KEYS.trainerRecords, {});
      this.io.patterns = new PatternRepository(progress);
      this.io.userGrooves = new UserGrooveRepository(progress);
      this.io.sessions.progress = progress;
      this.io.sessions.reload();
      this.io.midi.progress = progress;
      this.io.midi.config = progress.midi;
      App.sessions = this.io.sessions;
      App.midi = this.io.midi;
      this.io.syncLibrary();
    }
  }

  /* ================================================================
     Service Worker — HTTP(S)에서만 등록, UI는 이벤트를 표시한다
     ================================================================ */

  class ServiceWorkerIO {
    constructor(io){
      this.io = io;
      this.registration = null;
      this.updateAvailable = false;
      this.registerPromise = null;
    }

    supported(){
      return Boolean(
        typeof navigator !== "undefined" &&
        "serviceWorker" in navigator &&
        typeof location !== "undefined" &&
        (location.protocol === "http:" || location.protocol === "https:")
      );
    }

    register(){
      if(!this.supported()){
        return Promise.resolve({ ok: false, skipped: true, reason: "Service Worker를 사용할 수 없는 실행 방식이에요" });
      }
      if(this.registerPromise) return this.registerPromise;
      this.registerPromise = navigator.serviceWorker.register("./sw.js").then(registration => {
        this.registration = registration;
        if(registration.waiting) this._announce(registration);
        registration.addEventListener("updatefound", () => {
          const worker = registration.installing;
          if(!worker) return;
          worker.addEventListener("statechange", () => {
            if(worker.state === "installed" && navigator.serviceWorker.controller){
              this._announce(registration);
            }
          });
        });
        return { ok: true, registration: registration };
      }).catch(error => {
        this.registerPromise = null;
        return { ok: false, reason: "오프라인 기능을 준비하지 못했어요", error: error };
      });
      return this.registerPromise;
    }

    check(){
      if(!this.registration) return this.register();
      return this.registration.update()
        .then(() => ({ ok: true, registration: this.registration }))
        .catch(error => ({ ok: false, reason: "새 버전을 확인하지 못했어요", error: error }));
    }

    refresh(){
      if(typeof location !== "undefined") location.reload();
    }

    _announce(registration){
      if(this.updateAvailable) return;
      this.updateAvailable = true;
      const detail = {
        registration: registration,
        message: "새 버전이 준비됐어요 · 새로고침",
        refresh: () => this.refresh()
      };
      this.io.updateAvailable = detail;
      emit("drumbeat:sw-update", detail);
    }
  }

  /* ================================================================
     App.io facade
     ================================================================ */

  class DrumBeatIO {
    constructor(progress, storageInfo){
      this.progress = progress;
      this.storage = progress.storage;
      this.backend = storageInfo.backend;
      this.persistent = storageInfo.persistent;
      this.notices = storageInfo.notices;
      this.limits = LIMITS;
      this.keys = IO_KEYS;
      this.pendingReturnMessage = "";
      this.pendingSharedGroove = null;
      this.updateAvailable = null;
      this._builtInSources = clone(
        typeof GROOVES !== "undefined" && Array.isArray(GROOVES) ? GROOVES : [],
        []
      );
      this._builtInGrooves = null;
      this._builtInIds = new Set();
      this.patterns = new PatternRepository(progress);
      this.userGrooves = new UserGrooveRepository(progress);
      this.sessions = new SessionLog(progress);
      this.midi = new MidiInput(progress);
      this.share = new ShareIO(this);
      this.backup = new BackupIO(this);
      this.serviceWorker = new ServiceWorkerIO(this);
    }

    syncLibrary(){
      const library = App && App.library;
      const userSources = Array.isArray(this.progress.userGrooves)
        ? this.progress.userGrooves : [];
      if(!library || !Array.isArray(library.list)){
        return {
          ok: false,
          pending: true,
          builtInCount: this._builtInSources.length,
          userCount: userSources.length
        };
      }

      const normalize = source => {
        const copy = clone(source, null);
        if(!copy) return null;
        if(typeof library._normalize !== "function") return copy;
        try{ return library._normalize(copy); }
        catch(error){
          console.warn("[그루브] 라이브러리 항목을 구성하지 못했어요", error);
          return null;
        }
      };

      if(!Array.isArray(this._builtInGrooves)){
        const builtIns = [];
        const builtInIds = new Set();
        for(const source of this._builtInSources){
          const groove = normalize(source);
          if(!groove || typeof groove.id !== "string" || !groove.id || builtInIds.has(groove.id)) continue;
          builtInIds.add(groove.id);
          builtIns.push(groove);
        }
        this._builtInGrooves = builtIns;
        this._builtInIds = builtInIds;
      }

      const list = [];
      const ids = new Set();
      for(const source of this._builtInGrooves){
        const groove = clone(source, null);
        if(!groove || ids.has(groove.id)) continue;
        ids.add(groove.id);
        list.push(groove);
      }

      let userCount = 0;
      let skippedUserCount = 0;
      for(const source of userSources){
        const groove = normalize(source);
        if(!groove || typeof groove.id !== "string" || !groove.id || ids.has(groove.id)){
          skippedUserCount++;
          continue;
        }
        ids.add(groove.id);
        list.push(groove);
        userCount++;
      }

      library.list = list;
      const detail = {
        builtInCount: this._builtInGrooves.length,
        userCount: userCount,
        totalCount: list.length,
        skippedUserCount: skippedUserCount
      };
      emit("drumbeat:library-sync", detail);
      return Object.assign({ ok: true }, detail);
    }

    saveAll(){
      const progress = this.progress;
      return [
        progress.saveMeta(),
        progress.saveSettings(),
        progress.saveRecords(),
        progress.savePatterns(),
        progress.saveUserGrooves(),
        progress.saveSessions(),
        progress.saveMidi(),
        progress.saveTrainerRecords()
      ].every(Boolean);
    }

    consumeNotices(){
      const notices = this.notices.splice(0);
      return clone(notices, []);
    }

    queueReturnNotice(message){
      this.pendingReturnMessage = String(message || "");
    }

    consumeReturnNotice(){
      const message = this.pendingReturnMessage;
      this.pendingReturnMessage = "";
      return message;
    }
  }

  /* ================================================================
     ProgressManager v2 constructor/prototype patch
     ================================================================ */

  const LegacyProgressManager = ProgressManager;

  class ProgressManagerV2 extends LegacyProgressManager {
    constructor(){
      super();
      const legacy = {
        settings: clone(this.settings, {}),
        records: clone(this.records, {}),
        patterns: clone(this.patterns, [])
      };
      const storageInfo = createStorageFacade();
      this.storage = storageInfo.storage;
      this.storageBackend = storageInfo.backend;
      this.storagePersistent = storageInfo.persistent;
      try{
        migrateV1toV2(this.storage, {
          v1: DRUM_STORE_V1_KEYS,
          v2: DRUM_STORE_KEYS,
          now: Date.now()
        });
      }catch(error){
        storageInfo.notices.push({
          code: "migration-failed",
          message: "이전 버전 데이터를 옮기지 못했어요",
          error: error
        });
      }
      this.meta = this.storage.get(IO_KEYS.meta, { schema: 2 });
      if(!isObject(this.meta)) this.meta = { schema: 2 };
      const storedSettings = this.storage.get(IO_KEYS.settings, null);
      this.settings = mergeSettings(storedSettings || legacy.settings);
      this.records = this.storage.get(IO_KEYS.records, legacy.records);
      if(!isObject(this.records)) this.records = {};
      this.patterns = this.storage.get(IO_KEYS.patterns, legacy.patterns);
      if(!Array.isArray(this.patterns)) this.patterns = [];
      this.userGrooves = this.storage.get(IO_KEYS.userGrooves, []);
      if(!Array.isArray(this.userGrooves)) this.userGrooves = [];
      this.sessions = this.storage.get(IO_KEYS.sessions, []);
      if(!Array.isArray(this.sessions)) this.sessions = [];
      this.midi = normalizeMidiConfig(this.storage.get(IO_KEYS.midi, {}));
      this.trainerRecords = this.storage.get(IO_KEYS.trainerRecords, {});
      if(!isObject(this.trainerRecords)) this.trainerRecords = {};
      this.saveMeta();
      this.saveSettings();
      this.saveRecords();
      this.saveMidi();
      this.saveTrainerRecords();
      App.io = new DrumBeatIO(this, storageInfo);
      App.sessions = App.io.sessions;
      App.midi = App.io.midi;
      if(!storageInfo.persistent){
        emit("drumbeat:io-notice", storageInfo.notices[0]);
      }
    }

    saveMeta(){
      return this.storage.set(IO_KEYS.meta, this.meta);
    }

    saveSettings(){
      this.settings = mergeSettings(this.settings);
      return this.storage.set(IO_KEYS.settings, this.settings);
    }

    saveRecords(){
      return this.storage.set(IO_KEYS.records, this.records);
    }

    savePatterns(){
      return this.storage.set(IO_KEYS.patterns, this.patterns);
    }

    saveUserGrooves(){
      return this.storage.set(IO_KEYS.userGrooves, this.userGrooves);
    }

    saveSessions(){
      return this.storage.set(IO_KEYS.sessions, this.sessions);
    }

    saveMidi(){
      this.midi = normalizeMidiConfig(this.midi);
      if(App.midi && App.midi.progress === this) App.midi.config = this.midi;
      return this.storage.set(IO_KEYS.midi, this.midi);
    }

    saveTrainerRecords(){
      return this.storage.set(IO_KEYS.trainerRecords, this.trainerRecords);
    }

    updateRecord(grooveId, result){
      const res = result || {};
      const previous = this.records[grooveId];
      const score = finite(res.score, 0);
      const combo = finite(res.maxCombo, finite(res.combo, 0));
      const accuracy = finite(res.acc, finite(res.accuracy, 0));
      const grade = typeof res.grade === "string" ? res.grade : "D";
      const isNew = !previous || score > finite(previous.score, 0);
      this.records[grooveId] = Object.assign({}, isObject(previous) ? previous : {}, {
        score: Math.max(finite(previous && previous.score, 0), score),
        combo: Math.max(finite(previous && previous.combo, 0), combo),
        acc: Math.max(finite(previous && previous.acc, 0), accuracy),
        precision: Math.max(finite(previous && previous.precision, 0), finite(res.precision, 0)),
        grade: !previous || this._gradeRank(grade) > this._gradeRank(previous.grade) ? grade : previous.grade,
        plays: finite(previous && previous.plays, 0) + 1,
        last: Date.now()
      });
      this.saveRecords();
      return isNew;
    }

    updateTrainerRecord(grooveId, value){
      const previous = this.trainerRecords[grooveId];
      const speed = finite(value && value.speed, finite(value, 0));
      const maxSpeed = Math.max(
        finite(previous && (previous.maxSpeed || previous.speed), 0),
        speed
      );
      this.trainerRecords[grooveId] = Object.assign({}, isObject(previous) ? previous : {}, isObject(value) ? value : {}, {
        maxSpeed: maxSpeed,
        updatedAt: Date.now()
      });
      this.saveTrainerRecords();
      return clone(this.trainerRecords[grooveId], null);
    }

    savePattern(events, durMs, metadata){
      const result = App.io && App.io.progress === this
        ? App.io.patterns.add(events, durMs, metadata)
        : { ok: false, reason: "패턴 보관함을 준비하지 못했어요" };
      this.lastSaveError = result.ok ? "" : result.reason || "패턴을 저장하지 못했어요";
      this.lastSaveCode = result.ok ? "" : result.code || "save-failed";
      return result.ok ? result.pattern.name : null;
    }

    renamePattern(idOrIndex, name){
      return App.io && App.io.progress === this
        ? App.io.patterns.rename(idOrIndex, name)
        : { ok: false, reason: "패턴 보관함을 준비하지 못했어요" };
    }

    deletePattern(idOrIndex){
      return App.io && App.io.progress === this
        ? App.io.patterns.remove(idOrIndex)
        : { ok: false, reason: "패턴 보관함을 준비하지 못했어요" };
    }

    undoPatternDelete(){
      return App.io && App.io.progress === this
        ? App.io.patterns.undoDelete()
        : { ok: false, reason: "되돌릴 패턴을 찾을 수 없어요" };
    }

    get patternUndo(){
      if(!App.io || App.io.progress !== this || !App.io.patterns.deleted) return null;
      return Date.now() <= App.io.patterns.deleted.expiresAt
        ? clone(App.io.patterns.deleted, null)
        : null;
    }

    importPattern(input, sizeBytes){
      if(Number(sizeBytes) > LIMITS.patternBytes){
        return { ok: false, reason: "파일 크기가 너무 커요" };
      }
      return App.io && App.io.progress === this
        ? App.io.patterns.import(input)
        : { ok: false, reason: "패턴 보관함을 준비하지 못했어요" };
    }

    saveUserGroove(groove){
      if(!App.io || App.io.progress !== this){
        this.lastSaveError = "내 그루브 보관함을 준비하지 못했어요";
        this.lastSaveCode = "save-failed";
        return null;
      }
      const existing = groove && groove.id
        ? this.userGrooves.find(item => item.id === groove.id)
        : null;
      const result = existing
        ? App.io.userGrooves.update(existing.id, groove)
        : App.io.userGrooves.add(groove);
      this.lastSaveError = result.ok ? "" : result.reason || "그루브를 저장하지 못했어요";
      this.lastSaveCode = result.ok ? "" : result.code || "save-failed";
      return result.ok ? result.groove : null;
    }

    deleteUserGroove(idOrIndex){
      return App.io && App.io.progress === this
        ? App.io.userGrooves.remove(idOrIndex)
        : { ok: false, reason: "내 그루브 보관함을 준비하지 못했어요" };
    }

    deletePatterns(){
      return App.io && App.io.progress === this
        ? App.io.patterns.clear().ok
        : false;
    }

    resetAll(){
      this.records = {};
      return this.saveRecords();
    }

    hasV1(){
      return Object.values(DRUM_STORE_V1_KEYS).some(key => this.storage.get(key, null) != null);
    }

    deleteV1(){
      return Object.values(DRUM_STORE_V1_KEYS)
        .map(key => this.storage.remove(key))
        .every(Boolean);
    }

    resetSection(field){
      if(!App.io || App.io.progress !== this){
        return { ok: false, reason: "저장 기능을 준비하지 못했어요" };
      }
      if(field === "patterns") return App.io.patterns.clear();
      if(field === "userGrooves") return App.io.userGrooves.clear();
      if(field === "sessions") return App.io.sessions.clear();
      return App.io.backup.reset(field);
    }

    createBackup(){
      return App.io && App.io.progress === this ? App.io.backup.create() : null;
    }

    restoreBackup(data){
      if(!App.io || App.io.progress !== this){
        return { ok: false, reason: "백업 기능을 준비하지 못했어요" };
      }
      const payload = data && data.app === "drumbeat"
        ? data
        : {
            app: "drumbeat",
            type: "backup",
            v: 2,
            createdAt: Date.now(),
            data: Object.assign({}, isObject(data) ? data : {}, {
              trainerRecords: data && data.trainerRecords != null
                ? data.trainerRecords : this.trainerRecords
            })
          };
      return App.io.backup.restore(payload);
    }

    undoBackupRestore(){
      return App.io && App.io.progress === this
        ? App.io.backup.undo()
        : { ok: false, reason: "되돌릴 백업 복원이 없어요" };
    }
  }

  ProgressManager = ProgressManagerV2;

  App.IO = Object.freeze({
    LIMITS: LIMITS,
    KEYS: IO_KEYS,
    defaultSettings: defaultSettings,
    mergeSettings: mergeSettings,
    normalizeMidiConfig: normalizeMidiConfig,
    PatternRepository: PatternRepository,
    UserGrooveRepository: UserGrooveRepository,
    SessionLog: SessionLog,
    MidiInput: MidiInput,
    ShareIO: ShareIO,
    BackupIO: BackupIO,
    ServiceWorkerIO: ServiceWorkerIO,
    DrumBeatIO: DrumBeatIO
  });
  window.MidiInput = MidiInput;

  /* ================================================================
     Page lifecycle safety
     ================================================================ */

  function stopForBackground(event){
    if(event.type === "visibilitychange" && !document.hidden) return;
    if(!App.state) return;
    const state = App.state.current;
    if(state === "gamePlaying"){
      App.state.set(APP_STATES && APP_STATES.PAUSED || "paused");
      return;
    }
    if(state === "gameCountdown"){
      if(App.countdown && typeof App.countdown.cancel === "function") App.countdown.cancel();
      if(App.metronome && typeof App.metronome.stop === "function") App.metronome.stop();
      if(App.guidePlayer && typeof App.guidePlayer.stop === "function") App.guidePlayer.stop();
      if(Object.prototype.hasOwnProperty.call(App, "cd")) App.cd = null;
      App.state.set(APP_STATES && APP_STATES.GROOVE_SELECT || "grooveSelect", { purpose: "game" });
      return;
    }
    if(state === "grooveGuide" && App.guide && App.guide.mode !== "idle"){
      if(typeof App.guide.stopAll === "function") App.guide.stopAll();
      if(App.io) App.io.queueReturnNotice("탭을 벗어나 연습을 멈췄어요");
      return;
    }
    if(state === "freeplay"){
      const recorder = App.recorder;
      const metronomeOn = App.metronome && App.metronome.isOn;
      const active = metronomeOn || recorder && (recorder.playing || recorder.recording);
      if(!active) return;
      if(recorder && recorder.recording && typeof recorder.stopRecord === "function") recorder.stopRecord();
      if(recorder && typeof recorder.stopLoop === "function") recorder.stopLoop();
      if(App.metronome && typeof App.metronome.stop === "function") App.metronome.stop();
      if(App.ui && typeof App.ui.syncMetroButton === "function") App.ui.syncMetroButton();
      if(App.io) App.io.queueReturnNotice("백그라운드에서 재생을 멈췄어요");
    }
  }

  function announceReturn(){
    if(document.hidden || !App.io) return;
    const message = App.io.consumeReturnNotice();
    if(message) emit("drumbeat:return-notice", { message: message });
  }

  document.addEventListener("visibilitychange", stopForBackground);
  document.addEventListener("visibilitychange", announceReturn);
  window.addEventListener("pagehide", stopForBackground);

  document.addEventListener("DOMContentLoaded", () => {
    setTimeout(() => {
      if(!App.io) return;
      App.io.syncLibrary();
      const shared = App.io.share.readHash();
      if(shared.ok){
        App.io.pendingSharedGroove = shared;
        emit("drumbeat:shared-groove", shared);
      }else if(!shared.empty){
        emit("drumbeat:shared-groove-error", shared);
      }
    }, 0);
  });

  // Previously installed workers update to /sw.js and remove only the
  // drumbeat cache. A new visitor must never install an offline app shell.
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.getRegistration("./")
      .then(registration => registration?.update())
      .catch(() => { /* Updates are retried by the browser. */ });
  }
})();
