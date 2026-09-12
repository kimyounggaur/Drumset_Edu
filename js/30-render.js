"use strict";

/* global App, CONFIG, KIT, PHOTO_KIT, PIECE_IDS, KitRenderer, SequencerUI,
          GameStateManager, APP_STATES, $, clamp, rgba, shade, TAU, parseMeter, countLabels */

/* ================================================================
   히트존·라벨 데이터 — KIT 원본 값은 변경하지 않는다
   ================================================================ */
Object.assign(PHOTO_KIT, {
  hihat:    { x: 0.092, y: 0.555, r: 0.084 },
  kick:     { x: 0.476, y: 0.125, r: 0.055 },
  snare:    { x: 0.282, y: 0.602, r: 0.091 },
  tomHigh:  { x: 0.364, y: 0.364, r: 0.081 },
  tomMid:   { x: 0.580, y: 0.355, r: 0.079 },
  tomFloor: { x: 0.690, y: 0.589, r: 0.109 },
  crash16:  { x: 0.184, y: 0.333, r: 0.115 },
  crash18:  { x: 0.696, y: 0.244, r: 0.119 },
  ride:     { x: 0.857, y: 0.436, r: 0.117 },
  splash:   { x: 0.470, y: 0.240, r: 0.065 }
});

const HIT_EXTRA = {
  vector: [
    {
      pieceId: "kick",
      z: 4,
      rectFromGeom: geometry => ({
        x: geometry.cx - geometry.r * 0.22,
        y: geometry.cy + geometry.r,
        w: geometry.r * 0.44,
        h: geometry.r * 0.62
      })
    }
  ],
  photo: [
    { pieceId: "kick", z: 4, rect: { x: 0.445, y: 0.445, w: 0.060, h: 0.210 } },
    { pieceId: "kick", z: 0, rect: { x: 0.345, y: 0.078, w: 0.255, h: 0.080 } }
  ]
};

const LABEL_ANCHORS = {
  vector: {
    kick: { mode: "inside-top", k: 0.74 },
    crash18: { mode: "left" },
    default: { mode: "below" }
  },
  photo: {
    kick: { mode: "above" },
    default: { mode: "below" }
  }
};

CONFIG.labelAllowance = Number.isFinite(CONFIG.labelAllowance) ? CONFIG.labelAllowance : 0.03;
CONFIG.openHatRingRatio = Number.isFinite(CONFIG.openHatRingRatio) ? CONFIG.openHatRingRatio : 0.62;
CONFIG.seq = Object.assign({ minCellPx: 16 }, CONFIG.seq || {});

function kitContentBounds(){
  const aspect = CONFIG.refH / CONFIG.refW;
  const bounds = { minX: 0, maxX: 1, minY: 0, maxY: 1 };
  for(const id of PIECE_IDS){
    const piece = KIT[id], rx = piece.r, ry = piece.r / aspect;
    bounds.minX = Math.min(bounds.minX, piece.x - rx);
    bounds.maxX = Math.max(bounds.maxX, piece.x + rx);
    bounds.minY = Math.min(bounds.minY, piece.y - ry);
    bounds.maxY = Math.max(bounds.maxY, piece.y + ry + CONFIG.labelAllowance / aspect);
  }
  return bounds;
}

function needsRender(){
  if(typeof App === "undefined" || !App.state || !App.kit) return true;
  const live = new Set(["freeplay", "grooveGuide", "gameCountdown", "gamePlaying"]);
  if(live.has(App.state.current)) return true;
  return !!(
    (App.particles && App.particles.parts && App.particles.parts.length) ||
    (typeof App.kit.isAnimating === "function" && App.kit.isAnimating()) ||
    (App.calib && App.calib.on) ||
    (App.forceFrames || 0) > 0
  );
}

