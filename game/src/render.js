// Draws the map through the camera: terrain (cached in 8x8-tile chunks), props, buildings,
// wandering folk, the preview, and on top, at a fixed readable size, moods and numbers.
import { IMG } from './assets.js';
import { B, FOLK, RANGE, INN_RANGE } from './data.js';
import * as S from './sim.js';
import { C, text, drawBuilding, drawFolk, moodIcon, FOLK_H, rr, bowlIcon, panel } from './draw.js';
import { cam, TS, VIEW, worldToScreen, visibleTiles, isOverview } from './camera.js';
import * as FX from './fx.js';

const U = TS / 64; // old art offsets were written for 64-px tiles
const hash = (x, y, k = 0) => { let h = (x * 73856093) ^ (y * 19349663) ^ (k * 83492791); h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ---------- terrain, cached in chunks of 8x8 tiles (each at most 1024 device px a side) ----------
const CH = 8, PAD = 2;
let chunks = new Map(), chunkKey = '';
export const chunkStats = () => ({ count: chunks.size, px: [...chunks.values()].reduce((a, c) => a + c.cv.width * c.cv.height, 0), maxSide: Math.max(0, ...[...chunks.values()].map(c => Math.max(c.cv.width, c.cv.height))) });

function paintTerrain(c, lv, x0, y0, x1, y1) {
  // paints tiles x0..x1, y0..y1 (in world coordinates; the caller clips)
  const ter = (x, y) => (x < 0 || y < 0 || x >= lv.w || y >= lv.h) ? null : S.terr(lv, x, y);
  const X0 = Math.max(0, x0), Y0 = Math.max(0, y0), X1 = Math.min(lv.w - 1, x1), Y1 = Math.min(lv.h - 1, y1);
  for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
    const g = IMG[hash(x, y) < 0.5 ? 'ter-grass' : 'ter-grass-2'] || IMG['ter-grass'];
    if (g) c.drawImage(g, x * TS, y * TS, TS, TS); else { c.fillStyle = (x + y) % 2 ? '#7DB45A' : '#78ae55'; c.fillRect(x * TS, y * TS, TS, TS); }
  }
  // soft darker patches under forest and rock
  for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
    const t = ter(x, y);
    if (t === 'forest' || t === 'rock') {
      const cx = x * TS + TS / 2, cy = y * TS + 36 * U;
      const gr = c.createRadialGradient(cx, cy, 6 * U, cx, cy, 44 * U);
      gr.addColorStop(0, t === 'forest' ? 'rgba(40,80,40,0.35)' : 'rgba(110,100,80,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = gr; c.fillRect(x * TS - TS / 4, y * TS - TS / 4, TS * 1.5, TS * 1.5);
    }
  }
  // water
  for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) if (ter(x, y) === 'water') {
    const wi = IMG['ter-water'];
    if (wi) c.drawImage(wi, (x % 2) * 64, (y % 2) * 64, 64, 64, x * TS, y * TS, TS, TS);
    else { c.fillStyle = C.river; c.fillRect(x * TS, y * TS, TS, TS); }
  }
  // shorelines: earthy bank + foam on water edges that touch land
  const bank = 14 * U, step = TS / 8;
  for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) if (ter(x, y) === 'water') {
    const X = x * TS, Y = y * TS;
    const sides = [[0, -1, X, Y, TS, 0], [0, 1, X, Y + TS, TS, 0], [-1, 0, X, Y, 0, TS], [1, 0, X + TS, Y, 0, TS]];
    for (const [dx, dy, sx, sy, w, h] of sides) {
      const n = ter(x + dx, y + dy); if (!n || n === 'water') continue;
      const g = dx === 0 ? c.createLinearGradient(sx, sy, sx, sy - dy * bank) : c.createLinearGradient(sx, sy, sx - dx * bank, sy);
      g.addColorStop(0, 'rgba(150,120,70,0.85)'); g.addColorStop(0.35, 'rgba(230,220,180,0.55)'); g.addColorStop(1, 'rgba(91,155,200,0)');
      c.fillStyle = g;
      if (dx === 0) c.fillRect(sx, dy < 0 ? sy : sy - bank, w, bank); else c.fillRect(dx < 0 ? sx : sx - bank, sy, bank, h);
      c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 2 * U; c.beginPath();
      if (dx === 0) { const yy = sy - dy * bank / 2; c.moveTo(sx + 2 * U, yy); for (let k = 0; k <= 8; k++) c.lineTo(sx + k * step, yy + Math.sin(k * 1.7 + x) * 1.5 * U); }
      else { const xx = sx - dx * bank / 2; c.moveTo(xx, sy + 2 * U); for (let k = 0; k <= 8; k++) c.lineTo(xx + Math.sin(k * 1.7 + y) * 1.5 * U, sy + k * step); }
      c.stroke();
    }
  }
  // round off convex water corners with grass
  const gim = IMG['ter-grass'];
  const gpat = gim ? c.createPattern((() => { const pc = document.createElement('canvas'); pc.width = pc.height = TS; pc.getContext('2d').drawImage(gim, 0, 0, TS, TS); return pc; })(), 'repeat') : '#7DB45A';
  const R = 18 * U;
  for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) if (ter(x, y) === 'water') {
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const a = ter(x + dx, y), b = ter(x, y + dy);
      if ((a && a !== 'water') && (b && b !== 'water')) {
        const cx = x * TS + (dx > 0 ? TS : 0), cy = y * TS + (dy > 0 ? TS : 0);
        const ox = cx - dx * R, oy = cy - dy * R; // circle centre inside the water tile
        const a0 = Math.atan2(cy - oy, 0), a1 = Math.atan2(0, cx - ox); let da = a1 - a0; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
        const pts = []; for (let k = 0; k <= 10; k++) { const an = a0 + da * k / 10; pts.push([ox + Math.cos(an) * R, oy + Math.sin(an) * R]); }
        c.save(); c.beginPath(); c.moveTo(cx, cy); for (const [px, py] of pts) c.lineTo(px, py); c.closePath(); c.fillStyle = gpat; c.fill();
        c.beginPath(); pts.forEach(([px, py], k) => k ? c.lineTo(px, py) : c.moveTo(px, py)); c.strokeStyle = 'rgba(150,120,70,0.75)'; c.lineWidth = 3 * U; c.stroke(); c.restore();
      }
    }
  }
  // lair shelf glow
  for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) if (lv.map[y][x] === 'L') {
    const cx = x * TS + TS / 2, cy = y * TS + 40 * U;
    const gr = c.createRadialGradient(cx, cy, 4 * U, cx, cy, 40 * U);
    gr.addColorStop(0, 'rgba(255,170,80,0.55)'); gr.addColorStop(1, 'rgba(255,140,60,0)');
    c.fillStyle = gr; c.fillRect(x * TS - 8 * U, y * TS - 8 * U, TS + 16 * U, TS + 16 * U);
  }
}
function buildChunk(lv, cx, cy, r) {
  const x0 = cx * CH, y0 = cy * CH, nx = Math.min(CH, lv.w - x0), ny = Math.min(CH, lv.h - y0);
  const ww = nx * TS + 2 * PAD, wh = ny * TS + 2 * PAD;
  const cv = document.createElement('canvas'); cv.width = Math.ceil(ww * r); cv.height = Math.ceil(wh * r);
  const c = cv.getContext('2d');
  c.scale(cv.width / ww, cv.height / wh); c.translate(PAD - x0 * TS, PAD - y0 * TS);
  c.beginPath(); c.rect(x0 * TS - PAD, y0 * TS - PAD, ww, wh); c.clip();
  paintTerrain(c, lv, x0 - 1, y0 - 1, x0 + nx, y0 + ny);
  return { cv, x: x0 * TS - PAD, y: y0 * TS - PAD, w: ww, h: wh };
}
// pxPerLogical: device px per logical px (canvas scale x devicePixelRatio).
function drawTerrain(ctx, lv, pxPerLogical, vt) {
  const r = Math.min(1024 / (CH * TS + 2 * PAD), Math.max(0.25, pxPerLogical));
  const key = lv.name + ':' + (IMG['ter-grass'] ? 1 : 0) + (IMG['ter-water'] ? 1 : 0) + ':' + r.toFixed(3);
  if (key !== chunkKey) { chunks = new Map(); chunkKey = key; }
  for (let cy = Math.floor(vt.y0 / CH); cy <= Math.floor(vt.y1 / CH); cy++) for (let cx = Math.floor(vt.x0 / CH); cx <= Math.floor(vt.x1 / CH); cx++) {
    const id = cx + ',' + cy;
    let ch = chunks.get(id); if (!ch) { ch = buildChunk(lv, cx, cy, r); chunks.set(id, ch); }
    ctx.drawImage(ch.cv, ch.x, ch.y, ch.w, ch.h);
  }
}

