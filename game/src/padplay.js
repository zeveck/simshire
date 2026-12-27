// The whole game on a controller.
//
// In a valley the left stick glides a tile cursor (the d-pad steps it one tile), and the map follows:
// cross builds what's picked, or looks at what's there. L1 and R1 change what's picked without
// leaving the map; square puts the highlight on the game's own tool column. Everywhere else the stick
// or d-pad moves a highlight between the screen's own buttons (g.btns) and cross presses it.
import { pad, BTN, drawBadge } from './gamepad.js';
import { B, TABS, CLEAR_SLOT, tabOf } from './data.js';
import * as S from './sim.js';
import * as A from './audio.js';
import * as Cam from './camera.js';
import { cam, TS, VIEW } from './camera.js';
import { C, text, measure, rr, panel } from './draw.js';

const CONFIRM = 0, BACK = 1, SQUARE = 2, TRIANGLE = 3, L1 = 4, R1 = 5, L2 = 6, R2 = 7, CREATE = 8, OPTIONS = 9, R3 = 11;
const STEP = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const GLIDE = 560, RUN_UP = 0.5, RUN_S = 0.6;  // the cursor at full tilt: screen px a second, and how much faster a long push gets
const CURVE = 1.6;                             // half a push is a third of the speed
const PAN = 900;                               // the right stick
const EDGE = 1.5;                              // tiles kept between the cursor and the map's edge
const CARD_WAIT = 0.6;                         // s: a card that opened by itself takes no press yet

let h = null, g = null;   // main.js's own pieces, and the game

// ---------- the tile cursor ----------
const cur = { x: 0, y: 0, sim: null, follow: false };   // in tiles; the middle of tile (x, y) is x + 0.5
let push = null, run = 0;
const tile = () => ({ x: Math.floor(cur.x), y: Math.floor(cur.y) });
const lv = () => g.sim.lv;
function put(t) { cur.x = t.x + 0.5; cur.y = t.y + 0.5; cur.sim = g.sim; push = null; run = 0; }
function keepIn() {
  cur.x = Math.max(0.01, Math.min(lv().w - 0.01, cur.x)); cur.y = Math.max(0.01, Math.min(lv().h - 0.01, cur.y));
}
// The same tile cursor the keyboard has.
function show() { keepIn(); const t = tile(); if (!g.cursor || g.cursor.x !== t.x || g.cursor.y !== t.y) g.cursor = t; g.hover = null; }
function inSight() { const p = Cam.worldToScreen(cur.x * TS, cur.y * TS); return Cam.inView(p.x, p.y); }
function intoSight() { if (!inSight()) put(h.nearestVisibleTile(tile())); }

function moveCursor(r, dt) {
  const ox = cur.x, oy = cur.y;
  if (r.dir && r.dpad) { intoSight(); const [dx, dy] = STEP[r.dir], t = tile(); put({ x: Math.max(0, Math.min(lv().w - 1, t.x + dx)), y: Math.max(0, Math.min(lv().h - 1, t.y + dy)) }); cur.follow = true; }
  const sx = pad.waitLetGo ? 0 : pad.x, sy = pad.waitLetGo ? 0 : pad.y, m = Math.hypot(sx, sy);
  if (m > 0) {
    if (!push) { intoSight(); push = { from: tile(), m: 0, x: 0, y: 0 }; }
    if (m > push.m) { push.m = m; push.x = sx; push.y = sy; }
    run = m > 0.9 ? Math.min(1, run + dt / RUN_S) : 0;
    const v = GLIDE * m ** CURVE * (1 + RUN_UP * run) / (TS * cam.k) * dt / m;
    cur.x += sx * v; cur.y += sy * v; keepIn(); cur.follow = true;
  } else if (push) {
    // Let go: the cursor rests mid-tile, and even the quickest flick has moved it one.
    const t = tile(), p = push;
    if (p.m > 0.4 && t.x === p.from.x && t.y === p.from.y) { if (Math.abs(p.x) > Math.abs(p.y)) t.x += Math.sign(p.x); else t.y += Math.sign(p.y); }
    put({ x: Math.max(0, Math.min(lv().w - 1, t.x)), y: Math.max(0, Math.min(lv().h - 1, t.y)) });
  }
  if (cur.x !== ox || cur.y !== oy) g.pvGlide = true;
  // The right stick moves the map, and the cursor stays where it is on the screen.
  if (pad.rx || pad.ry) {
    const was = { x: cam.x, y: cam.y };
    Cam.panBy(-pad.rx * PAN * dt, -pad.ry * PAN * dt);
    cur.x += (cam.x - was.x) / TS; cur.y += (cam.y - was.y) / TS; cur.follow = false; g.pvGlide = true;
    intoSight();
  } else if (cur.follow) { // the map eases along so the cursor never reaches its edge
    const p = Cam.worldToScreen(cur.x * TS, cur.y * TS), mx = EDGE * TS * cam.k;
    const out = (v, a, b) => v < a + mx ? v - a - mx : v > b - mx ? v - b + mx : 0;
    const dx = out(p.x, VIEW.x, VIEW.x + VIEW.w), dy = out(p.y, VIEW.y, VIEW.y + VIEW.h), k = 1 - Math.exp(-dt * 14);
    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) Cam.panBy(-dx * k, -dy * k);
  }
}

