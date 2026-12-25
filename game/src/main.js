// Sim Shire: screens, input, UI, game loop, saving and the play-test hook.
import { B, FOLK, FOLK_ORDER, LEVELS, TABS, HINTS_L1, RANGE, INN_RANGE, CLEAR_SLOT, tabOf } from './data.js';
import * as S from './sim.js';
import { IMG, loadImages } from './assets.js';
import * as A from './audio.js';
import { audio } from './audio.js';
import * as Save from './save.js';
import * as FX from './fx.js';
import { fx } from './fx.js';
import { drawWorld, updateWalkers, miniMap, foot, outlinedHomes, chunkStats } from './render.js';
import * as Cam from './camera.js';
import { cam, TS, VIEW } from './camera.js';
import { pad, BTN } from './gamepad.js';
import { startPad, padTick, drawPad, drawPadCursor, drawKeyCursor, drawPadStrip, drawPadHelp, drawPadLost, stripTool } from './padplay.js';
const MX = VIEW.x, MY = VIEW.y; // the map viewport's top-left (logical px)
const tileWorld = (t, fy = 0.5) => ({ x: (t.x + 0.5) * TS, y: (t.y + fy) * TS });
import { C, FONT, TITLE_FONT, text, wrap, measure, rr, panel, heart, moodIcon, tickMark, resIcon, folkIcon, roofsIcon,
  portrait, thingIcon, drawBuilding, lanternIcon, spriteHead } from './draw.js';

const LW = 1440, LH = 720, DAY = 3;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
// Windows is a computer, whatever its browser says about touch (Chrome there can claim a touchscreen that isn't there, and no mouse)
const isTouch = !/Windows NT/.test(navigator.userAgent) && matchMedia('(pointer: coarse)').matches;
// Names are the full ones everywhere (palette, intros, folk book, cards); a long one goes on two lines.
const LABEL = k => ({ forest: 'Forest', water: 'Water', rock: 'Rock', neighbours: 'Neighbours' })[k] || (B[k] && B[k].name) || k;
// Split a name to fit w: one line if it fits, else two (at a space, or a hyphen inside one long word).
function nameLines(str, w, size, weight = 600) {
  if (measure(ctx, str, size, weight) <= w) return [str];
  const ws = str.split(' ');
  if (ws.length > 1) { let best = null; for (let i = 1; i < ws.length; i++) { const l = [ws.slice(0, i).join(' '), ws.slice(i).join(' ')], m = Math.max(...l.map(t => measure(ctx, t, size, weight))); if (!best || m < best.m) best = { l, m }; } return best.l; }
  const hy = { Woodcutter: ['Wood-', 'cutter'] }[str];
  return hy && measure(ctx, str, size, weight) > w * 1.12 ? hy : [str]; // a long word squeezes a little, or splits
}
function iconRow(list, x, y, step, badge, size = 52, lh = 21) {
  list.forEach((k, j) => {
    thingIcon(ctx, k, x + j * step, y, size, badge);
    nameLines(LABEL(k), step - 6, 22).forEach((ln, q) => text(ctx, ln, x + j * step, y + size / 2 + 15 + q * lh, { size: 22, align: 'center', maxW: step - 4 }));
  });
}

const g = {
  screen: 'loading', modal: null, save: Save.fresh(), slot: null, sim: null, tab: 0, tool: null, hover: null, sel: null, cursor: null,
  card: null, speed: 1, frozen: false, acc: 0, t: 0, walkers: new Map(), born: new Map(), prevMood: new Map(), prevMet: new Set(),
  toast: null, banner: null, outlines: false, gathering: null, party: null, preview: null, showNumbers: false, completeInfo: null, hintHidden: false,
  btns: [], down: null, introLevel: 0, wasHungry: false, scrollY: 0,
};
{ const st = Save.loadSettings(); audio.musicMuted = st.musicMuted; audio.sfxMuted = st.sfxMuted; }
// The slot Continue would pick is the one the title's Levels screen shows.
g.slot = Save.saves.last();
if (g.slot !== null) g.save = Save.normalize(Save.saves.load(g.slot));
const REDRAWN = 'The valleys were redrawn bigger, so the level you were on starts fresh. Your unlocked levels are kept.';

// ---------------- "Report a bug" (gh-feedback, in vendor/) ----------------
// Files a GitHub issue from the player's own account, with the game's details and a picture of the moment.
const fb = document.getElementById('report');
const FB_KEY = 'sim-shire-feedback';
if (params.has('feedback')) {
  try { if (params.get('feedback') === 'off') localStorage.removeItem(FB_KEY); else localStorage.setItem(FB_KEY, '1'); } catch (err) {}
}
const FEEDBACK = 'on';
const showReport = !!fb?.getAttribute('repo') &&
  (FEEDBACK === 'on' || (() => { try { return localStorage.getItem(FB_KEY) === '1'; } catch (err) { return false; } })());
// The player is typing a report (focus is in the form, or the event came from it): the game leaves the input alone.
const reportOpen = e => !!fb && ((e && e.composedPath?.().includes(fb)) || document.activeElement === fb);
// The picture sent with a report: the last game frame, taken as the game pauses, before the pause menu is drawn.
let pauseShot = null;
function snapshot() { pauseShot = new Promise(r => canvas.toBlob(r, 'image/png')); }
const reportErrors = [];
const keepError = m => { reportErrors.push(String(m).replace(/\s+/g, ' ').slice(0, 200)); reportErrors.splice(0, reportErrors.length - 5); };
addEventListener('error', e => keepError(e.message));
addEventListener('unhandledrejection', e => keepError(e.reason?.message ?? e.reason));
const flat = v => String(v).replace(/\s+/g, ' ');
if (fb) {
  fb.getScreenshot = () => (g.screen === 'play' && g.modal && pauseShot) || new Promise(r => canvas.toBlob(r, 'image/png'));
  fb.getContext = () => {
    const s = g.sim, st = s ? stateObj() : null;
    return {
      game: 'Sim Shire',
      address: location.origin + location.pathname,
      updated: document.lastModified,
      build: window.desktop ? `desktop app (${window.desktop.platform})` : 'web',
      browser: navigator.userAgent,
      screen: `${innerWidth}x${innerHeight} @${devicePixelRatio}x`,
      input: g.lastInput === 'gamepad' ? 'controller: ' + pad.id : g.lastPointer || (isTouch ? 'touch' : 'keyboard/mouse'),
      state: flat(JSON.stringify(st ? { screen: g.screen, modal: g.modal, level: st.level, day: st.day, pop: st.pop, harmony: st.harmony,
        food: st.food, wood: st.wood, stone: st.stone, speed: st.speed, tool: st.tool, buildings: st.buildings,
        goals: st.goals.map(x => x.id + (x.met ? ':met' : ':' + x.value + '/' + x.target)).join(',') } : { screen: g.screen, modal: g.modal })),
      errors: reportErrors.join(' | ') || 'none',
    };
  };
  if (window.desktop) fb.openLink = url => { window.open(url, '_blank'); return true; };
}
function openReport() { g.down = null; g.hover = null; fb?.open(); }
// Ctrl+Shift+F (set up in index.html) pauses the game the usual way first.
window.reportShortcut = () => { if (g.screen === 'play' && !g.frozen) openPause(); g.down = null; };

// ---------------- scaling ----------------
let scale = 1, offX = 0, offY = 0, dpr = 1;
function safeInsets() {
  if (params.has('insets')) { const [l, r, t, b] = params.get('insets').split(',').map(Number); return { l: l || 0, r: r || 0, t: t || 0, b: b || 0 }; }
  const cs = getComputedStyle(document.getElementById('safe'));
  return { l: parseFloat(cs.paddingLeft) || 0, r: parseFloat(cs.paddingRight) || 0, t: parseFloat(cs.paddingTop) || 0, b: parseFloat(cs.paddingBottom) || 0 };
}
function resize() {
  const ins = safeInsets(), vw = innerWidth, vh = innerHeight;
  const aw = vw - ins.l - ins.r, ah = vh - ins.t - ins.b;
  scale = Math.min(aw / LW, ah / LH);
  const cw = LW * scale, ch = LH * scale;
  offX = ins.l + (aw - cw) / 2; offY = ins.t + (ah - ch) / 2;
  dpr = Math.min(window.devicePixelRatio || 1, 3);
  canvas.style.left = offX + 'px'; canvas.style.top = offY + 'px';
  canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
  canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
  const portraitPhone = isTouch && vh > vw && Math.min(vw, vh) < 600;
  document.getElementById('turn').style.display = portraitPhone ? 'flex' : 'none';
  if (portraitPhone && g.screen === 'play' && !g.modal && !g.frozen) openPause();
}
addEventListener('resize', resize);
addEventListener('orientationchange', () => setTimeout(resize, 150));

// ---------------- helpers ----------------
const homeFolk = k => B[k] && B[k].folk;
const lvl = () => g.sim.lv;
// Autosave into the slot being played (a new slot the first time). Settings live in their own key.
function persist() {
  Save.storeSettings(audio);
  if (g.sim && (g.screen === 'play') && !g.sim.complete) { g.save.current = S.serialize(g.sim); g.save.lastLevel = g.sim.level; }
  return writeSlot();
}
function writeSlot() {
  if (g.slot === null) g.slot = Save.saves.create();
  const ok = Save.saves.save(g.slot, g.save, Save.summaryOf(g.save));
  if (!ok && !g.saveFailShown) notice("Couldn't save: delete an old save in Load");
  g.saveFailShown = !ok;
  return ok;
}
// A notice or toast belongs to the screen it first shows on: it ends when the screen (or menu) changes.
// (Its scope is taken on the first frame it draws, so one set just before go() shows on the new screen.)
function notice(str) { g.notice = { str, t: g.t, scope: null }; }
function toast(str, tile) { g.toast = { str, tile, t: g.t, scope: null }; }
const screenScope = () => g.screen + ':' + (g.modal || '') + ':' + (g.screen === 'howto' ? g.howtoBack : '');
function inScope(m) { const sc = screenScope(); if (m.scope === null) m.scope = sc; return m.scope === sc; }
function setMusicFor(screen) {
  if (screen === 'play') { A.playMusic(lvl().music); A.setAmbience(true); }
  else if (screen === 'party') { A.playMusic('mus-party'); A.setAmbience(false); }
  else { A.playMusic('mus-title'); A.setAmbience(false); }
}
function go(screen) {
  if (screen !== 'party') g.party = null;
  g.screen = screen; g.modal = null; g.card = null; pauseShot = null;
  if (screen !== 'play') g.gathering = null; // leaving mid-gathering: the moment doesn't play on another screen
  setMusicFor(screen); A.duck(false);
}

// ---------------- level flow ----------------
function startLevel(i, fromSave = null) {
  g.sim = fromSave ? S.deserialize(fromSave) : S.newState(i);
  g.waiting = !fromSave || g.sim.day === 0;
  g.tab = 0; g.tool = null; g.sel = null; g.hover = null; g.cursor = null; g.card = null; g.acc = 0; g.speed = 1;
  g.walkers = new Map(); g.born = new Map(); g.party = null; g.gathering = null; g.outlines = false; g.banner = null; g.toast = null; g.hintHidden = false;
  FX.clear();
  startCamera();
  snapshotMoods(true);
  g.prevMet = new Set(S.goals(g.sim).filter(x => x.met).map(x => x.id));
  g.wasHungry = S.hungry(g.sim);
  g.showNumbers = !S.goals(g.sim).find(x => x.id === 'harmony').met && S.residents(g.sim) > 0;
  go('play');
  persist();
}
function snapshotMoods(silent) {
  const s = g.sim, next = new Map();
  for (const h of S.homes(s)) {
    const m = S.mood(S.happiness(s, h)); next.set(h.id, m);
    if (silent || h.res === 0) continue;
    const before = g.prevMood.get(h.id);
    const rank = { grumpy: 0, content: 1, cheerful: 2, delighted: 3 };
    if (before && rank[m] > rank[before] && rank[m] >= 2) { FX.hearts(h.x * TS + TS / 2, h.y * TS - 15, m === 'delighted' ? 9 : 6); A.sfx('sfx-cheerful'); }
    if (before && m === 'grumpy' && before !== 'grumpy') A.sfx('sfx-grumpy');
  }
  g.prevMood = next;
}
function afterChange() {
  snapshotMoods(false);
  const met = new Set(S.goals(g.sim).filter(x => x.met).map(x => x.id));
  for (const id of met) if (!g.prevMet.has(id)) { A.sfx('sfx-goal-tick'); break; }
  g.prevMet = met;
  const hungry = S.hungry(g.sim);
  if (hungry && !g.wasHungry) { A.sfx('sfx-hungry'); toast('Hungry! Build food', null); }
  g.wasHungry = hungry;
  g.showNumbers = !S.goals(g.sim).find(x => x.id === 'harmony').met && S.residents(g.sim) > 0;
  persist();
}
function doTick() {
  const s = g.sim;
  const ev = S.tick(s);
  for (const h of ev.settlers) { FX.floater(h.x * TS + TS / 2, h.y * TS + 9, '+1', C.leaf, 30); A.sfx('sfx-settler'); }
  for (const h of ev.moveouts) { FX.floater(h.x * TS + TS / 2, h.y * TS + 9, '−1', '#c0392b', 30); A.sfx('sfx-moveout'); }
  if (ev.gatherStart) { g.banner = { str: 'All goals met!', t: g.t }; A.sfx('sfx-goal-tick'); }
  if (ev.gatherBroke) g.banner = { str: 'Gathering paused: a goal slipped', t: g.t, warn: true };
  if (ev.wood || ev.stone) g.resPop = g.t;
  afterChange();
  if (ev.complete) levelComplete();
  return ev;
}
function levelComplete() {
  const s = g.sim, i = s.level, lv = s.lv;
  const sv = g.save;
  const prevBest = sv.best[i];
  sv.best[i] = prevBest ? Math.min(prevBest, s.day) : s.day;
  sv.done[i] = true; sv.lastLevel = i;
  sv.unlocked = Math.max(sv.unlocked, Math.min(5, i + 2));
  sv.current = null;
  const hs = S.homes(s).filter(h => h.res > 0);
  g.completeInfo = { level: i, day: s.day, pop: S.residents(s), harmony: Math.floor(S.harmony(s)), prevBest: prevBest || 0,
    folk: FOLK_ORDER.filter(f => hs.some(h => S.folkOf(h) === f)), t: g.t };
  g.tool = null; g.sel = null; g.card = null; g.preview = null;
  writeSlot();
  if (i === LEVELS.length - 1) { A.sfx('sfx-level'); FX.confetti(512, 600, 60); sv.won = true; writeSlot(); startParty(); }
  else if (g.instant) showComplete();
  else startGathering();
}
// The gathering: for 3 s of real time (whatever the speed) one walker per resident (80 at most, the
// fullest homes first) goes straight to a place in rings round the Well, which glows warm while the
// lanterns light, then the level-complete card. A tap skips.
const GATHER_T = 3, GATHER_MAX = 80;
function startGathering() {
  const s = g.sim, well = s.b.find(b => b.kind === 'well');
  const homes = S.homes(s).filter(h => h.res > 0 && h.kind !== 'lair').sort((a, b) => b.res - a.res || a.id - b.id);
  const p = foot(well), gx = p.x, gy = p.y - TS * 0.15;
  // how many walk from each home: one per resident, the cap shared out a round at a time
  const count = new Map(); let n = 0;
  for (let round = 0; n < GATHER_MAX; round++) {
    let added = false;
    for (const h of homes) if (h.res > round && n < GATHER_MAX) { count.set(h.id, (count.get(h.id) || 0) + 1); n++; added = true; }
    if (!added) break;
  }
  // places in rings round the Well (10, 16, 22, 28, ... a ring), each walker taking the free place
  // nearest the angle of its home, so the paths hardly cross
  const spots = [];
  for (let ring = 0; spots.length < n; ring++) {
    const cap = 10 + ring * 6, rad = TS * (0.85 + ring * 0.42);
    for (let q = 0; q < cap; q++) { const a = (q + (ring % 2) * 0.5) / cap * Math.PI * 2; spots.push({ a, x: gx + Math.cos(a) * rad, y: gy + Math.sin(a) * rad * 0.55, ring, taken: false }); }
  }
  const places = new Map();
  for (const h of homes) {
    const k = count.get(h.id); if (!k) continue;
    const ha = Math.atan2((h.y + 0.5) * TS - gy, (h.x + 0.5) * TS - gx), list = [];
    for (let i = 0; i < k; i++) {
      let best = null, bd = 1e9;
      for (const sp of spots) if (!sp.taken) { let da = Math.abs(sp.a - ha) % (Math.PI * 2); da = Math.min(da, Math.PI * 2 - da); const dd = sp.ring * 1.2 + da; if (dd < bd) { bd = dd; best = sp; } }
      best.taken = true; list.push({ x: best.x, y: best.y });
    }
    places.set(h.id, list);
  }
  g.gathering = { t: 0, gx, gy, homes: places, walkers: n, lanternTime: 1.2 };
  Cam.animateTo(Cam.targetFor(p.x, p.y, Cam.maxZ()));
  A.sfx('sfx-gathering');
}
function updateGathering(dt) { const ga = g.gathering; ga.t += dt; if (ga.t >= GATHER_T) finishGathering(); }
function finishGathering() { if (!g.gathering) return; g.gathering = null; showComplete(); }
function showComplete() { g.gathering = null; g.modal = 'complete'; A.duck(true); A.sfx('sfx-level'); FX.confetti(512, 600, 60); }
function startParty() {
  const s = g.sim; const gr = s.b.find(b => b.kind === 'green') || s.b.find(b => b.kind === 'well');
  g.party = { t: 0, gx: gr.x * TS + TS / 2, gy: gr.y * TS + TS * 0.62, nextRocket: 2, flying: false, landed: false };
  Cam.animateTo(Cam.targetFor(g.party.gx, g.party.gy, Cam.maxZ()));
  g.screen = 'party'; setMusicFor('party'); A.sfx('sfx-cheer');
}