// ---------- wandering folk (visual only), in world coordinates ----------
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; }
export const foot = b => ({ x: b.x * TS + TS / 2, y: b.y * TS + 58 * U });
function targetsFor(s, h) {
  const f = FOLK[S.folkOf(h)], out = [foot(h)];
  for (const o of s.b) {
    if (o === h || !S.inRange(o, h)) continue;
    if (f.loves.includes(o.kind) || (S.isHome(o) && o.res > 0 && S.folkOf(o) !== S.folkOf(h)) || o.kind === 'green' || o.kind === 'inn' || o.kind === 'well') out.push(foot(o));
  }
  return out;
}
export function updateWalkers(g, dt) {
  const s = g.sim; if (!s) return;
  const party = g.party, gath = g.gathering;
  const alive = new Set();
  for (const h of S.homes(s)) {
    if (h.kind === 'lair') continue;
    const places = gath ? gath.homes.get(h.id) : null; // where this home's walkers stand at the gathering
    const want = party ? h.res : Math.max(places ? places.length : 0, Math.min(h.res, 3));
    let list = g.walkers.get(h.id); if (!list) { list = []; g.walkers.set(h.id, list); }
    alive.add(h.id);
    while (list.length < want) {
      const r = rng(h.id * 977 + list.length * 131 + s.level * 7919), p = foot(h);
      list.push({ x: p.x + (r() - 0.5) * 30, y: p.y, tx: p.x, ty: p.y, wait: r() * 2, r, folk: S.folkOf(h), flip: false, ph: r() * 6 });
    }
    list.length = want;
    const tg = party || gath ? null : targetsFor(s, h);
    list.forEach((w, i) => {
      let sp = 36;
      if (party) { w.tx = party.gx + Math.cos(w.ph * 7) * (60 + (w.ph * 37 % 120)); w.ty = party.gy + 30 + Math.sin(w.ph * 7) * (36 + (w.ph * 23 % 60)); w.wait = 0; sp = 105; }
      else if (gath) {
        if (!places || i >= places.length) { w.moving = false; return; } // one walker per resident goes (80 at most)
        if (!w.gath) { // its place in the rings round the Well, reached in about 2 s
          w.tx = places[i].x; w.ty = places[i].y;
          w.gath = Math.max(60, Math.hypot(w.tx - w.x, w.ty - w.y) / 2);
        }
        sp = w.gath; w.wait = 0;
      } else if (w.gath) { w.gath = 0; }
      const dx = w.tx - w.x, dy = w.ty - w.y, d = Math.hypot(dx, dy);
      if (d < 2) {
        w.moving = false;
        if (tg) { w.wait -= dt; if (w.wait <= 0) { const t = tg[(w.r() * tg.length) | 0]; w.tx = t.x + (w.r() - 0.5) * 51; w.ty = t.y + (w.r() - 0.5) * 15; w.wait = 1 + w.r() * 3; } }
      } else {
        const st = sp * dt; w.moving = true;
        w.x += dx / d * Math.min(st, d); w.y += dy / d * Math.min(st, d); w.flip = dx < 0;
      }
    });
  }
  for (const id of [...g.walkers.keys()]) if (!alive.has(id)) g.walkers.delete(id);
}