// ---------- what's picked ----------
let lastTool = null, tag = null;   // the tool held last, and its name by the cursor: { kind, t }
function pick(kind) {
  if (g.tool !== kind) h.selectTool(kind);
  if (g.tool === kind && B[kind]) { lastTool = kind; g.tab = tabOf(kind); tag = { kind, t: g.t }; }
}
// The next (or last) building this valley has, through the three tabs.
function cycle(step) {
  const all = TABS.flatMap(t => t.tools).filter(k => lv().tools.includes(k));
  const i = all.indexOf(g.tool);
  if (i >= 0) pick(all[(i + step + all.length) % all.length]);
  else pick(all.includes(lastTool) ? lastTool : step > 0 ? all[0] : all[all.length - 1]);
}

// ---------- where the player is ----------
const onMap = () => h.mapActive() && !g.gathering;
function scopeNow() {
  if (g.confirmDel) return g.screen + ':delete';
  if (g.modal) return g.screen + ':' + g.modal;
  if (g.gathering) return 'gathering';
  if (onMap()) return g.card ? 'card' : g.padMenu ? 'menu' : 'map';
  return g.screen;
}
let scope = '', openedAt = 0;
const memory = new Map();
const START = { title: 'play', howto: 'back', intro: 'begin', 'play:pause': 'resume', 'play:folkbook': 'bookclose', 'play:restart': 'restartno',
  'play:complete': 'next', 'party:victory': 'vlevels', 'load:delete': 'delno' };
// Back from one of these, a menu's highlight is where it was.
const CHILD_OF = { title: /^(load|levels|howto)$/, 'play:pause': /^(howto|play:folkbook|play:restart)$/, load: /^load:delete$/ };
function scopeChanged(s) {
  if (g.pf) memory.set(scope, g.pf);
  g.pf = CHILD_OF[s]?.test(scope) ? memory.get(s) || null : null;
  if (s === 'menu') { const k = TABS[g.tab].tools.indexOf(g.tool); g.pf = g.tool === 'clear' ? 'slot' + CLEAR_SLOT : 'slot' + (k + 1 || 1); }
  if (s !== 'menu') g.padMenu = false;
  pad.waitLetGo = true;        // a stick still held from before moves nothing here until it's let go
  scope = s; openedAt = g.t;
}

