"use strict";

/* global CONFIG, KIT, PIECE_IDS, GROOVES, DIFF_TIERS, toast */

/* ================================================================
   Pure helpers — 판정·스케줄·변환·저장 데이터 계산
   DOM이나 AudioContext가 필요한 작업은 호출자가 담당한다.
   ================================================================ */

const GRADE_ORDER = ["D", "C", "B", "A", "S"];

function minGrade(a, b){
  const ai = GRADE_ORDER.indexOf(a), bi = GRADE_ORDER.indexOf(b);
  if(ai < 0) return b;
  if(bi < 0) return a;
  return GRADE_ORDER[Math.min(ai, bi)];
}

function gradeFromAcc(acc){
  const grades = (typeof CONFIG !== "undefined" && Array.isArray(CONFIG.grades))
    ? CONFIG.grades : [[95, "S"], [88, "A"], [75, "B"], [60, "C"], [0, "D"]];
  for(const [minimum, grade] of grades) if(acc >= minimum) return grade;
  return "D";
}

function computeWindows(ioiMs, mult = 1){
  const base = (typeof CONFIG !== "undefined" && CONFIG.windows)
    ? CONFIG.windows : { perfect: 60, great: 120, good: 180 };
  const caps = (typeof CONFIG !== "undefined" && CONFIG.windowCaps)
    ? CONFIG.windowCaps
    : { goodRatio: 0.45, greatRatio: 0.30, perfectRatio: 0.20, perfectFloorMs: 35 };
  const scale = Number.isFinite(mult) && mult > 0 ? mult : 1;
  const ioi = Number.isFinite(ioiMs) && ioiMs > 0 ? ioiMs : Infinity;
  const good = Math.min(base.good * scale, caps.goodRatio * ioi);
  const great = Math.min(base.great * scale, caps.greatRatio * ioi, good);
  const perfect = Math.min(
    base.perfect * scale,
    Math.max(caps.perfectFloorMs, caps.perfectRatio * ioi),
    great
  );
  return { perfect, great, good };
}

function _downgradeJudgment(judgment){
  if(judgment === "perfect") return "great";
  if(judgment === "great") return "good";
  return judgment;
}

class JudgeEngine {
  constructor(notes, {
    mult = 1,
    activeFromMs = -Infinity,
    strict = true,
    scoreArticulation = false,
    scoreDynamics = false,
    dyn = { ghostMax: 45, accentMin: 100 }
  } = {}){
    this.notes = Array.isArray(notes) ? notes : [];
    this.notes.sort((a, b) => a.timeMs - b.timeMs);
    this.mult = mult;
    this.activeFromMs = activeFromMs;
    this.strict = strict;
    this.scoreArticulation = scoreArticulation;
    this.scoreDynamics = scoreDynamics;
    this.dyn = dyn;
    this.stats = {
      perfect: 0, great: 0, good: 0, miss: 0,
      wrong: 0, extra: 0, artMismatch: 0, dynMiss: 0
    };
    this.combo = 0;
    this.maxCombo = 0;
    this.score = 0;
    this.perPiece = {};
    this.assignWindows(mult);
  }

  assignWindows(mult = this.mult){
    this.mult = mult;
    const byPiece = {};
    for(const note of this.notes) (byPiece[note.pieceId] ||= []).push(note);
    for(const list of Object.values(byPiece)){
      list.sort((a, b) => a.timeMs - b.timeMs);
      for(let i = 0; i < list.length; i++){
        const prev = i > 0 ? list[i].timeMs - list[i - 1].timeMs : Infinity;
        const next = i < list.length - 1 ? list[i + 1].timeMs - list[i].timeMs : Infinity;
        list[i].win = computeWindows(Math.min(prev, next), mult);
      }
    }
    this.maxGood = this.notes.reduce((max, note) => Math.max(max, note.win.good), 0);
    return this;
  }

  appendNotes(notes, mult = this.mult){
    if(!Array.isArray(notes) || notes.length === 0) return this;
    this.notes.push(...notes);
    this.notes.sort((a, b) => a.timeMs - b.timeMs);
    return this.assignWindows(mult);
  }

  hit(pieceId, tMs, {
    open = false,
    velocity = null,
    source = "key",
    scoreArticulation = this.scoreArticulation,
    scoreDynamics = this.scoreDynamics,
    dyn = this.dyn
  } = {}){
    if(tMs < this.activeFromMs) return { kind: "inactive" };

    let best = null, bestAbs = Infinity;
    for(const note of this.notes){
      if(note.timeMs - tMs > this.maxGood) break;
      if(note.judged || note.pieceId !== pieceId) continue;
      const delta = Math.abs(tMs - note.timeMs);
      if(delta <= note.win.good && delta < bestAbs){
        best = note;
        bestAbs = delta;
      }
    }

    if(best){
      let judgment = bestAbs <= best.win.perfect
        ? "perfect" : bestAbs <= best.win.great ? "great" : "good";
      const messages = [];
      const artMismatch = Boolean(best.open) !== Boolean(open);
      if(artMismatch){
        best.artMismatch = true;
        this.stats.artMismatch++;
        if(scoreArticulation) judgment = _downgradeJudgment(judgment);
      }

      let dynMismatch = false;
      if(scoreDynamics && source === "midi" && Number.isFinite(velocity)){
        const actual = dynClass(velocity, dyn);
        if(best.ghost && actual !== "ghost"){
          dynMismatch = true;
          messages.push("고스트는 더 약하게");
        }else if(best.accent && actual !== "accent"){
          dynMismatch = true;
          messages.push("악센트는 더 세게");
        }
        if(dynMismatch){
          best.dynMismatch = true;
          this.stats.dynMiss++;
          judgment = _downgradeJudgment(judgment);
        }
      }

      best.judged = true;
      best.judgment = judgment;
      best.deltaMs = tMs - best.timeMs;
      this._apply(judgment, pieceId);
      return {
        kind: "note", note: best, judgment, deltaMs: best.deltaMs,
        artMismatch, dynMismatch, message: messages.join(" · ")
      };
    }

    const samePieceNear = this.notes.some(note =>
      note.pieceId === pieceId &&
      Math.abs(tMs - note.timeMs) <= Math.max(2 * note.win.good, 120)
    );
    const kind = samePieceNear ? "extra" : "wrong";
    this.stats[kind]++;
    if(kind === "wrong" && this.strict) this.combo = 0;
    return { kind };
  }

  expire(tMs){
    const expired = [];
    for(const note of this.notes){
      if(note.timeMs - tMs > this.maxGood) break;
      if(!note.judged && tMs - note.timeMs > note.win.good){
        note.judged = true;
        note.judgment = "miss";
        this._apply("miss", note.pieceId);
        expired.push(note);
      }
    }
    return expired;
  }