// ---------- main world draw ----------
const rangeRect = (lv, x, y, r) => ({ x0: Math.max(0, x - r), y0: Math.max(0, y - r), x1: Math.min(lv.w - 1, x + r), y1: Math.min(lv.h - 1, y + r) });
function strokeRange(ctx, rc, { fill = null, dash = null, color = 'rgba(255,248,220,0.9)', lw = 3 } = {}) {
  const k = cam.k, X = rc.x0 * TS, Y = rc.y0 * TS, Wd = (rc.x1 - rc.x0 + 1) * TS, Hd = (rc.y1 - rc.y0 + 1) * TS;
  ctx.save();
  if (fill) { ctx.fillStyle = fill; ctx.fillRect(X, Y, Wd, Hd); }
  if (dash) ctx.setLineDash(dash.map(d => d / k));
  ctx.lineWidth = lw / k; ctx.strokeStyle = color; const i = lw / k / 2;
  ctx.strokeRect(X + i, Y + i, Wd - 2 * i, Hd - 2 * i);
  ctx.restore();
}
// Homes outlined by the harmony toggle.
export const outlinedHomes = (g, s) => g.outlines ? S.homes(s).filter(h => h.res > 0 && S.happiness(s, h) < s.lv.goal.harmony) : [];

export function drawWorld(ctx, g, t) {
  const s = g.sim, lv = s.lv, k = cam.k, over = isOverview();
  ctx.save();
  ctx.beginPath(); ctx.rect(VIEW.x, VIEW.y, VIEW.w, VIEW.h); ctx.clip();
  ctx.fillStyle = '#c9b582'; ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  ctx.save();
  ctx.translate(VIEW.x - cam.x * k, VIEW.y - cam.y * k); ctx.scale(k, k);
  const vt = visibleTiles(0);
  drawTerrain(ctx, lv, g.pxPerLogical || 1, vt);

  // water shimmer
  ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2 * U;
  for (let y = vt.y0; y <= vt.y1; y++) for (let x = vt.x0; x <= vt.x1; x++) if (S.terr(lv, x, y) === 'water' && !s.grid[y][x]) {
    for (let q = 0; q < 2; q++) {
      const ph = t * 1.2 + hash(x, y, q) * 6, px = x * TS + 10 * U + hash(x, y, q + 3) * 36 * U, py = y * TS + 16 * U + q * 26 * U + Math.sin(ph) * 3 * U;
      ctx.globalAlpha = 0.25 + 0.25 * Math.sin(ph * 0.7); ctx.beginPath(); ctx.moveTo(px, py); ctx.quadraticCurveTo(px + 6 * U, py - 3 * U, px + 12 * U, py); ctx.stroke();
    }
  }
  ctx.restore();

  // level colour grade
  if (lv.grade) { ctx.fillStyle = lv.grade; ctx.fillRect(0, 0, lv.w * TS, lv.h * TS); }

  const pv = g.preview; // {tile, kind|clear, res}
  if (pv && pv.tile) {
    const { x, y } = pv.tile;
    if (pv.kind === 'inn') strokeRange(ctx, rangeRect(lv, x, y, INN_RANGE), { dash: [12, 8], color: 'rgba(255,236,170,0.95)', fill: 'rgba(255,240,190,0.08)' });
    strokeRange(ctx, rangeRect(lv, x, y, RANGE), { fill: 'rgba(255,240,190,0.18)' });
    // liked / disliked things in a home ghost's range
    if (pv.kind && B[pv.kind].folk) {
      const f = FOLK[B[pv.kind].folk];
      for (const o of s.b) if (S.inRange(o, pv.tile) && !(o.x === x && o.y === y)) {
        const love = f.loves.includes(o.kind), hate = f.hates.includes(o.kind);
        if (love || hate) { ctx.lineWidth = 4 / k; ctx.strokeStyle = love ? 'rgba(80,190,70,0.95)' : 'rgba(220,70,60,0.95)'; rr(ctx, o.x * TS + 6, o.y * TS + 6, TS - 12, TS - 12, 14); ctx.stroke(); }
      }
    }
    ctx.lineWidth = 4 / k; ctx.strokeStyle = pv.res && !pv.res.ok ? '#ff8a7a' : '#fff6d0';
    rr(ctx, x * TS + 3, y * TS + 3, TS - 6, TS - 6, 12); ctx.stroke();
  }

  if (g.gathering) wellGlow(ctx, g.gathering, t, false);
  // drawables sorted by foot y; sprites stand up to ~1.4 tiles above their tile
  const inX = x => x >= vt.x0 - 1 && x <= vt.x1 + 1, inY = y => y >= vt.y0 - 1 && y <= vt.y1 + 2;
  const items = [];
  for (let y = Math.max(0, vt.y0 - 1); y <= Math.min(lv.h - 1, vt.y1 + 2); y++) for (let x = Math.max(0, vt.x0 - 1); x <= Math.min(lv.w - 1, vt.x1 + 1); x++) {
    if (s.grid[y][x]) continue;
    const tr = S.terr(lv, x, y);
    if (tr === 'forest' || tr === 'rock') items.push({ y: y * TS + TS, x, d: () => drawProp(ctx, tr, x, y, t) });
  }
  for (const b of s.b) {
    if (!inX(b.x) || !inY(b.y)) continue;
    const bt = g.born.get(b.id);
    items.push({ y: b.y * TS + TS + (b.kind === 'troll' || b.kind === 'bridge' ? -60 : 0), x: b.x, d: () => {
      let sx = 1, sy = 1;
      if (bt !== undefined) { const q = t - bt; if (q < 0.8) { const e = Math.exp(-q * 7) * Math.sin(q * 22); sx = 1 - e * 0.18; sy = 1 + e * 0.25; } }
      const cleared = pv && pv.clear && pv.tile && pv.tile.x === b.x && pv.tile.y === b.y;
      ctx.save(); ctx.fillStyle = 'rgba(40,30,15,0.18)'; ctx.beginPath(); ctx.ellipse(b.x * TS + TS / 2, b.y * TS + 56 * U, 26 * U, 8 * U, 0, 0, 7); ctx.fill(); ctx.restore();
      drawBuilding(ctx, b.kind, b.x * TS, b.y * TS, { ts: TS, sx, sy, alpha: cleared ? 0.55 : 1, tint: cleared ? 'rgba(220,70,60,0.35)' : null });
    } });
  }
  const wx0 = (vt.x0 - 1) * TS, wx1 = (vt.x1 + 2) * TS, wy0 = (vt.y0 - 1) * TS, wy1 = (vt.y1 + 2) * TS;
  for (const list of g.walkers.values()) for (const w of list) {
    if (w.x < wx0 || w.x > wx1 || w.y < wy0 || w.y > wy1) continue;
    items.push({ y: w.y, x: 0, d: () => {
      const bob = w.moving ? Math.abs(Math.sin(t * 9 + w.ph)) * 4.5 : Math.sin(t * 2 + w.ph) * 0.9;
      ctx.fillStyle = 'rgba(40,30,15,0.2)'; ctx.beginPath(); ctx.ellipse(w.x, w.y, 10, 3.75, 0, 0, 7); ctx.fill();
      drawFolk(ctx, w.folk, w.x, w.y - bob, FOLK_H[w.folk] * U, w.flip);
    } });
  }
  // sitting dragon beside its lair
  const lair = s.b.find(b => b.kind === 'lair');
  if (lair && lair.res > 0 && !(g.party && g.party.flying)) {
    const px = lair.x * TS + 50 * U, py = lair.y * TS + 50 * U;
    items.push({ y: py, x: 0, d: () => { ctx.fillStyle = 'rgba(40,30,15,0.2)'; ctx.beginPath(); ctx.ellipse(px, py, 22 * U, 6 * U, 0, 0, 7); ctx.fill(); drawFolk(ctx, 'dragon', px, py + Math.sin(t * 1.5) * U, 80 * U); } });
  }
  // ghost building
  if (pv && pv.tile && pv.kind) items.push({ y: pv.tile.y * TS + TS + 0.5, x: pv.tile.x, d: () => {
    drawBuilding(ctx, pv.kind, pv.tile.x * TS, pv.tile.y * TS, { ts: TS, alpha: 0.78, tint: pv.res && !pv.res.ok && !pv.costOnly ? 'rgba(230,60,50,0.45)' : null });
  } });
  items.sort((a, b) => a.y - b.y || a.x - b.x);
  for (const it of items) it.d();

  if (g.gathering) wellGlow(ctx, g.gathering, t, true);
  // the home whose card is open: a soft outline on its tile
  const sel = g.card && g.card.type === 'building' ? s.b.find(o => o.id === g.card.id) : null;
  if (sel && S.isHome(sel)) {
    ctx.save(); ctx.lineWidth = 10 / k; ctx.strokeStyle = 'rgba(255,250,225,0.35)'; rr(ctx, sel.x * TS + 4, sel.y * TS + 4, TS - 8, TS - 8, 16); ctx.stroke();
    ctx.lineWidth = 4 / k; ctx.strokeStyle = `rgba(255,248,215,${0.8 + 0.15 * Math.sin(t * 3)})`; rr(ctx, sel.x * TS + 4, sel.y * TS + 4, TS - 8, TS - 8, 16); ctx.stroke(); ctx.restore();
  }
  // harmony outlines (pulsing amber)
  const outl = outlinedHomes(g, s);
  if (!over) for (const h of outl) {
    ctx.save(); ctx.lineWidth = 6 / k; ctx.strokeStyle = `rgba(240,160,40,${0.75 + 0.25 * Math.sin(t * 6)})`; rr(ctx, h.x * TS + 3, h.y * TS + 3, TS - 6, TS - 6, 14); ctx.stroke(); ctx.restore();
  }
  FX.draw(ctx, 'world');
  ctx.restore(); // back to screen space (still clipped to the viewport)

  if (g.party || g.gathering) drawLanterns(ctx, t, g.party || g.gathering);
  // at the overview the tiles are small: the outlines are drawn on screen, a size that reads
  if (over) for (const h of outl) {
    const p = worldToScreen(h.x * TS + TS / 2, h.y * TS + TS / 2), r = Math.max(TS * k, 40) / 2 + 2;
    ctx.save(); ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(255,250,230,0.85)'; rr(ctx, p.x - r, p.y - r, 2 * r, 2 * r, 12); ctx.stroke();
    ctx.lineWidth = 4; ctx.strokeStyle = `rgba(235,140,20,${0.8 + 0.2 * Math.sin(t * 6)})`; rr(ctx, p.x - r, p.y - r, 2 * r, 2 * r, 12); ctx.stroke(); ctx.restore();
  }

  // moods over homes, at a fixed size on screen
  const showNums = g.showNumbers && !over, ms = k >= 0.99 ? 28 : k >= 0.6 ? 24 : 16;
  for (const h of S.homes(s)) {
    if (!inX(h.x) || !inY(h.y)) continue;
    const v = S.happiness(s, h), m = S.mood(v);
    const p = worldToScreen(h.x * TS + TS / 2, h.y * TS);
    const cx = p.x, cy = p.y - (over ? 6 : 18 * k) + Math.sin(t * 2.4 + h.id) * 3 * Math.min(1, k * 1.5);
    if (h.res === 0) { ctx.save(); ctx.globalAlpha = 0.55; moodIcon(ctx, m, cx, cy, ms * 0.8); ctx.restore(); continue; }
    moodIcon(ctx, m, cx, cy, ms);
    if (S.hungry(s) && !over) bowlIcon(ctx, cx - ms - 2, cy + 2, ms);
    if (showNums) text(ctx, String(v), cx + ms * 0.85, cy, { size: 26, align: 'left', color: v >= s.lv.goal.harmony ? C.leaf : '#9a4a10', stroke: '#fff8e8', sw: 6 });
  }
  // preview: net change numbers over homes, and the ghost home's own mood
  if (pv && pv.res && !over) {
    for (const h of S.homes(s)) {
      const d = pv.res.deltas.get(h.id); if (!d) continue;
      const p = worldToScreen(h.x * TS + TS / 2, h.y * TS + TS * 0.42);
      text(ctx, (d > 0 ? '+' : '−') + Math.abs(d), p.x, p.y, { size: 30, align: 'center', color: d > 0 ? '#2f8a2a' : '#c0392b', stroke: '#fff8e8', sw: 7 });
    }
    if (pv.res.ghostHap !== undefined) {
      const p = worldToScreen(pv.tile.x * TS + TS / 2, pv.tile.y * TS);
      const cx = p.x, cy = Math.max(VIEW.y + 22, p.y - 22 * k);
      const m = S.mood(pv.res.ghostHap);
      ctx.save(); ctx.fillStyle = 'rgba(255,248,230,0.92)'; rr(ctx, cx - 44, cy - 20, 88, 40, 14); ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
      moodIcon(ctx, m, cx - 20, cy, 24);
      text(ctx, String(pv.res.ghostHap), cx + 18, cy + 1, { size: 28, align: 'center' });
    }
    if (pv.kind === 'inn' && pv.tile) { // name the outer square
      const r = innLabelRect(lv, pv.tile);
      panel(ctx, r.x, r.y, r.w, r.h, { r: 14, lw: 2, shadow: false, alpha: 0.92 });
      text(ctx, 'calms grudges', r.x + r.w / 2, r.y + r.h / 2 + 1, { size: 26, align: 'center', weight: 500 });
    }
  }
  FX.drawFloaters(ctx, worldToScreen);
  if (outl.length) drawEdgeArrows(ctx, outl, t);
  ctx.restore();
}