// ---------- the highlight ----------
const LEFT_OUT = /^(ok|cancel|zoomin|zoomout|cardclose|fs)$/;   // they have their own buttons
const btn = id => g.btns.find(b => b.id === id && !b.disabled);
function stops() {
  const all = g.btns.filter(b => !b.disabled);
  if (scope === 'card') return all.filter(b => /^wish/.test(b.id));
  if (scope === 'menu') return all.filter(b => !LEFT_OUT.test(b.id));
  return all;
}
function focused() {
  const all = stops();
  if (!all.length) { g.pf = null; return null; }
  let b = all.find(o => o.id === g.pf);
  if (b) return b;
  // a saved game scrolled out of sight: back to the nearest
  const first = scope === 'levels' ? all.find(o => o.id === 'lv' + startLevel()) : all.find(o => o.id === START[scope]);
  b = first || all.find(o => scope !== 'load' || /^row/.test(o.id)) || all[0];
  g.pf = b.id;
  return b;
}
const startLevel = () => g.save.current ? g.save.current.level : Math.max(0, Math.min(5, g.save.unlocked) - 1);
// The nearest button that way: straight ahead first, then off to the side.
function nextTo(a, dir) {
  const hz = dir === 'left' || dir === 'right', sg = dir === 'right' || dir === 'down' ? 1 : -1;
  const lo = r => hz ? r.x : r.y, hi = r => hz ? r.x + r.w : r.y + r.h, clo = r => hz ? r.y : r.x, chi = r => hz ? r.y + r.h : r.x + r.w;
  const ahead = [];
  for (const r of stops()) {
    if (r === a || (lo(r) + hi(r) - lo(a) - hi(a)) / 2 * sg <= 4) continue;
    const edge = sg > 0 ? lo(r) - hi(a) : lo(a) - hi(r), size = Math.min(hi(a) - lo(a), hi(r) - lo(r));
    if (edge < -size * 0.6) continue;   // beside it, not past it
    ahead.push({ r, edge: Math.max(0, edge), gap: Math.max(0, clo(r) - chi(a), clo(a) - chi(r)), off: Math.abs(clo(r) + chi(r) - clo(a) - chi(a)) / 2 });
  }
  const side = ahead.some(o => o.gap === 0) ? 2.5 : 0.3;
  const score = o => o.edge + o.gap * side + o.off * 0.15;
  ahead.sort((p, q) => score(p) - score(q));
  return ahead[0]?.r || null;
}
function move(dir) {
  const was = g.pf, f = focused();
  if (!f || f.id !== was) return;   // it just appeared: that was the move
  const m = scope === 'load' && /^(row|del)(\d+)$/.exec(f.id);
  if (m && (dir === 'up' || dir === 'down')) { // the saved games scroll under the highlight
    const rows = h.loadRows(), i = rows.findIndex(r => String(r.id) === m[2]), to = rows[i + (dir === 'down' ? 1 : -1)];
    if (to) { g.pf = (to.broken ? 'del' : m[1]) + to.id; h.showLoadRow(rows.indexOf(to)); A.sfx('sfx-click'); return; }
    if (dir === 'up') return;
  }
  const n = nextTo(f, dir);
  if (n) { g.pf = n.id; A.sfx('sfx-click'); }
}
function press() {
  const b = focused(); if (!b) return;
  const m = scope === 'menu' && /^slot(\d)$/.exec(b.id);
  if (m && +m[1] !== CLEAR_SLOT) { // what's picked goes straight to the map (a locked one says so, and the column stays)
    pick(TABS[g.tab].tools[+m[1] - 1]);
    if (lv().tools.includes(TABS[g.tab].tools[+m[1] - 1])) g.padMenu = false;
    return;
  }
  if (m) { if (g.tool !== 'clear') h.selectTool('clear'); g.padMenu = false; return; }
  if (scope === 'menu' && /^chip/.test(b.id)) g.padMenu = false;
  b.onTap?.();
}
const tap = id => { const b = btn(id); if (b?.onTap) { b.onTap(); return true; } return false; };

function setTab(step) {
  const k = +(/^slot(\d)/.exec(g.pf || '')?.[1] || 1);
  g.tab = (g.tab + step + 3) % 3; A.sfx('sfx-click');
  g.pf = 'slot' + (k === CLEAR_SLOT ? k : Math.min(k, TABS[g.tab].tools.length));
}
// The goals: the card, on the first goal still to meet; again, away.
function goals() {
  if (g.card?.type === 'goals') { g.card = null; g.outlines = false; A.sfx('sfx-click'); return; }
  const all = S.goals(g.sim);
  g.outlines = false;
  h.chipTap(all.find(x => !x.met) || all[0]);
}