(function installResponsiveStyles(){
  if(document.getElementById("drumbeat-render-v2-styles")) return;
  const style = document.createElement("style");
  style.id = "drumbeat-render-v2-styles";
  style.textContent = `
    #home-hero img { mix-blend-mode:multiply; }
    body.guide-side #panel-guide {
      top:0; bottom:0; left:0; right:auto; width:min(44vw,400px); height:auto;
      min-height:0; border-bottom:0; border-right:1.5px solid var(--line); padding:8px 10px;
    }
    body.guide-side .guide-controls .btn,
    body.guide-side .speed-btns button { font-size:12px; padding:6px 9px; }
    body.guide-side .seq-cell { min-height:14px; min-width:0; }
    body:not(.guide-side) #panel-guide { height:auto; max-height:45vh; min-height:0; }
    body.compact-ui .topbar {
      height:56px; min-height:56px; flex-wrap:nowrap; overflow-x:auto; overflow-y:hidden;
      padding:7px 8px; gap:6px; scrollbar-width:none;
    }
    body.compact-ui .topbar::-webkit-scrollbar { display:none; }
    body.compact-ui .topbar .btn { flex:0 0 auto; }
    body.compact-ui .topbar .sep { display:none; }
    body.compact-ui .metro-group { flex:0 0 auto; padding:3px 7px; }
    body.compact-ui .metro-group input[type=range] { width:88px; }
    .seq-cell.on.open { background:transparent; box-shadow:inset 0 0 0 3px var(--cell); }
    .seq-cell.on.open.accent { box-shadow:inset 0 0 0 4px var(--cell); }
    #seq-grid.bar-wrap { display:flex; flex-direction:column; gap:9px; }
    .seq-bar-block { border:1px solid var(--line); border-radius:8px; padding:5px; background:#fff; }
    .seq-bar-title { color:var(--muted); font-size:10.5px; font-weight:800; margin:0 0 4px 80px; }
    .seq-bar-grid { display:grid; gap:3px; align-items:stretch; }
    .seq-count-label, .seq-bar-label { font-size:10px; color:var(--muted); justify-content:flex-end; }
    .seq-count { min-height:15px; display:flex; align-items:center; justify-content:center;
      color:var(--muted); font-size:9.5px; font-variant-numeric:tabular-nums; }
    .seq-count.ph { color:var(--ink); font-weight:900; }
    .seq-bar-head { grid-column:auto; min-height:15px; display:flex; align-items:center; justify-content:center;
      color:var(--muted); font-size:9px; white-space:nowrap; }
    body.portrait-pad #toast { top:72px; bottom:auto; }
  `;
  document.head.appendChild(style);
})();