// ---------------- buttons (immediate mode) ----------------
function button(id, x, y, w, h, onTap, drawFn, opts = {}) {
  g.btns.push({ id, x, y, w, h, onTap, disabled: opts.disabled });
  const hot = g.down && g.down.btn === id;
  ctx.save();
  if (hot) { ctx.translate(x + w / 2, y + h / 2); ctx.scale(0.95, 0.95); ctx.translate(-x - w / 2, -y - h / 2); }
  drawFn(x, y, w, h, hot);
  if (g.kf === id) { ctx.lineWidth = 6; ctx.strokeStyle = C.leaf; rr(ctx, x - 7, y - 7, w + 14, h + 14, 26); ctx.stroke(); }
  ctx.restore();
}
function textButton(id, label, x, y, w, h, onTap, { primary = false, size = 32, disabled = false } = {}) {
  button(id, x, y, w, h, onTap, () => {
    panel(ctx, x, y, w, h, { fill: disabled ? '#d8cbb0' : primary ? C.honey : C.parch, r: 20, lw: 4 });
    text(ctx, label, x + w / 2, y + h / 2 + 2, { size, align: 'center', color: disabled ? C.grey : C.ink });
  }, { disabled });
}
const hit = (x, y) => { for (let i = g.btns.length - 1; i >= 0; i--) { const b = g.btns[i]; if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b; } return null; };

// ---------------- input ----------------
// A pointer map: every finger (or the mouse) is tracked on its own. A press that moves 8 CSS px
// (mouse) or 12 (touch) becomes a pan and never builds; a second finger cancels the first's tap
// and starts a pinch, and taps are ignored until all fingers lift.
function toLogical(e) { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale }; }
const tileAt = (x, y) => Cam.screenToTile(x, y);
const mapActive = () => (g.screen === 'play') && !g.modal && g.sim && !g.sim.complete;
const viewActive = () => (g.screen === 'play' || g.screen === 'party') && !g.modal && g.sim;
const ptrs = new Map();
let pinch = null, tapsBlocked = false;
const PAN_PX = { mouse: 8, touch: 12, pen: 12 };
// The goals card's list, when it scrolls (set as the card draws).
const inCardScroll = (x, y) => { const r = g.cardScroll; return !!r && !g.modal && g.screen === 'play' && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; };
function scrollCard(dy) { const r = g.cardScroll, c = g.card; if (!r || !c) return; c.scroll = Math.max(0, Math.min(r.max, (c.scroll || 0) + dy)); }
const panning = () => [...ptrs.values()].some(d => d.pan) || !!pinch;

canvas.addEventListener('pointerdown', e => {
  if (reportOpen(e)) return;
  e.preventDefault(); canvas.focus(); g.cursor = null; g.lastPointer = e.pointerType;
  A.unlock(); if (!audio.track) setMusicFor(g.screen === 'loading' ? 'title' : g.screen);
  const p = toLogical(e);
  try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  if (e.pointerType !== 'mouse' && ptrs.size >= 1) {
    // another finger: cancel every pending tap; two fingers on the map pinch
    ptrs.set(e.pointerId, { x0: e.clientX, y0: e.clientY, cx: e.clientX, cy: e.clientY, lx: p.x, ly: p.y, type: e.pointerType, cancelled: true });
    for (const d of ptrs.values()) { d.cancelled = true; d.btn = null; }
    tapsBlocked = true; g.down = null;
    if (ptrs.size === 2 && viewActive()) { const [a, b] = [...ptrs.values()]; pinch = { d0: Math.hypot(a.cx - b.cx, a.cy - b.cy) || 1 }; }
    return;
  }
  const b = hit(p.x, p.y);
  const d = { x0: e.clientX, y0: e.clientY, cx: e.clientX, cy: e.clientY, lx: p.x, ly: p.y, x: p.x, y: p.y, type: e.pointerType, button: e.button,
    btn: b && !b.disabled ? b.id : null, tile: b ? null : tileAt(p.x, p.y),
    onMap: !b && viewActive() && Cam.inView(p.x, p.y) && e.button === 0 && !inCardScroll(p.x, p.y),
    scroll: e.button === 0 && !b && ((g.screen === 'load' && inLoadList(p.x, p.y)) || inCardScroll(p.x, p.y)), pan: false };
  ptrs.set(e.pointerId, d); g.down = d;
});
canvas.addEventListener('pointermove', e => {
  if (reportOpen(e)) return;
  const p = toLogical(e), d = ptrs.get(e.pointerId);
  if (!d) { // a mouse moving with no button down: the hover preview
    if (e.pointerType === 'mouse') { g.hover = mapActive() && !hit(p.x, p.y) ? tileAt(p.x, p.y) : null; if (g.hover) g.cursor = null; }
    return;
  }
  d.cx = e.clientX; d.cy = e.clientY;
  if (pinch) {
    const [a, b] = [...ptrs.values()]; if (!a || !b) return;
    const dist = Math.hypot(a.cx - b.cx, a.cy - b.cy), r = dist / pinch.d0;
    const mid = toLogical({ clientX: (a.cx + b.cx) / 2, clientY: (a.cy + b.cy) / 2 });
    // one level per gesture, however far the fingers go
    if (!pinch.stepped && r >= 1.25) { zoomStep(-1, mid.x, mid.y); pinch.stepped = true; }
    else if (!pinch.stepped && r <= 0.8) { zoomStep(1, mid.x, mid.y); pinch.stepped = true; }
    d.lx = p.x; d.ly = p.y; return;
  }
  if (d.cancelled) return;
  if (!d.pan && (d.onMap || d.scroll) && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) >= (PAN_PX[d.type] || 8)) { d.pan = true; d.btn = null; }
  if (d.pan) {
    if (d.onMap) Cam.panBy(p.x - d.lx, p.y - d.ly);
    else if (d.scroll) { if (g.screen === 'load') scrollLoad(d.ly - p.y); else scrollCard(d.ly - p.y); }
  } else if (e.pointerType === 'mouse') { g.hover = mapActive() && !hit(p.x, p.y) ? tileAt(p.x, p.y) : null; if (g.hover) g.cursor = null; }
  d.lx = p.x; d.ly = p.y;
});
canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !ptrs.size) g.hover = null; });
function endPointer(e, cancel) {
  const d = ptrs.get(e.pointerId); ptrs.delete(e.pointerId);
  if (g.down === d) g.down = null;
  if (!ptrs.size) { pinch = null; if (tapsBlocked) { tapsBlocked = false; return null; } }
  else { if (ptrs.size < 2) pinch = null; return null; }
  if (!d || d.cancelled || d.pan || cancel) return null;
  return d;
}
canvas.addEventListener('pointerup', e => {
  if (reportOpen(e)) return;
  e.preventDefault();
  const d = endPointer(e, false); if (!d) return;
  const p = toLogical(e);
  if (d.button === 2) { cancelTool(); return; }
  if (d.btn) { const b = hit(p.x, p.y); if (b && b.id === d.btn && b.onTap) { b.onTap(); } return; }
  if (g.screen === 'title') { return; }
  if (g.screen === 'party' && g.party && g.party.t > 4) { g.party.t = Math.max(g.party.t, 17); return; }
  if (g.gathering) { finishGathering(); return; }
  if (d.tile && d.button === 0 && mapActive()) { const t = tileAt(p.x, p.y); if (t && t.x === d.tile.x && t.y === d.tile.y) mapTap(t, d.type); }
});
canvas.addEventListener('pointercancel', e => { endPointer(e, true); });
canvas.addEventListener('contextmenu', e => e.preventDefault());
// Wheel / trackpad: plain scroll pans (shift: sideways), ctrl+wheel (and trackpad pinch) zooms a step per notch.
let wheelAcc = 0, wheelT = 0, wheelLocked = false;
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  if (reportOpen(e)) return;
  const unit = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 400 : 1;
  let dx = e.deltaX * unit, dy = e.deltaY * unit;
  if (g.screen === 'load') { scrollLoad(dy / scale); return; }
  if (!viewActive()) return;
  const p = toLogical(e);
  if (!e.ctrlKey && inCardScroll(p.x, p.y)) { scrollCard(dy / scale); return; }
  if (e.ctrlKey) {
    const now = performance.now();
    // one step per burst: after a step, the burst is locked until 150 ms pass with no wheel event
    if (now - wheelT > 150) { wheelAcc = 0; wheelLocked = false; }
    wheelT = now;
    if (wheelLocked || g.screen === 'party') return;
    wheelAcc += dy;
    if (Math.abs(wheelAcc) >= (unit > 1 ? 1 : 30)) { wheelLocked = true; zoomStep(wheelAcc < 0 ? -1 : 1, p.x, p.y); }
    return;
  }
  if (e.shiftKey && !dx) { dx = dy; dy = 0; }
  Cam.panBy(-dx / scale, -dy / scale);
}, { passive: false });

// ---------------- load list scrolling (Load screen) ----------------

// ---------------- camera actions ----------------
function zoomStep(dir, sx, sy) {
  const z = cam.z + dir;
  if (z < 0 || z > Cam.maxZ()) return false;
  Cam.zoomTo(z, sx, sy); afterZoom(); A.sfx('sfx-click'); return true;
}
function afterZoom() {
  if (Cam.isOverview()) g.sel = null;
  if (g.cursor) g.cursor = nearestVisibleTile(g.cursor);
}
function nearestVisibleTile(t) {
  const vt = Cam.visibleTiles(0); let x = t.x, y = t.y;
  for (let i = 0; i < 3 && !Cam.fullyVisible(x, y); i++) { x = Math.max(vt.x0 + 1, Math.min(vt.x1 - 1, x)); y = Math.max(vt.y0 + 1, Math.min(vt.y1 - 1, y)); }
  return { x: Math.max(0, Math.min(lvl().w - 1, x)), y: Math.max(0, Math.min(lvl().h - 1, y)) };
}
// A level opens centred on the Well and the buildings round it (within 6 tiles: the hamlet), at
// the closest zoom that shows them all (sprites stand about half a tile above their tile), mid at
// most: the overview is for finding your way, not for starting a level.
function startCamera() {
  const s = g.sim, well = s.b.find(b => b.kind === 'well');
  const pts = s.b.filter(b => Math.max(Math.abs(b.x - well.x), Math.abs(b.y - well.y)) <= 6);
  const x0 = Math.min(...pts.map(b => b.x)), x1 = Math.max(...pts.map(b => b.x)) + 1, y0 = Math.min(...pts.map(b => b.y)) - 0.5, y1 = Math.max(...pts.map(b => b.y)) + 1;
  Cam.setLevel(s.lv); Cam.set(0, 0, 0);
  let z = 0; while (z < Math.min(1, Cam.maxZ()) && ((x1 - x0) * TS * Cam.kOf(z) > VIEW.w - 32 || (y1 - y0) * TS * Cam.kOf(z) > VIEW.h - 32)) z++;
  Cam.centreOn((x0 + x1) / 2 * TS, (y0 + y1) / 2 * TS, z);
}

function cancelTool() {
  if (g.card) { g.card = null; return; }
  if (g.tool) { g.tool = null; g.sel = null; A.sfx('sfx-click'); }
}
function selectTool(kind) {
  if (!mapActive()) return;
  if (kind !== 'clear' && !lvl().tools.includes(kind)) {
    const n = LEVELS.findIndex(l => l.tools.includes(kind)) + 1; toast(`${B[kind].name} unlocks in level ${n}`, null); A.sfx('sfx-cant'); return;
  }
  g.tool = g.tool === kind ? null : kind; g.sel = null; g.card = null; A.sfx('sfx-click');
}
const sideFor = t => Cam.tileToScreen(t.x, t.y).x < MX + VIEW.w / 2 ? 'right' : 'left';
function mapTap(t, type) {
  if (Cam.isOverview()) { // overview is for finding your way: a tap zooms to mid there
    g.card = null; Cam.centreOn((t.x + 0.5) * TS, (t.y + 0.5) * TS, 1); afterZoom(); A.sfx('sfx-click'); return;
  }
  if (g.card) { g.card = null; if (!g.tool) return; }
  if (g.tool) {
    if (type === 'mouse') tryAction(t);
    else if (g.sel && g.sel.x === t.x && g.sel.y === t.y) tryAction(t);
    else { g.sel = t; A.sfx('sfx-click'); } // an illegal tile's reason toasts from update()
  } else {
    const b = g.sim.grid[t.y][t.x];
    if (b) { g.card = { type: 'building', id: b.id, side: sideFor(t) }; A.sfx('sfx-click'); if (b.kind === 'lair') A.sfx('sfx-dragon'); }
    else { g.card = { type: 'tile', tile: { ...t }, side: sideFor(t) }; A.sfx('sfx-click'); }
  }
}
function actionCheck(t) { return g.tool === 'clear' ? S.canClear(g.sim, t.x, t.y) : S.canPlace(g.sim, g.tool, t.x, t.y); }
function tryAction(t) {
  const s = g.sim, err = actionCheck(t);
  if (err) { toast(err, t); A.sfx('sfx-cant'); return false; }
  if (g.tool === 'clear') {
    const b = S.clear(s, t.x, t.y);
    g.born.delete(b.id); A.sfx('sfx-clear'); FX.dust(t.x * TS + TS / 2, t.y * TS + TS * 0.75, 18);
    const [cw, cs] = B[b.kind].cost; FX.floater(t.x * TS + TS / 2, t.y * TS + 30, `+${cw} wood${cs ? ` +${cs} stone` : ''}`, C.earth, 26);
  } else {
    const b = S.place(s, g.tool, t.x, t.y);
    g.born.set(b.id, g.t); A.sfx('sfx-build'); FX.dust(t.x * TS + TS / 2, t.y * TS + TS * 0.87);
    if (b.kind === 'lair') A.sfx('sfx-dragon');
  }
  g.sel = null; g.waiting = false; g.pvToasted = true; afterChange(); // no "tile taken" toast for what was just built
  return true;
}