// ---------- buttons ----------
// Create went down, and hasn't opened the report. A tap changes the speed, as it's let go (padTick);
// held for a second, it opens "Report a bug" (vendor/report.js).
let createDown = false;
const reportOpen = () => !!window.gameReport?.isOpen();
function mapButton(i) {
  if (i === CONFIRM) {
    const t = tile(); show();
    if (Cam.isOverview()) { h.mapTap(t, 'key'); put(t); }
    else if (g.tool) h.tryAction(t);
    else h.mapTap(t, 'mouse');
  } else if (i === BACK) {
    if (g.tool) h.cancelTool(); else if (g.outlines) { g.outlines = false; A.sfx('sfx-click'); }
  } else if (i === SQUARE) { g.padMenu = true; A.sfx('sfx-click'); }
  else shared(i);
}
// The same on the map and over a card.
function shared(i) {
  if (i === TRIANGLE) h.selectTool('clear');
  else if (i === L1 || i === R1) cycle(i === R1 ? 1 : -1);
  else if (i === L2 || i === R2) {
    const p = Cam.worldToScreen(cur.x * TS, cur.y * TS), at = inSight() ? [p.x, p.y] : [];
    if (!h.zoomStep(i === R2 ? -1 : 1, ...at)) A.sfx('sfx-cant');
    else cur.follow = true;
  }
  else if (i === CREATE) createDown = true;
  else if (i === OPTIONS) h.openPause();
  else if (i === R3) goals();
}
function cardButton(i) {
  if (i === CONFIRM && focused()) { press(); if (g.sel) put(g.sel); cur.follow = false; show(); }   // a wish: the cursor goes to its tile
  else if (i === CONFIRM || i === BACK) { g.card = null; A.sfx('sfx-click'); }
  else if (i === SQUARE) { g.card = null; g.padMenu = true; A.sfx('sfx-click'); }
  else shared(i);
}
function menuButton(i) {
  if (i === CONFIRM) press();
  else if (i === BACK || i === SQUARE) { g.padMenu = false; A.sfx('sfx-click'); }
  else if (i === L1 || i === R1) setTab(i === R1 ? 1 : -1);
  else if (i === TRIANGLE) { g.padMenu = false; h.selectTool('clear'); }
  else if (i === CREATE) createDown = true;
  else if (i === R3) { g.padMenu = false; goals(); }
  else if (i === OPTIONS) h.openPause();
}
function screenButton(i) {
  const early = g.t - openedAt < CARD_WAIT;
  if (scope === 'gathering') { if (i === OPTIONS) h.openPause(); else if ((i === CONFIRM || i === BACK) && !early) h.finishGathering(); return; }
  if (scope === 'party') { if (i === CONFIRM || i === BACK || i === OPTIONS) tap('skip'); return; }
  if (early && /complete|victory/.test(scope)) return;   // (the last press was for the valley)
  if (i === CONFIRM) press();
  else if (i === BACK || (i === OPTIONS && /^play:(pause|folkbook|restart)/.test(scope))) {
    if (scope === 'play:pause') h.resume();
    else ['back', 'delno', 'bookclose', 'restartno', 'vtitle'].find(tap);
  }
}

// ---------- the player's hands ----------
const canvas = document.getElementById('game');
function setOn(v) {
  if (pad.on === v) return;
  pad.on = v;
  canvas.style.cursor = v ? 'none' : '';
  if (v) { g.kf = null; g.lastInput = 'gamepad'; pad.waitLetGo = true; if (g.sim) { const t = g.cursor || g.hover || g.sel; if (t) put(t); } g.hover = null; }
  else { g.pf = null; g.padMenu = false; g.pvGlide = false; push = null; }
}
// Whatever the player touched last: keys or a mouse take the prompts back (a nudge of the table isn't a mouse).
let moved = 0;
function hands(kind) { g.lastInput = kind; g.padLost = false; setOn(false); }
addEventListener('keydown', e => { if (g && e.isTrusted && !reportOpen()) hands('keyboard'); }, true);
addEventListener('pointerdown', e => { if (g && e.isTrusted && !reportOpen()) hands(e.pointerType === 'mouse' ? 'mouse' : 'touch'); }, true);
addEventListener('pointermove', e => {
  if (!pad.on || !e.isTrusted || reportOpen()) { moved = 0; return; }
  moved += Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0);
  if (moved > 12) { moved = 0; hands('mouse'); }
}, true);