// Where "calms grudges" goes: just inside an edge of the Inn's dashed square that is on screen (top,
// then bottom, left, right), centred on the part of it in view; if no edge shows, under the ghost.
// Always fully inside the viewport, and clear of the zoom buttons' corner.
export function innLabelRect(lv, tile) {
  const w = 200, h = 40, m = 8, V = VIEW;
  const rc = rangeRect(lv, tile.x, tile.y, INN_RANGE);
  const a = worldToScreen(rc.x0 * TS, rc.y0 * TS), b = worldToScreen((rc.x1 + 1) * TS, (rc.y1 + 1) * TS);
  const vx0 = Math.max(a.x, V.x), vx1 = Math.min(b.x, V.x + V.w), vy0 = Math.max(a.y, V.y), vy1 = Math.min(b.y, V.y + V.h);
  const inX = v => v > V.x + 4 && v < V.x + V.w - 4, inY = v => v > V.y + 4 && v < V.y + V.h - 4;
  let x, y;
  if (inY(a.y) && vx1 - vx0 > w) { x = (vx0 + vx1) / 2 - w / 2; y = a.y + m; }
  else if (inY(b.y) && vx1 - vx0 > w) { x = (vx0 + vx1) / 2 - w / 2; y = b.y - m - h; }
  else if (inX(a.x) && vy1 - vy0 > h * 2) { x = a.x + m; y = (vy0 + vy1) / 2 - h / 2; }
  else if (inX(b.x) && vy1 - vy0 > h * 2) { x = b.x - m - w; y = (vy0 + vy1) / 2 - h / 2; }
  else { const p = worldToScreen((tile.x + 0.5) * TS, (tile.y + 1) * TS); x = p.x - w / 2; y = p.y + m; }
  x = Math.max(V.x + 6, Math.min(V.x + V.w - w - 6, x)); y = Math.max(V.y + 6, Math.min(V.y + V.h - h - 6, y));
  if (y + h > V.y + V.h - 214 && x + w > V.x + V.w - 112) x = V.x + V.w - 112 - w; // the zoom buttons' corner
  return { x, y, w, h };
}