const KEYS_PREVENT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Tab', 'Enter', 'Escape']);
// Keyboard focus for the title and pause menus: arrows or Tab move it, Enter or Space picks.
const menuKeys = () => g.screen === 'title' || g.screen === 'load' || (g.screen === 'play' && g.modal === 'pause');
function menuFocusMove(step) {
  const ids = g.btns.filter(b => !b.disabled).map(b => b.id);
  if (!ids.length) return;
  const i = ids.indexOf(g.kf);
  g.kf = ids[i < 0 ? (step > 0 ? 0 : ids.length - 1) : (i + step + ids.length) % ids.length];
  if (g.screen === 'load' && /^(row|del)\d/.test(g.kf)) { // keep the focused row on screen
    const idx = loadRows().findIndex(r => String(r.id) === g.kf.replace(/^(row|del)/, '')), top = idx * LIST.row;
    if (top < (g.loadScroll || 0)) g.loadScroll = top; else if (top + LIST.row > (g.loadScroll || 0) + LIST.h) scrollLoad(top + LIST.row - LIST.h - (g.loadScroll || 0));
  }
  A.sfx('sfx-click');
}
addEventListener('keydown', e => {
  if (reportOpen(e)) return;                 // typing a bug report: not for the game (Escape closes the form)
  if (e.ctrlKey || e.metaKey) return;        // browser shortcuts (and Ctrl+Shift+F, the bug report) aren't game keys
  if (KEYS_PREVENT.has(e.key)) e.preventDefault();
  A.unlock(); if (!audio.track && g.screen !== 'loading') setMusicFor(g.screen);
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (e.repeat && (k === 'Enter' || k === ' ')) return;
  if (k === 'm') { toggleMute(); return; }
  if (menuKeys()) {
    if (k === 'ArrowDown' || k === 'ArrowRight' || (k === 'Tab' && !e.shiftKey)) { menuFocusMove(1); return; }
    if (k === 'ArrowUp' || k === 'ArrowLeft' || (k === 'Tab' && e.shiftKey)) { menuFocusMove(-1); return; }
    if ((k === 'Enter' || k === ' ') && g.kf) { const b = g.btns.find(o => o.id === g.kf && !o.disabled); if (b) { b.onTap(); return; } }
  }
  if (g.screen === 'title') { if (k === 'Enter' || k === ' ') playFromTitle(); return; }
  if (g.screen === 'levels') { if (k === 'Escape') { A.sfx('sfx-click'); go('title'); } return; }
  if (g.screen === 'load') { if (k === 'Escape') { A.sfx('sfx-click'); if (g.confirmDel) g.confirmDel = null; else go('title'); } return; }
  if (g.screen === 'howto') { if (k === 'Escape') { A.sfx('sfx-click'); if (g.howtoBack === 'pause') { g.screen = 'play'; g.modal = 'pause'; } else go('title'); } return; }
  if (g.screen === 'intro') { if (k === 'Enter' || k === ' ') { A.sfx('sfx-click'); startLevel(g.introLevel); } if (k === 'Escape') go('levels'); return; }
  if (g.screen === 'party') {
    if (g.modal === 'victory') { if (k === 'Enter' || k === ' ') { A.sfx('sfx-click'); go('levels'); } else if (k === 'Escape') go('title'); }
    else if (g.party && g.party.t > 4) g.party.t = Math.max(g.party.t, 17);
    return;
  }
  if (g.modal) {
    if (k === 'Escape' || k === 'p') { if (g.modal === 'pause') resume(); else if (g.modal === 'folkbook' || g.modal === 'restart') g.modal = 'pause'; }
    if ((k === 'Enter' || k === ' ') && g.modal === 'pause') resume();
    if ((k === 'Enter' || k === ' ') && g.modal === 'complete') nextLevel();
    if ((k === 'Enter' || k === ' ') && g.modal === 'victory') { go('levels'); }
    return;
  }
  if (g.screen !== 'play') return;
  if (g.gathering && (k === 'Enter' || k === ' ' || k === 'Escape')) { finishGathering(); return; }
  if (k === 'p') { openPause(); return; }
  if (k === 'Escape') { if (g.card || g.tool) cancelTool(); else openPause(); return; }
  if (k === 'f') { cycleSpeed(); return; }
  if (k === 'q' || (k === 'Tab' && e.shiftKey)) { g.tab = (g.tab + 2) % 3; A.sfx('sfx-click'); return; }
  if (k === 'e' || k === 'Tab') { g.tab = (g.tab + 1) % 3; A.sfx('sfx-click'); return; }
  if (k === String(CLEAR_SLOT) || k === 'x') { selectTool('clear'); return; }
  if (/^[1-8]$/.test(k)) { const kind = TABS[g.tab].tools[+k - 1]; if (kind) selectTool(kind); return; }
  if (k === 'z') { if (!zoomStep(e.shiftKey ? 1 : -1)) A.sfx('sfx-cant'); return; } // one level, like + and −
  const dir = { ArrowUp: [0, -1], w: [0, -1], ArrowDown: [0, 1], s: [0, 1], ArrowLeft: [-1, 0], a: [-1, 0], ArrowRight: [1, 0], d: [1, 0] }[k];
  if (dir) {
    const c = g.cursor || g.hover || g.sel || Cam.screenToTile(MX + VIEW.w / 2, MY + VIEW.h / 2) || { x: 0, y: 0 };
    g.cursor = { x: Math.max(0, Math.min(lvl().w - 1, c.x + dir[0])), y: Math.max(0, Math.min(lvl().h - 1, c.y + dir[1])) };
    Cam.follow(g.cursor.x, g.cursor.y);
    g.hover = null; return;
  }
  if (k === 'Enter' || k === ' ') {
    const t = g.cursor || g.hover || g.sel; if (!t) return;
    if (g.gathering) { finishGathering(); return; }
    if (Cam.isOverview()) { mapTap(t, 'key'); return; }
    Cam.follow(t.x, t.y);
    if (g.tool) tryAction(t); else mapTap(t, 'mouse');
  }
});

function toggleMute() {
  const m = !(audio.musicMuted && audio.sfxMuted);
  audio.musicMuted = m; audio.sfxMuted = m; A.applyMute(); Save.storeSettings(audio);
  if (!m) A.sfx('sfx-click');
}
function cycleSpeed() { g.speed = g.speed >= 3 ? 1 : g.speed + 1; A.sfx('sfx-click'); }
function openPause() { if (g.screen !== 'play' || g.modal) return; snapshot(); g.modal = 'pause'; g.tool = g.tool; A.duck(true); }
function resume() { g.modal = null; pauseShot = null; A.duck(false); A.sfx('sfx-click'); }
function nextLevel() {
  const i = g.completeInfo.level + 1; A.sfx('sfx-click');
  if (i < LEVELS.length) { g.introLevel = i; go('intro'); A.sfx('sfx-unlock'); } else go('levels');
}
// Title: Continue (the latest save), Load, New Game.
function playFromTitle() { if (Save.saves.last() !== null) continueGame(); else newGame(); }
function continueGame() {
  A.sfx('sfx-click');
  const id = Save.saves.last();
  if (id === null) { newGame(); return; }
  if (openSlot(id)) resumeSlot();
}
function openSlot(id) {
  const d = Save.saves.load(id);
  if (!d) { notice("This save can't be read"); A.sfx('sfx-cant'); return false; }
  g.slot = Number(id); g.save = Save.normalize(d); g.sim = null; return true;
}
// Open the level the slot was on (or the level select if none).
function resumeSlot() {
  const sv = g.save;
  if (sv.redrawn) { sv.redrawn = false; writeSlot(); notice(REDRAWN); g.introLevel = sv.lastLevel; go('intro'); return; }
  if (sv.current) {
    const c = sv.current;
    try { startLevel(c.level, c); return; } catch (err) {
      sv.current = null; writeSlot();
      if (err.oldMap && LEVELS[c.level]) { notice(REDRAWN); g.introLevel = c.level; go('intro'); return; }
    }
  }
  go('levels');
}
// The new game's slot is made when its first level starts (writeSlot), so New Game then Back
// leaves no empty save behind.
function newGame() {
  A.sfx('sfx-click');
  g.slot = null; g.save = Save.fresh(); g.sim = null;
  g.introLevel = 0; go('intro');
}
function saveAsNew() {
  persist();
  const id = Save.saves.create();
  if (Save.saves.save(id, g.save, Save.summaryOf(g.save))) { g.slot = id; notice('Saved as a new game'); A.sfx('sfx-goal-tick'); }
  else { notice("Couldn't save: delete an old save in Load"); A.sfx('sfx-cant'); }
}

addEventListener('visibilitychange', () => { if (document.hidden) { if (g.screen === 'play' && !g.frozen) openPause(); if (audio.ctx) audio.ctx.suspend(); } else if (audio.ctx) audio.ctx.resume(); });
addEventListener('blur', () => { if (g.screen === 'play' && !g.frozen) openPause(); });

// ---------------- update ----------------
function currentPreviewTile() {
  if (!mapActive() || !g.tool || Cam.isOverview() || g.gathering) return null;
  return g.cursor || (g.lastPointer === 'mouse' ? (g.hover || g.sel) : g.sel);
}
function update(dt) {
  g.t += dt;
  Cam.update(dt);
  if (g.screen === 'play' && !g.modal && !g.frozen && g.sim && !g.sim.complete && !g.waiting) {
    g.acc += dt * g.speed;
    if (g.acc >= DAY) { g.acc -= DAY; doTick(); }
  }
  // preview
  const pt = currentPreviewTile();
  if (pt) {
    const key = g.tool + ':' + pt.x + ',' + pt.y + ':' + g.sim.nextId + ':' + g.sim.day + ':' + g.sim.wood + ':' + g.sim.stone;
    if (!g.preview || g.preview.key !== key) {
      const res = g.tool === 'clear' ? S.preview(g.sim, { op: 'clear', x: pt.x, y: pt.y }) : S.preview(g.sim, { op: 'place', kind: g.tool, x: pt.x, y: pt.y });
      g.preview = { key, tile: pt, kind: g.tool === 'clear' ? null : g.tool, clear: g.tool === 'clear', res, costOnly: res.reason && /^Need \d/.test(res.reason) };
    }
  } else g.preview = null;
  // an illegal preview says why in a toast by the tile: at once for a tap or the keyboard, after a
  // short rest for the mouse hover (so sweeping across the map doesn't flicker toasts)
  const tk = pt ? g.tool + ':' + pt.x + ',' + pt.y : null;
  if (tk !== g.pvTile) { g.pvTile = tk; g.pvTileT = g.t; g.pvToasted = false; }
  if (pt && !g.pvToasted && g.preview && g.preview.res && !g.preview.res.ok && ((pt !== g.hover && !(pad.on && g.pvGlide)) || g.t - g.pvTileT >= 0.3)) {
    toast(g.preview.res.reason, pt); g.pvToasted = true;
  }
  if (g.sim && (g.screen === 'play' || g.screen === 'party')) updateWalkers(g, dt);
  if (g.gathering && !g.modal) updateGathering(dt);
  if (g.party && g.screen === 'party') updateParty(dt);
  FX.update(dt);
  A.update();
}
function updateParty(dt) {
  const p = g.party; p.t += dt;
  if (p.t > 1.5 && !p.flying && !p.landed) { p.flying = true; p.flyT = 0; }
  if (p.flying) { p.flyT += dt; if (p.flyT > 7) { p.flying = false; p.landed = true; fx.shake = 6; A.sfx('sfx-dragon-land'); } }
  if (p.t > p.nextRocket && (p.t < 16 || g.modal === 'victory')) {
    p.nextRocket = p.t + (p.t < 16 ? 0.45 + Math.random() * 0.5 : 1.2 + Math.random());
    const sx = Cam.worldToScreen(p.gx, p.gy).x + (Math.random() - 0.5) * 300, tx = 100 + Math.random() * 824, ty = MY + 40 + Math.random() * 220;
    FX.rocket(Math.max(40, Math.min(980, sx)), MY + 560, tx, ty, () => A.sfx('sfx-fw-burst', 0.8, 0.9 + Math.random() * 0.25));
    A.sfx('sfx-fw-launch', 0.7, 0.9 + Math.random() * 0.2);
    if (Math.random() < 0.3) { const gp = Cam.worldToScreen(p.gx, p.gy); FX.confetti(gp.x, gp.y, 20); }
  }
  if (p.t > 6 && !p.cheered) { p.cheered = true; A.sfx('sfx-cheer'); }
  if (p.t > 17 && !g.modal) { g.modal = 'victory'; A.sfx('sfx-level'); }
}

// ---------------- drawing: shared ----------------
function drawBg() { ctx.fillStyle = '#e9d8b0'; ctx.fillRect(0, 0, LW, LH); }
function drawTitleBg(dim = 0) {
  const im = IMG['title-bg'];
  if (im) { const s = Math.max(LW / im.width, LH / im.height); ctx.drawImage(im, (LW - im.width * s) / 2, (LH - im.height * s) / 2, im.width * s, im.height * s); }
  else { const gr = ctx.createLinearGradient(0, 0, 0, LH); gr.addColorStop(0, '#f6d9a0'); gr.addColorStop(1, '#7DB45A'); ctx.fillStyle = gr; ctx.fillRect(0, 0, LW, LH); }
  if (dim) { ctx.fillStyle = `rgba(244,230,196,${dim})`; ctx.fillRect(0, 0, LW, LH); }
}
function iconBtn(id, x, y, w, h, onTap, drawIcon, active = false) {
  button(id, x, y, w, h, onTap, () => {
    panel(ctx, x + 6, y + 6, w - 12, h - 12, { fill: active ? C.honey : C.parch, r: 16, lw: 3, shadow: false });
    drawIcon(x + w / 2, y + h / 2);
  });
}
function speakerIcon(cx, cy, muted) {
  ctx.save(); ctx.fillStyle = C.ink; ctx.beginPath(); ctx.moveTo(cx - 18, cy - 8); ctx.lineTo(cx - 8, cy - 8); ctx.lineTo(cx + 4, cy - 18); ctx.lineTo(cx + 4, cy + 18); ctx.lineTo(cx - 8, cy + 8); ctx.lineTo(cx - 18, cy + 8); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = muted ? C.red : C.ink; ctx.lineWidth = 4; ctx.lineCap = 'round';
  if (muted) { ctx.beginPath(); ctx.moveTo(cx + 10, cy - 10); ctx.lineTo(cx + 24, cy + 10); ctx.moveTo(cx + 24, cy - 10); ctx.lineTo(cx + 10, cy + 10); ctx.stroke(); }
  else { ctx.beginPath(); ctx.arc(cx + 6, cy, 10, -0.8, 0.8); ctx.stroke(); ctx.beginPath(); ctx.arc(cx + 6, cy, 18, -0.8, 0.8); ctx.stroke(); }
  ctx.restore();
}
function muteButton(x, y, w = 96, h = 96) { iconBtn('mute', x, y, w, h, toggleMute, (cx, cy) => speakerIcon(cx, cy, audio.musicMuted && audio.sfxMuted)); }

// ---------------- screens ----------------
function drawTitle() {
  drawTitleBg();
  const bob = Math.sin(g.t * 1.5) * 4;
  ctx.save(); ctx.fillStyle = 'rgba(255,248,230,0.55)'; rr(ctx, 420, 40 + bob, 600, 190, 40); ctx.fill(); ctx.restore();
  text(ctx, 'Sim Shire', LW / 2, 120 + bob, { size: 120, align: 'center', font: TITLE_FONT, weight: 400, color: '#3b5a2a', stroke: '#fff4d8', sw: 12 });
  text(ctx, 'a cozy village for every folk', LW / 2, 196 + bob, { size: 32, align: 'center', color: C.ink, stroke: '#fff4d8', sw: 7 });
  const has = Save.saves.last() !== null, cx = LW / 2 - 230, half = 224;
  const go2 = (id, label, x, y, w, fn) => textButton(id, label, x, y, w, 88, () => { A.sfx('sfx-click'); fn(); }, { size: 32 });
  if (has) textButton('play', 'Continue', cx, 262, 460, 96, continueGame, { primary: true, size: 42 });
  else textButton('play', 'New Game', cx, 262, 460, 96, newGame, { primary: true, size: 42 });
  if (has) { go2('load', 'Load', cx, 370, half, openLoad); go2('newgame', 'New Game', cx + 460 - half, 370, half, newGame); }
  else go2('load', 'Load', cx, 370, 460, openLoad);
  go2('levels', 'Levels', cx, 470, half, () => go('levels'));
  go2('howto', 'How to play', cx + 460 - half, 470, half, () => { g.howtoBack = 'title'; go('howto'); });
  if (showReport) go2('report', 'Report a bug', cx, 570, 460, openReport);
  muteButton(LW - 116, 16, 100, 100);
  if (!audio.ctx || (pad.on && audio.ctx.state !== 'running')) text(ctx, pad.on ? 'Press any key for sound' : 'Tap or press any key or button for sound', LW / 2, showReport ? 694 : 600, { size: 26, align: 'center', color: C.ink, stroke: '#fff4d8', sw: 6 });
}