  _apply(judgment, pieceId){
    this.stats[judgment]++;
    const perPiece = (this.perPiece[pieceId] ||= { total: 0, hit: 0 });
    perPiece.total++;
    if(judgment === "miss"){
      this.combo = 0;
      return;
    }
    perPiece.hit++;
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    const scores = (typeof CONFIG !== "undefined" && CONFIG.scores)
      ? CONFIG.scores : { perfect: 100, great: 70, good: 40 };
    this.score += Math.round(scores[judgment] * (1 + Math.min(this.combo, 50) * 0.01));
  }

  accuracy(){
    const s = this.stats;
    const judged = s.perfect + s.great + s.good + s.miss;
    return judged
      ? Math.round((s.perfect + s.great * 0.7 + s.good * 0.4) / judged * 1000) / 10
      : 100;
  }

  precision(){
    const s = this.stats;
    const hits = s.perfect + s.great + s.good;
    const all = hits + s.wrong + s.extra;
    return all ? hits / all : 1;
  }

  grade(){
    let grade = gradeFromAcc(this.accuracy());
    const cap = (typeof CONFIG !== "undefined" && CONFIG.precisionCap)
      ? CONFIG.precisionCap : { threshold: 0.80, maxGrade: "B" };
    if(this.precision() < cap.threshold) grade = minGrade(grade, cap.maxGrade);
    return grade;
  }

  result(){
    return {
      score: this.score,
      maxCombo: this.maxCombo,
      acc: this.accuracy(),
      precision: this.precision(),
      grade: this.grade(),
      counts: { ...this.stats },
      perPiece: _pureClone(this.perPiece),
      total: this.notes.length
    };
  }
}

/* ================================================================
   Timing plans
   ================================================================ */

function planCountIn(nowSec, bpm, beats = 4, leadSec = 0.2){
  const spb = 60 / bpm;
  const countStart = nowSec + leadSec;
  return { spb, beats, countStart, gridStart: countStart + beats * spb };
}

function estimateOffset(errorsMs, { minValid = 10, madLimit = 60 } = {}){
  const valid = (Array.isArray(errorsMs) ? errorsMs : []).filter(Number.isFinite);
  const median = values => {
    const sorted = [...values].sort((a, b) => a - b), middle = sorted.length >> 1;
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  };
  if(valid.length < minValid){
    return { ok: false, reason: "탭 횟수가 부족해요", used: valid.length };
  }
  const firstMedian = median(valid);
  const kept = valid.filter(error => Math.abs(error - firstMedian) <= madLimit);
  if(kept.length < minValid){
    return { ok: false, reason: "탭 간격이 너무 들쭉날쭉해요", used: kept.length };
  }
  const meanErrorMs = Math.round(median(kept));
  return {
    ok: true,
    meanErrorMs,
    used: kept.length,
    rejected: valid.length - kept.length,
    offsetMs: Math.max(-300, Math.min(300, -Math.round(meanErrorMs / 5) * 5))
  };
}

function planResume({ nowSec, t0, spb, beats, lead = 0.1 }){
  const pausedGame = nowSec - t0;
  const reentry = Math.ceil(pausedGame / spb - 1e-6) * spb;
  const newT0 = nowSec + lead + beats * spb - reentry;
  return { t0: newT0, countStart: newT0 + reentry - beats * spb, reentry };
}

function skipLateBeats(nextTime, beat, now, spb, late){
  if(nextTime >= now - late) return { nextTime, beat };
  const skip = Math.ceil((now - late - nextTime) / spb);
  return { nextTime: nextTime + skip * spb, beat: beat + skip };
}

/* ================================================================
   Recording and loop plans
   ================================================================ */

function normalizeLoopEvents(events, durMs, { snapMs = 40, dedupeMs = 25 } = {}){
  if(!(durMs > 0) || !Array.isArray(events)) return [];
  const normalized = events.map(event => {
    let t = ((event.t % durMs) + durMs) % durMs;
    if(durMs - t < snapMs) t = 0;
    return { ...event, t };
  }).sort((a, b) => a.t - b.t);
  const lastByPiece = {};
  return normalized.filter(event => {
    const previous = lastByPiece[event.pieceId];
    if(previous != null && event.t - previous < dedupeMs) return false;
    lastByPiece[event.pieceId] = event.t;
    return true;
  });
}

function lockedLoopLength(rawMs, barMs, graceMs){
  if(!(barMs > 0)) return 0;
  return Math.max(barMs, Math.ceil((rawMs - graceMs) / barMs) * barMs);
}

function quantizeEvents(events, { bpm, stepsPerBeat, strength = 1 }){
  if(!Array.isArray(events) || !(bpm > 0) || !(stepsPerBeat > 0)) return [];
  const grid = 60000 / bpm / stepsPerBeat;
  return events.map(event => {
    const quantized = Math.round(event.t / grid) * grid;
    return { ...event, t: event.t + (quantized - event.t) * strength };
  });
}

function planLoopEvents(events, loopDur, startTime, fromSec, toSec){
  if(!Array.isArray(events) || !(loopDur > 0) || !Number.isFinite(startTime)) return [];
  const durationSec = loopDur > 120 ? loopDur / 1000 : loopDur;
  const from = Number.isFinite(fromSec) ? fromSec : startTime;
  const to = Number.isFinite(toSec) ? toSec : from + durationSec;
  if(to <= from) return [];

  const offsets = events.map((event, index) => {
    let relative;
    if(Number.isFinite(event.timeSec)) relative = event.timeSec;
    else if(Number.isFinite(event.t)) relative = event.t / 1000;
    else return null;
    relative = ((relative % durationSec) + durationSec) % durationSec;
    return { event, index, relative };
  }).filter(Boolean).sort((a, b) => a.relative - b.relative || a.index - b.index);

  const firstLoop = Math.floor((from - startTime) / durationSec);
  const lastLoop = Math.ceil((to - startTime) / durationSec) - 1;
  const planned = [];
  for(let loop = firstLoop; loop <= lastLoop; loop++){
    const loopStart = startTime + loop * durationSec;
    for(const item of offsets){
      const absolute = loopStart + item.relative;
      if(absolute < from || absolute >= to) continue;
      planned.push({
        ...item.event,
        t: absolute,
        timeSec: absolute,
        when: absolute,
        loop,
        loopStart,
        offsetSec: item.relative
      });
    }
  }
  planned.sort((a, b) => a.timeSec - b.timeSec);
  return planned;
}

function nextPatternName(list){
  const nums = (Array.isArray(list) ? list : [])
    .map(pattern => /^패턴 (\d+)$/.exec(String(pattern && pattern.name || "")))
    .filter(Boolean)
    .map(match => Number(match[1]));
  return `패턴 ${nums.length ? Math.max(...nums) + 1 : 1}`;
}

/* ================================================================
   Storage and import validation
   ================================================================ */

const DRUM_STORE_V1_KEYS = {
  settings: "drumbeat.v1.settings",
  records: "drumbeat.v1.records",
  patterns: "drumbeat.v1.patterns"
};