// ---------- once a frame ----------
export function startPad(host) { h = host; g = host.g; }
export function padTick(ms, dt) {
  const r = pad.poll(ms);
  if (r.lost && pad.on) {
    setOn(false);
    if (g.screen === 'play') { h.openPause(); g.padLost = true; }
  }
  if (!pad.connected || reportOpen()) createDown = false;
  if (!pad.connected) return;
  if (createDown && !pad.held[CREATE]) { createDown = false; h.cycleSpeed(); }
  if (g.padLost) g.padLost = false;
  const wasOn = pad.on;
  if (r.used) { if (!wasOn) g.lastInput = 'gamepad'; setOn(true); if (r.pressed.length || r.dir) h.wake(); }
  if (!pad.on) return;
  if (reportOpen()) { pad.waitLetGo = true; return; }   // the form reads the controller itself
  if (g.sim && cur.sim !== g.sim) { const w = g.sim.b.find(b => b.kind === 'well'); put(w); cur.follow = false; lastTool = null; tag = null; }
  const enter = () => { const s = scopeNow(); if (s !== scope) scopeChanged(s); };
  enter();
  for (const i of r.pressed) {
    if (!wasOn && i === CONFIRM) continue;    // a press that takes over from the mouse only shows where things are
    const s = scope;
    if (s === 'map') mapButton(i); else if (s === 'card') cardButton(i); else if (s === 'menu') menuButton(i); else screenButton(i);
    enter();
    if (scope !== s) return;
  }
  if (scope === 'map') { g.pf = null; moveCursor(r, dt); show(); return; }
  if (scope === 'card') {
    if (pad.rx || pad.ry) moveCursor({ dir: null }, dt);
    if (stops().length) { if (r.dir) move(r.dir); focused(); }
    else if (r.dir && g.cardScroll) { if (r.dir === 'up' || r.dir === 'down') h.scrollCard(r.dir === 'up' ? -60 : 60); }
    else if (r.dir) { g.card = null; enter(); pad.waitLetGo = false; }   // nothing to choose on it: push on
    return;
  }
  if (scope === 'gathering' || scope === 'party') { g.pf = null; return; }
  if (r.dir) move(r.dir);
  focused();
}

// ---------- drawing ----------
// On the map: the cursor (corner marks, so it shows with nothing picked), and what's just been picked.
// Corner marks round a tile: they show the tile with nothing picked (no preview to show it).
function cornerMarks(ctx, t) {
  const a = Cam.worldToScreen(t.x * TS, t.y * TS), s = TS * cam.k, i = s * 0.02 + 1, n = s * 0.3;
  const marks = () => { ctx.beginPath(); for (const [x, y, dx, dy] of [[a.x + i, a.y + i, 1, 1], [a.x + s - i, a.y + i, -1, 1], [a.x + i, a.y + s - i, 1, -1], [a.x + s - i, a.y + s - i, -1, -1]]) { ctx.moveTo(x + dx * n, y); ctx.lineTo(x, y); ctx.lineTo(x, y + dy * n); } ctx.stroke(); };
  ctx.save(); ctx.lineCap = ctx.lineJoin = 'round';
  ctx.strokeStyle = C.ink; ctx.lineWidth = 11; marks();
  ctx.strokeStyle = C.honey; ctx.lineWidth = 6; marks();
  ctx.restore();
  return { a, s };
}
// The keyboard's tile cursor: with a building picked its preview marks the tile (except in the
// overview, which draws no preview), so then it needs none.
export function drawKeyCursor(ctx) {
  if (pad.on || !g.cursor || (g.tool && !Cam.isOverview()) || !onMap()) return;
  cornerMarks(ctx, g.cursor);
}
export function drawPadCursor(ctx) {
  if (!pad.on || !onMap() || g.padMenu) return;
  const { a, s } = cornerMarks(ctx, tile());
  if (tag && g.tool === tag.kind && g.t - tag.t < 1.4 && !Cam.isOverview()) {
    const name = B[tag.kind].name, w = measure(ctx, name, 28) + 36, hh = 46;
    const x = Math.max(VIEW.x + 6, Math.min(VIEW.x + VIEW.w - w - 6, a.x + s / 2 - w / 2)), y = a.y + s + 10 + hh > VIEW.y + VIEW.h ? a.y - 64 - hh : a.y + s + 10;
    ctx.save(); ctx.globalAlpha = Math.min(1, (1.4 - (g.t - tag.t)) * 4);
    panel(ctx, x, y, w, hh, { r: 16, lw: 3, shadow: false }); text(ctx, name, x + w / 2, y + hh / 2 + 1, { size: 28, align: 'center' }); ctx.restore();
  }
}
// The tool the strip under the tool column is about: the highlighted one, while choosing.
export function stripTool() {
  const m = g.padMenu && /^slot(\d)$/.exec(g.pf || '');
  return m ? (+m[1] === CLEAR_SLOT ? 'clear' : TABS[g.tab].tools[+m[1] - 1]) : g.tool;
}
// With nothing to say there, the strip names the buttons.
export function drawPadStrip(ctx) {
  if (!pad.on || g.padMenu) return;
  const X = 1024 + 208;
  [`${BTN.left} Build menu`, `${BTN.l1}${BTN.r1} Next building`, `${BTN.r3} Goals`].forEach((s, k) => text(ctx, s, X, 624 + k * 38, { size: 26, align: 'center' }));
}
const BADGES = { back: 'right', bookclose: 'right', restartno: 'right', delno: 'right', cardclose: 'right', cancel: 'right', ok: 'bottom', skip: 'bottom',
  pause: 'options', speed: 'create', zoomin: 'r2', zoomout: 'l2', ['slot' + CLEAR_SLOT]: 'top' };