function drawLevels() {
  drawTitleBg(0.55);
  text(ctx, 'Choose a valley', LW / 2, 64, { size: 56, align: 'center', font: TITLE_FONT, weight: 400, color: '#3b5a2a', stroke: '#fff4d8', sw: 10 });
  const cw = 264, gap = 14, x0 = (LW - (5 * cw + 4 * gap)) / 2;
  LEVELS.forEach((lv, i) => {
    const x = x0 + i * (cw + gap), y = 120, h = 470, locked = i + 1 > g.save.unlocked;
    const inProg = g.save.current && g.save.current.level === i;
    button('lv' + i, x, y, cw, h, () => {
      if (locked) { A.sfx('sfx-cant'); return; } A.sfx('sfx-click');
      if (inProg) { try { startLevel(i, g.save.current); return; } catch (err) { g.save.current = null; writeSlot(); if (err.oldMap) notice(REDRAWN); } }
      g.introLevel = i; go('intro');
    }, () => {
      panel(ctx, x, y, cw, h, { fill: locked ? '#ddd0b4' : C.parch, r: 22 });
      // every line inside the card with a margin: a long name drops to 26 and then to two lines
      text(ctx, `Level ${i + 1}`, x + cw / 2, y + 30, { size: 26, align: 'center', color: C.earth });
      const inner = cw - 40, nsz = measure(ctx, lv.name, 30) <= inner ? 30 : 26, nl = nameLines(lv.name, inner, nsz);
      nl.forEach((ln, q) => text(ctx, ln, x + cw / 2, y + (nl.length > 1 ? 58 : 66) + q * 28, { size: nsz, align: 'center' }));
      miniMap(ctx, lv, x + 16, y + 104, cw - 32, 142);
      ctx.save(); if (locked) ctx.globalAlpha = 0.45;
      const fs = lv.folk; fs.forEach((f, k) => portrait(ctx, f, x + cw / 2 + (k - (fs.length - 1) / 2) * 96, y + 290, 44));
      ctx.restore();
      const nw = nameLines('New: ' + lv.folk.map(f => FOLK[f].name).join(' & '), inner, 26);
      nw.forEach((ln, q) => text(ctx, ln, x + cw / 2, y + (nw.length > 1 ? 358 : 368) + q * 28, { size: 26, align: 'center', color: C.leaf }));
      const pillBtn = label => { ctx.fillStyle = C.honey; rr(ctx, x + 30, y + 404, cw - 60, 48, 18); ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; ctx.stroke(); text(ctx, label, x + cw / 2, y + 429, { size: 26, align: 'center' }); };
      if (inProg) pillBtn('Continue');
      else if (locked) { lockIcon(x + cw / 2, y + 424); }
      else if (!g.save.done[i]) pillBtn('Play');
      else if (g.save.done[i]) {
        tickMark(ctx, x + cw / 2, y + 418, 40);
        if (g.save.best[i]) text(ctx, `Your best: ${g.save.best[i]} days`, x + cw / 2, y + 452, { size: 22, weight: 500, align: 'center', color: C.earth });
      }
    });
  });
  textButton('back', 'Back', 40, 612, 240, 96, () => { A.sfx('sfx-click'); go('title'); });
}
// ---------------- Load screen: every saved game, newest first; Delete asks first ----------------
const LIST = { x: 150, y: 112, w: 1140, h: 486, row: 104 };
function inLoadList(x, y) { return g.screen === 'load' && !g.confirmDel && x >= LIST.x && x <= LIST.x + LIST.w && y >= LIST.y && y <= LIST.y + LIST.h; }
function loadRows() { return Save.saves.list(); }
function scrollLoad(dy) {
  const max = Math.max(0, loadRows().length * LIST.row - LIST.h);
  g.loadScroll = Math.max(0, Math.min(max, (g.loadScroll || 0) + dy));
}
function openLoad() { g.loadScroll = 0; g.confirmDel = null; go('load'); }
function ago(t) {
  const m = Math.floor((Date.now() - (t || 0)) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60); if (h < 24) return `${h} h ago`;
  const d = Math.floor(h / 24); return d === 1 ? 'yesterday' : `${d} days ago`;
}
function slotLabel(r) {
  const sm = r.summary || {}, lv = LEVELS[sm.level | 0] || LEVELS[0], when = ago(sm.t || r.savedAt);
  if (sm.day === null || sm.day === undefined) return `Game ${r.id} · ${lv.name} · ${sm.won ? 'every valley done' : sm.done ? 'finished' : 'not started'} · ${when}`;
  return `Game ${r.id} · ${lv.name} · day ${sm.day} · ${sm.folk} folk · ${when}`;
}
function drawLoad() {
  drawTitleBg(0.6);
  text(ctx, 'Saved games', LW / 2, 60, { size: 56, align: 'center', font: TITLE_FONT, weight: 400, color: '#3b5a2a', stroke: '#fff4d8', sw: 10 });
  const rows = loadRows(), sc = g.loadScroll || 0;
  const newest = rows.find(r => !r.broken && !r.empty);
  if (!rows.length) { panel(ctx, LIST.x, LIST.y, LIST.w, 110, { r: 20 }); text(ctx, 'No saved games yet. Start one with New Game.', LW / 2, LIST.y + 56, { size: 30, align: 'center', weight: 500 }); }
  ctx.save(); ctx.beginPath(); ctx.rect(LIST.x - 10, LIST.y - 4, LIST.w + 20, LIST.h + 8); ctx.clip();
  rows.forEach((r, i) => {
    const y = LIST.y + i * LIST.row - sc, h = LIST.row - 12;
    if (y + h < LIST.y || y > LIST.y + LIST.h) return;
    const vy = Math.max(y, LIST.y), vh = Math.min(y + h, LIST.y + LIST.h) - vy; // the part on screen is what can be pressed
    const delX = LIST.x + LIST.w - 190;
    const rowFn = () => {
      panel(ctx, LIST.x, y, LIST.w, h, { r: 20, fill: r.broken ? '#ecd6c6' : C.parch, shadow: false, lw: 3 });
      if (r.broken) { text(ctx, "This save can't be read", LIST.x + 30, y + h / 2 + 2, { size: 30, color: C.red }); return; }
      let tx = LIST.x + 30;
      if (r === newest) { ctx.fillStyle = C.honey; rr(ctx, tx, y + h / 2 - 20, 104, 40, 16); ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.stroke(); text(ctx, 'Latest', tx + 52, y + h / 2 + 1, { size: 24, align: 'center' }); tx += 122; }
      text(ctx, slotLabel(r), tx, y + h / 2 + 2, { size: 30, maxW: delX - tx - 20 });
    };
    if (r.broken) { ctx.save(); rowFn(); ctx.restore(); }
    else button('row' + r.id, LIST.x, vy, delX - LIST.x - 10, vh, () => { A.sfx('sfx-click'); if (openSlot(r.id)) resumeSlot(); }, rowFn);
    if (vh > 40) button('del' + r.id, delX, Math.max(vy, y + 10), 170, Math.min(h - 20, vh), () => { A.sfx('sfx-click'); g.confirmDel = { id: r.id, label: r.broken ? "This save can't be read" : slotLabel(r) }; }, (bx, by, bw) => {
      panel(ctx, delX, y + 10, 170, h - 20, { r: 16, fill: '#f0c4b0', shadow: false, lw: 3 }); text(ctx, 'Delete', delX + 85, y + h / 2 + 1, { size: 28, align: 'center' });
    });
  });
  ctx.restore();
  const max = Math.max(0, rows.length * LIST.row - LIST.h);
  if (max > 0) {
    const arrow = (id, x, up) => iconBtn(id, x, 612, 110, 96, () => scrollLoad(up ? -LIST.row : LIST.row), (cx, cy) => {
      ctx.fillStyle = (up ? sc > 0 : sc < max) ? C.ink : C.grey; ctx.beginPath(); ctx.moveTo(cx - 22, cy + (up ? 10 : -10)); ctx.lineTo(cx + 22, cy + (up ? 10 : -10)); ctx.lineTo(cx, cy + (up ? -14 : 14)); ctx.closePath(); ctx.fill(); });
    arrow('lup', LW - 250, true); arrow('ldown', LW - 130, false);
  }
  textButton('back', 'Back', 40, 612, 240, 96, () => { A.sfx('sfx-click'); go('title'); });
  if (rows.length > 4) text(ctx, `${rows.length} saved games`, LW / 2, 660, { size: 26, align: 'center', weight: 500, color: C.ink, stroke: '#fff4d8', sw: 6 });
  if (g.confirmDel) drawConfirmDelete();
}
function drawConfirmDelete() {
  g.btns = [];
  const c = g.confirmDel, ls = wrap(ctx, c.label, 620, 28);
  // as tall as what it says: title, the save, the warning, the buttons, evenly spaced
  const h = 302 + ls.length * 36, y = Math.round((LH - h) / 2) - 10;
  modalFrame('Delete this save?', y, h);
  ls.forEach((ln, k) => text(ctx, ln, LW / 2, y + 124 + k * 36, { size: 28, weight: 500, align: 'center' }));
  const ny = y + 124 + ls.length * 36 + 8;
  text(ctx, "It can't be brought back.", LW / 2, ny, { size: 26, weight: 500, align: 'center', color: C.earth });
  textButton('delyes', 'Delete it', 400, ny + 44, 312, 96, () => {
    A.sfx('sfx-clear'); Save.saves.remove(c.id);
    if (g.slot === Number(c.id)) { g.slot = null; g.save = Save.fresh(); g.sim = null; }
    g.confirmDel = null; scrollLoad(0);
  });
  textButton('delno', 'Keep it', 728, ny + 44, 312, 96, () => { A.sfx('sfx-click'); g.confirmDel = null; }, { primary: true });
}
// A message over any screen (saving, the redrawn valleys).
const NOTICE_T = 5;
function drawNotice() {
  const n = g.notice; if (!n || g.t - n.t > NOTICE_T) return;
  if (!inScope(n)) { g.notice = null; return; }
  // over the pause menu it sits in the free strip left of the panel, clear of every button
  const side = g.screen === 'play' && g.modal === 'pause', maxW = side ? 290 : 760;
  const a = Math.min(1, (NOTICE_T - (g.t - n.t)) * 2), lines = wrap(ctx, n.str, maxW, 28, 600);
  const w = Math.min(side ? 340 : 820, Math.max(...lines.map(l => measure(ctx, l, 28))) + 50), h = 24 + lines.length * 36;
  const x = side ? 180 - w / 2 : (g.screen === 'play' ? 512 : LW / 2) - w / 2, y = side ? 130 + 4 * 104 + 48 - h / 2 : g.screen === 'play' ? MY + 100 : 8;
  ctx.save(); ctx.globalAlpha = a; panel(ctx, x, y, w, h, { r: 20, fill: '#fff4dc', lw: 3 });
  lines.forEach((ln, k) => text(ctx, ln, x + w / 2, y + 30 + k * 36, { size: 28, align: 'center' })); ctx.restore();
}
function lockIcon(x, y) {
  ctx.save(); ctx.strokeStyle = C.ink; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x, y - 10, 12, Math.PI, 0); ctx.stroke();
  ctx.fillStyle = C.earth; rr(ctx, x - 18, y - 10, 36, 28, 6); ctx.fill(); ctx.stroke(); ctx.restore();
}

function drawHowTo() {
  drawTitleBg(0.6);
  text(ctx, 'How to play', LW / 2, 60, { size: 56, align: 'center', font: TITLE_FONT, weight: 400, color: '#3b5a2a', stroke: '#fff4d8', sw: 10 });
  const cards = [
    ['1. Build homes', pad.on ? `Press ${BTN.left} for the build menu, pick a home, then press ${BTN.bottom} on a tile to build it. Folk move in when they are fed and content.` : 'Pick a home in the tool column and tap a tile. Tap again (or ✓) to build. Folk move in when they are fed and content.', (x, y) => { drawBuilding(ctx, 'burrow', x - 64, y - 70, { sx: 2, sy: 2 }); }],
    ['2. Feed everyone', 'Farms, orchards, docks and mushrooms grow food. New folk only come while there is spare food. The food pill at the top shows eaten / grown: the food your folk eat a day, then the food you grow.', (x, y) => { drawBuilding(ctx, 'farm', x - 104, y - 60, { sx: 1.6, sy: 1.6 }); resIcon(ctx, 'food', x + 60, y - 20, 64); }],
    ['3. Mind loves & grudges', `Each home scores what is within ${RANGE} tiles. Give folk what they love, keep grudges apart (an Inn halves them within ${INN_RANGE} tiles) and mix folk as neighbours. ${pad.on ? `With nothing picked, press ${BTN.bottom} on a home` : 'Tap a home'} to see what it would like.`, (x, y) => { thingIcon(ctx, 'orchard', x - 70, y - 30, 64, 'love'); thingIcon(ctx, 'smithy', x, y - 30, 64, 'hate'); roofsIcon(ctx, x + 72, y - 24, 64); }],
  ];
  cards.forEach(([title, body, art], i) => {
    // the art a little higher, so the longest card keeps a proper margin under its last line
    const x = 50 + i * 456, y = 104, w = 428, h = 492;
    panel(ctx, x, y, w, h, { r: 24 });
    art(x + w / 2, y + 140);
    text(ctx, title, x + w / 2, y + 220, { size: 34, align: 'center' });
    wrap(ctx, body, w - 48, 26).forEach((ln, k) => text(ctx, ln, x + 24, y + 266 + k * 32, { size: 26, weight: 500 }));
  });
  drawPadHelp(ctx);
  textButton('back', 'Back', 40, 612, 240, 96, () => { A.sfx('sfx-click'); if (g.howtoBack === 'pause') { g.screen = 'play'; g.modal = 'pause'; } else go(g.howtoBack || 'title'); });
}

function drawIntro() {
  drawTitleBg(0.5);
  const i = g.introLevel, lv = LEVELS[i];
  const lines = wrap(ctx, lv.intro + (lv.hamlet ? ' A little hamlet is already here.' : ''), 940 - 100, 26);
  // as tall as what it holds (a row per new folk), centred on the screen; top down: title, story,
  // a row per folk, the goal, then Begin, with clear room above the scroll's bottom roller
  const RH = 136, x = 270, w = 940;
  const goal = balancedWrap('Goal: ' + goalSentence(lv), w - 120, 26);
  const fy0 = 150 + lines.length * 32, goalY = fy0 + lv.folk.length * RH + 24, beginY = goalY + (goal.length - 1) * 30 + 32, h = beginY + 88 + 40;
  const y = Math.max(12, Math.round((LH - h) / 2));
  panel(ctx, x, y, w, h, { r: 30, fill: C.parch });
  ctx.fillStyle = C.parchDark; rr(ctx, x - 20, y - 6, w + 40, 34, 16); ctx.fill(); rr(ctx, x - 20, y + h - 28, w + 40, 34, 16); ctx.fill();
  text(ctx, `Level ${i + 1}`, LW / 2, y + 52, { size: 26, align: 'center', color: C.earth });
  text(ctx, lv.name, LW / 2, y + 96, { size: 58, align: 'center', font: TITLE_FONT, weight: 400, color: '#3b5a2a' });
  lines.forEach((ln, k) => text(ctx, ln, LW / 2, y + 140 + k * 32, { size: 26, weight: 500, align: 'center' }));
  let fy = y + fy0;
  for (const f of lv.folk) {
    const cy = fy + 62;
    portrait(ctx, f, x + 92, cy, 44);
    text(ctx, FOLK[f].name, x + 92, cy + 60, { size: 24, align: 'center' });
    heart(ctx, x + 180, cy - 50, 22); text(ctx, 'Loves', x + 198, cy - 50, { size: 24, color: C.leaf });
    iconRow([...FOLK[f].loves, 'neighbours'], x + 210, cy, 96, 'love', 50);
    moodIcon(ctx, 'grumpy', x + 690, cy - 50, 22); text(ctx, "Can't stand", x + 710, cy - 50, { size: 24, color: C.red });
    iconRow(FOLK[f].hates, x + 710, cy, 92, 'hate', 50);
    fy += RH;
  }
  goal.forEach((ln, k) => text(ctx, ln, LW / 2, y + goalY + k * 30, { size: 26, align: 'center', color: C.earth }));
  textButton('begin', 'Begin', LW / 2 - 160, y + beginY, 320, 88, () => { A.sfx('sfx-click'); startLevel(i); }, { primary: true, size: 40 });
  textButton('back', 'Back', 24, 612, 200, 96, () => { A.sfx('sfx-click'); go('levels'); });
}
function goalSentence(lv) {
  const gl = lv.goal, parts = [`${gl.pop} folk`];
  for (const [f, n] of Object.entries(gl.folk || {})) parts.push(`${n} ${FOLK[f].name.toLowerCase()}`);
  if (gl.households) parts.push('every folk at home');
  if (gl.dragon) parts.push('a cheerful dragon');
  if (gl.greenAll) parts.push('all around a Festival Green');
  if (gl.neighbours) parts.push(`${gl.neighbours} mixed neighbours`);
  parts.push(`harmony ${gl.harmony}`);
  return parts.join(', ') + '.';
}

