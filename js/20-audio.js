"use strict";

/* global App, CONFIG, PIECE_IDS, AudioEngine, DrumSynth, Metronome, LoopScheduler,
          $, skipLateBeats, makeImpulse, parseMeter */

/* ================================================================
   Clock — 스피커에서 들리는 시각과 입력 이벤트 시각 변환
   ================================================================ */
const Clock = {
  outputLatency(){
    const ctx = App.audio && App.audio.ctx;
    if(!ctx) return 0;
    const value = Number(ctx.outputLatency || ctx.baseLatency || 0);
    return Number.isFinite(value) && value > 0 ? value : 0;
  },
  heardNow(){
    const ctx = App.audio && App.audio.ctx;
    if(!ctx) return 0;
    const latency = this.outputLatency();
    if(ctx.state === "running" && typeof ctx.getOutputTimestamp === "function"){
      try{
        const stamp = ctx.getOutputTimestamp();
        if(stamp && stamp.performanceTime > 0 && Number.isFinite(stamp.contextTime)){
          const estimate = stamp.contextTime + (performance.now() - stamp.performanceTime) / 1000;
          if(Math.abs(estimate - (ctx.currentTime - latency)) < 0.25) return estimate;
        }
      }catch(e){ /* 일부 WebKit 구현은 초기 호출에서 예외를 낸다. */ }
    }
    return ctx.currentTime - latency;
  },
  eventToHeard(evtTs){
    const now = performance.now();
    const valid = Number.isFinite(evtTs) && evtTs > 0 && evtTs <= now + 5;
    const ageMs = valid ? Math.min(250, Math.max(0, now - evtTs)) : 0;
    return this.heardNow() - ageMs / 1000;
  }
};