(function patchKitRenderer(){
  const originalSetViewport = KitRenderer.prototype.setViewport;
  const originalSetMode = KitRenderer.prototype.setMode;

  function fontFamily(){
    return (typeof App !== "undefined" && App.font) || "system-ui, sans-serif";
  }

  function makeCanvas(width, height){
    if(typeof OffscreenCanvas === "function") return new OffscreenCanvas(width, height);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }

  function staticSticks(ctx, radius, renderer){
    ctx.save();
    ctx.globalAlpha = 0.92;
    for(const [rotation, offset] of [[-0.42, -radius * 0.18], [-0.18, radius * 0.12]]){
      ctx.save();
      ctx.rotate(rotation);
      ctx.translate(0, offset);
      const length = radius * 1.5, width = Math.max(3, radius * 0.07);
      const gradient = ctx.createLinearGradient(-length * 0.5, 0, length * 0.55, 0);
      gradient.addColorStop(0, "#caa05e");
      gradient.addColorStop(1, "#8d6e3f");
      ctx.fillStyle = gradient;
      renderer._rr(ctx, -length * 0.5, -width / 2, length, width, width / 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(length * 0.52, 0, width * 0.75, 0, TAU);
      ctx.fillStyle = "#6d4c2b";
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  KitRenderer.prototype.setViewport = function(rect){
    originalSetViewport.call(this, rect);
    this.invalidateCaches();
    this._extraZoneSignature = "";
    if(typeof App !== "undefined") App.forceFrames = Math.max(App.forceFrames || 0, 2);
  };

  KitRenderer.prototype.setMode = function(mode, image){
    originalSetMode.call(this, mode, image);
    this.invalidateCaches();
    this._extraZoneSignature = "";
    if(typeof App !== "undefined") App.forceFrames = Math.max(App.forceFrames || 0, 2);
  };

  KitRenderer.prototype.invalidateCaches = function(){
    this._renderCache = null;
    this.bgLayer = null;
    this.sprites = {};
  };

  KitRenderer.prototype.extraZones = function(){
    const rect = this.mode === "image" && this.photoImg ? this.photoRect() : this.rect;
    const signature = [this.mode, rect.x, rect.y, rect.w, rect.h].join("|");
    if(this._extraZoneSignature === signature && this._extraZones) return this._extraZones;
    const source = this.mode === "image" && this.photoImg ? HIT_EXTRA.photo : HIT_EXTRA.vector;
    this._extraZones = source.map(zone => {
      if(typeof zone.rectFromGeom === "function") return Object.assign({ pieceId: zone.pieceId, z: zone.z }, zone.rectFromGeom(this.geom(zone.pieceId)));
      const item = zone.rect;
      return {
        pieceId: zone.pieceId,
        z: zone.z,
        x: rect.x + item.x * rect.w,
        y: rect.y + item.y * rect.h,
        w: item.w * rect.w,
        h: item.h * rect.h
      };
    });
    this._extraZoneSignature = signature;
    return this._extraZones;
  };

  KitRenderer.prototype.hitTest = function(px, py){
    let best = null, bestZ = -Infinity, bestDistance = Infinity;
    const consider = (pieceId, z, distance) => {
      if(z > bestZ || (z === bestZ && distance < bestDistance)){
        best = pieceId; bestZ = z; bestDistance = distance;
      }
    };
    for(const pieceId of PIECE_IDS){
      const geometry = this.geom(pieceId);
      const distance = Math.hypot(px - geometry.cx, py - geometry.cy);
      if(distance <= geometry.r * 1.06 + 4) consider(pieceId, KIT[pieceId].z, distance);
    }
    for(const zone of this.extraZones()){
      if(px >= zone.x && px <= zone.x + zone.w && py >= zone.y && py <= zone.y + zone.h){
        consider(zone.pieceId, zone.z, zone.w + zone.h);
      }
    }
    return best;
  };

  KitRenderer.prototype._labelMetrics = function(ctx, pieceId){
    const geometry = this.geom(pieceId), piece = KIT[pieceId];
    const large = App.progress && App.progress.settings && App.progress.settings.largeLabels ? 1.3 : 1;
    const size = Math.max(10, Math.min(18, geometry.r * 0.24 * large));
    ctx.save();
    ctx.font = `700 ${size}px ${fontFamily()}`;
    const textWidth = ctx.measureText(piece.nameKo).width;
    ctx.restore();
    const badgeRadius = size * 0.78;
    const width = badgeRadius * 2 + 4 + textWidth;
    const height = Math.max(size * 1.6, badgeRadius * 2);
    const group = this.mode === "image" && this.photoImg ? LABEL_ANCHORS.photo : LABEL_ANCHORS.vector;
    const anchor = group[pieceId] || group.default;
    let x = geometry.cx, y = geometry.cy + geometry.r + size * 1.15;
    if(anchor.mode === "above") y = geometry.cy - geometry.r - size * 0.9;
    else if(anchor.mode === "inside-top") y = geometry.cy - geometry.r * (anchor.k == null ? 0.74 : anchor.k);
    else if(anchor.mode === "left") x = geometry.cx - geometry.r - 8 - width / 2;
    return { geometry, piece, size, badgeRadius, textWidth, width, height, x, y };
  };

  KitRenderer.prototype._drawLabel = function(ctx, pieceId){
    const m = this._labelMetrics(ctx, pieceId);
    const left = m.x - m.width / 2;
    const badgeX = left + m.badgeRadius;
    const textX = left + m.badgeRadius * 2 + 4 + m.textWidth / 2;
    const lit = this.anim[pieceId].t < 0.15;
    const badgeColor = m.piece.color === "#ECEFF1" ? "#78909c" : m.piece.color;
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.beginPath();
    ctx.arc(badgeX, m.y, m.badgeRadius * (lit ? 1.25 : 1), 0, TAU);
    ctx.fillStyle = lit ? shade(badgeColor, 0.25) : badgeColor;
    ctx.fill();
    ctx.strokeStyle = lit ? rgba("#F4C542", 0.9) : "rgba(0,0,0,.25)";
    ctx.lineWidth = lit ? 3 : 1.2;
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.font = `900 ${m.size * 0.95}px ${fontFamily()}`;
    ctx.fillText(m.piece.keyLabel, badgeX, m.y + 0.5);
    ctx.font = `700 ${m.size}px ${fontFamily()}`;
    ctx.fillStyle = "rgba(35,30,25,.82)";
    ctx.strokeStyle = "rgba(255,255,255,.75)";
    ctx.lineWidth = 3;
    ctx.lineJoin = "round";
    ctx.strokeText(m.piece.nameKo, textX, m.y);
    ctx.fillText(m.piece.nameKo, textX, m.y);
    ctx.restore();
    if(!this._labelRects) this._labelRects = {};
    this._labelRects[pieceId] = { x: m.x - m.width / 2, y: m.y - m.height / 2, w: m.width, h: m.height };
  };

  KitRenderer.prototype._drawKickExtraBadge = function(ctx){
    if(!this.keyguide) return;
    const zone = this.extraZones().find(item => item.pieceId === "kick" && item.z >= 4);
    if(!zone) return;
    const radius = Math.max(9, Math.min(14, zone.w * 0.28));
    const x = zone.x + zone.w / 2, y = zone.y + Math.min(zone.h * 0.72, radius * 2.2);
    ctx.save();
    ctx.fillStyle = "rgba(198,40,40,.92)";
    ctx.strokeStyle = "rgba(255,255,255,.9)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, radius, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.font = `900 ${radius * 1.1}px ${fontFamily()}`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("2", x, y + 0.5);
    ctx.restore();
  };

  KitRenderer.prototype._drawOpenHatRing = function(ctx){
    if(!this.keyguide) return;
    const geometry = this.geom("hihat");
    const radius = geometry.r * CONFIG.openHatRingRatio;
    ctx.save();
    ctx.strokeStyle = "rgba(90,65,10,.72)";
    ctx.lineWidth = Math.max(1.5, geometry.r * 0.025);
    ctx.setLineDash([Math.max(3, geometry.r * 0.08), Math.max(3, geometry.r * 0.07)]);
    ctx.beginPath(); ctx.arc(geometry.cx, geometry.cy, radius, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(35,30,25,.78)";
    ctx.font = `800 ${Math.max(9, geometry.r * 0.15)}px ${fontFamily()}`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("○", geometry.cx + radius * 0.72, geometry.cy - radius * 0.72);
    ctx.restore();
  };

  KitRenderer.prototype.buildCaches = function(){
    const dpr = Math.max(1, (typeof App !== "undefined" && App.dpr) || 1);
    const canvasWidth = Math.max(1, (App.canvas && App.canvas.width) || Math.ceil(innerWidth * dpr));
    const canvasHeight = Math.max(1, (App.canvas && App.canvas.height) || Math.ceil(innerHeight * dpr));
    const signature = [
      this.mode, this.rect.x, this.rect.y, this.rect.w, this.rect.h,
      dpr, canvasWidth, canvasHeight, fontFamily(),
      App.progress && App.progress.settings && App.progress.settings.largeLabels ? "large" : "normal",
      this.photoImg ? `${this.photoImg.width}x${this.photoImg.height}` : "none"
    ].join("|");
    if(this._renderCache && this._renderCache.signature === signature) return this._renderCache;

    const background = makeCanvas(canvasWidth, canvasHeight);
    const backgroundContext = background.getContext("2d");
    backgroundContext.setTransform(dpr, 0, 0, dpr, 0, 0);
    this._drawBackground(backgroundContext, this.rect);
    if(this.mode === "image" && this.photoImg){
      const photo = this.photoRect();
      backgroundContext.save();
      backgroundContext.shadowColor = "rgba(31,33,37,.18)";
      backgroundContext.shadowBlur = 24;
      backgroundContext.shadowOffsetY = 8;
      backgroundContext.drawImage(this.photoImg, photo.x, photo.y, photo.w, photo.h);
      backgroundContext.restore();
    }

    const sprites = {};
    if(this.mode !== "image" || !this.photoImg){
      for(const pieceId of PIECE_IDS){
        const geometry = this.geom(pieceId);
        const pixelSize = Math.max(1, Math.ceil(geometry.r * 2.3 * dpr));
        const sprite = makeCanvas(pixelSize, pixelSize);
        const spriteContext = sprite.getContext("2d");
        spriteContext.setTransform(dpr, 0, 0, dpr, pixelSize / 2, pixelSize / 2);
        const rest = { scale: 1, rot: 0, headBright: 0 };
        if(KIT[pieceId].type === "drum") this._drawDrum(spriteContext, pieceId, geometry.r, rest);
        else this._drawCymbal(spriteContext, pieceId, geometry.r, rest);
        if(pieceId === "snare") staticSticks(spriteContext, geometry.r, this);
        sprites[pieceId] = { canvas: sprite, size: pixelSize, cssSize: pixelSize / dpr };
      }
    }
    this.bgLayer = background;
    this.sprites = sprites;
    this._renderCache = { signature, dpr, background, sprites };
    return this._renderCache;
  };

  KitRenderer.prototype.draw = function(ctx){
    const cache = this.buildCaches();
    ctx.drawImage(cache.background, 0, 0, cache.background.width / cache.dpr, cache.background.height / cache.dpr);
    const photo = this.mode === "image" && this.photoImg;
    const order = PIECE_IDS.slice().sort((a, b) => KIT[a].z - KIT[b].z);
    if(photo){
      for(const pieceId of order) this._drawOverlayOnly(ctx, pieceId);
    }else{
      for(const pieceId of order){
        const geometry = this.geom(pieceId), fx = this._hitFx(pieceId), sprite = cache.sprites[pieceId];
        if(!sprite) continue;
        ctx.save();
        ctx.translate(geometry.cx, geometry.cy);
        ctx.rotate(fx.rot);
        ctx.scale(fx.scale, fx.scale);
        ctx.drawImage(sprite.canvas, -sprite.cssSize / 2, -sprite.cssSize / 2, sprite.cssSize, sprite.cssSize);
        ctx.restore();
        if(fx.headBright > 0){
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = Math.min(1, fx.headBright * 0.6);
          ctx.fillStyle = "#fff";
          ctx.beginPath(); ctx.arc(geometry.cx, geometry.cy, geometry.r * 0.86, 0, TAU); ctx.fill();
          ctx.restore();
        }
        this._drawHitOverlays(ctx, pieceId, geometry);
      }
    }
    this._labelRects = {};
    if(this.keyguide) for(const pieceId of PIECE_IDS) this._drawLabel(ctx, pieceId);
    this._drawKickExtraBadge(ctx);
    this._drawOpenHatRing(ctx);
    for(const pieceId of Object.keys(this.hints)){
      const geometry = this.geom(pieceId), alpha = clamp(this.hints[pieceId] / 0.25, 0, 1);
      ctx.save();
      ctx.strokeStyle = rgba("#23262b", 0.5 * alpha);
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 7]);
      ctx.beginPath(); ctx.arc(geometry.cx, geometry.cy, geometry.r + 7, 0, TAU); ctx.stroke();
      ctx.restore();
    }
  };

  KitRenderer.prototype.isAnimating = function(){
    if(this.shakeT < 0.12 || Object.keys(this.hints || {}).length) return true;
    for(const pieceId of PIECE_IDS){
      const animation = this.anim[pieceId];
      if(!animation) continue;
      if(animation.ripples.length || animation.glows.length) return true;
      if(KIT[pieceId].type === "cymbal" ? animation.t < 1.5 : animation.t < 0.15) return true;
    }
    return false;
  };

  KitRenderer.prototype.auditLabels = function(ctx = App.ctx){
    const rectangles = {};
    for(const pieceId of PIECE_IDS){
      const m = this._labelMetrics(ctx, pieceId);
      rectangles[pieceId] = { x: m.x - m.width / 2, y: m.y - m.height / 2, w: m.width, h: m.height };
    }
    const overlaps = [];
    const intersects = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    for(let i = 0; i < PIECE_IDS.length; i++){
      const aId = PIECE_IDS[i], a = rectangles[aId];
      for(let j = i + 1; j < PIECE_IDS.length; j++){
        const bId = PIECE_IDS[j], b = rectangles[bId];
        if(intersects(a, b)) overlaps.push({ type: "label", a: aId, b: bId });
      }
      for(const otherId of PIECE_IDS){
        if(KIT[otherId].z <= KIT[aId].z) continue;
        const geometry = this.geom(otherId);
        const nearX = clamp(geometry.cx, a.x, a.x + a.w);
        const nearY = clamp(geometry.cy, a.y, a.y + a.h);
        if(Math.hypot(geometry.cx - nearX, geometry.cy - nearY) < geometry.r){
          overlaps.push({ type: "piece", label: aId, piece: otherId });
        }
      }
    }
    return overlaps;
  };
})();

/* ================================================================
   layout — 실제 콘텐츠 경계를 포함한 반응형 캔버스 배치
   ================================================================ */
layout = function(){
  const width = innerWidth, height = innerHeight;
  const state = App.state ? App.state.current : "boot";
  const portrait = height > width * 1.05;
  const compact = width < 720 || height < 520;
  const guideSide = state === "grooveGuide" && width > height && height <= 520;
  document.body.classList.toggle("compact-ui", compact);
  document.body.classList.toggle("guide-side", guideSide);

  const dprCap = App.quality === "low" ? 1.5 : 2;
  App.dpr = Math.min(window.devicePixelRatio || 1, dprCap);
  const canvas = App.canvas;
  const pixelWidth = Math.round(width * App.dpr), pixelHeight = Math.round(height * App.dpr);
  if(canvas.width !== pixelWidth) canvas.width = pixelWidth;
  if(canvas.height !== pixelHeight) canvas.height = pixelHeight;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  App.ctx.setTransform(App.dpr, 0, 0, App.dpr, 0, 0);

  let top = 0, bottom = height, left = 0, availableWidth = width;
  if(state === "freeplay") top = $("#bar-top").offsetHeight || 0;
  if(state === "grooveGuide" && !guideSide) top = $("#panel-guide").offsetHeight || Math.min(height * 0.45, 240);
  if(document.body.classList.contains("portrait-pad")) bottom -= $("#padbar").offsetHeight || 0;
  if(guideSide){
    const panel = $("#panel-guide");
    const panelWidth = panel.offsetWidth || Math.min(width * 0.44, 400);
    left = panelWidth;
    availableWidth = Math.max(120, width - panelWidth);
    top = 0;
  }
  const area = { x: left, y: top, w: availableWidth, h: Math.max(120, bottom - top) };
  const bounds = kitContentBounds();
  const contentWidth = bounds.maxX - bounds.minX;
  const contentHeight = bounds.maxY - bounds.minY;
  const aspect = CONFIG.refH / CONFIG.refW;
  let kitWidth = area.w * 0.98 / contentWidth;
  if(kitWidth * aspect * contentHeight > area.h * 0.98) kitWidth = area.h * 0.98 / (aspect * contentHeight);
  if(!portrait && width >= 1000) kitWidth = Math.min(kitWidth, 1280);
  const kitHeight = kitWidth * aspect;
  App.kit.setViewport({
    x: area.x + (area.w - kitWidth * contentWidth) / 2 - bounds.minX * kitWidth,
    y: area.y + (area.h - kitHeight * contentHeight) / 2 - bounds.minY * kitHeight,
    w: kitWidth,
    h: kitHeight
  });
  App.renderArea = area;
  App.forceFrames = Math.max(App.forceFrames || 0, 2);
  if(typeof App.kit.buildCaches === "function") App.kit.buildCaches();
};

/* ================================================================
   SequencerUI — 마디 줄바꿈·카운팅·오픈 셀·자동 스크롤
   ================================================================ */
(function patchSequencer(){
  function meterOf(groove){
    return typeof parseMeter === "function"
      ? parseMeter(groove.meter || "4/4")
      : { beatsPerBar: 4, compound: false };
  }

  function labelsOf(groove){
    if(typeof countLabels === "function") return countLabels(groove);
    const meter = meterOf(groove), out = [], subdivisions = groove.stepsPerBeat;
    const simple = { 1: [""], 2: ["", "&"], 3: ["", "&", "a"], 4: ["", "e", "&", "a"] };
    for(let i = 0; i < groove.steps; i++){
      const inBar = i % (meter.beatsPerBar * subdivisions), sub = inBar % subdivisions;
      out.push(sub === 0 ? String(Math.floor(inBar / subdivisions) + 1) : ((simple[subdivisions] || [])[sub] || "·"));
    }
    return out;
  }

  function appendRowLabel(parent, pieceId, ui, includeRole = false){
    const piece = KIT[pieceId];
    const label = document.createElement("div");
    label.className = "seq-label";
    const dot = document.createElement("span");
    dot.className = "dot";
    dot.style.background = piece.color;
    const name = document.createTextNode(piece.nameKo + " ");
    const key = document.createElement("span");
    key.className = "kbd";
    key.textContent = piece.keyLabel;
    label.append(dot, name, key);
    if(includeRole){
      const role = document.createElement("button");
      const current = App.guide && App.guide.roles ? App.guide.roles[pieceId] || "me" : "me";
      role.type = "button";
      role.className = "seq-role v2-chip";
      role.dataset.role = current;
      role.textContent = current === "me" ? "🥁 내가" : current === "app" ? "🔊 앱이" : "🔇 끄기";
      role.onclick = () => {
        if(!App.guide || !App.guide.roles) return;
        const next = { me: "app", app: "off", off: "me" }[App.guide.roles[pieceId] || "me"];
        App.guide.roles[pieceId] = next;
        role.dataset.role = next;
        role.textContent = next === "me" ? "🥁 내가" : next === "app" ? "🔊 앱이" : "🔇 끄기";
        if(App.ui && typeof App.ui.syncGuideControls === "function") App.ui.syncGuideControls();
      };
      label.appendChild(role);
      ui.roleButtons[pieceId] = role;
    }
    parent.appendChild(label);
  }

  function appendPlainLabel(parent, text, className){
    const label = document.createElement("div");
    label.className = `seq-label ${className || ""}`.trim();
    label.textContent = text;
    parent.appendChild(label);
  }

  function makeStepCell(ui, groove, pieceId, step){
    const cell = document.createElement("div");
    cell.className = "seq-cell";
    cell.dataset.step = String(step);
    cell.dataset.pieceId = pieceId;
    const meter = meterOf(groove), perBar = meter.beatsPerBar * groove.stepsPerBeat;
    if(step % groove.stepsPerBeat === 0) cell.classList.add("beat-start");
    if(step % perBar === 0) cell.classList.add("bar-start");
    const character = (groove.pattern[pieceId] || "")[step] || ".";
    if(character !== "."){
      cell.classList.add("on");
      if(character === "X" || character === "O") cell.classList.add("accent");
      if(character === "g") cell.classList.add("ghost");
      if(character === "o" || character === "O") cell.classList.add("open");
      const color = KIT[pieceId].color === "#ECEFF1" ? "#90a4ae" : KIT[pieceId].color;
      cell.style.setProperty("--cell", color);
    }
    ui.cells[pieceId][step] = cell;
    return cell;
  }

  SequencerUI.prototype.build = function(groove){
    this.groove = groove;
    const grid = $("#seq-grid"), wrap = $("#seq-wrap");
    grid.replaceChildren();
    grid.classList.remove("bar-wrap");
    grid.style.display = "";
    this.cells = {};
    this._countCells = [];
    this._barBlocks = [];
    this.roleButtons = {};
    const rows = PIECE_IDS.filter(pieceId => groove.usedPieces.includes(pieceId));
    for(const pieceId of rows) this.cells[pieceId] = new Array(groove.steps);
    const meter = meterOf(groove);
    const perBar = meter.beatsPerBar * groove.stepsPerBeat;
    this._stepsPerBar = perBar;
    const expectedWidth = innerWidth > innerHeight && innerHeight <= 520 ? Math.min(innerWidth * 0.44, 400) - 20 : innerWidth - 28;
    const contentWidth = Math.max(160, wrap.clientWidth || expectedWidth);
    const perCell = (contentWidth - 80) / Math.max(1, groove.steps);
    this.barWrap = perCell < CONFIG.seq.minCellPx;
    const counting = !App.progress || !App.progress.settings ||
      (App.progress.settings.counting !== false && App.progress.settings.showCounting !== false);
    const labels = labelsOf(groove);

    if(this.barWrap){
      grid.classList.add("bar-wrap");
      grid.style.gridTemplateColumns = "";
      for(let bar = 0; bar < groove.bars; bar++){
        const start = bar * perBar, end = Math.min(groove.steps, start + perBar);
        const block = document.createElement("section");
        block.className = "seq-bar-block";
        block.dataset.bar = String(bar);
        const title = document.createElement("div");
        title.className = "seq-bar-title";
        title.textContent = `마디 ${bar + 1}`;
        const inner = document.createElement("div");
        inner.className = "seq-bar-grid";
        inner.style.gridTemplateColumns = `minmax(72px,auto) repeat(${end - start}, minmax(13px,1fr))`;
        for(const pieceId of rows){
          appendRowLabel(inner, pieceId, this, bar === 0);
          for(let step = start; step < end; step++) inner.appendChild(makeStepCell(this, groove, pieceId, step));
        }
        if(counting){
          appendPlainLabel(inner, "카운트", "seq-count-label");
          for(let step = start; step < end; step++){
            const cell = document.createElement("div");
            cell.className = "seq-count";
            cell.textContent = labels[step] || "";
            this._countCells[step] = cell;
            inner.appendChild(cell);
          }
        }
        block.append(title, inner);
        grid.appendChild(block);
        this._barBlocks[bar] = block;
      }
    }else{
      grid.style.gridTemplateColumns = `minmax(78px,auto) repeat(${groove.steps}, minmax(13px,1fr))`;
      appendPlainLabel(grid, "마디", "seq-bar-label");
      for(let step = 0; step < groove.steps; step++){
        const head = document.createElement("div");
        head.className = "seq-bar-head";
        if(step % perBar === 0) head.textContent = String(Math.floor(step / perBar) + 1);
        grid.appendChild(head);
      }
      for(const pieceId of rows){
        appendRowLabel(grid, pieceId, this, true);
        for(let step = 0; step < groove.steps; step++) grid.appendChild(makeStepCell(this, groove, pieceId, step));
      }
      if(counting){
        appendPlainLabel(grid, "카운트", "seq-count-label");
        for(let step = 0; step < groove.steps; step++){
          const cell = document.createElement("div");
          cell.className = "seq-count";
          cell.textContent = labels[step] || "";
          this._countCells[step] = cell;
          grid.appendChild(cell);
        }
      }
    }
    this.phStep = -1;
    this._phBar = -1;
    this._phBeat = -1;
  };

  SequencerUI.prototype._eachCol = function(step, callback){
    if(step < 0) return;
    for(const pieceId of Object.keys(this.cells)){
      const cell = this.cells[pieceId][step];
      if(cell) callback(cell);
    }
    if(this._countCells && this._countCells[step]) callback(this._countCells[step]);
  };

  SequencerUI.prototype.playhead = function(step){
    if(step === this.phStep) return;
    this._eachCol(this.phStep, cell => cell.classList.remove("ph"));
    this.phStep = step;
    this._eachCol(step, cell => cell.classList.add("ph"));
    const reduced = App.reducedMotion && App.reducedMotion();
    const bar = Math.floor(step / Math.max(1, this._stepsPerBar || 1));
    if(this.barWrap && bar !== this._phBar){
      const block = this._barBlocks[bar];
      if(block && typeof block.scrollIntoView === "function") block.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
      this._phBar = bar;
      return;
    }
    const beat = Math.floor(step / Math.max(1, this.groove.stepsPerBeat));
    const wrap = $("#seq-wrap");
    if(!this.barWrap && beat !== this._phBeat && wrap.scrollWidth > wrap.clientWidth){
      const firstPiece = Object.keys(this.cells)[0], cell = firstPiece && this.cells[firstPiece][step];
      if(cell){
        const left = Math.max(0, cell.offsetLeft - wrap.clientWidth * 0.3);
        if(typeof wrap.scrollTo === "function") wrap.scrollTo({ left, behavior: reduced ? "auto" : "smooth" });
        else wrap.scrollLeft = left;
      }
      this._phBeat = beat;
    }
  };

  SequencerUI.prototype.clearPlayhead = function(){
    this._eachCol(this.phStep, cell => cell.classList.remove("ph"));
    this.phStep = -1;
    this._phBar = -1;
    this._phBeat = -1;
  };
})();

(function patchRenderGate(){
  const originalRenderFrame = renderFrame;
  renderFrame = function(){
    if(!needsRender()) return false;
    if(App.forceFrames > 0) App.forceFrames--;
    App.drawCount = (App.drawCount || 0) + 1;
    originalRenderFrame();
    return true;
  };

  const originalStateSet = GameStateManager.prototype.set;
  GameStateManager.prototype.set = function(state, payload = null){
    const result = originalStateSet.call(this, state, payload);
    App.forceFrames = Math.max(App.forceFrames || 0, 2);
    return result;
  };
})();

document.addEventListener("DOMContentLoaded", () => {
  App.font = getComputedStyle(document.body).fontFamily;
  App.forceFrames = Math.max(App.forceFrames || 0, 2);
  if(document.fonts && document.fonts.ready){
    document.fonts.ready.then(() => {
      App.font = getComputedStyle(document.body).fontFamily;
      if(App.kit && typeof App.kit.invalidateCaches === "function") App.kit.invalidateCaches();
      if(App.kit && typeof App.kit.buildCaches === "function") App.kit.buildCaches();
      App.forceFrames = Math.max(App.forceFrames || 0, 1);
    });
  }
});