// ---------------- gameplay UI ----------------
function drawPlay() {
  drawBg();
  layoutCard();
  ctx.save();
  if (fx.shake > 0) ctx.translate((Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake);
  ctx.beginPath(); ctx.rect(MX, MY, VIEW.w, VIEW.h); ctx.clip();
  drawWorld(ctx, g, g.t);
  if (g.party) drawPartyOverlay();
  FX.draw(ctx);
  ctx.restore();
  // map frame
  ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.strokeRect(MX + 1.5, MY + 1.5, VIEW.w - 3, VIEW.h - 3);
  drawZoomButtons();
  drawHUD();
  if (g.screen === 'party') { drawPartySide(); return; }
  drawHint();
  drawOutlinePill();
  drawPadCursor(ctx);
  drawKeyCursor(ctx);
  drawBanner();
  drawToast();
  drawCard();
  drawSide();
  drawBottom();
}
// + / − zoom buttons on the map's bottom-right corner
// (hidden while a card on the right reaches down to them)
const zoomButtonsShown = () => !(Cam.maxZ() === 0 || g.screen !== 'play' || (g.cardRect && g.cardRect.x > 0 && g.cardRect.y + g.cardRect.h > MY + VIEW.h - 214));
function drawZoomButtons() {
  if (!zoomButtonsShown()) return;
  const x = MX + VIEW.w - 104, y1 = MY + VIEW.h - 104, y0 = y1 - 100;
  const zbtn = (id, y, on, dir) => button(id, x, y, 96, 96, () => { if (!zoomStep(dir)) A.sfx('sfx-cant'); }, (bx, by, w, h) => {
    ctx.save(); ctx.globalAlpha = on ? 0.9 : 0.5; panel(ctx, bx + 4, by + 4, w - 8, h - 8, { r: 18, lw: 3, shadow: false }); ctx.restore();
    ctx.strokeStyle = on ? C.ink : C.grey; ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.beginPath();
    ctx.moveTo(bx + 28, by + 48); ctx.lineTo(bx + 68, by + 48); if (dir < 0) { ctx.moveTo(bx + 48, by + 28); ctx.lineTo(bx + 48, by + 68); } ctx.stroke();
  });
  zbtn('zoomin', y0, cam.z > 0, -1);
  zbtn('zoomout', y1, cam.z < Cam.maxZ(), 1);
}
function pill(x, y, w, drawIcon, str, color = C.ink, pop = 0) {
  ctx.save(); ctx.fillStyle = 'rgba(244,230,196,0.94)'; rr(ctx, x, y, w, 40, 20); ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
  drawIcon(x + 24, y + 20);
  text(ctx, str, x + 48, y + 21, { size: 28 + pop, color });
}
function drawHUD() {
  ctx.fillStyle = '#d9c497'; ctx.fillRect(0, 0, 1024, MY);
  if (!g.sim) return;
  const s = g.sim, grown = S.foodProd(s), eaten = S.residents(s);
  const pop = g.resPop && g.t - g.resPop < 0.25 ? 2 : 0;
  const foodCol = eaten > grown ? C.red : grown < eaten + 1 ? '#b8730c' : C.ink;
  pill(6, 4, 190, (x, y) => resIcon(ctx, 'food', x, y, 34), `${eaten}/${grown}`, foodCol);
  pill(202, 4, 128, (x, y) => resIcon(ctx, 'wood', x, y, 34), String(s.wood), C.ink, pop);
  pill(336, 4, 128, (x, y) => resIcon(ctx, 'stone', x, y, 34), String(s.stone), C.ink, pop);
  pill(470, 4, 180, (x, y) => folkIcon(ctx, x, y, 34), `${eaten}/${s.lv.goal.pop}`);
  const hv = S.harmony(s);
  pill(656, 4, 150, (x, y) => heart(ctx, x, y, 28), `${Math.floor(hv)}`, hv >= s.lv.goal.harmony ? C.leaf : C.ink);
  pill(812, 4, 206, (x, y) => { ctx.fillStyle = C.honey; ctx.beginPath(); ctx.arc(x, y, 12, 0, 7); ctx.fill(); }, `Day ${s.day}`);
  if (eaten > grown) { panel(ctx, 6, 52, 150, 40, { r: 18, lw: 2, fill: '#f6d2c4', shadow: false }); text(ctx, 'Hungry!', 81, 73, { size: 26, color: C.red, align: 'center' }); }
  else if (grown < eaten + 1 && eaten > 0 && eaten < s.lv.goal.pop) { panel(ctx, 6, 52, 210, 40, { r: 18, lw: 2, fill: '#f8e2b0', shadow: false }); text(ctx, 'Need more food', 111, 73, { size: 26, color: '#8a4a08', align: 'center' }); }
}
function drawHint() {
  if (g.sim.level !== 0 || g.hintHidden || g.gathering) return;
  const idx = HINTS_L1.findIndex(h => !h.done(g.sim)); const h = HINTS_L1[idx === -1 ? HINTS_L1.length - 1 : idx];
  // with a card open it moves into the half of the map the card leaves free
  const half = g.card ? (g.card.side === 'left' ? 512 : 0) : null, w = half === null ? 600 : 480;
  const lines = wrap(ctx, pad.on && h.pad ? h.pad(BTN) : h.text, w - 40, 26);
  const x = half === null ? 236 : half + 16, y = MY + 8, hh = 24 + lines.length * 32;
  button('hint', x, y, w, hh, () => { g.hintHidden = true; }, () => {
    panel(ctx, x, y, w, hh, { alpha: 0.95, r: 16, lw: 3 });
    lines.forEach((ln, k) => text(ctx, ln, x + 20, y + 28 + k * 32, { size: 26, weight: 500 }));
  });
}
function drawBanner() {
  const s = g.sim;
  let str = null, warn = false;
  if (g.gathering) str = 'The folk gather at the Well to celebrate!';
  else if (s.gather > 0 && !s.complete) str = `All goals met! Hold them ${S.GATHER_DAYS} more days: ${S.gatherLeft(s)}`;
  else if (g.banner && g.banner.warn && g.t - g.banner.t < 2.5) { str = g.banner.str; warn = true; }
  if (!str && g.waiting && g.sim.level > 0) str = 'Days start when you build';
  if (!str) return;
  // An open card covers half the map: the banner moves into the other half (left of the zoom
  // buttons there), its text smaller or on two lines so it never reaches the card.
  // It never reaches the zoom buttons (it sits at their height), and with no card it stays centred.
  const zx = zoomButtonsShown() ? MX + VIEW.w - 112 : MX + VIEW.w - 6;
  let x0 = MX + 6, x1 = zx;
  if (g.card) { if (cardSide() === 'left') x0 = cardRight() + 6; else x1 = Math.min(zx, cardLeft() - 6); }
  else { const half = Math.min(512 - x0, zx - 512); x0 = 512 - half; x1 = 512 + half; }
  const pad = warn ? 60 : 96, room = x1 - x0;
  let size = 32, lines = [str];
  while (size > 26 && measure(ctx, str, size) + pad > room) size -= 2;
  if (measure(ctx, str, size) + pad > room) lines = balancedWrap(str, room - pad, size);
  const lh = size + 8, h = lines.length === 1 ? 60 : 24 + lines.length * lh;
  const w = Math.min(room, Math.max(...lines.map(l => measure(ctx, l, size))) + pad), cx = (x0 + x1) / 2, x = cx - w / 2, y = MY + 530 - h;
  // room for the lantern on the left, so it never sits on the first letter
  panel(ctx, x, y, w, h, { fill: warn ? '#f2d0b8' : '#fff1c8', r: 30, lw: 3 });
  if (!warn) lanternIcon(ctx, x + 34, y + h / 2, 46);
  lines.forEach((ln, k) => text(ctx, ln, cx + (warn ? 0 : 24), y + h / 2 + 1 + (k - (lines.length - 1) / 2) * lh, { size, align: 'center' }));
}
// Wrap to as few lines as fit in w, then as even as they can be (no lone word on the last line).
function balancedWrap(str, w, size, weight = 600) {
  const lines = wrap(ctx, str, w, size, weight);
  if (lines.length < 2) return lines;
  let lo = 40, hi = w;
  while (hi - lo > 2) { const mid = (lo + hi) / 2; if (wrap(ctx, str, mid, size, weight).length > lines.length) lo = mid; else hi = mid; }
  return wrap(ctx, str, hi, size, weight);
}
function drawToast() {
  const tt = g.toast; if (!tt || g.t - tt.t > 1.8) return;
  if (!inScope(tt)) { g.toast = null; return; }
  const a = Math.min(1, (1.8 - (g.t - tt.t)) * 3);
  const w = Math.min(480, measure(ctx, tt.str, 26, 500) + 40);
  let x = 512 - w / 2, y = MY + 220;
  if (tt.tile) {
    const top = Cam.worldToScreen(tt.tile.x * TS + TS / 2, tt.tile.y * TS), bot = Cam.worldToScreen(0, (tt.tile.y + 1) * TS);
    x = top.x - w / 2; y = top.y - 60 < MY + 6 ? bot.y + 8 : top.y - 60;
  }
  // always inside the viewport
  x = Math.max(MX + 6, Math.min(MX + VIEW.w - w - 6, x)); y = Math.max(MY + 6, Math.min(MY + VIEW.h - 58, y));
  ctx.save(); ctx.globalAlpha = a; panel(ctx, x, y, w, 52, { r: 18, lw: 3, fill: '#fff4dc' });
  text(ctx, tt.str, x + w / 2, y + 27, { size: 26, weight: 500, align: 'center', maxW: w - 20 }); ctx.restore();
}

function drawSide() {
  const s = g.sim, X = 1024;
  ctx.fillStyle = '#d9c497'; ctx.fillRect(X, 0, LW - X, LH);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(X, 0); ctx.lineTo(X, LH); ctx.stroke();
  // top buttons
  iconBtn('pause', X, 0, 104, 96, openPause, (cx, cy) => { ctx.fillStyle = C.ink; rr(ctx, cx - 14, cy - 18, 10, 36, 3); ctx.fill(); rr(ctx, cx + 4, cy - 18, 10, 36, 3); ctx.fill(); });
  iconBtn('speed', X + 104, 0, 104, 96, cycleSpeed, (cx, cy) => {
    const sp = Math.min(3, g.speed); ctx.fillStyle = C.ink; for (let k = 0; k < sp; k++) { const ox = cx - 22 + k * 15 + (3 - sp) * 7; ctx.beginPath(); ctx.moveTo(ox, cy - 14); ctx.lineTo(ox + 16, cy - 2); ctx.lineTo(ox, cy + 10); ctx.closePath(); ctx.fill(); }
    text(ctx, g.speed + 'x', cx, cy + 26, { size: 22, align: 'center' });
  });
  muteButton(X + 208, 0, 104, 96);
  if (isTouch && document.documentElement.requestFullscreen) iconBtn('fs', X + 312, 0, 104, 96, () => {
    if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {});
  }, (cx, cy) => { ctx.strokeStyle = C.ink; ctx.lineWidth = 4; for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { ctx.beginPath(); ctx.moveTo(cx + sx * 16, cy + sy * 6); ctx.lineTo(cx + sx * 16, cy + sy * 16); ctx.lineTo(cx + sx * 6, cy + sy * 16); ctx.stroke(); } });
  // tabs
  const tabX = [X, X + 139, X + 278], tabW = [139, 139, 138];
  TABS.forEach((tb, i) => {
    button('tab' + i, tabX[i], 96, tabW[i], 96, () => { g.tab = i; A.sfx('sfx-click'); }, (x, y, w, h) => {
      ctx.fillStyle = g.tab === i ? C.parch : '#cbb486'; rr(ctx, x + 4, y + 4, w - 8, h - 4, 14); ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.stroke();
      ctx.save(); rr(ctx, x + 4, y + 4, w - 8, h - 4, 14); ctx.clip(); drawBuilding(ctx, tb.icon, x + w / 2 - 22, y + 8, { sx: 0.7, sy: 0.7 }); ctx.restore();
      text(ctx, tb.name, x + w / 2, y + h - 18, { size: 26, align: 'center' });
    });
  });
  // palette
  const tools = TABS[g.tab].tools;
  for (let k = 1; k <= 9; k++) {
    const x = X + 139 * ((k - 1) % 3), y = 192 + 136 * Math.floor((k - 1) / 3), w = 138, h = 136;
    if (k === CLEAR_SLOT) { slotClear(x, y, w, h); continue; }
    const kind = tools[k - 1]; if (!kind) continue;
    slot(kind, k, x, y, w, h);
  }
  drawStrip();
}
function slot(kind, k, x, y, w, h) {
  const s = g.sim, unlocked = s.lv.tools.includes(kind), d = B[kind];
  const isNew = unlocked && !(s.level > 0 && LEVELS[s.level - 1].tools.includes(kind)) && s.level > 0;
  const afford = s.wood >= d.cost[0] && s.stone >= d.cost[1];
  button('slot' + k, x, y, w, h, () => selectTool(kind), () => {
    ctx.fillStyle = g.tool === kind ? C.honey : unlocked ? C.parch : '#cdbd99'; rr(ctx, x + 4, y + 4, w - 8, h - 8, 14); ctx.fill();
    ctx.strokeStyle = g.tool === kind ? '#8a4a10' : C.ink; ctx.lineWidth = g.tool === kind ? 5 : 2.5; ctx.stroke();
    // the sprite stands on y + 66; a tall one is scaled down so its art starts below the slot's top edge
    ctx.save(); if (!unlocked) ctx.globalAlpha = 0.35;
    rr(ctx, x + 4, y + 4, w - 8, h - 8, 14); ctx.clip();
    // the full name, on two lines when it's long (the sprite a little smaller to make room)
    const nm = nameLines(d.name, w - 16, 26), two = nm.length > 1;
    const sc = Math.min(1, 58 / (88 - spriteHead(kind))) * (two ? 0.74 : 1);
    drawBuilding(ctx, kind, x + w / 2 - 32, two ? y - 12 : y + 2, { sx: sc, sy: sc });
    ctx.restore();
    nm.forEach((ln, q) => text(ctx, ln, x + w / 2, (two ? y + 66 : y + 88) + q * 24, { size: 26, align: 'center', maxW: w - 12 }));
    if (unlocked) {
      const [cw, cs] = d.cost; let cx = x + w / 2 - (cs ? 44 : 22);
      resIcon(ctx, 'wood', cx, y + 116, 22); text(ctx, String(cw), cx + 14, y + 117, { size: 26, color: s.wood >= cw ? C.ink : C.red });
      if (cs) { cx += 56; resIcon(ctx, 'stone', cx, y + 116, 22); text(ctx, String(cs), cx + 14, y + 117, { size: 26, color: s.stone >= cs ? C.ink : C.red }); }
    } else { lockIcon(x + w / 2, two ? y + 30 : y + 48); text(ctx, 'Lv ' + (LEVELS.findIndex(l => l.tools.includes(kind)) + 1), x + w / 2, y + 117, { size: 26, align: 'center', color: C.earth }); }
    if (isNew) { ctx.fillStyle = C.lantern; rr(ctx, x + w - 58, y + 8, 50, 26, 10); ctx.fill(); text(ctx, 'NEW', x + w - 33, y + 22, { size: 18, align: 'center', color: '#fff' }); }
    if (unlocked && !afford) { ctx.fillStyle = 'rgba(120,90,50,0.12)'; rr(ctx, x + 4, y + 4, w - 8, h - 8, 14); ctx.fill(); }
  });
}
function slotClear(x, y, w, h) {
  button('slot' + CLEAR_SLOT, x, y, w, h, () => selectTool('clear'), () => {
    ctx.fillStyle = g.tool === 'clear' ? C.honey : C.parch; rr(ctx, x + 4, y + 4, w - 8, h - 8, 14); ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = g.tool === 'clear' ? 5 : 2.5; ctx.stroke();
    // little spade
    ctx.save(); ctx.translate(x + w / 2, y + 48); ctx.rotate(-0.5);
    ctx.fillStyle = C.earth; ctx.fillRect(-4, -36, 8, 40); ctx.fillStyle = '#a0a6ad'; ctx.beginPath(); ctx.moveTo(-16, 4); ctx.lineTo(16, 4); ctx.lineTo(12, 26); ctx.quadraticCurveTo(0, 36, -12, 26); ctx.closePath(); ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.restore();
    text(ctx, 'Clear', x + w / 2, y + 96, { size: 26, align: 'center' });
    text(ctx, 'full refund', x + w / 2, y + 120, { size: 20, align: 'center', color: C.earth });
  });
}
function drawStrip() {
  // loves / grudges of the selected home tool's folk or the selected home
  const X = 1024, Y = 600;
  let folk = null;
  const tool = stripTool(); // the tool picked (or highlighted, with a controller)
  if (tool && homeFolk(tool)) folk = homeFolk(tool);
  else if (g.card && g.card.type === 'building') { const b = g.sim.b.find(o => o.id === g.card.id); if (b && homeFolk(b.kind)) folk = homeFolk(b.kind); }
  if (!folk) {
    if (tool && tool !== 'clear') { // who loves / hates this building
      const lov = FOLK_ORDER.filter(f => FOLK[f].loves.includes(tool) && g.sim.lv.tools.includes(FOLK[f].home));
      const hat = FOLK_ORDER.filter(f => FOLK[f].hates.includes(tool) && g.sim.lv.tools.includes(FOLK[f].home));
      if (!lov.length && !hat.length) return;
      heart(ctx, X + 26, Y + 30, 26); lov.forEach((f, i) => portrait(ctx, f, X + 74 + i * 56, Y + 30, 25));
      ctx.save(); ctx.translate(0, 0); ctx.restore();
      if (hat.length) { drawCloudSmall(X + 26, Y + 88); hat.forEach((f, i) => portrait(ctx, f, X + 74 + i * 56, Y + 88, 25)); }
    } else if (!tool) drawPadStrip(ctx);
    return;
  }
  const f = FOLK[folk];
  heart(ctx, X + 26, Y + 30, 26);
  [...f.loves, 'neighbours'].forEach((k, i) => thingIcon(ctx, k, X + 76 + i * 58, Y + 30, 52));
  drawCloudSmall(X + 26, Y + 88);
  f.hates.forEach((k, i) => thingIcon(ctx, k, X + 76 + i * 58, Y + 88, 52));
}
function drawCloudSmall(x, y) { moodIcon(ctx, 'grumpy', x, y, 26); }