const DRUM_STORE_KEYS = {
  meta: "drumbeat.v2.meta",
  settings: "drumbeat.v2.settings",
  records: "drumbeat.v2.records",
  patterns: "drumbeat.v2.patterns",
  userGrooves: "drumbeat.v2.userGrooves",
  sessions: "drumbeat.v2.sessions",
  midi: "drumbeat.v2.midi"
};

/* 설계 문서의 표준 이름. DRUM_* 별칭은 다른 전역과 구분해야 하는
   통합 코드에서도 같은 키 객체를 안전하게 재사용하도록 둔다. */
const STORE_V1 = DRUM_STORE_V1_KEYS;
const STORE = DRUM_STORE_KEYS;

function _pureClone(value){
  if(value == null) return value;
  return JSON.parse(JSON.stringify(value));
}

function _utf8Bytes(text){
  if(typeof TextEncoder === "function") return new TextEncoder().encode(text).length;
  return unescape(encodeURIComponent(text)).length;
}

function _readEnvelope(input, maxBytes){
  try{
    if(typeof input === "string"){
      if(_utf8Bytes(input) > maxBytes) return { ok: false, reason: "파일 크기가 너무 커요" };
      return { ok: true, value: JSON.parse(input) };
    }
    const text = JSON.stringify(input);
    if(_utf8Bytes(text) > maxBytes) return { ok: false, reason: "파일 크기가 너무 커요" };
    return { ok: true, value: input };
  }catch(error){
    return { ok: false, reason: "JSON 파일을 읽을 수 없어요" };
  }
}

function _cleanText(value, maxLength, fallback = ""){
  const cleaned = String(value == null ? "" : value).replace(/[\u0000-\u001f\u007f-\u009f]/g, "");
  return (cleaned || fallback).slice(0, maxLength);
}

function importPattern(input, { now = Date.now(), maxBytes = 200 * 1024 } = {}){
  const parsed = _readEnvelope(input, maxBytes);
  if(!parsed.ok) return parsed;
  const envelope = parsed.value;
  if(!envelope || envelope.app !== "drumbeat" || envelope.type !== "pattern" || envelope.v !== 2){
    return { ok: false, reason: "드럼 비트 패턴 v2 파일이 아니에요" };
  }
  const source = envelope.pattern;
  if(!source || typeof source !== "object") return { ok: false, reason: "패턴 데이터가 없어요" };
  if(!Array.isArray(source.events)) return { ok: false, reason: "타격 이벤트 목록이 올바르지 않아요" };
  if(source.events.length > 2000) return { ok: false, reason: "타격 이벤트는 2,000개까지 가져올 수 있어요" };
  if(!Number.isFinite(source.durMs) || source.durMs <= 0 || source.durMs > 120000){
    return { ok: false, reason: "패턴 길이는 0초보다 길고 120초 이하여야 해요" };
  }

  const ids = typeof PIECE_IDS !== "undefined" ? PIECE_IDS : [];
  const events = [];
  for(const event of source.events){
    if(!event || !ids.includes(event.pieceId)) return { ok: false, reason: "알 수 없는 악기가 포함되어 있어요" };
    if(!Number.isFinite(event.t)) return { ok: false, reason: "타격 시각은 유한한 숫자여야 해요" };
    if(!Number.isFinite(event.gain) || event.gain < 0 || event.gain > 1.2){
      return { ok: false, reason: "타격 세기는 0부터 1.2 사이 숫자여야 해요" };
    }
    events.push({
      t: event.t,
      pieceId: event.pieceId,
      gain: event.gain,
      ...(event.open === true ? { open: true } : {})
    });
  }

  const bpm = source.bpm == null ? null : Number(source.bpm);
  if(bpm != null && (!Number.isFinite(bpm) || bpm < 40 || bpm > 220)){
    return { ok: false, reason: "템포는 40부터 220 사이여야 해요" };
  }
  const quantize = source.quantize && typeof source.quantize === "object"
    ? {
        stepsPerBeat: Number(source.quantize.stepsPerBeat),
        strength: Number(source.quantize.strength)
      }
    : null;
  if(quantize && (!(quantize.stepsPerBeat > 0) || !Number.isFinite(quantize.strength) || quantize.strength < 0 || quantize.strength > 1)){
    return { ok: false, reason: "박자 맞춤 설정이 올바르지 않아요" };
  }

  const pattern = {
    id: `pat_${Number(now).toString(36)}`,
    name: _cleanText(source.name, 30, "가져온 패턴"),
    events,
    durMs: source.durMs,
    bpm,
    meter: typeof source.meter === "string" ? source.meter : "4/4",
    gridLocked: Boolean(source.gridLocked),
    quantize,
    createdAt: Number(now),
    updatedAt: Number(now)
  };
  return { ok: true, pattern };
}

class Storage {
  constructor(backend, { onError = null } = {}){
    this.b = backend;
    this.onError = onError;
    this.lastError = null;
  }

  get(key, fallback){
    try{
      const value = this.b.getItem(key);
      return value ? JSON.parse(value) : fallback;
    }catch(error){
      return fallback;
    }
  }

  set(key, object){
    try{
      this.b.setItem(key, JSON.stringify(object));
      this.lastError = null;
      return true;
    }catch(error){
      const quota = error && (error.name === "QuotaExceededError" || error.code === 22);
      const message = quota
        ? "저장 공간이 가득 찼어요. 오래된 패턴이나 기록을 정리해 주세요"
        : "데이터를 저장하지 못했어요";
      this.lastError = { code: quota ? "quota" : "write-failed", message };
      if(typeof this.onError === "function") this.onError(message, error);
      else if(typeof toast === "function") toast(message);
      return false;
    }
  }

  remove(key){
    try{ this.b.removeItem(key); return true; }
    catch(error){ return false; }
  }
}

class MemoryBackend {
  constructor(seed = null){
    this.m = new Map();
    if(seed instanceof Map){
      for(const [key, value] of seed) this.m.set(String(key), String(value));
    }else if(seed && typeof seed === "object"){
      for(const [key, value] of Object.entries(seed)) this.m.set(key, String(value));
    }
  }
  get length(){ return this.m.size; }
  getItem(key){ return this.m.has(String(key)) ? this.m.get(String(key)) : null; }
  setItem(key, value){ this.m.set(String(key), String(value)); }
  removeItem(key){ this.m.delete(String(key)); }
  clear(){ this.m.clear(); }
  key(index){ return [...this.m.keys()][index] ?? null; }
}

