// One camera for the map: what part of the level the viewport shows, and at which zoom.
// World coordinates are close-zoom pixels: tile (x, y) covers [x*TS, (x+1)*TS) x [y*TS, (y+1)*TS).
// cam = { x, y, z }: the world point at the viewport's top-left, and the zoom level
// (0 close: tiles 96, 1 mid: tiles 64, 2 overview: the whole map fitted). k is the drawn scale.

export const TS = 96;                                   // tile size at close zoom (world px)
export const VIEW = { x: 0, y: 48, w: 1024, h: 576 };    // the map viewport, in logical px
const MID = 64 / 96;

export const cam = { x: 0, y: 0, z: 0, k: 1, anim: null };
let lv = null;

export function setLevel(level) { lv = level; cam.anim = null; }
const fitK = () => Math.min(VIEW.w / (lv.w * TS), VIEW.h / (lv.h * TS));
// Zoom levels this map has: overview only when the map doesn't fit at mid already.
export function levels() {
  if (!lv) return [1];
  const f = fitK();
  if (f >= 1) return [1];
  if (f >= MID) return [1, f];
  return [1, MID, f];
}
export const maxZ = () => levels().length - 1;
export const kOf = z => levels()[Math.max(0, Math.min(maxZ(), z))];
export const isOverview = () => levels().length === 3 && cam.z === 2;

function clampAxis(v, mapLen, viewLen) {
  if (mapLen <= viewLen) return (mapLen - viewLen) / 2;   // smaller than the view: centred
  return Math.max(0, Math.min(mapLen - viewLen, v));
}
export function clampCam(c = cam, k = c.k) {
  if (!lv) return c;
  c.x = clampAxis(c.x, lv.w * TS, VIEW.w / k);
  c.y = clampAxis(c.y, lv.h * TS, VIEW.h / k);
  return c;
}

export const worldToScreen = (wx, wy) => ({ x: VIEW.x + (wx - cam.x) * cam.k, y: VIEW.y + (wy - cam.y) * cam.k });
export const screenToWorld = (sx, sy) => ({ x: cam.x + (sx - VIEW.x) / cam.k, y: cam.y + (sy - VIEW.y) / cam.k });
export const inView = (sx, sy) => sx >= VIEW.x && sx < VIEW.x + VIEW.w && sy >= VIEW.y && sy < VIEW.y + VIEW.h;
// Centre of a tile on screen; visible is false when that centre is outside the viewport.
export function tileToScreen(tx, ty) {
  const p = worldToScreen((tx + 0.5) * TS, (ty + 0.5) * TS);
  return { x: p.x, y: p.y, visible: inView(p.x, p.y) };
}
export function screenToTile(sx, sy) {
  if (!lv || !inView(sx, sy)) return null;
  const w = screenToWorld(sx, sy), x = Math.floor(w.x / TS), y = Math.floor(w.y / TS);
  return x >= 0 && y >= 0 && x < lv.w && y < lv.h ? { x, y } : null;
}
// The tiles the viewport shows (partly or fully), clipped to the map.
export function visibleTiles(margin = 0) {
  const x0 = Math.floor(cam.x / TS) - margin, y0 = Math.floor(cam.y / TS) - margin;
  const x1 = Math.floor((cam.x + VIEW.w / cam.k) / TS) + margin, y1 = Math.floor((cam.y + VIEW.h / cam.k) / TS) + margin;
  return { x0: Math.max(0, x0), y0: Math.max(0, y0), x1: Math.min(lv.w - 1, x1), y1: Math.min(lv.h - 1, y1) };
}
// Tiles fully inside the viewport.
export function fullyVisible(tx, ty) {
  const a = worldToScreen(tx * TS, ty * TS), b = worldToScreen((tx + 1) * TS, (ty + 1) * TS);
  return a.x >= VIEW.x - 0.5 && a.y >= VIEW.y - 0.5 && b.x <= VIEW.x + VIEW.w + 0.5 && b.y <= VIEW.y + VIEW.h + 0.5;
}