function drawBottom() {
  const s = g.sim, Y = 624;
  ctx.fillStyle = '#d9c497'; ctx.fillRect(0, Y, 1024, LH - Y);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, Y); ctx.lineTo(1024, Y); ctx.stroke();
  const gl = S.goals(s).slice(0, 6);
  gl.forEach((goal, i) => {
    const x = i * 128, y = Y;
    button('chip' + i, x, y, 128, 96, () => chipTap(goal), () => {
      ctx.fillStyle = goal.met ? '#cfe8b4' : C.parch; rr(ctx, x + 4, y + 6, 120, 84, 14); ctx.fill(); ctx.strokeStyle = goal.met ? C.green : C.ink; ctx.lineWidth = goal.met ? 4 : 2.5; ctx.stroke();
      chipIcon(goal, x + 34, y + 36);
      const v = goal.id === 'harmony' ? Math.floor(goal.value) : goal.value;
      const str = goal.id === 'dragon' ? (goal.met ? '♥' : goal.home ? String(goal.value) : '—') : `${v}/${goal.target}`;
      text(ctx, str, x + 64, y + 72, { size: 28, align: 'center', color: goal.met ? C.leaf : C.ink, maxW: 112 });
      if (goal.met) { ctx.strokeStyle = C.green; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x + 84, y + 34); ctx.lineTo(x + 94, y + 44); ctx.lineTo(x + 112, y + 22); ctx.stroke(); }
    });
  });
  // ✓ and ✕
  const canBuild = g.tool && g.preview && g.preview.tile && g.preview.res && g.preview.res.ok;
  button('ok', 768, Y, 128, 96, () => { const t = currentPreviewTile(); if (g.tool && t) tryAction(t); else A.sfx('sfx-cant'); }, (x, y, w, h) => {
    ctx.fillStyle = canBuild ? '#9ed37a' : '#cfc2a2'; rr(ctx, x + 6, y + 8, w - 12, h - 14, 16); ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = canBuild ? '#2a5a1a' : '#8a8070'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x + 42, y + 50); ctx.lineTo(x + 58, y + 66); ctx.lineTo(x + 88, y + 30); ctx.stroke();
  });
  const canCancel = g.tool || g.card;
  button('cancel', 896, Y, 128, 96, () => cancelTool(), (x, y, w, h) => {
    ctx.fillStyle = canCancel ? '#f0b8a0' : '#cfc2a2'; rr(ctx, x + 6, y + 8, w - 12, h - 14, 16); ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = canCancel ? '#7a2a1a' : '#8a8070'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x + 46, y + 32); ctx.lineTo(x + 82, y + 68); ctx.moveTo(x + 82, y + 32); ctx.lineTo(x + 46, y + 68); ctx.stroke();
  });
}
// A goal chip opens the goals card on the half of the map away from the homes. The harmony chip is a
// toggle: on, it outlines the homes below the target and frames them beside the card; again, off.
function chipTap(goal) {
  A.sfx('sfx-click'); g.tool = null; g.sel = null;
  if (goal.id === 'harmony' && g.outlines) { g.outlines = false; if (g.card && g.card.type === 'goals') g.card = null; return; }
  const hs = S.homes(g.sim).filter(h => h.res > 0);
  const midX = MX + VIEW.w / 2, onLeft = list => list.filter(h => Cam.tileToScreen(h.x, h.y).x < midX).length;
  if (goal.id !== 'harmony') {
    const left = onLeft(hs); g.card = { type: 'goals', first: goal.id, side: left > hs.length - left ? 'right' : 'left' }; return;
  }
  g.outlines = true;
  const out = outlinedHomes(g, g.sim);
  const left = onLeft(out), side = left > out.length - left ? 'right' : 'left';
  g.card = { type: 'goals', first: 'harmony', side };
  if (out.length) frameHomes(out, side === 'right' ? 'left' : 'right');
}
// Pan (300 ms) so the homes' bounding box sits in the free half of the viewport, at close or mid
// if it fits there, else go to the overview.
function frameHomes(list, freeHalf) {
  const x0 = Math.min(...list.map(h => h.x)), x1 = Math.max(...list.map(h => h.x)) + 1, y0 = Math.min(...list.map(h => h.y)) - 0.5, y1 = Math.max(...list.map(h => h.y)) + 1;
  const bw = (x1 - x0) * TS, bh = (y1 - y0) * TS, cx = (x0 + x1) / 2 * TS, cy = (y0 + y1) / 2 * TS;
  const half = VIEW.w / 2;
  for (const z of [Math.min(cam.z, 1), 1]) {
    if (z > Cam.maxZ()) continue;
    const k = Cam.kOf(z);
    if (z <= 1 && bw * k <= half - 24 && bh * k <= VIEW.h - 24) {
      // centre of the free half, in world px at that zoom
      const fx = freeHalf === 'left' ? half / 2 : half + half / 2;
      const t = Cam.clampCam({ x: cx - fx / k, y: cy - VIEW.h / k / 2, z, k }, k);
      Cam.animateTo(t); return;
    }
  }
  Cam.animateTo(Cam.targetFor(g.sim.lv.w * TS / 2, g.sim.lv.h * TS / 2, Cam.maxZ()));
}
// "Unhappy homes outlined · tap ♥ to hide", over the map while the outlines are on and no card is open.
function drawOutlinePill() {
  if (!g.outlines || (g.card && g.card.type === 'goals') || g.gathering) return;
  const n = outlinedHomes(g, g.sim).length;
  const verb = pad.on ? 'press ' + BTN.right : 'tap', a = (n ? 'Unhappy homes outlined · ' : 'No unhappy homes · ') + verb, b = 'to hide';
  const wa = measure(ctx, a, 26), wb = measure(ctx, b, 26), w = wa + wb + 76, h = 48;
  const hintH = g.sim.level === 0 && !g.hintHidden ? (g.card ? 142 : 110) : 0;
  const cx = g.card ? (g.card.side === 'left' ? 768 : 256) : MX + VIEW.w / 2; // beside an open card, not under it
  const x = cx - w / 2, y = MY + 10 + hintH;
  button('outlinepill', x, y, w, h, () => { A.sfx('sfx-click'); g.outlines = false; }, () => {
    panel(ctx, x, y, w, h, { r: 24, fill: '#fde6b8', lw: 3, alpha: 0.96 });
    text(ctx, a, x + 20, y + h / 2 + 1, { size: 26, weight: 500 });
    heart(ctx, x + 20 + wa + 20, y + h / 2, 26);
    text(ctx, b, x + 20 + wa + 40, y + h / 2 + 1, { size: 26, weight: 500 });
  });
}
function chipIcon(goal, x, y, k = 1) {
  if (goal.id === 'pop') folkIcon(ctx, x, y, 44 * k);
  else if (goal.id === 'folk') portrait(ctx, goal.folk, x, y, 22 * k);
  else if (goal.id === 'harmony') heart(ctx, x, y, 38 * k);
  else if (goal.id === 'neighbours') roofsIcon(ctx, x, y + 4 * k, 44 * k);
  else if (goal.id === 'dragon') portrait(ctx, 'dragon', x, y, 22 * k);
  else if (goal.id === 'green') thingIcon(ctx, 'green', x, y, 44 * k);
  else if (goal.id === 'households') { ['halfling', 'dwarf', 'elf'].forEach((f, i) => portrait(ctx, f, x + (i - 1) * 12 * k, y, 14 * k)); }
}

function goalLine(goal, lv) {
  const fname = f => FOLK[f].name.toLowerCase();
  switch (goal.id) {
    case 'pop': return `Folk: ${goal.value} of ${goal.target} living in the shire.`;
    case 'folk': return `${FOLK[goal.folk].name}: ${goal.value} of ${goal.target} moved in.`;
    case 'households': return `Every folk at home: 2 lived-in homes each of halflings, dwarves, elves, trolls and goblins.` + (goal.missing.length ? ` Missing: ${goal.missing.map(fname).join(', ')}.` : '');
    case 'dragon': return goal.home ? `Dragon: happiness ${goal.value} (needs 70).` : 'Dragon: build a Lair on the glowing rock shelf.';
    case 'green': return goal.hasGreen ? `Festival Green: a home of every folk (dragon too) within ${RANGE} tiles of it.` + (goal.missing.length ? ` Missing: ${goal.missing.map(fname).join(', ')}.` : '') : 'Festival Green: build one and gather every folk around it.';
    case 'neighbours': return `Neighbours: ${goal.value} of ${goal.target} homes have a neighbour of another folk within ${RANGE} tiles.`;
    case 'harmony': {
      const below = S.homes(g.sim).filter(h => h.res > 0 && S.happiness(g.sim, h) < goal.target).length;
      return `Harmony ${Math.floor(goal.value)} of ${goal.target}.` + (goal.met ? '' : ` ${below} home${below === 1 ? ' is' : 's are'} below ${goal.target}${g.outlines ? ' (outlined)' : ''}. ${pad.on ? `Press ${BTN.bottom} on one` : 'Tap one'} to see what it would like: things they love, a neighbour of another folk, or an Inn within ${INN_RANGE} tiles of their grudges.`);
    }
  }
  return '';
}