function makeImpulse(ctx, seconds = 1.1, decay = 3){
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for(let channel = 0; channel < 2; channel++){
    const data = buffer.getChannelData(channel);
    for(let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
  }
  return buffer;
}

/* ================================================================
   Countdown — 오디오 시계 기반 공용 카운트인 표시
   ================================================================ */
const Countdown = {
  cd: null,
  begin({ countStart, spb, beats, words = null, onGo = null, showGo = true } = {}){
    const count = Math.max(1, Math.floor(beats || 4));
    const defaults = ["원", "투", "쓰리", "포!"];
    const labels = Array.isArray(words) && words.length
      ? words.slice(0, count)
      : (count <= defaults.length ? defaults.slice(defaults.length - count) : Array.from({ length: count }, (_, i) => String(i + 1)));
    this.cd = {
      countStart: Number.isFinite(countStart) ? countStart : Clock.heardNow(),
      spb: Math.max(0.01, Number.isFinite(spb) ? spb : 0.5),
      beats: count,
      words: labels,
      lastIdx: -1,
      fired: false,
      onGo,
      showGo
    };
    const wrap = $("#countdown"), text = $("#cd-num");
    if(wrap) wrap.hidden = false;
    if(text){ text.textContent = ""; text.className = ""; }
    if(typeof App !== "undefined") App.forceFrames = Math.max(App.forceFrames || 0, 2);
    return this.cd;
  },
  update(){
    const cd = this.cd;
    if(!cd) return false;
    const now = Clock.heardNow();
    const idx = Math.floor((now - cd.countStart) / cd.spb);
    if(idx >= 0 && idx < cd.beats && idx !== cd.lastIdx){
      cd.lastIdx = idx;
      const text = $("#cd-num");
      if(text){
        text.textContent = cd.words[idx] == null ? String(idx + 1) : cd.words[idx];
        text.className = "";
        void text.offsetWidth;
        text.classList.add("pop");
      }
    }
    if(!cd.fired && now >= cd.countStart + cd.beats * cd.spb){
      cd.fired = true;
      const text = $("#cd-num");
      if(cd.showGo && text){
        text.textContent = "GO!";
        text.className = "";
        void text.offsetWidth;
        text.classList.add("go");
      }
      if(cd.showGo){
        const flash = $("#fx-flash");
        if(flash){ flash.classList.remove("go"); void flash.offsetWidth; flash.classList.add("go"); }
      }
      const done = cd.onGo;
      this.cd = null;
      setTimeout(() => { const wrap = $("#countdown"); if(wrap) wrap.hidden = true; }, cd.showGo ? 700 : 120);
      if(typeof done === "function") done();
      return true;
    }
    return false;
  },
  cancel(){
    this.cd = null;
    const wrap = $("#countdown");
    if(wrap) wrap.hidden = true;
  }
};

(function patchAudio(){
  CONFIG.lateSkipSec = Number.isFinite(CONFIG.lateSkipSec) ? CONFIG.lateSkipSec : 0.03;
  CONFIG.reverbLevels = Object.assign({ off: 0, low: 0.10, mid: 0.20 }, CONFIG.reverbLevels || {});

  function impulseFor(ctx, seconds = 1.1, decay = 3){
    return makeImpulse(ctx, seconds, decay);
  }

  function destinationFor(engine, bus){
    return bus && bus.context === engine.ctx ? bus : engine.sfxGain;
  }

  AudioEngine.prototype.init = async function(){
    if(this.ready){
      if(this.ctx && (this.ctx.state === "suspended" || this.ctx.state === "interrupted")){
        try{ await this.ctx.resume(); }catch(e){}
      }
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if(!AC) throw new Error("이 브라우저는 Web Audio를 지원하지 않아요");
    this.ctx = new AC({ latencyHint: "interactive" });
    if(this.ctx.state === "suspended"){
      try{ await this.ctx.resume(); }catch(e){}
    }

    this.masterGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();
    this.metronomeGain = this.ctx.createGain();
    this.limiter = this.ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -8;
    this.limiter.knee.value = 4;
    this.limiter.ratio.value = 12;
    this.limiter.attack.value = 0.002;
    this.limiter.release.value = 0.2;

    this.reverb = this.ctx.createConvolver();
    this.reverb.buffer = impulseFor(this.ctx);
    this.reverbSend = this.ctx.createGain();
    const settings = App.progress && App.progress.settings ? App.progress.settings : {};
    const reverbName = settings.reverb || "low";
    this.reverbSend.gain.value = CONFIG.reverbLevels[reverbName] == null ? CONFIG.reverbLevels.low : CONFIG.reverbLevels[reverbName];

    this.sfxGain.connect(this.limiter);
    this.reverbSend.connect(this.reverb);
    this.reverb.connect(this.limiter);
    this.limiter.connect(this.masterGain);
    this.metronomeGain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);
    this._sessionBuses = new Set();

    this.setVolume("master", CONFIG.volumes.master);
    this.setVolume("sfx", CONFIG.volumes.sfx);
    this.setVolume("metronome", CONFIG.volumes.metronome);

    const length = this.ctx.sampleRate * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const noise = this.noiseBuffer.getChannelData(0);
    for(let i = 0; i < length; i++) noise[i] = Math.random() * 2 - 1;
    this.synth = new DrumSynth(this);

    const data = App.assets && App.assets.audioData ? App.assets.audioData : {};
    for(const key of Object.keys(data)){
      try{ this.buffers[key] = await this.ctx.decodeAudioData(data[key].slice(0)); }
      catch(e){ console.warn(`[오디오] "${key}" 디코딩 실패 → 합성음으로 대체`, e); }
    }

    this.ctx.onstatechange = () => {
      const paused = App.state && App.state.current === "paused";
      const ui = App.ui;
      if(this.ctx.state !== "running" && !paused && ui && typeof ui.showAudioBanner === "function") ui.showAudioBanner();
      else if(this.ctx.state === "running" && ui && typeof ui.hideAudioBanner === "function") ui.hideAudioBanner();
    };
    if(navigator.audioSession){
      try{ navigator.audioSession.type = "playback"; }catch(e){}
    }
    this.ready = true;
  };

  AudioEngine.prototype.outputLatency = function(){
    if(!this.ctx) return 0;
    const value = Number(this.ctx.outputLatency || this.ctx.baseLatency || 0);
    return Number.isFinite(value) && value > 0 ? value : 0;
  };

  AudioEngine.prototype.setReverb = function(level){
    const amount = CONFIG.reverbLevels[level] == null ? CONFIG.reverbLevels.low : CONFIG.reverbLevels[level];
    if(this.reverbSend && this.ctx) this.reverbSend.gain.setTargetAtTime(amount, this.ctx.currentTime, 0.02);
    return amount;
  };

  AudioEngine.prototype.createSessionBus = function(options = {}){
    if(!this.ctx) return null;
    if(typeof options === "number") options = { gain: options };
    const channel = options.channel === "metronome" ? "metronome" : "sfx";
    const bus = this.ctx.createGain();
    bus.gain.value = Number.isFinite(options.gain) ? Math.max(0, options.gain) : 1;
    bus.__drumbeatChannel = channel;
    bus.__drumbeatClosed = false;
    if(channel === "metronome") bus.connect(this.metronomeGain);
    else{
      bus.connect(this.sfxGain);
      if(this.reverbSend) bus.connect(this.reverbSend);
    }
    if(!this._sessionBuses) this._sessionBuses = new Set();
    this._sessionBuses.add(bus);
    return bus;
  };

  AudioEngine.prototype.closeSessionBus = function(bus, disconnectDelayMs = 300){
    if(!bus || bus.__drumbeatClosed) return;
    bus.__drumbeatClosed = true;
    if(this.ctx){
      const now = this.ctx.currentTime;
      try{
        bus.gain.cancelScheduledValues(now);
        bus.gain.setValueAtTime(0, now);
      }catch(e){ try{ bus.gain.value = 0; }catch(ignore){} }
    }
    if(this._sessionBuses) this._sessionBuses.delete(bus);
    setTimeout(() => { try{ bus.disconnect(); }catch(e){} }, Math.max(0, disconnectDelayMs));
  };

  AudioEngine.prototype._choke = function(group, at){
    for(const list of Object.values(this.voices || {})){
      for(const voice of list.slice()){
        if(voice.choke !== group || voice.t > at + 0.001) continue;
        try{
          voice.g.gain.cancelScheduledValues(at);
          voice.g.gain.setTargetAtTime(0.0001, at, 0.012);
          for(const source of voice.srcs || []){
            try{ source.stop(at + 0.1); }catch(e){}
          }
        }catch(e){}
      }
    }
  };

  AudioEngine.prototype.play = function(pieceId, { gain = 1, when = 0, bus = null, open = false } = {}){
    if(!this.ready || !this.ctx || !PIECE_IDS.includes(pieceId)) return null;
    const time = Math.max(this.ctx.currentTime, Number(when) || this.ctx.currentTime);
    if(pieceId === "hihat") this._choke("hihat", time);
    const target = destinationFor(this, bus);
    const sampleKey = pieceId === "hihat" && open && this.buffers.hihatOpen ? "hihatOpen" : pieceId;
    let voice;
    if(this.buffers[sampleKey]){
      const source = this.ctx.createBufferSource();
      source.buffer = this.buffers[sampleKey];
      const out = this.ctx.createGain();
      out.gain.value = gain;
      source.connect(out);
      out.connect(target);
      if(target === this.sfxGain && this.reverbSend) out.connect(this.reverbSend);
      source.start(time);
      voice = { g: out, srcs: [source], t: time };
    }else{
      voice = this.synth.play(pieceId, time, gain, { bus: target, open });
    }
    if(voice && pieceId === "hihat") voice.choke = "hihat";
    if(voice) this._register(pieceId, voice);
    return voice;
  };

  AudioEngine.prototype._register = function(pieceId, voice){
    const list = this.voices[pieceId] || (this.voices[pieceId] = []);
    list.push(voice);
    const sources = voice.srcs || [];
    for(const source of sources){
      const previous = source.onended;
      source.onended = event => {
        source.__ended = true;
        if(typeof previous === "function") previous.call(source, event);
        if(sources.every(item => item.__ended)){
          const index = list.indexOf(voice);
          if(index >= 0) list.splice(index, 1);
          try{ voice.g.disconnect(); }catch(e){}
        }
      };
    }
    while(list.length > CONFIG.maxPolyphony){
      const oldest = list.shift();
      this._fadeVoice(oldest, 0.05);
    }
  };

  const originalStopAll = AudioEngine.prototype.stopAll;
  AudioEngine.prototype.stopAll = function(fadeSec = 0.3){
    if(this._sessionBuses){
      for(const bus of Array.from(this._sessionBuses)) this.closeSessionBus(bus);
    }
    return originalStopAll.call(this, fadeSec);
  };

  DrumSynth.prototype._out = function(gain, destination = null){
    const out = this.ctx.createGain();
    out.gain.value = gain;
    const target = destination || this._destination || this.e.sfxGain;
    out.connect(target);
    if(target === this.e.sfxGain && this.e.reverbSend) out.connect(this.e.reverbSend);
    return out;
  };

  DrumSynth.prototype.play = function(pieceId, time, gain, options = {}){
    const fn = pieceId === "hihat" && options.open ? this.hihatOpen : this[pieceId];
    if(typeof fn !== "function") return null;
    const previous = this._destination;
    this._destination = options.bus || null;
    let voice;
    try{ voice = fn.call(this, time, gain); }
    finally{ this._destination = previous; }
    if(voice && pieceId === "hihat") voice.choke = "hihat";
    return voice;
  };

  DrumSynth.prototype.hihatOpen = function(time, velocity){
    const out = this._out(velocity), sources = [];
    const noise = this._noise(time, 1.0);
    const highpass = this.ctx.createBiquadFilter();
    highpass.type = "highpass"; highpass.frequency.value = 6500;
    const bandpass = this.ctx.createBiquadFilter();
    bandpass.type = "bandpass"; bandpass.frequency.value = 9500; bandpass.Q.value = 0.6;
    const noiseGain = this.ctx.createGain();
    this._env(noiseGain.gain, time, 0.55, 0.85);
    noise.connect(highpass); highpass.connect(bandpass); bandpass.connect(noiseGain); noiseGain.connect(out);
    sources.push(noise);
    [3520, 5270, 7040].forEach(frequency => {
      const oscillator = this._osc("square", frequency, time, 0.7);
      const filter = this.ctx.createBiquadFilter();
      const oscillatorGain = this.ctx.createGain();
      filter.type = "highpass"; filter.frequency.value = 4000;
      this._env(oscillatorGain.gain, time, 0.012, 0.6);
      oscillator.connect(filter); filter.connect(oscillatorGain); oscillatorGain.connect(out);
      sources.push(oscillator);
    });
    return { g: out, srcs: sources, t: time, choke: "hihat" };
  };

  DrumSynth.prototype.click = function(time, accent, destination = null){
    const oscillator = this.ctx.createOscillator();
    oscillator.type = "sine";
    oscillator.frequency.value = accent ? 1760 : 1175;
    const gain = this.ctx.createGain();
    const peak = accent ? 0.38 : 0.22;
    gain.gain.setValueAtTime(peak, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.055);
    oscillator.connect(gain);
    gain.connect(destination || this.e.metronomeGain);
    oscillator.start(time);
    oscillator.stop(time + 0.07);
    return { g: gain, srcs: [oscillator], t: time };
  };

  Metronome.prototype.start = function({ at = null, beat = 0, gain = 1 } = {}){
    if(!this.audio.ready || this.isOn) return false;
    this.isOn = true;
    this._beat = Number.isFinite(beat) ? Math.floor(beat) : 0;
    this._nextTime = Number.isFinite(at) ? at : this.audio.now() + 0.08;
    this.anchor = { time: this._nextTime, beat: this._beat };
    this._stopAt = Infinity;
    this._tempo = [];
    this.bus = this.audio.createSessionBus({ channel: "metronome", gain });
    this._timer = setInterval(() => this._tick(), this.interval || 25);
    this._tick();
    return true;
  };

  Metronome.prototype.stop = function(){
    this.isOn = false;
    clearInterval(this._timer);
    this._timer = null;
    this.visualQueue.length = 0;
    this._tempo = [];
    this._stopAt = Infinity;
    if(this.bus) this.audio.closeSessionBus(this.bus);
    this.bus = null;
  };

  Metronome.prototype.stopAt = function(time){
    this._stopAt = Number.isFinite(time) ? time : Infinity;
    if(this.isOn) this._tick();
  };

  Metronome.prototype.setBpm = function(value){
    const bpm = Math.max(40, Math.min(220, Number(value) || 90));
    if(this.isOn) this.anchor = { time: this._nextTime, beat: this._beat };
    this.bpm = bpm;
    return bpm;
  };

  Metronome.prototype.setTempoAt = function(at, bpm){
    if(!this._tempo) this._tempo = [];
    if(Number.isFinite(at) && Number.isFinite(bpm)){
      this._tempo.push({ at, bpm: Math.max(40, Math.min(220, bpm)) });
      this._tempo.sort((a, b) => a.at - b.at);
    }
  };

  Metronome.prototype.nextDownbeatAfter = function(time){
    const anchor = this.anchor || { time: this._nextTime || this.audio.now(), beat: this._beat || 0 };
    const spb = 60 / this.bpm;
    const beatsPerBar = Math.max(1, this.beatsPerBar || 4);
    const k = Math.ceil((time - anchor.time) / spb - 1e-6);
    const beat = anchor.beat + k;
    const position = ((beat % beatsPerBar) + beatsPerBar) % beatsPerBar;
    const toBar = (beatsPerBar - position) % beatsPerBar;
    return anchor.time + (k + toBar) * spb;
  };

  Metronome.prototype._tick = function(){
    if(!this.isOn || !this.audio.ready) return;
    const now = this.audio.now();
    if(now >= this._stopAt){ this.stop(); return; }
    let spb = 60 / this.bpm;
    const skip = typeof skipLateBeats === "function"
      ? skipLateBeats(this._nextTime, this._beat, now, spb, CONFIG.lateSkipSec)
      : (() => {
          if(this._nextTime >= now - CONFIG.lateSkipSec) return { nextTime: this._nextTime, beat: this._beat };
          const count = Math.ceil((now - CONFIG.lateSkipSec - this._nextTime) / spb);
          return { nextTime: this._nextTime + count * spb, beat: this._beat + count };
        })();
    this._nextTime = skip.nextTime;
    this._beat = skip.beat;
    const horizon = now + (this.lookahead || 0.12);
    while(this._nextTime < horizon && this._nextTime < this._stopAt){
      while(this._tempo && this._tempo.length && this._tempo[0].at <= this._nextTime + 0.002){
        const change = this._tempo.shift();
        this._nextTime = change.at;
        this.bpm = change.bpm;
        this.anchor = { time: change.at, beat: this._beat };
        spb = 60 / this.bpm;
      }
      const accent = this._beat % Math.max(1, this.beatsPerBar || 4) === 0;
      this.audio.synth.click(this._nextTime, accent, this.bus);
      this.visualQueue.push({ t: this._nextTime, beat: this._beat });
      this._nextTime += spb;
      this._beat++;
    }
  };

  Metronome.prototype.drainVisuals = function(){
    const now = Clock.heardNow(), out = [];
    while(this.visualQueue.length && this.visualQueue[0].t <= now + 0.012) out.push(this.visualQueue.shift());
    return out;
  };

  LoopScheduler.prototype.start = function(events, loopDurSec, options = {}){
    this.stop();
    const duration = Number(loopDurSec);
    if(!(duration > 0)) return false;
    this.events = (events || []).map(event => {
      const raw = Number(event.timeSec) || 0;
      const timeSec = ((raw % duration) + duration) % duration;
      return Object.assign({}, event, { timeSec });
    }).sort((a, b) => a.timeSec - b.timeSec);
    this.loopDur = duration;
    this.loopCount = options.loops == null ? Infinity : Math.max(0, options.loops);
    this.metroBeats = !!options.metroBeats;
    this.bpm = Number(options.bpm) || 90;
    const meter = options.meter || "4/4";
    this.beatsPerBar = Number(options.beatsPerBar) || (typeof parseMeter === "function" ? parseMeter(meter).beatsPerBar : 4);
    this.startTime = Number.isFinite(options.at) ? options.at : this.audio.now() + (Number.isFinite(options.delaySec) ? options.delaySec : 0.15);
    this._evIndex = 0;
    this._loop = 0;
    this._beatNext = this.startTime;
    this._beatIdx = Number.isFinite(options.beat) ? options.beat : 0;
    this.visualQueue = [];
    this.bus = this.audio.createSessionBus({ channel: "sfx", gain: Number.isFinite(options.gain) ? options.gain : 1 });
    this.metroBus = this.metroBeats ? this.audio.createSessionBus({ channel: "metronome" }) : null;
    this.playing = true;
    this._timer = setInterval(() => this._tick(), 25);
    this._tick();
    return true;
  };

  LoopScheduler.prototype.stop = function(){
    this.playing = false;
    clearInterval(this._timer);
    this._timer = null;
    this.visualQueue.length = 0;
    if(this.bus) this.audio.closeSessionBus(this.bus);
    if(this.metroBus) this.audio.closeSessionBus(this.metroBus);
    this.bus = null;
    this.metroBus = null;
  };

  LoopScheduler.prototype.posMs = function(){
    return this.playing ? (Clock.heardNow() - this.startTime) * 1000 : 0;
  };

  LoopScheduler.prototype._tick = function(){
    if(!this.playing || !(this.loopDur > 0)) return;
    const now = this.audio.now();
    const horizon = now + 0.12;
    if(this.events.length){
      while(this.playing && this._loop < this.loopCount){
        if(this._evIndex >= this.events.length){ this._evIndex = 0; this._loop++; continue; }
        const event = this.events[this._evIndex];
        const time = this.startTime + this._loop * this.loopDur + event.timeSec;
        if(time >= horizon) break;
        this._evIndex++;
        if(time < now - CONFIG.lateSkipSec) continue;
        this.audio.play(event.pieceId, { gain: event.gain, when: time, bus: this.bus, open: !!event.open });
        this.visualQueue.push({ t: time, pieceId: event.pieceId, gain: event.gain, open: !!event.open });
      }
    }else if(!this.metroBeats){
      this._loop = this.loopCount;
    }
    if(this.metroBeats){
      const spb = 60 / this.bpm;
      const end = this.startTime + this.loopCount * this.loopDur;
      if(this._beatNext < now - CONFIG.lateSkipSec){
        const count = Math.ceil((now - CONFIG.lateSkipSec - this._beatNext) / spb);
        this._beatNext += count * spb;
        this._beatIdx += count;
      }
      while(this._beatNext < horizon && this._beatNext < end - 0.001){
        this.audio.synth.click(this._beatNext, this._beatIdx % Math.max(1, this.beatsPerBar || 4) === 0, this.metroBus || this.audio.metronomeGain);
        this._beatNext += spb;
        this._beatIdx++;
      }
    }
    const end = this.startTime + this.loopCount * this.loopDur;
    const eventsDone = !this.events.length || this._loop >= this.loopCount;
    if(Number.isFinite(end) && eventsDone && now > end + 0.05){
      const done = this.onFinish;
      this.stop();
      if(typeof done === "function") done();
    }
  };

  LoopScheduler.prototype.drainVisuals = function(){
    const now = Clock.heardNow(), out = [];
    while(this.visualQueue.length && this.visualQueue[0].t <= now + 0.012) out.push(this.visualQueue.shift());
    return out;
  };
})();

/* ================================================================
   ScheduleQueue — 가변 템포 연습용 절대 오디오 시각 큐
   ================================================================ */
class ScheduleQueue {
  constructor(audio){
    this.audio = audio;
    this.q = [];
    this.visual = [];
    this.timer = null;
    this.bus = null;
    this.playing = false;
  }
  enqueue(events){
    for(const event of events || []){
      if(!event || !Number.isFinite(event.t) || !PIECE_IDS.includes(event.pieceId)) continue;
      this.q.push(Object.assign({}, event));
    }
    this.q.sort((a, b) => a.t - b.t);
    return this.q.length;
  }
  start({ gain = 1 } = {}){
    if(this.playing) return;
    this.playing = true;
    this.bus = this.audio.createSessionBus({ channel: "sfx", gain });
    this.timer = setInterval(() => this._tick(), 25);
    this._tick();
  }
  stop(){
    this.playing = false;
    clearInterval(this.timer);
    this.timer = null;
    this.q.length = 0;
    this.visual.length = 0;
    if(this.bus) this.audio.closeSessionBus(this.bus);
    this.bus = null;
  }
  _tick(){
    if(!this.playing || !this.audio.ready) return;
    const now = this.audio.now(), horizon = now + 0.12;
    while(this.q.length && this.q[0].t < horizon){
      const event = this.q.shift();
      if(event.t < now - CONFIG.lateSkipSec) continue;
      this.audio.play(event.pieceId, {
        gain: Number.isFinite(event.gain) ? event.gain : CONFIG.gains.normal,
        when: event.t,
        bus: this.bus,
        open: !!event.open
      });
      this.visual.push(event);
    }
  }
  drainVisuals(){
    const now = Clock.heardNow(), out = [];
    while(this.visual.length && this.visual[0].t <= now + 0.012) out.push(this.visual.shift());
    return out;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  App.clock = Clock;
  App.countdown = Countdown;
});