// Small arrows on the viewport edge pointing at outlined homes that are off screen.
function drawEdgeArrows(ctx, list, t) {
  const done = [];
  const m = 26, cx0 = VIEW.x + VIEW.w / 2, cy0 = VIEW.y + VIEW.h / 2;
  for (const h of list) {
    const p = worldToScreen(h.x * TS + TS / 2, h.y * TS + TS / 2);
    if (p.x >= VIEW.x && p.x <= VIEW.x + VIEW.w && p.y >= VIEW.y && p.y <= VIEW.y + VIEW.h) continue;
    const ax = Math.max(VIEW.x + m, Math.min(VIEW.x + VIEW.w - m, p.x)), ay = Math.max(VIEW.y + m, Math.min(VIEW.y + VIEW.h - m, p.y));
    if (done.some(([x, y]) => Math.hypot(x - ax, y - ay) < 44)) continue;
    done.push([ax, ay]);
    const a = Math.atan2(p.y - ay, p.x - ax) || Math.atan2(p.y - cy0, p.x - cx0);
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(a);
    ctx.globalAlpha = 0.75 + 0.25 * Math.sin(t * 6);
    ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-12, -15); ctx.lineTo(-6, 0); ctx.lineTo(-12, 15); ctx.closePath();
    ctx.fillStyle = '#F0A030'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = C.ink; ctx.stroke();
    ctx.restore();
  }
}