// A player move during a game-made glide lands the glide first, so zoom level and scale agree.
function landAnim() { const a = cam.anim; if (!a) return; cam.anim = null; cam.z = a.to.z; cam.k = a.to.k; cam.x = a.to.x; cam.y = a.to.y; }
// Player moves: immediate.
export function panBy(dxScreen, dyScreen) {
  landAnim();
  cam.x -= dxScreen / cam.k; cam.y -= dyScreen / cam.k; clampCam();
}
export function set(x, y, z = cam.z) {
  cam.anim = null; cam.z = Math.max(0, Math.min(maxZ(), z)); cam.k = kOf(cam.z); cam.x = x; cam.y = y; clampCam();
}
// Zoom to level z keeping the screen point (sx, sy) fixed (default: the viewport centre).
export function zoomTo(z, sx = VIEW.x + VIEW.w / 2, sy = VIEW.y + VIEW.h / 2) {
  z = Math.max(0, Math.min(maxZ(), z));
  if (z === cam.z && !cam.anim) return false;
  const w = screenToWorld(sx, sy);
  cam.anim = null; cam.z = z; cam.k = kOf(z);
  cam.x = w.x - (sx - VIEW.x) / cam.k; cam.y = w.y - (sy - VIEW.y) / cam.k; clampCam();
  return true;
}
// Where the camera must be to centre world point (wx, wy) at zoom z.
export function targetFor(wx, wy, z = cam.z) {
  const k = kOf(z);
  return clampCam({ x: wx - VIEW.w / k / 2, y: wy - VIEW.h / k / 2, z, k }, k);
}
export function centreOn(wx, wy, z = cam.z, animate = false) {
  const t = targetFor(wx, wy, z);
  if (!animate) { cam.anim = null; cam.x = t.x; cam.y = t.y; cam.z = t.z; cam.k = t.k; return; }
  cam.anim = { fx: cam.x, fy: cam.y, fk: cam.k, to: t, t: 0, dur: 0.3 };
}
// Game-made moves animate over 300 ms.
export function animateTo(t) { cam.anim = { fx: cam.x, fy: cam.y, fk: cam.k, to: t, t: 0, dur: 0.3 }; }
export function update(dt) {
  const a = cam.anim; if (!a) return;
  a.t += dt; const p = Math.min(1, a.t / a.dur), e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
  // interpolate the screen-space view so the motion looks straight: scale, then the centre
  const k = a.fk + (a.to.k - a.fk) * e;
  const cx0 = a.fx + VIEW.w / a.fk / 2, cy0 = a.fy + VIEW.h / a.fk / 2;
  const cx1 = a.to.x + VIEW.w / a.to.k / 2, cy1 = a.to.y + VIEW.h / a.to.k / 2;
  cam.k = k; cam.x = cx0 + (cx1 - cx0) * e - VIEW.w / k / 2; cam.y = cy0 + (cy1 - cy0) * e - VIEW.h / k / 2;
  if (p >= 1) { cam.anim = null; cam.z = a.to.z; cam.k = a.to.k; cam.x = a.to.x; cam.y = a.to.y; }
}
export const busy = () => !!cam.anim;
// Keep a tile (keyboard cursor) at least one tile inside the viewport edge.
export function follow(tx, ty) {
  if (!lv) return;
  landAnim();
  const vw = VIEW.w / cam.k, vh = VIEW.h / cam.k, m = Math.min(TS, (vw - TS) / 2), my = Math.min(TS, (vh - TS) / 2);
  let { x, y } = cam;
  if (tx * TS < x + m) x = tx * TS - m; else if ((tx + 1) * TS > x + vw - m) x = (tx + 1) * TS + m - vw;
  if (ty * TS < y + my) y = ty * TS - my; else if ((ty + 1) * TS > y + vh - my) y = (ty + 1) * TS + my - vh;
  if (x !== cam.x || y !== cam.y) { cam.anim = null; cam.x = x; cam.y = y; clampCam(); }
}