const FACE = /^(bottom|right|left|top|r2|l2)$/;
// Over everything: the highlight, and buttons on the corners of what they press.
export function drawPad(ctx) {
  if (!pad.on) return;
  const f = g.pf && g.btns.find(b => b.id === g.pf);
  if (f) {
    ctx.save();
    for (const [c, w] of [[C.ink, 14], ['#FFF4D8', 10], [C.lantern, 6]]) { ctx.strokeStyle = c; ctx.lineWidth = w; rr(ctx, f.x - 2, f.y - 2, f.w + 4, f.h + 4, Math.min(20, f.h / 3)); ctx.stroke(); }
    ctx.restore();
  }
  const badge = (b, name, left) => drawBadge(ctx, BTN[name], left ? b.x + 2 : b.x + b.w - 2, b.y + 18, FACE.test(name) ? 19 : 16, left ? 'left' : 'right');
  for (const b of g.btns) {
    if (b.disabled) continue;
    if (g.padMenu && b.id === 'tab0') badge(b, 'l1', true);
    else if (g.padMenu && b.id === 'tab2') badge(b, 'r1');
    else if (BADGES[b.id]) badge(b, BADGES[b.id]);
  }
}
// How to play: the controller's buttons, right of Back, while one is connected.
const HELP = [['lstick', 'or d-pad: move'], ['bottom', 'Build, look'], ['left', 'Build menu'], ['l1r1', 'Next building'], ['top', 'Clear'], ['right', 'Cancel'],
  ['rstick', 'Move the map'], ['l2r2', 'Zoom'], ['create', 'Speed'], ['r3', 'Goals'], ['options', 'Pause']];
export function drawPadHelp(ctx) {
  if (!pad.connected) return;
  const x = 300, y = 602, w = 1110, hh = 112, line = list => list.map(([b, s]) => (BTN[b] || BTN[b.slice(0, 2)] + BTN[b.slice(2)]) + ' ' + s + (b === 'create' && window.gameReport?.shown() ? ' (hold: report a bug)' : ''));
  panel(ctx, x, y, w, hh, { r: 20, lw: 3 });
  [line(HELP.slice(0, 6)), line(HELP.slice(6))].forEach((row, k) => {
    const ws = row.map(s => measure(ctx, s, 25, 500)), gap = (w - 44 - ws.reduce((a, b) => a + b, 0)) / (row.length - 1);
    let tx = x + 22;
    row.forEach((s, i) => { text(ctx, s, tx, y + 34 + k * 46, { size: 25, weight: 500 }); tx += ws[i] + gap; });
  });
  if (!pad.standard) text(ctx, 'Controllers work best in Chrome or Edge', 1390, 64, { size: 24, weight: 500, align: 'right' });
}
export function drawPadLost(ctx) {
  if (!g.padLost || g.modal !== 'pause') return;
  panel(ctx, 20, 250, 320, 96, { r: 20, fill: '#fff4dc', lw: 3 });
  text(ctx, 'Controller', 180, 280, { size: 28, align: 'center' }); text(ctx, 'disconnected', 180, 314, { size: 28, align: 'center' });
}