function drawProp(ctx, tr, x, y, t) {
  const im = IMG[tr === 'forest' ? 'ter-trees' : 'ter-rock'];
  const flip = hash(x, y, 1) < 0.5, sc = 0.94 + hash(x, y, 2) * 0.12, nx = (hash(x, y, 3) - 0.5) * 6 * U, ny = (hash(x, y, 4) - 0.5) * 6 * U;
  const bx = x * TS + TS / 2 + nx, by = y * TS + TS + ny;
  ctx.save(); ctx.translate(bx, by);
  if (tr === 'forest') { const sw = Math.sin(t * 1.1 + x * 0.7 + y * 1.3) * 0.02; ctx.transform(1, 0, sw, 1, 0, 0); }
  ctx.scale((flip ? -sc : sc) * U, sc * U);
  if (im) ctx.drawImage(im, -32, -88, 64, 88);
  else if (tr === 'forest') { ctx.fillStyle = C.leaf; ctx.beginPath(); ctx.arc(-10, -40, 18, 0, 7); ctx.arc(10, -34, 18, 0, 7); ctx.fill(); }
  else { ctx.fillStyle = '#8f8a80'; ctx.beginPath(); ctx.ellipse(0, -20, 26, 18, 0, 0, 7); ctx.fill(); }
  ctx.restore();
}

