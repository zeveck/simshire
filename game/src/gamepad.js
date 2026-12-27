// Controllers: reading one, and the names and shapes of its buttons.
// What each button does is in padplay.js.

// Standard layout: 0 bottom face button (cross / A), 1 right (circle / B), 2 left (square / X), 3 top
// (triangle / Y), 4 to 7 L1 R1 L2 R2, 8 Create, 9 Options, 10 and 11 the sticks' clicks, 12 to 15 the d-pad.
const DPAD = { 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
const DEAD = 0.25, FULL = 0.95;                 // a stick: nothing below, full speed above
const PUSH = 0.5, LET_GO = 0.35;                // in menus: how far counts as a push, and as let go
const REPEAT_WAIT = 350, REPEAT = 120;          // ms, moving with a direction held

function stickDir(x, y, was) {
  const ax = Math.abs(x), ay = Math.abs(y), len = Math.hypot(x, y);
  if (len < (was ? LET_GO : PUSH)) return null;
  const d = ax > ay ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up');
  // near a diagonal, keep the direction already pushed, so one push is one move
  if (was && d !== was && (len < PUSH || Math.max(ax, ay) < 1.7 * Math.min(ax, ay))) return was;
  return d;
}
// A stick with its dead zone taken out: length 0 to 1.
function live(x = 0, y = 0) {
  const len = Math.hypot(x, y);
  if (len < DEAD) return [0, 0];
  const k = Math.min(1, (len - DEAD) / (FULL - DEAD)) / len;
  return [x * k, y * k];
}
// L2 and R2 are analog: a finger resting on one isn't a press.
const isDown = (b, i, was) => (i === 6 || i === 7 ? (b.value ?? (b.pressed ? 1 : 0)) >= (was ? 0.2 : 0.4) : b.pressed);

// The controller in use: the last one with a button down or a stick moved, else the first. A browser can
// list one controller twice, the first a copy that never changes.
let padIndex = null;
const lastAxes = {};
function activePad() {
  let pads = [];
  try { pads = [...(navigator.getGamepads?.() || [])].filter(p => p?.connected); } catch { /* not allowed here */ }
  // A stick counts when it moves, not where it rests (one can rest off-centre).
  const used = pads.find(p => p.buttons.some(b => b.pressed)
    || p.axes.some((a, i) => Math.abs(a - (lastAxes[p.index]?.[i] ?? a)) > 0.5));
  for (const p of pads) if (!lastAxes[p.index] || p === used) lastAxes[p.index] = [...p.axes];
  if (used) padIndex = used.index;
  return pads.find(p => p.index === padIndex) || pads[0] || null;
}

export const pad = {
  id: '', family: 'xbox', standard: true, connected: false,
  on: false,               // the controller is what the player used last
  x: 0, y: 0, rx: 0, ry: 0, // the sticks
  held: [], stick: null, nextRepeat: 0, waitLetGo: false,

  setId(id) {
    this.id = id;
    // Xbox first: "Xbox Wireless Controller" also has PlayStation's "wireless controller" in it.
    this.family = /045e|xbox|xinput/i.test(id) ? 'xbox'
      : /057e|pro controller|joy-con/i.test(id) ? 'nintendo'
      : /054c|dualsense|dualshock|playstation|wireless controller/i.test(id) ? 'ps' : 'xbox';
  },
  // Once a frame. What's new: pressed buttons, a direction (from the stick or the d-pad, repeating
  // while held), whether it was used at all, and whether the controller has just gone.
  poll(ms) {
    const out = { pressed: [], dir: null, dpad: false, used: false, lost: false };
    const p = activePad();
    if (!p) {
      out.lost = this.connected;
      this.connected = false; this.x = this.y = this.rx = this.ry = 0; this.held = []; this.stick = null;
      return out;
    }
    const fresh = !this.connected;
    this.connected = true;
    if (p.id !== this.id) this.setId(p.id);
    this.standard = p.mapping === 'standard';
    const held = Array.from(p.buttons, (b, i) => isDown(b, i, this.held[i]));
    const stick = stickDir(p.axes[0] || 0, p.axes[1] || 0, fresh ? null : this.stick);
    [this.x, this.y] = live(p.axes[0], p.axes[1]);
    [this.rx, this.ry] = live(p.axes[2], p.axes[3]);
    const dpad = DPAD[[12, 13, 14, 15].find(i => held[i])], down = dpad || stick;
    if (!down) this.waitLetGo = false;
    // The press that shows the browser a controller only says "I'm here": it presses nothing.
    if (fresh) { out.used = held.some(Boolean); this.waitLetGo = !!down; }
    else {
      let dir = null;
      held.forEach((h, i) => {
        if (!h || this.held[i]) return;
        out.used = true;
        if (DPAD[i]) { dir = DPAD[i]; out.dpad = true; } else out.pressed.push(i);
      });
      if (!dir && stick && stick !== this.stick) dir = stick;
      if (this.x || this.y || this.rx || this.ry) out.used = true;
      if (dir) this.nextRepeat = ms + REPEAT_WAIT;
      else if (down && ms >= this.nextRepeat) { dir = down; out.dpad = !!dpad; this.nextRepeat = ms + REPEAT; }
      if (!this.waitLetGo) out.dir = dir;
    }
    this.held = held; this.stick = stick;
    return out;
  },
};

// ---------- button names and shapes ----------
// Each button is one private-use character, so it can sit inside any line the game draws.
const ORDER = ['bottom', 'right', 'left', 'top', 'l1', 'r1', 'l2', 'r2', 'r3', 'create', 'options', 'lstick', 'rstick'];
export const BTN = Object.fromEntries(ORDER.map((k, i) => [k, String.fromCharCode(0xE100 + i)]));
const POS = Object.fromEntries(Object.entries(BTN).map(([k, v]) => [v, k]));
const NAMES = {
  ps: { l1: 'L1', r1: 'R1', l2: 'L2', r2: 'R2', r3: 'R3', create: 'Create', options: 'Options' },
  xbox: { bottom: 'A', right: 'B', left: 'X', top: 'Y', l1: 'LB', r1: 'RB', l2: 'LT', r2: 'RT', r3: 'RS', create: 'View', options: 'Menu' },
  nintendo: { bottom: 'B', right: 'A', left: 'Y', top: 'X', l1: 'L', r1: 'R', l2: 'ZL', r2: 'ZR', r3: 'RS', create: '−', options: '+' },
};
const RE = /([-])/;
export const hasButtons = s => RE.test(s);
const parts = s => String(s).split(RE).filter(Boolean);
const FONT = 'Fredoka, "Trebuchet MS", sans-serif';
const nameFont = r => `600 ${r * 1.15}px ${FONT}`;
const nameOf = ch => NAMES[pad.family][POS[ch]] || { lstick: 'L', rstick: 'R' }[POS[ch]];

// The button's own width, for a button of radius r.
function shapeWidth(ctx, ch, r) {
  const name = nameOf(ch);
  if (!name || name.length === 1) return r * 2;
  ctx.save(); ctx.font = nameFont(r);
  const w = Math.max(r * 2, ctx.measureText(name).width + r * 1.1);
  ctx.restore();
  return w;
}
// One button, centred on (cx, cy). PlayStation's symbols are drawn as shapes: fonts often lack them.
export function drawButton(ctx, ch, cx, cy, r) {
  const w = shapeWidth(ctx, ch, r), pos = POS[ch], name = nameOf(ch);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx - w / 2 + r, cy, r, Math.PI / 2, Math.PI * 1.5);
  ctx.arc(cx + w / 2 - r, cy, r, -Math.PI / 2, Math.PI / 2);
  ctx.closePath();
  ctx.fillStyle = '#4A3426'; ctx.fill();
  ctx.strokeStyle = ctx.fillStyle = '#FFF4D8'; ctx.lineWidth = Math.max(1.5, r * 0.12); ctx.stroke();
  if (pos === 'lstick' || pos === 'rstick') { ctx.beginPath(); ctx.arc(cx, cy, r * 0.76, 0, 7); ctx.stroke(); }
  if (name) {
    ctx.font = nameFont(pos === 'lstick' || pos === 'rstick' ? r * 0.8 : r); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(name, cx, cy + r * 0.08);
  } else {
    ctx.lineWidth = r * 0.2; ctx.lineCap = ctx.lineJoin = 'round';
    const k = r * 0.42;
    ctx.beginPath();
    if (pos === 'bottom') { ctx.moveTo(cx - k, cy - k); ctx.lineTo(cx + k, cy + k); ctx.moveTo(cx + k, cy - k); ctx.lineTo(cx - k, cy + k); }
    else if (pos === 'right') ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2);
    else if (pos === 'left') ctx.rect(cx - k, cy - k, k * 2, k * 2);
    else { ctx.moveTo(cx, cy - r * 0.55); ctx.lineTo(cx + r * 0.52, cy + r * 0.36); ctx.lineTo(cx - r * 0.52, cy + r * 0.36); ctx.closePath(); }
    ctx.stroke();
  }
  ctx.restore();
}
// A button on the corner of something: its right (or left) edge at x.
export function drawBadge(ctx, ch, x, cy, r, align = 'right') {
  const w = shapeWidth(ctx, ch, r);
  drawButton(ctx, ch, align === 'right' ? x - w / 2 : x + w / 2, cy, r);
}
// A line with buttons in it, in ctx's current font: how wide, and drawing it from its left edge.
const lineR = size => size * 0.58, gap = size => size * 0.14;
export function lineWidth(ctx, str, size) {
  return parts(str).reduce((w, s) => w + (POS[s] ? shapeWidth(ctx, s, lineR(size)) + gap(size) * 2 : ctx.measureText(s).width), 0);
}
export function drawLine(ctx, str, x, y, size, draw) {
  for (const s of parts(str)) {
    if (POS[s]) { const w = shapeWidth(ctx, s, lineR(size)); drawButton(ctx, s, x + gap(size) + w / 2, y - size * 0.04, lineR(size)); x += w + gap(size) * 2; }
    else { draw(s, x); x += ctx.measureText(s).width; }
  }
}