// ---------------- info cards ----------------
// Every card: a 96x96 icon box at the top-left, the title to its right (wrapped, 2 lines at most,
// then smaller), and the body below both. Returns the body's top.
const CARD = { w: 512, h: 576, pad: 24, icon: 96 };
function cardHeader(x, y, drawIcon, title) {
  const ix = x + CARD.pad, iy = y + CARD.pad;
  ctx.save(); ctx.fillStyle = C.parchDark; rr(ctx, ix, iy, CARD.icon, CARD.icon, 18); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(74,52,38,0.35)'; ctx.stroke();
  rr(ctx, ix, iy, CARD.icon, CARD.icon, 18); ctx.clip(); drawIcon(ix, iy, CARD.icon); ctx.restore();
  const tx = ix + CARD.icon + 16, tw = x + CARD.w - 104 - tx;
  let size = 36, lines = wrap(ctx, title, tw, size, 600);
  if (lines.length > 2) { size = 30; lines = wrap(ctx, title, tw, size, 600); }
  if (lines.length > 2) { size = 26; lines = wrap(ctx, title, tw, size, 600).slice(0, 2); }
  const lh = size + 6, top = iy + CARD.icon / 2 - (lines.length * lh) / 2 + lh / 2;
  lines.forEach((ln, k) => text(ctx, ln, tx, top + k * lh, { size, maxW: tw }));
  return iy + CARD.icon + 18;
}
const iconBuilding = kind => (ix, iy, sz) => drawBuilding(ctx, kind, ix + (sz - 70) / 2, iy + sz - 70, { ts: 70 });
const TERRAIN_CARD = {
  grass: ['Grass', 'Open meadow: most buildings stand on grass.'],
  forest: ['Forest', 'Tree Houses stand here, and elves love it nearby. Woodcutters and Goblin Warrens must touch it.'],
  water: ['Water', 'Bridges and Troll Bridges cross it; elves and trolls love it nearby. Fishing Docks must touch it.'],
  rock: ['Rock', 'Dwarves and the dragon love it nearby. Stone Halls and Mines must touch it, and Goblin Warrens may.'],
  shelf: ['Glowing rock shelf', 'Warm rock: the only place for the Dragon Lair. It counts as rock.'],
};
const ROLE = () => ({
  inn: `Liked within ${RANGE} tiles. Halves the grudges of every home within ${INN_RANGE} tiles.`,
  green: `+10 to homes within ${RANGE} tiles; calms the halflings' fear of the Lair; the party spot.`,
  bridge: 'Joins land across water.', well: 'The heart of the shire: every tile you can reach from here is in the shire.',
  garden: 'A lovely spot.', smithy: 'Ringing hammers.', glade: 'Music under the stars.',
});
const an = name => (/^[AEIOU]/.test(name) ? 'An ' : 'A ') + name;
function wishText(w) {
  if (w.why === 'food') return "Build food: they're hungry";
  if (w.why === 'neighbour') return 'A neighbour of another folk';
  if (w.why === 'inn') return `An Inn within ${INN_RANGE} tiles: halves their grudges`;
  return `${an(B[w.kind].name)} within ${RANGE} tiles`;
}
let wishCache = { key: '', list: [] };
function wishesFor(b) {
  const s = g.sim, key = b.id + ':' + s.nextId + ':' + s.day + ':' + s.b.length + ':' + S.residents(s) + ':' + s.wood + ':' + s.stone;
  if (wishCache.key !== key) wishCache = { key, list: S.wishes(s, b, 4) };
  return wishCache.list;
}
// A "Would like" entry: pick that tool and pan to the best tile, its preview shown.
function followWish(w) {
  A.sfx('sfx-click');
  g.tool = w.kind; g.card = null; g.sel = { ...w.tile }; g.hover = null; g.cursor = null; g.tab = tabOf(w.kind);
  const z = Cam.isOverview() ? 1 : cam.z;
  Cam.animateTo(Cam.targetFor((w.tile.x + 0.5) * TS, (w.tile.y + 0.5) * TS, z));
}
// The card is as tall as what it holds (the goals list scrolls past the full 576), at the top of the
// map half away from the tapped tile. Its height is measured with a dry run (drawn into an empty
// clip, its buttons dropped) before the frame draws, so the zoom buttons and banner can keep clear.
const cardSide = () => g.card ? g.card.side : null;
const cardLeft = () => g.cardRect ? g.cardRect.x : 512;
const cardRight = () => g.cardRect ? g.cardRect.x + g.cardRect.w : 512;
function layoutCard() {
  const c = g.card; g.cardRect = null; if (!c || g.screen !== 'play') return;
  const x = c.side === 'left' ? 0 : 512, y = MY, w = CARD.w, bottom = y + CARD.h - 18;
  const n = g.btns.length, sc = g.cardScroll;
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, 0, 0); ctx.clip();
  let end; try { end = cardContent(c, x, y, w, bottom); } finally { ctx.restore(); g.btns.length = n; g.cardScroll = sc; }
  if (end === null) { g.card = null; return; }
  g.cardRect = { x, y, w, h: Math.min(CARD.h, Math.ceil(end - y + 22)) };
  if (!c.nudged) { c.nudged = true; if (c.tile || c.id !== undefined) keepTileClear(c); }
}
// If the card would cover the tapped tile (or the sprite standing on it), pan so it shows beside the card.
function keepTileClear(c) {
  const s = g.sim, b = c.type === 'building' ? s.b.find(o => o.id === c.id) : null, t = b || c.tile; if (!t) return;
  const r = g.cardRect, k = cam.k, m = 16;
  const a = Cam.worldToScreen(t.x * TS, t.y * TS - TS * 0.4), z = Cam.worldToScreen((t.x + 1) * TS, (t.y + 1) * TS);
  if (a.x >= r.x + r.w + m || z.x <= r.x - m || a.y >= r.y + r.h + m || z.y <= r.y) return; // already clear
  let dx = 0;
  if (r.x === 0) dx = r.x + r.w + m - a.x; else dx = r.x - m - z.x; // screen px the tile must move
  const tgt = Cam.clampCam({ x: cam.x - dx / k, y: cam.y, z: cam.z, k }, k);
  if (Math.abs(tgt.x - cam.x) > 0.5) Cam.animateTo(tgt);
}
function drawCard() {
  g.cardScroll = null;
  const c = g.card, r = g.cardRect; if (!c || !r) return;
  const { x, y, w, h } = r, bottom = y + CARD.h - 18;
  panel(ctx, x + 4, y + 4, w - 8, h - 8, { r: 20, alpha: 0.97 });
  button('cardclose', x + w - 100, y + 6, 96, 96, () => { g.card = null; A.sfx('sfx-click'); }, (bx, by) => {
    ctx.strokeStyle = C.ink; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(bx + 34, by + 34); ctx.lineTo(bx + 62, by + 62); ctx.moveTo(bx + 62, by + 34); ctx.lineTo(bx + 34, by + 62); ctx.stroke();
  });
  cardContent(c, x, y, w, bottom);
}
// Draws a card's contents; returns where they end (null when its building is gone).
function cardContent(c, x, y, w, bottom) {
  const s = g.sim;
  const L = x + CARD.pad, BW = w - 2 * CARD.pad;
  if (c.type === 'goals') {
    const gs = S.goals(s); if (c.first) gs.sort((a, b) => (b.id === c.first) - (a.id === c.first));
    const top = cardHeader(x, y, (ix, iy, sz) => chipIcon(gs[0], ix + sz / 2, iy + sz / 2, 1.6), 'Goals') + 14, room = bottom - top;
    // Every goal in full. When they don't all fit (level 5 has six), the list scrolls: drag or wheel
    // over it, with a scroll bar and a fade showing there is more.
    let items = gs.map(goal => ({ goal, lines: wrap(ctx, goalLine(goal, s.lv), BW - 64, 26) }));
    let need = items.reduce((a, it) => a + it.lines.length * 30, 0);
    const scrolls = need + 14 * (items.length - 1) > room;
    if (scrolls) { items = gs.map(goal => ({ goal, lines: wrap(ctx, goalLine(goal, s.lv), BW - 84, 26) })); need = items.reduce((a, it) => a + it.lines.length * 30, 0); }
    const gap = 14;
    const total = need + gap * (items.length - 1) + 8, max = Math.max(0, total - room);
    c.scroll = Math.max(0, Math.min(max, c.scroll || 0));
    const clipTop = top - 18, clipBot = bottom + 10;
    if (scrolls) g.cardScroll = { x: x + 4, y: clipTop, w: w - 8, h: clipBot - clipTop, max };
    ctx.save(); ctx.beginPath(); ctx.rect(x + 6, clipTop, w - 12, clipBot - clipTop); ctx.clip();
    let yy = top - c.scroll;
    for (const it of items) {
      const hgt = it.lines.length * 30;
      if (yy + hgt > clipTop && yy - 20 < clipBot) {
        chipIcon(it.goal, L + 24, yy + 4, 0.8);
        it.lines.forEach((ln, k) => text(ctx, ln, L + 64, yy + 4 + k * 30, { size: 26, weight: 500, color: it.goal.met ? C.leaf : C.ink }));
      }
      yy += hgt + gap;
    }
    ctx.restore();
    if (scrolls) {
      const fade = (fy, up) => { const gr = ctx.createLinearGradient(0, fy, 0, fy + (up ? 30 : -30)); gr.addColorStop(0, 'rgba(244,230,196,1)'); gr.addColorStop(1, 'rgba(244,230,196,0)'); ctx.fillStyle = gr; ctx.fillRect(x + 8, up ? fy : fy - 30, w - 40, 30); };
      if (c.scroll > 0) fade(clipTop, true);
      if (c.scroll < max) fade(clipBot, false);
      const tx = x + w - 22, th = (clipBot - clipTop - 8) * room / total, ty = clipTop + 4 + (clipBot - clipTop - 8 - th) * (c.scroll / max);
      ctx.save(); ctx.fillStyle = 'rgba(74,52,38,0.15)'; rr(ctx, tx, clipTop + 4, 10, clipBot - clipTop - 8, 5); ctx.fill();
      ctx.fillStyle = 'rgba(74,52,38,0.6)'; rr(ctx, tx, ty, 10, th, 5); ctx.fill(); ctx.restore();
      return bottom + 18;
    }
    return top + need + gap * (items.length - 1) - 6;
  }
  if (c.type === 'tile') {
    const { x: tx, y: ty } = c.tile, ch = s.lv.map[ty][tx], t = ch === 'L' ? 'shelf' : S.terr(s.lv, tx, ty), [name, body] = TERRAIN_CARD[t];
    let yy = cardHeader(x, y, (ix, iy, sz) => {
      if (t === 'grass') { const im = IMG['ter-grass']; if (im) ctx.drawImage(im, ix, iy, sz, sz); else { ctx.fillStyle = C.meadow; ctx.fillRect(ix, iy, sz, sz); } }
      else thingIcon(ctx, t === 'shelf' ? 'rock' : t, ix + sz / 2, iy + sz / 2, sz - 8);
    }, name) + 10, end = yy - 22;
    for (const ln of wrap(ctx, body, BW, 26)) { text(ctx, ln, L, yy, { size: 26, weight: 500 }); end = yy + 16; yy += 32; }
    const fans = FOLK_ORDER.filter(f => FOLK[f].loves.includes(t === 'shelf' ? 'rock' : t) && s.lv.tools.includes(FOLK[f].home));
    if (fans.length) { yy += 20; heart(ctx, L + 18, yy, 28); text(ctx, 'Loved by', L + 44, yy, { size: 26 }); fans.forEach((f, i) => portrait(ctx, f, L + 40 + i * 70, yy + 60, 30)); end = yy + 92; yy += 110; }
    if (t !== 'water' && !S.inShire(s)[ty][tx]) {
      const ls = wrap(ctx, 'Not in the shire yet: build a bridge to reach it.', BW, 26, 500); yy = end + 30;
      ls.forEach((ln, k) => text(ctx, ln, L, yy + k * 32, { size: 26, weight: 500, color: C.red })); end = yy + (ls.length - 1) * 32 + 16;
    }
    return end;
  }
  const b = s.b.find(o => o.id === c.id); if (!b) return null;
  const d = B[b.kind];
  if (d.folk) {
    const lines = [], v = S.happiness(s, b, lines), m = S.mood(v);
    let yy = cardHeader(x, y, (ix, iy, sz) => portrait(ctx, d.folk, ix + sz / 2, iy + sz / 2, sz / 2 - 2, { ring: 'rgba(0,0,0,0)' }), d.name);
    text(ctx, `${FOLK[d.folk].name}: ${b.res} of ${d.cap} living here`, L, yy, { size: 26, color: C.earth, maxW: BW }); yy += 38;
    moodIcon(ctx, m, L + 16, yy, 28);
    text(ctx, `${v}  ${m[0].toUpperCase() + m.slice(1)}`, L + 42, yy + 1, { size: 28 });
    text(ctx, '(from 50)', L + 42 + measure(ctx, `${v}  ${m[0].toUpperCase() + m.slice(1)}`, 28) + 12, yy + 1, { size: 26, weight: 500, color: C.grey }); yy += 26;
    ctx.fillStyle = C.ink; ctx.globalAlpha = 0.25; ctx.fillRect(L, yy, BW, 2); ctx.globalAlpha = 1; yy += 22;
    const status = b.res < d.cap && v < 40 ? ['Too grumpy for new settlers', C.red] : b.res < d.cap && S.foodProd(s) < S.residents(s) + 1 ? ['Settlers need spare food', '#9a5a08'] : null;
    const wl = wishesFor(b), wishH = 44;
    // the happiness lines in one or two columns, so the "Would like" list always fits
    const room = bottom - yy - (status ? 34 : 0) - 40 - Math.max(1, wl.length) * wishH;
    const cols = lines.length * 28 > room && lines.length > 1 ? 2 : 1, perCol = Math.ceil(lines.length / cols), colW = BW / cols;
    lines.forEach((ln, k) => {
      const cx = L + Math.floor(k / perCol) * colW, ly = yy + (k % perCol) * 28;
      const col = ln.v > 0 ? '#2f7a2a' : ln.v < 0 ? '#b0392b' : C.grey;
      text(ctx, (ln.v > 0 ? '+' : ln.v < 0 ? '−' : '±') + Math.abs(ln.v), cx + 4, ly, { size: 26, color: col });
      text(ctx, ln.text, cx + 60, ly, { size: 26, weight: 500, maxW: colW - 66 });
    });
    if (!lines.length) text(ctx, 'Nothing nearby yet', L + 4, yy, { size: 26, weight: 500, color: C.grey });
    yy += Math.max(1, perCol) * 28 + 10;
    // Would like
    text(ctx, 'Would like', L, yy, { size: 28, color: C.leaf }); yy += 32;
    let end = yy - 16;
    const maxW = Math.max(1, Math.floor((bottom - yy - (status ? 34 : 0)) / wishH));
    if (!wl.length) { text(ctx, "Nothing more: they're as happy as can be", L + 4, yy + 4, { size: 26, weight: 500, color: C.grey, maxW: BW - 8 }); end = yy + 20; yy += wishH; }
    wl.slice(0, maxW).forEach((wsh, i) => {
      const by = yy + i * wishH - 18;
      button('wish' + i, L, by, BW, wishH - 4, () => followWish(wsh), () => {
        ctx.fillStyle = 'rgba(207,232,180,0.55)'; rr(ctx, L, by, BW, wishH - 4, 12); ctx.fill(); ctx.strokeStyle = 'rgba(63,110,58,0.6)'; ctx.lineWidth = 2; ctx.stroke();
        thingIcon(ctx, wsh.k, L + 22, by + (wishH - 4) / 2, 34);
        const gainStr = '+' + wsh.gain, gw = measure(ctx, gainStr, 26);
        text(ctx, wishText(wsh), L + 46, by + (wishH - 4) / 2 + 1, { size: 26, weight: 500, maxW: BW - 64 - gw });
        text(ctx, gainStr, L + BW - 10, by + (wishH - 4) / 2 + 1, { size: 26, align: 'right', color: '#2f7a2a' });
      });
      end = by + wishH - 4;
    });
    if (wl.length) yy += Math.min(wl.length, maxW) * wishH;
    if (status) { const sy = Math.min(bottom - 14, end + 24); text(ctx, status[0], L, sy, { size: 26, color: status[1] }); end = sy + 14; }
    return end;
  }
  let yy = cardHeader(x, y, iconBuilding(b.kind), d.name), end = yy - 18;
  const makes = [];
  if (d.food) makes.push(`+${d.food} food`); if (d.wood) makes.push(`+${d.wood} wood`); if (d.stone) makes.push(`+${d.stone} stone`);
  const role = ROLE()[b.kind];
  if (makes.length) { text(ctx, makes.join(', ') + ' per day', L, yy, { size: 28 }); end = yy + 16; yy += 40; }
  if (role) { for (const ln of wrap(ctx, role, BW, 26)) { text(ctx, ln, L, yy, { size: 26, weight: 500 }); end = yy + 16; yy += 32; } }
  yy += 24;
  const lov = FOLK_ORDER.filter(f => FOLK[f].loves.includes(b.kind)), hat = FOLK_ORDER.filter(f => FOLK[f].hates.includes(b.kind));
  if (lov.length) { heart(ctx, L + 18, yy, 28); text(ctx, `Loved by (within ${RANGE} tiles)`, L + 44, yy, { size: 26, maxW: BW - 50 }); lov.forEach((f, i) => portrait(ctx, f, L + 40 + i * 70, yy + 58, 30)); end = yy + 90; yy += 116; }
  if (hat.length) { moodIcon(ctx, 'grumpy', L + 18, yy, 28); text(ctx, "Can't stand it", L + 44, yy, { size: 26 }); hat.forEach((f, i) => portrait(ctx, f, L + 40 + i * 70, yy + 58, 30)); end = yy + 90; yy += 116; }
  if (b.kind !== 'well') { const ny = end + 34; text(ctx, 'Use Clear to move it: full refund.', L, ny, { size: 26, weight: 500, color: C.earth, maxW: BW }); end = ny + 16; }
  return end;
}

// ---------------- modals ----------------
function modalFrame(title, y = 60, h = 600) {
  ctx.fillStyle = 'rgba(60,40,20,0.45)'; ctx.fillRect(0, 0, LW, LH);
  panel(ctx, 360, y, 720, h, { r: 28 });
  text(ctx, title, LW / 2, y + 60, { size: 52, align: 'center', font: TITLE_FONT, weight: 400, color: '#3b5a2a' });
}
function drawPause() {
  // with "Report a bug" the panel is taller and the rows a little closer
  const top = 30, y0 = 130, dy = 104;
  modalFrame('Paused', top, 660);
  textButton('resume', 'Resume', 400, y0, 640, 96, resume, { primary: true });
  textButton('book', 'Folk book', 400, y0 + dy, 312, 96, () => { A.sfx('sfx-click'); g.modal = 'folkbook'; });
  textButton('help', 'How to play', 728, y0 + dy, 312, 96, () => { A.sfx('sfx-click'); g.howtoBack = 'pause'; g.modal = null; g.screen = 'howto'; });
  textButton('restart', 'Restart level', 400, y0 + 2 * dy, 312, 96, () => { A.sfx('sfx-click'); g.modal = 'restart'; });
  textButton('tolevels', 'Levels', 728, y0 + 2 * dy, 312, 96, () => { A.sfx('sfx-click'); persist(); go('levels'); });
  textButton('music', 'Music: ' + (audio.musicMuted ? 'off' : 'on'), 400, y0 + 3 * dy, 312, 96, () => { audio.musicMuted = !audio.musicMuted; A.applyMute(); Save.storeSettings(audio); A.sfx('sfx-click'); });
  textButton('sound', 'Sound: ' + (audio.sfxMuted ? 'off' : 'on'), 728, y0 + 3 * dy, 312, 96, () => { audio.sfxMuted = !audio.sfxMuted; A.applyMute(); Save.storeSettings(audio); A.sfx('sfx-click'); });
  textButton('saveas', 'Save as new', showReport ? 400 : 564, y0 + 4 * dy, 312, 96, () => { A.sfx('sfx-click'); saveAsNew(); });
  if (showReport) textButton('report', 'Report a bug', 728, y0 + 4 * dy, 312, 96, () => { A.sfx('sfx-click'); openReport(); });
}
function drawRestart() {
  modalFrame('Start over?');
  wrap(ctx, `Restart ${g.sim.lv.name}? Your village will be cleared.`, 600, 30).forEach((ln, k) => text(ctx, ln, LW / 2, 230 + k * 40, { size: 30, weight: 500, align: 'center' }));
  textButton('restartyes', 'Yes, restart', 400, 400, 312, 96, () => { A.sfx('sfx-clear'); g.save.current = null; startLevel(g.sim.level); });
  textButton('restartno', 'No, keep it', 728, 400, 312, 96, () => { A.sfx('sfx-click'); g.modal = 'pause'; }, { primary: true });
}
function drawFolkBook() {
  ctx.fillStyle = 'rgba(60,40,20,0.45)'; ctx.fillRect(0, 0, LW, LH);
  // the caption names only what this level has unlocked, wrapped inside the page; the page is as
  // tall as its rows
  const tools = g.sim.lv.tools, parts = [`Likes, grudges and neighbours count within ${RANGE} tiles`];
  if (tools.includes('inn')) parts.push(`an Inn halves grudges within ${INN_RANGE}`);
  if (tools.includes('green') && tools.includes('lair')) parts.push('a Festival Green calms fear of the dragon');
  const cap = balancedWrap(parts.join(' · ') + '.', 1080, 24, 500);
  const known = FOLK_ORDER.filter(f => tools.includes(FOLK[f].home));
  const head = 78 + cap.length * 28 + 46, rowH = Math.min(104, (690 - head) / Math.max(1, known.length));
  const h = Math.min(700, head + known.length * rowH + 6), y0 = Math.round((LH - h) / 2), isz = rowH >= 100 ? 46 : 40;
  panel(ctx, 40, y0, 1360, h, { r: 28 });
  text(ctx, 'Folk book', LW / 2, y0 + 42, { size: 44, align: 'center', font: TITLE_FONT, weight: 400, color: '#3b5a2a' });
  cap.forEach((ln, k) => text(ctx, ln, LW / 2, y0 + 86 + k * 28, { size: 24, weight: 500, align: 'center', color: C.earth }));
  known.forEach((f, i) => {
    const y = y0 + head + i * rowH;
    portrait(ctx, f, 104, y, Math.min(40, rowH * 0.42));
    text(ctx, FOLK[f].name, 160, y, { size: 26 });
    heart(ctx, 330, y - 10, 24);
    iconRow([...FOLK[f].loves, 'neighbours'], 390, y - 10, 98, null, isz, 19);
    moodIcon(ctx, 'grumpy', 900, y - 10, 24);
    iconRow(FOLK[f].hates, 958, y - 10, 98, null, isz, 19);
  });
  button('bookclose', 1296, y0 + 4, 96, 96, () => { g.modal = 'pause'; A.sfx('sfx-click'); }, (bx, by) => {
    ctx.strokeStyle = C.ink; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(bx + 34, by + 34); ctx.lineTo(bx + 62, by + 62); ctx.moveTo(bx + 62, by + 34); ctx.lineTo(bx + 34, by + 62); ctx.stroke();
  });
}
function drawComplete() {
  const ci = g.completeInfo, lv = LEVELS[ci.level], nxt = LEVELS[ci.level + 1];
  const line = `${lv.name} is thriving: ${ci.pop} folk, harmony ${ci.harmony}, in ${ci.day} days`;
  const two = measure(ctx, line, 30, 500) > 640 ? [`${lv.name} is thriving:`, `${ci.pop} folk, harmony ${ci.harmony}, in ${ci.day} days`] : [line];
  // laid out top-down with even gaps (no empty band when there's no best yet), the card as tall as that, centred
  const pc = 112 + (two.length - 1) * 38 + 78, best = ci.prevBest ? pc + 66 : 0;
  const nt = best ? best + 50 : pc + 76, np = nt + 66, bt = nxt ? np + 64 : (best || pc + 30) + 46, h = bt + 96 + 30, y = Math.round((LH - h) / 2);
  modalFrame(lv.name + '!', y, h);
  two.forEach((ln, k) => text(ctx, ln, LW / 2, y + 112 + k * 38, { size: 30, align: 'center', weight: 500 }));
  // the folk who live there
  const n = ci.folk.length, step = Math.min(110, 600 / Math.max(1, n));
  ci.folk.forEach((f, k) => portrait(ctx, f, LW / 2 + (k - (n - 1) / 2) * step, y + pc + Math.sin(g.t * 3 + k) * 3, 42));
  if (best) text(ctx, `Your best: ${Math.min(ci.prevBest, ci.day)} days`, LW / 2, y + best, { size: 26, align: 'center', weight: 500, color: C.earth });
  if (nxt) {
    text(ctx, 'Next: ' + nxt.name + ', new folk: ' + nxt.folk.map(f => FOLK[f].name).join(' & '), LW / 2, y + nt, { size: 28, align: 'center', color: C.leaf, maxW: 680 });
    nxt.folk.forEach((f, k) => portrait(ctx, f, LW / 2 + (k - (nxt.folk.length - 1) / 2) * 110, y + np, 40));
  }
  textButton('next', 'Next', 740, y + bt, 300, 96, nextLevel, { primary: true, size: 38 });
  textButton('replay', 'Play again', 400, y + bt, 300, 96, () => { A.sfx('sfx-click'); startLevel(ci.level); });
}
function drawVictory() {
  ctx.fillStyle = 'rgba(30,20,40,0.35)'; ctx.fillRect(0, 0, LW, LH);
  panel(ctx, 300, 60, 840, 600, { r: 28 });
  text(ctx, 'Every folk, one happy shire!', LW / 2, 130, { size: 50, align: 'center', font: TITLE_FONT, weight: 400, color: '#3b5a2a' });
  FOLK_ORDER.forEach((f, i) => portrait(ctx, f, LW / 2 + (i - 2.5) * 118, 260, 50));
  wrap(ctx, 'Halflings, dwarves, elves, trolls, goblins and a dragon, all living side by side, dancing under the fireworks. You did it, steward!', 720, 28).forEach((ln, k) => text(ctx, ln, LW / 2, 346 + k * 34, { size: 28, weight: 500, align: 'center' }));
  const pop = g.sim ? S.residents(g.sim) : 0;
  if (pop) text(ctx, `${pop} folk in ${g.sim.lv.name}, harmony ${Math.floor(S.harmony(g.sim))}`, LW / 2, 490, { size: 28, align: 'center' });
  textButton('vlevels', 'Levels', 380, 556, 320, 90, () => { A.sfx('sfx-click'); go('levels'); }, { primary: true });
  textButton('vtitle', 'Title', 740, 556, 320, 90, () => { A.sfx('sfx-click'); go('title'); });
}