// The gathering's warm light round the Well, growing as the folk arrive (world coordinates).
function wellGlow(ctx, ga, t, over) {
  const grow = Math.min(1, ga.t / 1.2), pulse = 0.92 + 0.08 * Math.sin(t * 3), R = TS * (2.6 + 0.6 * grow);
  ctx.save();
  ctx.translate(ga.gx, ga.gy); ctx.scale(1, 0.62);
  const gr = ctx.createRadialGradient(0, 0, TS * 0.2, 0, 0, R);
  if (over) {
    ctx.globalCompositeOperation = 'lighter';
    gr.addColorStop(0, `rgba(255,190,90,${0.30 * grow * pulse})`); gr.addColorStop(0.55, `rgba(255,150,60,${0.14 * grow * pulse})`); gr.addColorStop(1, 'rgba(255,140,60,0)');
  } else {
    gr.addColorStop(0, `rgba(255,214,120,${0.55 * grow})`); gr.addColorStop(0.6, `rgba(250,170,80,${0.30 * grow})`); gr.addColorStop(1, 'rgba(240,150,70,0)');
  }
  ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// Strings of lanterns across the viewport (screen space), lighting up as the party or gathering goes on.
function drawLanterns(ctx, t, ev) {
  const lit = Math.min(1, ev.t / (ev.lanternTime || 2));
  for (let row = 0; row < 3; row++) {
    const y0 = VIEW.y + 70 + row * 190;
    ctx.strokeStyle = 'rgba(74,52,38,0.6)'; ctx.lineWidth = 2; ctx.beginPath();
    for (let x = 0; x <= VIEW.w; x += 16) ctx.lineTo(VIEW.x + x, y0 + Math.sin(x / VIEW.w * Math.PI * 3 + row) * 22);
    ctx.stroke();
    for (let q = 0; q < 16; q++) {
      const x = 32 + q * 64, y = y0 + Math.sin(x / VIEW.w * Math.PI * 3 + row) * 22 + 8;
      if (q / 16 > lit) continue;
      const col = ['#F08A3C', '#E8B64C', '#E0565B', '#b98ad8'][(q + row) % 4];
      const gl = ctx.createRadialGradient(x, y, 2, x, y, 22); gl.addColorStop(0, 'rgba(255,220,140,0.55)'); gl.addColorStop(1, 'rgba(255,200,120,0)');
      ctx.fillStyle = gl; ctx.fillRect(x - 22, y - 22, 44, 44);
      ctx.fillStyle = col; rr(ctx, x - 6, y - 8, 12, 16, 4); ctx.fill();
      ctx.fillStyle = 'rgba(255,240,180,0.9)'; ctx.fillRect(x - 3, y - 4, 6, 8);
    }
  }
}

// Mini map for level cards, fitted into a box bw x bh.
export function miniMap(ctx, lv, x, y, bw, bh) {
  const ts = Math.min(bw / lv.w, bh / lv.h), ox = x + (bw - lv.w * ts) / 2, oy = y + (bh - lv.h * ts) / 2;
  const col = { '.': '#7DB45A', 'T': '#3F6E3A', '~': '#5B9BC8', '^': '#9a9284', 'L': '#c07a4a', 'W': '#e8d8a8' };
  for (let r = 0; r < lv.h; r++) for (let c = 0; c < lv.w; c++) { ctx.fillStyle = col[lv.map[r][c]]; ctx.fillRect(ox + c * ts, oy + r * ts, ts + 0.5, ts + 0.5); }
  for (const [kind, c, r] of lv.hamlet || []) { ctx.fillStyle = B[kind].folk ? '#c98a4b' : '#e8c86a'; ctx.fillRect(ox + c * ts + ts * 0.15, oy + r * ts + ts * 0.15, ts * 0.7, ts * 0.7); }
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.strokeRect(ox, oy, lv.w * ts, lv.h * ts);
}