function migrateV1toV2(st, { v1 = STORE_V1, v2 = STORE, now = Date.now() } = {}){
  if(st.get(v2.meta, null)) return false;
  const settingsV1 = st.get(v1.settings, {});
  const recordsV1 = st.get(v1.records, {});
  const patternsV1 = st.get(v1.patterns, []);
  const { offsetMs, ...rest } = settingsV1 && typeof settingsV1 === "object" ? settingsV1 : {};
  st.set(v2.settings, { ...rest, inputOffsetMs: Number.isFinite(offsetMs) ? offsetMs : 0 });
  st.set(v2.records, recordsV1 && typeof recordsV1 === "object" ? recordsV1 : {});
  st.set(v2.patterns, (Array.isArray(patternsV1) ? patternsV1 : []).map((pattern, index) => {
    const stamp = Number.isFinite(pattern.ts) ? pattern.ts : Number(now);
    return {
      id: `pat_${stamp.toString(36)}_${index}`,
      name: _cleanText(pattern.name, 30, `패턴 ${index + 1}`),
      events: Array.isArray(pattern.events) ? pattern.events : [],
      durMs: pattern.durMs,
      bpm: null,
      meter: "4/4",
      gridLocked: false,
      quantize: null,
      createdAt: stamp,
      updatedAt: stamp
    };
  }));
  st.set(v2.meta, { schema: 2, from: 1, migratedAt: Number(now) });
  return true;
}

/* ================================================================
   Meter, practice, and counting
   ================================================================ */

function parseMeter(meter = "4/4"){
  const [rawNum, rawDen] = String(meter).split("/").map(Number);
  const num = Number.isFinite(rawNum) && rawNum > 0 ? rawNum : 4;
  const den = Number.isFinite(rawDen) && rawDen > 0 ? rawDen : 4;
  if(den === 8 && num % 3 === 0 && num > 3){
    return { label: `${num}/${den}`, num, den, beatsPerBar: num / 3, compound: true };
  }
  return { label: `${num}/${den}`, num, den, beatsPerBar: num, compound: false };
}

function sliceGroove(groove, fromBar, toBar){
  const meter = parseMeter(groove.meter);
  const perBar = meter.beatsPerBar * groove.stepsPerBeat;
  const first = (fromBar - 1) * perBar;
  const end = toBar * perBar;
  const pattern = {};
  for(const [pieceId, source] of Object.entries(groove.pattern || {})){
    pattern[pieceId] = String(source).replace(/[\s|]/g, "").slice(first, end);
  }
  const bars = toBar - fromBar + 1;
  const steps = bars * perBar;
  const noteCount = Object.values(pattern).reduce((sum, row) =>
    sum + [...row].filter(char => char !== ".").length, 0);
  const loopSec = bars * meter.beatsPerBar * 60 / groove.bpm;
  return {
    ...groove,
    id: `${groove.id}#${fromBar}-${toBar}`,
    bars,
    pattern,
    steps,
    noteCount,
    notesTotal: noteCount * groove.loops,
    loopSec,
    totalSec: loopSec * groove.loops,
    usedPieces: (typeof PIECE_IDS !== "undefined" ? PIECE_IDS : Object.keys(pattern))
      .filter(pieceId => pattern[pieceId] && /[xXgoO]/.test(pattern[pieceId]))
  };
}

function planNextSpeed(speed, loopAcc, trainer){
  const round = value => Math.round(value * 100) / 100;
  if(loopAcc >= trainer.upAcc) return Math.min(trainer.target, round(speed + trainer.step));
  if(loopAcc < trainer.downAcc) return Math.max(trainer.min, round(speed - trainer.step));
  return speed;
}

function countLabels(groove){
  const meter = parseMeter(groove.meter);
  const stepsPerBeat = groove.stepsPerBeat;
  const perBar = meter.beatsPerBar * stepsPerBeat;
  const labels = [];
  const simple = { 1: [""], 2: ["", "&"], 3: ["", "&", "a"], 4: ["", "e", "&", "a"] };
  for(let i = 0; i < groove.bars * perBar; i++){
    const inBar = i % perBar;
    if(meter.compound){
      const stepPerEighth = stepsPerBeat / 3;
      labels.push(inBar % stepPerEighth === 0 ? String(inBar / stepPerEighth + 1) : "&");
    }else{
      const sub = inBar % stepsPerBeat;
      labels.push(sub === 0
        ? String(inBar / stepsPerBeat + 1)
        : (simple[stepsPerBeat] || [])[sub] || "·");
    }
  }
  return labels;
}

function tapTempo(tapsMs){
  const recent = (Array.isArray(tapsMs) ? tapsMs : []).slice(-5);
  if(recent.length < 2) return null;
  const intervals = [];
  for(let i = 1; i < recent.length; i++) intervals.push(recent[i] - recent[i - 1]);
  if(intervals.some(value => value <= 0) || Math.max(...intervals) > 2000) return null;
  const average = intervals.reduce((sum, value) => sum + value, 0) / intervals.length;
  return Math.max(40, Math.min(220, Math.round(60000 / average)));
}

function simulateClicks({ start = 0, bpm, beatsPerBar = 4, changes = [], until }){
  if(!(bpm > 0) || !Number.isFinite(until) || until < start) return [];
  const tempoChanges = (Array.isArray(changes) ? changes : [])
    .filter(change => Number.isFinite(change.at) && change.bpm > 0)
    .sort((a, b) => a.at - b.at);
  const clicks = [];
  let nextTime = start, beat = 0, currentBpm = bpm, changeIndex = 0;
  const epsilon = 1e-9;
  while(nextTime <= until + epsilon){
    while(changeIndex < tempoChanges.length && tempoChanges[changeIndex].at <= nextTime + 0.002){
      const change = tempoChanges[changeIndex++];
      nextTime = change.at;
      currentBpm = change.bpm;
    }
    if(nextTime > until + epsilon) break;
    clicks.push({ t: nextTime, time: nextTime, beat, accent: beat % beatsPerBar === 0, bpm: currentBpm });
    nextTime += 60 / currentBpm;
    beat++;
    if(clicks.length > 100000) throw new Error("클릭 계획이 너무 길어요");
  }
  return clicks;
}

/* ================================================================
   Drum notation tokenization
   ================================================================ */

const DRUM_NOTATION = {
  crash16:  { key: "a/5", head: "x2", up: true },
  crash18:  { key: "b/5", head: "x2", up: true },
  splash:   { key: "c/6", head: "x2", up: true },
  hihat:    { key: "g/5", head: "x2", up: true },
  ride:     { key: "f/5", head: "x2", up: true },
  tomHigh:  { key: "e/5", head: "",   up: true },
  tomMid:   { key: "d/5", head: "",   up: true },
  snare:    { key: "c/5", head: "",   up: true },
  tomFloor: { key: "a/4", head: "",   up: true },
  kick:     { key: "f/4", head: "",   up: false }
};

const DUR = {
  "simple-1":   { 1: "q" },
  "simple-2":   { 1: "8", 2: "q" },
  "simple-3":   { 3: "q" },
  "simple-4":   { 1: "16", 2: "8", 3: "8d", 4: "q" },
  "compound-3": { 1: "8", 2: "q", 3: "qd" },
  "compound-6": { 1: "16", 2: "8", 3: "8d", 4: "q", 6: "qd" }
};