function drawPartyOverlay() {
  const p = g.party;
  // dusk tint
  const dusk = Math.min(0.45, p.t / 4 * 0.45);
  ctx.fillStyle = `rgba(30,25,70,${dusk})`; ctx.fillRect(MX, MY, VIEW.w, VIEW.h);
  const gp = Cam.worldToScreen(p.gx, p.gy);
  // re-draw lanterns' glow above the tint
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2 + p.t * 0.3, x = gp.x + Math.cos(a) * 120, y = gp.y + Math.sin(a) * 60;
    const gl = ctx.createRadialGradient(x, y, 2, x, y, 30); gl.addColorStop(0, 'rgba(255,200,120,0.5)'); gl.addColorStop(1, 'rgba(255,180,90,0)'); ctx.fillStyle = gl; ctx.fillRect(x - 30, y - 30, 60, 60); }
  ctx.restore();
  // flying dragon
  if (p.flying) {
    const k = p.flyT / 7, a = k * Math.PI * 2;
    const x = 512 + Math.cos(a - Math.PI / 2) * 380, y = MY + 260 + Math.sin(a - Math.PI / 2) * 180;
    const sheet = IMG['dragon-fly'], fr = Math.floor(p.flyT * 8) % 4;
    ctx.save(); ctx.translate(x, y + Math.sin(p.flyT * 6) * 6); if (Math.cos(a) < 0) ctx.scale(-1, 1);
    if (sheet) ctx.drawImage(sheet, fr * 384, 0, 384, 384, -120, -200, 240, 240); else { ctx.fillStyle = '#c8402a'; ctx.beginPath(); ctx.ellipse(0, -40, 40, 20, 0, 0, 7); ctx.fill(); }
    ctx.restore();
    if (Math.random() < 0.15) { FX.rocket(x, y - 40, x + (Math.random() - 0.5) * 200, y - 120 - Math.random() * 80, () => A.sfx('sfx-fw-burst', 0.7)); }
  }
  if (p.t > 4) text(ctx, 'Party time in ' + g.sim.lv.name + '!', 512, MY + 40, { size: 40, align: 'center', font: TITLE_FONT, weight: 400, color: '#fff4d8', stroke: '#4a3426', sw: 8 });
}

function drawPartySide() {
  const X = 1024, p = g.party;
  ctx.fillStyle = '#d9c497'; ctx.fillRect(X, 0, LW - X, LH); ctx.fillRect(0, 624, 1024, 96);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(X, 0); ctx.lineTo(X, LH); ctx.moveTo(0, 624); ctx.lineTo(1024, 624); ctx.stroke();
  text(ctx, 'The Party!', X + 208, 60, { size: 44, align: 'center', font: TITLE_FONT, weight: 400, color: '#3b5a2a' });
  const hs = S.homes(g.sim);
  FOLK_ORDER.forEach((f, i) => {
    const y = 140 + i * 82, n = hs.filter(h => S.folkOf(h) === f).reduce((a, h) => a + h.res, 0);
    portrait(ctx, f, X + 70, y + Math.sin(g.t * 5 + i) * 4, 34);
    text(ctx, FOLK[f].name, X + 120, y - 8, { size: 28 });
    text(ctx, n + (n === 1 ? ' guest' : ' guests'), X + 120, y + 22, { size: 26, weight: 500, color: C.earth });
  });
  text(ctx, 'Every folk came to celebrate together!', 512, 672, { size: 30, align: 'center' });
  if (p.t > 4 && !g.modal) textButton('skip', 'Continue', X + 58, 616, 300, 90, () => { p.t = Math.max(p.t, 17); });
}

// ---------------- title-screen links ----------------
const titleLinks = [...document.querySelectorAll('.tlink')];
let linksOn = null;
for (const a of titleLinks) {
  for (const ev of ['pointerdown', 'pointerup', 'click', 'touchstart', 'touchend']) a.addEventListener(ev, e => e.stopPropagation());
}
function syncTitleLinks() {
  const on = g.screen === 'title';
  if (on === linksOn) return;
  linksOn = on;
  for (const a of titleLinks) { a.classList.toggle('on', on); if (!on && document.activeElement === a) canvas.focus(); }
}

// ---------------- frame ----------------
// What each drawn frame showed (for the play-test's flash check): one entry per change, 200 at most.
const frameLog = [];
function logFrame(name) {
  const last = frameLog[frameLog.length - 1];
  if (last && last[0] === name) last[1]++; else { frameLog.push([name, 1]); if (frameLog.length > 200) frameLog.shift(); }
}
function render() {
  syncTitleLinks();
  logFrame(g.screen + (g.modal ? '>' + g.modal : '') + (g.gathering ? '>gathering' : '') + (g.confirmDel ? '>delete' : '') + (g.card ? '>card' : ''));
  const scope = g.screen + ':' + g.modal + ':' + !!g.confirmDel;
  if (scope !== g.kfScope) { g.kfScope = scope; g.kf = null; }
  g.btns = [];
  g.pxPerLogical = scale * dpr;
  ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  if (g.screen === 'title') drawTitle();
  else if (g.screen === 'levels') drawLevels();
  else if (g.screen === 'howto') drawHowTo();
  else if (g.screen === 'intro') drawIntro();
  else if (g.screen === 'load') drawLoad();
  else if (g.screen === 'play' || g.screen === 'party') {
    drawPlay();
    if (g.modal) g.btns = g.btns.filter(b => b.id === '__none');
    if (g.modal === 'pause') drawPause();
    else if (g.modal === 'folkbook') drawFolkBook();
    else if (g.modal === 'restart') drawRestart();
    else if (g.modal === 'complete') drawComplete();
    else if (g.modal === 'victory') drawVictory();
  }
  drawNotice();
  drawPadLost(ctx);
  drawPad(ctx);
}
let last = 0;
function frame(ts) {
  const dt = Math.min(0.1, last ? (ts - last) / 1000 : 0.016); last = ts;
  requestAnimationFrame(frame);
  try {
    padTick(ts, dt);
    // fixed-step update at 60 Hz
    g.stepAcc = (g.stepAcc || 0) + dt;
    while (g.stepAcc >= 1 / 60) { update(1 / 60); g.stepAcc -= 1 / 60; }
    render();
  } catch (err) {
    console.error(err);
    if (!g.crashed) { g.crashed = true; g.save.current = null; try { writeSlot(); } catch (e2) {} g.sim = null; g.modal = null; g.screen = 'title'; }
  }
}

// ---------------- play-test hook ----------------
function stateObj() {
  const s = g.sim;
  return {
    screen: g.screen, modal: g.modal, level: s ? s.level + 1 : null, day: s ? s.day : 0, tool: g.tool, tab: g.tab, speed: g.speed, frozen: g.frozen,
    food: s ? { grown: S.foodProd(s), eaten: S.residents(s) } : null, wood: s ? s.wood : 0, stone: s ? s.stone : 0, pop: s ? S.residents(s) : 0,
    harmony: s ? +S.harmony(s).toFixed(2) : 0, neighbours: s ? S.neighbourCount(s) : 0,
    goals: s ? S.goals(s).map(x => ({ id: x.id, met: x.met, value: x.value, target: x.target })) : [], gatherDays: s ? s.gather : 0,
    homes: s ? S.homes(s).map(h => ({ id: h.id, kind: h.kind, x: h.x, y: h.y, residents: h.res, happiness: S.happiness(s, h) })) : [],
    buildings: s ? s.b.length : 0, levelComplete: !!(s && s.complete), gameWon: !!g.save.won, card: g.card ? g.card.type : null,
    mapSize: s ? { w: s.lv.w, h: s.lv.h } : null, cam: { x: +cam.x.toFixed(1), y: +cam.y.toFixed(1), z: cam.z },
    toast: g.toast && g.t - g.toast.t < 1.8 ? g.toast.str : null, party: g.party ? { t: +g.party.t.toFixed(2), flying: g.party.flying, landed: g.party.landed } : null, unlocked: g.save.unlocked, done: g.save.done.slice(), best: g.save.best.slice(), slot: g.slot,
    notice: g.notice && g.t - g.notice.t < NOTICE_T ? g.notice.str : null, confirmDelete: g.confirmDel ? g.confirmDel.id : null,
    input: g.lastInput || null, pad: pad.connected ? pad.id : null, focus: g.pf || null, padMenu: !!g.padMenu, cursor: g.cursor,
    gathering: g.gathering ? { t: +g.gathering.t.toFixed(2), walkers: g.gathering.walkers } : null,
  };
}
const css = (lx, ly) => ({ x: offX + lx * scale, y: offY + ly * scale });
window.__game = {
  state: stateObj,
  levels: () => LEVELS.length,
  goToLevel: n => { g.save.unlocked = Math.max(g.save.unlocked, n); startLevel(n - 1); return stateObj(); },
  freeze: on => { g.frozen = !!on; return g.frozen; },
  audioState: A.audioState,
  tileToScreen: (x, y) => { const p = Cam.tileToScreen(x, y); return { ...css(p.x, p.y), visible: p.visible && !Cam.busy() }; },
  slotToScreen: (tab, slot) => css(1024 + 139 * ((slot - 1) % 3) + 69, 192 + 136 * Math.floor((slot - 1) / 3) + 68),
  tabToScreen: tab => css([1024, 1163, 1302][tab] + 69, 144),
  toolSlot: kind => { if (kind === 'clear') return { tab: null, slot: CLEAR_SLOT }; const t = tabOf(kind); return { tab: t, slot: TABS[t].tools.indexOf(kind) + 1 }; },
  camera: () => ({ x: +cam.x.toFixed(1), y: +cam.y.toFixed(1), z: cam.z, k: +cam.k.toFixed(4), levels: Cam.levels().length, busy: Cam.busy() }),
  setCamera: (x, y, z) => { Cam.set(x, y, z); return window.__game.camera(); },
  zoom: z => { Cam.zoomTo(z); afterZoom(); return window.__game.camera(); },
  chunks: () => chunkStats(),
  buttonToScreen: id => { const b = g.btns.find(o => o.id === id); return b ? css(b.x + b.w / 2, b.y + b.h / 2) : null; },
  buttons: () => g.btns.map(b => b.id),
  setSpeed: n => { g.speed = Math.max(1, Math.min(20, n)); return g.speed; },
  // Day stepping (play-test): a gathering that this completes is finished at once.
  stepDays: n => { g.instant = true; try { for (let i = 0; i < n && g.sim && !g.sim.complete; i++) doTick(); finishGathering(); } finally { g.instant = false; } return stateObj(); },
  layout: () => ({ scale, offX, offY, dpr }),
  frames: () => frameLog.map(f => f.slice()),
  cardSide: () => g.card ? g.card.side : null,
  closeCard: () => { g.card = null; g.outlines = false; },
  buildingList: () => g.sim ? g.sim.b.map(b => ({ kind: b.kind, x: b.x, y: b.y })) : [],
  // Open the info card of the building (or empty tile) at x, y, as a tap would (play-test reading aid).
  inspect: (x, y) => { g.tool = null; const t = { x, y }; g.card = null; mapTap(t, 'mouse'); return g.card && g.card.type; },
};

// ---------------- controller (padplay.js) ----------------
startPad({ g, report: fb, mapActive, mapTap, tryAction, cancelTool, selectTool, zoomStep, nearestVisibleTile, chipTap, cycleSpeed,
  openPause, resume, finishGathering, scrollCard, loadRows,
  wake() { A.unlock(); if (!audio.track) setMusicFor(g.screen); },
  showLoadRow(i) { const top = i * LIST.row, sc = g.loadScroll || 0; if (top < sc) g.loadScroll = top; else if (top + LIST.row > sc + LIST.h) scrollLoad(top + LIST.row - LIST.h - sc); },
});

// ---------------- boot ----------------
async function boot() {
  resize();
  const fontsReady = document.fonts ? Promise.all([document.fonts.load(`600 28px Fredoka`), document.fonts.load(`500 28px Fredoka`), document.fonts.load(`40px "IM Fell English SC"`)]).catch(() => {}) : Promise.resolve();
  A.preload();
  await Promise.all([loadImages(), fontsReady]);
  document.getElementById('loading').style.display = 'none';
  g.screen = 'title';
  requestAnimationFrame(frame);
}
boot();