function fitLen(table, steps){
  return Object.keys(table).map(Number).filter(length => length <= steps).sort((a, b) => b - a)[0];
}

function beatTokens(groove, voiceUp, barIdx, beatIdx){
  const meter = parseMeter(groove.meter);
  const stepsPerBeat = groove.stepsPerBeat;
  const table = DUR[(meter.compound ? "compound-" : "simple-") + stepsPerBeat];
  if(!table) throw new Error("지원하지 않는 박 쪼개기예요");
  const start = (barIdx * meter.beatsPerBar + beatIdx) * stepsPerBeat;
  const end = start + stepsPerBeat;
  const pieces = (typeof PIECE_IDS !== "undefined" ? PIECE_IDS : Object.keys(groove.pattern || {}))
    .filter(pieceId => groove.pattern[pieceId] && DRUM_NOTATION[pieceId] && DRUM_NOTATION[pieceId].up === voiceUp);
  const rows = {};
  for(const pieceId of pieces) rows[pieceId] = String(groove.pattern[pieceId]).replace(/[\s|]/g, "");
  const onsets = [];
  for(let step = start; step < end; step++){
    const hits = pieces
      .filter(pieceId => rows[pieceId][step] && rows[pieceId][step] !== ".")
      .map(pieceId => ({ pieceId, ch: rows[pieceId][step] }));
    if(hits.length) onsets.push({ step, hits });
  }

  const restType = voiceUp ? "rest" : "ghost";
  const tokens = [];
  const fillRest = (from, to) => {
    while(from < to){
      const length = fitLen(table, to - from);
      if(!length) throw new Error("표기할 수 없는 음가예요");
      tokens.push({ type: restType, start: from, steps: length });
      from += length;
    }
  };

  if(!meter.compound && stepsPerBeat === 3 && !(onsets.length === 1 && onsets[0].step === start)){
    for(let step = start; step < end; step++){
      const onset = onsets.find(value => value.step === step);
      const nextEmpty = step + 1 < end && !onsets.find(value => value.step === step + 1);
      if(onset && nextEmpty){
        tokens.push({ type: "note", start: step, steps: 2, hits: onset.hits, tuplet: true });
        step++;
      }else if(onset){
        tokens.push({ type: "note", start: step, steps: 1, hits: onset.hits, tuplet: true });
      }else{
        tokens.push({ type: restType, start: step, steps: 1, tuplet: true });
      }
    }
    return tokens;
  }

  if(!onsets.length){
    fillRest(start, end);
    return tokens;
  }
  let current = start;
  onsets.forEach((onset, index) => {
    if(onset.step > current) fillRest(current, onset.step);
    const next = index + 1 < onsets.length ? onsets[index + 1].step : end;
    const length = fitLen(table, next - onset.step);
    tokens.push({ type: "note", start: onset.step, steps: length, hits: onset.hits });
    if(onset.step + length < next) fillRest(onset.step + length, next);
    current = next;
  });
  return tokens;
}

function loadScriptOnce(url, timeoutMs = 8000){
  loadScriptOnce.cache ||= {};
  if(loadScriptOnce.cache[url]) return loadScriptOnce.cache[url];
  const promise = new Promise((resolve, reject) => {
    if(typeof document === "undefined"){
      reject(new Error("document 없음"));
      return;
    }
    const script = document.createElement("script");
    const timeout = setTimeout(() => reject(new Error("timeout")), timeoutMs);
    script.src = url;
    script.async = true;
    script.crossOrigin = "anonymous";
    script.onload = () => {
      clearTimeout(timeout);
      if(typeof window !== "undefined" && window.Vex && window.Vex.Flow) resolve(window.Vex.Flow);
      else reject(new Error("Vex 없음"));
    };
    script.onerror = () => { clearTimeout(timeout); reject(new Error("load error")); };
    document.head.appendChild(script);
  });
  loadScriptOnce.cache[url] = promise.catch(error => {
    delete loadScriptOnce.cache[url];
    throw error;
  });
  return loadScriptOnce.cache[url];
}

/* ================================================================
   MIDI and dynamics
   ================================================================ */

const MIDI_PRESETS = {
  gm: {
    kick: [35, 36], snare: [38, 40], hihat: [42], hihatOpen: [46],
    tomHigh: [48, 50], tomMid: [45, 47], tomFloor: [41, 43],
    crash16: [49], crash18: [57], ride: [51, 59, 53], splash: [55]
  },
  rolandTD: {
    kick: [36], snare: [38, 40, 37], hihat: [42, 22], hihatOpen: [46, 26],
    tomHigh: [48, 50], tomMid: [45, 47], tomFloor: [43, 58],
    crash16: [49, 55], crash18: [57, 52], ride: [51, 59, 53], splash: []
  }
};

function parseMidi(data){
  if(!data || data.length < 2) return null;
  const status = data[0], type = status & 0xF0, channel = (status & 0x0F) + 1;
  const first = data[1], second = data.length > 2 ? data[2] : 0;
  if(type === 0x90 && second > 0) return { type: "noteon", note: first, vel: second, ch: channel };
  if(type === 0x80 || (type === 0x90 && second === 0)) return { type: "noteoff", note: first, ch: channel };
  if(type === 0xB0) return { type: "cc", cc: first, value: second, ch: channel };
  if(type === 0xA0) return { type: "aftertouch", note: first, value: second, ch: channel };
  return null;
}

function midiLookup(map, note, config = {}){
  if(!map || !Number.isFinite(note)) return null;
  if(note === 44 && config.ignorePedalHihat !== false) return null;
  if(Array.isArray(map.hihatOpen) && map.hihatOpen.includes(note)) return { pieceId: "hihat", open: true };
  const ids = typeof PIECE_IDS !== "undefined" ? PIECE_IDS : [];
  for(const pieceId of ids){
    if(Array.isArray(map[pieceId]) && map[pieceId].includes(note)) return { pieceId, open: false };
  }
  return null;
}

function assignNote(map, pieceId, note){
  const next = {};
  for(const [key, values] of Object.entries(map || {})){
    next[key] = (Array.isArray(values) ? values : []).filter(value => value !== note);
  }
  next[pieceId] = [...new Set([...(next[pieceId] || []), note])];
  return next;
}

function velToGain(velocity){
  const value = Math.max(0, Math.min(127, Number(velocity) || 0));
  return 0.15 + 0.85 * Math.pow(value / 127, 1.5);
}

function dynClass(velocity, thresholds){
  return velocity <= thresholds.ghostMax ? "ghost" : velocity >= thresholds.accentMin ? "accent" : "normal";
}

function calibrateDynamics(soft, normal, hard){
  const valid = list => Array.isArray(list) && list.length > 0 && list.every(Number.isFinite);
  if(!valid(soft) || !valid(normal) || !valid(hard)){
    return { ok: false, reason: "세기 측정값이 부족해요" };
  }
  const average = list => list.reduce((sum, value) => sum + value, 0) / list.length;
  const softAvg = average(soft), normalAvg = average(normal), hardAvg = average(hard);
  if(!(softAvg + 8 <= normalAvg && normalAvg + 8 <= hardAvg)){
    return { ok: false, reason: "세기 차이가 너무 작아요. 더 확실하게 나눠 쳐 주세요" };
  }
  return {
    ok: true,
    ghostMax: Math.round((softAvg + normalAvg) / 2),
    accentMin: Math.round((normalAvg + hardAvg) / 2)
  };
}

/* ================================================================
   Groove sharing, import, and editor helpers
   ================================================================ */

function encodeShare(object){
  const bytes = new TextEncoder().encode(JSON.stringify(object));
  let binary = "";
  bytes.forEach(byte => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodeShare(value){
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4);
  const binary = atob(base64);
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

function eventsToPattern(events, { bpm, meter, stepsPerBeat, bars }){
  const meterInfo = parseMeter(meter);
  const steps = bars * meterInfo.beatsPerBar * stepsPerBeat;
  const stepMs = 60000 / bpm / stepsPerBeat;
  const rows = {};
  for(const event of Array.isArray(events) ? events : []){
    if(!event || !Number.isFinite(event.t) || !event.pieceId) continue;
    const step = ((Math.round(event.t / stepMs) % steps) + steps) % steps;
    const row = (rows[event.pieceId] ||= Array(steps).fill("."));
    row[step] = event.open ? "o" : event.gain >= 0.95 ? "X" : event.gain <= 0.4 ? "g" : "x";
  }
  return Object.fromEntries(Object.entries(rows).map(([pieceId, row]) => [pieceId, row.join("")]));
}

const CELL_CYCLES = {
  normal: [".", "x", "X", "g"],
  hihat: [".", "x", "X", "o", "O", "g"]
};

function cellCycleValues(pieceId){
  return [...(pieceId === "hihat" || pieceId === true ? CELL_CYCLES.hihat : CELL_CYCLES.normal)];
}

function cycleCell(value, pieceId){
  const sequence = cellCycleValues(pieceId);
  const index = sequence.indexOf(value);
  return sequence[(index + 1 + sequence.length) % sequence.length];
}

function setCellValue(value, pieceId){
  const sequence = cellCycleValues(pieceId);
  return sequence.includes(value) ? value : ".";
}

function clearCellValue(){ return "."; }

function _normalizeImportedGroove(source, now){
  const required = ["nameKo", "tier", "star", "bpm", "meter", "stepsPerBeat", "bars", "loops", "pattern"];
  for(const key of required){
    if(source[key] == null) return { ok: false, reason: `필수 항목 ${key}이(가) 없어요` };
  }
  const tier = Number(source.tier), star = Number(source.star), bpm = Number(source.bpm);
  const stepsPerBeat = Number(source.stepsPerBeat), bars = Number(source.bars), loops = Number(source.loops);
  if(!Number.isInteger(tier) || tier < 1 || tier > 4) return { ok: false, reason: "난이도는 1부터 4 사이여야 해요" };
  if(!Number.isInteger(star) || star < 1 || star > 5) return { ok: false, reason: "별점은 1부터 5 사이여야 해요" };
  if(!Number.isFinite(bpm) || bpm < 40 || bpm > 220) return { ok: false, reason: "템포는 40부터 220 사이여야 해요" };
  if(!Number.isInteger(bars) || bars < 1 || bars > 16) return { ok: false, reason: "마디 수는 1부터 16 사이여야 해요" };
  if(!Number.isInteger(loops) || loops < 1 || loops > 16) return { ok: false, reason: "반복 수는 1부터 16 사이여야 해요" };

  if(!/^(?:[1-9]\d*)\/(?:4|8)$/.test(String(source.meter))){
    return { ok: false, reason: "박자표가 올바르지 않아요" };
  }
  const meter = parseMeter(source.meter);
  if(meter.compound){
    if(![3, 6].includes(stepsPerBeat)) return { ok: false, reason: "겹박자는 한 박을 3칸 또는 6칸으로 나눠야 해요" };
  }else if(![1, 2, 3, 4].includes(stepsPerBeat)){
    return { ok: false, reason: "단순 박자는 한 박을 1칸부터 4칸으로 나눠야 해요" };
  }
  const steps = bars * meter.beatsPerBar * stepsPerBeat;
  const ids = typeof PIECE_IDS !== "undefined" ? PIECE_IDS : [];
  if(!source.pattern || typeof source.pattern !== "object" || Array.isArray(source.pattern)){
    return { ok: false, reason: "그루브 패턴이 올바르지 않아요" };
  }
  const pattern = {};
  for(const [pieceId, raw] of Object.entries(source.pattern)){
    if(!ids.includes(pieceId)) return { ok: false, reason: `알 수 없는 악기 ${pieceId}이(가) 있어요` };
    const row = String(raw).replace(/[\s|]/g, "");
    if(row.length !== steps) return { ok: false, reason: `${pieceId} 패턴 길이가 ${steps}칸과 맞지 않아요` };
    if(/[^xXgoO.]/.test(row)) return { ok: false, reason: `${pieceId} 패턴에 사용할 수 없는 문자가 있어요` };
    if(pieceId !== "hihat" && /[oO]/.test(row)) return { ok: false, reason: "오픈 하이햇 표시는 하이햇 행에만 쓸 수 있어요" };
    pattern[pieceId] = row;
  }

  const maxAllowed = (typeof CONFIG !== "undefined" && CONFIG.maxSimulByTier)
    ? CONFIG.maxSimulByTier[tier] : ({ 1: 1, 2: 2, 3: 2, 4: 3 })[tier];
  let noteCount = 0, maxSim = 0;
  for(let step = 0; step < steps; step++){
    let simultaneous = 0;
    for(const row of Object.values(pattern)){
      if(row[step] !== "."){ simultaneous++; noteCount++; }
    }
    maxSim = Math.max(maxSim, simultaneous);
    if(simultaneous > maxAllowed){
      return { ok: false, reason: `${step + 1}번째 칸의 동시 타격이 난이도 제한 ${maxAllowed}개를 넘어요` };
    }
  }
  if(noteCount === 0){
    return { ok: false, reason: "노트를 한 칸 이상 넣어 주세요" };
  }
  const loopSec = bars * meter.beatsPerBar * 60 / bpm;
  const id = `user-${Number(now).toString(36)}`;
  const groove = {
    id,
    nameKo: _cleanText(source.nameKo, 30, "내 그루브"),
    unit: typeof source.unit === "string" ? _cleanText(source.unit, 12) : undefined,
    tier,
    star,
    bpm,
    meter: meter.label,
    stepsPerBeat,
    bars,
    loops,
    desc: _cleanText(source.desc, 120),
    tip: _cleanText(source.tip, 120),
    pattern,
    steps,
    noteCount,
    notesTotal: noteCount * loops,
    loopSec,
    totalSec: loopSec * loops,
    usedPieces: ids.filter(pieceId => pattern[pieceId] && /[xXgoO]/.test(pattern[pieceId])),
    maxSim
  };
  if(!groove.unit) delete groove.unit;
  return { ok: true, groove };
}

function importGroove(input, { now = Date.now(), maxBytes = 100 * 1024 } = {}){
  const parsed = _readEnvelope(input, maxBytes);
  if(!parsed.ok) return parsed;
  const envelope = parsed.value;
  if(!envelope || envelope.app !== "drumbeat" || envelope.type !== "groove" || envelope.v !== 2){
    return { ok: false, reason: "드럼 비트 그루브 v2 파일이 아니에요" };
  }
  if(!envelope.groove || typeof envelope.groove !== "object"){
    return { ok: false, reason: "그루브 데이터가 없어요" };
  }
  return _normalizeImportedGroove(envelope.groove, now);
}

/* ================================================================
   Learning history and recommendations
   ================================================================ */

function dayKey(timestamp){
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function _dateAtLocalMidnight(timestamp){
  const date = new Date(timestamp);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function minutesByDay(sessions, days, nowTs){
  const count = Math.max(0, Math.floor(days));
  const totals = new Map();
  for(const session of Array.isArray(sessions) ? sessions : []){
    if(!session || !Number.isFinite(session.ts) || !Number.isFinite(session.durationSec)) continue;
    const key = dayKey(session.ts);
    totals.set(key, (totals.get(key) || 0) + session.durationSec / 60);
  }
  const base = _dateAtLocalMidnight(nowTs);
  const output = [];
  for(let offset = count - 1; offset >= 0; offset--){
    const date = new Date(base);
    date.setDate(base.getDate() - offset);
    const key = dayKey(date.getTime());
    output.push({ day: key, minutes: totals.get(key) || 0 });
  }
  return output;
}

function streakDays(sessions, nowTs){
  const recorded = new Set((Array.isArray(sessions) ? sessions : [])
    .filter(session => session && Number.isFinite(session.ts))
    .map(session => dayKey(session.ts)));
  const cursor = _dateAtLocalMidnight(nowTs);
  if(!recorded.has(dayKey(cursor.getTime()))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while(recorded.has(dayKey(cursor.getTime()))){
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function pieceWeakness(sessions, { lastN = 10, minTotal = 8 } = {}){
  const recent = (Array.isArray(sessions) ? sessions : [])
    .filter(session => session && session.perPiece && typeof session.perPiece === "object")
    .sort((a, b) => (b.ts || 0) - (a.ts || 0))
    .slice(0, lastN);
  const aggregate = {};
  for(const session of recent){
    for(const [pieceId, values] of Object.entries(session.perPiece)){
      if(!values) continue;
      const item = (aggregate[pieceId] ||= { pieceId, total: 0, hit: 0 });
      item.total += Number(values.total) || 0;
      item.hit += Number(values.hit) || 0;
    }
  }
  const order = typeof PIECE_IDS !== "undefined" ? PIECE_IDS : [];
  return Object.values(aggregate)
    .filter(item => item.total >= minTotal)
    .map(item => ({
      ...item,
      rate: item.total ? item.hit / item.total : 0,
      percent: item.total ? Math.round(item.hit / item.total * 100) : 0
    }))
    .sort((a, b) => a.rate - b.rate || order.indexOf(a.pieceId) - order.indexOf(b.pieceId));
}

function _gradeAtLeastA(record){
  const grade = record && (record.grade || (record.game && record.game.grade));
  return GRADE_ORDER.indexOf(grade) >= GRADE_ORDER.indexOf("A");
}

function _trainerSpeed(record){
  if(Number.isFinite(record)) return record;
  if(!record || typeof record !== "object") return 0;
  const values = [record.speed, record.maxSpeed, record.achievedSpeed, record.targetSpeed, record.tempo];
  const speed = values.find(Number.isFinite);
  if(!Number.isFinite(speed)) return record.completed ? 1 : 0;
  return speed > 2 ? speed / 100 : speed;
}

function _followAccuracyAtFullSpeed(record){
  if(!record || typeof record !== "object") return 0;
  const values = [
    record.followAcc100, record.follow100Acc, record.followAccAt100,
    record.practiceAcc100, record.fullSpeedFollowAcc,
    record.follow && (record.follow.acc100 ?? record.follow.acc)
  ];
  const value = values.find(Number.isFinite);
  return Number.isFinite(value) ? value : 0;
}

function isMastered(grooveId, records, trainerRecords){
  const record = records && records[grooveId];
  if(!_gradeAtLeastA(record)) return false;
  const trainer = trainerRecords && trainerRecords[grooveId];
  return _trainerSpeed(trainer) >= 1 || _followAccuracyAtFullSpeed(record) >= 90;
}

function _orderedGrooves(grooves, units){
  const list = Array.isArray(grooves) ? grooves : [];
  const byId = new Map(list.map(groove => [groove.id, groove]));
  const output = [];
  const seen = new Set();
  for(const unit of Array.isArray(units) ? units : []){
    for(const id of Array.isArray(unit.grooves) ? unit.grooves : []){
      if(byId.has(id) && !seen.has(id)){ output.push(byId.get(id)); seen.add(id); }
    }
  }
  for(const groove of list) if(!seen.has(groove.id)) output.push(groove);
  return output;
}

function _grooveUsesPiece(groove, pieceId){
  if(Array.isArray(groove.usedPieces)) return groove.usedPieces.includes(pieceId);
  const row = groove.pattern && groove.pattern[pieceId];
  return typeof row === "string" && /[xXgoO]/.test(row);
}

function recommendToday({ grooves, units, records = {}, trainerRecords = {}, sessions = [], nowTs = Date.now() }){
  const ordered = _orderedGrooves(grooves, units);
  const completed = groove => isMastered(groove.id, records, trainerRecords);
  const recommendations = [];
  const used = new Set();
  const add = (groove, reason, type) => {
    if(!groove || used.has(groove.id) || recommendations.length >= 3) return;
    used.add(groove.id);
    recommendations.push({ id: groove.id, grooveId: groove.id, groove, reason, type });
  };

  const weakness = pieceWeakness(sessions)[0];
  if(weakness){
    const candidate = ordered
      .filter(groove => !completed(groove) && _grooveUsesPiece(groove, weakness.pieceId))
      .sort((a, b) => (a.tier || 0) - (b.tier || 0) || (a.star || 0) - (b.star || 0) || ordered.indexOf(a) - ordered.indexOf(b))[0];
    const name = typeof KIT !== "undefined" && KIT[weakness.pieceId]
      ? KIT[weakness.pieceId].nameKo : weakness.pieceId;
    add(candidate, `${name} 성공률 ${weakness.percent}%를 올려요`, "weakness");
  }

  add(ordered.find(groove => !completed(groove)), "다음 단계예요", "next");

  const lastPractice = {};
  for(const session of Array.isArray(sessions) ? sessions : []){
    if(session && session.grooveId && Number.isFinite(session.ts)){
      lastPractice[session.grooveId] = Math.max(lastPractice[session.grooveId] || 0, session.ts);
    }
  }
  for(const [id, record] of Object.entries(records || {})){
    if(record && Number.isFinite(record.last)) lastPractice[id] = Math.max(lastPractice[id] || 0, record.last);
  }
  const threeDays = 3 * 24 * 60 * 60 * 1000;
  const review = ordered.filter(completed)
    .map(groove => ({ groove, last: lastPractice[groove.id] || 0 }))
    .filter(item => nowTs - item.last >= threeDays)
    .sort((a, b) => a.last - b.last)[0];
  add(review && review.groove, "잊기 전에 복습해요", "review");

  for(const groove of ordered){
    if(recommendations.length >= 3) break;
    if(!completed(groove)) add(groove, "다음 단계예요", "next");
  }
  return recommendations;
}

function compactSessionLog(sessions, summaries = {}, { max = 1000, batch = 200 } = {}){
  const sorted = [...(Array.isArray(sessions) ? sessions : [])].sort((a, b) => (a.ts || 0) - (b.ts || 0));
  const nextSummaries = _pureClone(summaries || {});
  if(sorted.length <= max) return { sessions: sorted, summaries: nextSummaries };
  const removeCount = Math.max(batch, sorted.length - max);
  const removed = sorted.splice(0, Math.min(removeCount, sorted.length));
  for(const session of removed){
    if(!session || !Number.isFinite(session.ts)) continue;
    const key = dayKey(session.ts);
    const summary = (nextSummaries[key] ||= { count: 0, durationSec: 0, modes: {} });
    summary.count++;
    summary.durationSec += Number(session.durationSec) || 0;
    if(session.mode) summary.modes[session.mode] = (summary.modes[session.mode] || 0) + 1;
  }
  return { sessions: sorted, summaries: nextSummaries };
}

function appendSessionLog(sessions, session, summaries = {}, options = {}){
  if(!session || !Number.isFinite(session.durationSec) || session.durationSec < 10){
    return { sessions: [...(sessions || [])], summaries: _pureClone(summaries || {}), added: false };
  }
  const compacted = compactSessionLog([...(sessions || []), _pureClone(session)], summaries, options);
  return { ...compacted, added: true };
}

/* ================================================================
   Backup helpers
   ================================================================ */

const BACKUP_FIELDS = ["settings", "records", "patterns", "userGrooves", "sessions", "midi"];

function createBackup(data, createdAt = Date.now()){
  const safeData = {};
  for(const field of BACKUP_FIELDS){
    const fallback = ["patterns", "userGrooves", "sessions"].includes(field) ? [] : {};
    safeData[field] = _pureClone(data && data[field] != null ? data[field] : fallback);
  }
  return { app: "drumbeat", type: "backup", v: 2, createdAt, data: safeData };
}

const makeBackup = createBackup;

function backupPreview(backup){
  const data = backup && backup.data || {};
  const size = value => Array.isArray(value)
    ? value.length
    : value && typeof value === "object" ? Object.keys(value).length : 0;
  return {
    settings: size(data.settings),
    records: size(data.records),
    patterns: size(data.patterns),
    userGrooves: size(data.userGrooves),
    sessions: size(data.sessions),
    midi: size(data.midi)
  };
}

function validateBackup(input, { maxBytes = 5 * 1024 * 1024 } = {}){
  const parsed = _readEnvelope(input, maxBytes);
  if(!parsed.ok) return parsed;
  const backup = parsed.value;
  if(!backup || backup.app !== "drumbeat" || backup.type !== "backup" || backup.v !== 2){
    return { ok: false, reason: "드럼 비트 백업 v2 파일이 아니에요" };
  }
  if(!backup.data || typeof backup.data !== "object") return { ok: false, reason: "백업 데이터가 없어요" };
  for(const field of ["patterns", "userGrooves", "sessions"]){
    if(!Array.isArray(backup.data[field])) return { ok: false, reason: `${field} 목록이 올바르지 않아요` };
  }
  for(const field of ["settings", "records", "midi"]){
    if(!backup.data[field] || typeof backup.data[field] !== "object" || Array.isArray(backup.data[field])){
      return { ok: false, reason: `${field} 데이터가 올바르지 않아요` };
    }
  }
  const clean = createBackup(backup.data, Number.isFinite(backup.createdAt) ? backup.createdAt : Date.now());
  return { ok: true, backup: clean, data: clean.data, counts: backupPreview(clean) };
}

function restoreBackupData(storage, input, keys = STORE){
  const valid = input && input.ok && input.data ? input : validateBackup(input);
  if(!valid.ok) return valid;
  const previousData = {};
  for(const field of BACKUP_FIELDS) previousData[field] = storage.get(keys[field], ["patterns", "userGrooves", "sessions"].includes(field) ? [] : {});
  const previous = createBackup(previousData);
  const written = [];
  for(const field of BACKUP_FIELDS){
    if(!storage.set(keys[field], valid.data[field])){
      const writeError = storage.lastError || null;
      const rollbackFailed = [];
      for(const writtenField of written.reverse()){
        if(!storage.set(keys[writtenField], previousData[writtenField])) rollbackFailed.push(writtenField);
      }
      if(writeError) storage.lastError = writeError;
      const failureMessage = writeError && writeError.message
        ? writeError.message
        : `${field} 데이터를 저장하지 못했어요`;
      return {
        ok: false,
        reason: rollbackFailed.length
          ? `${failureMessage}. 이전 데이터도 완전히 되돌리지 못했어요`
          : `${failureMessage}. 이전 데이터로 되돌렸어요`,
        previous,
        rolledBack: rollbackFailed.length === 0,
        rollbackFailed
      };
    }
    written.push(field);
  }
  return { ok: true, previous, counts: backupPreview(valid) };
}

const importBackup = validateBackup;

function resetStoredSection(storage, field, keys = STORE){
  if(!BACKUP_FIELDS.includes(field)) return { ok: false, reason: "초기화할 항목을 찾을 수 없어요" };
  const previous = storage.get(keys[field], ["patterns", "userGrooves", "sessions"].includes(field) ? [] : {});
  const empty = ["patterns", "userGrooves", "sessions"].includes(field) ? [] : {};
  return storage.set(keys[field], empty)
    ? { ok: true, previous }
    : { ok: false, reason: "데이터를 초기화하지 못했어요", previous };
}
