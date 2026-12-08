// Headless check of Sim Shire's maps and of two independent solutions per level.
// Run from the project root: node design/solutions/verify.mjs
//
// The game's own rules (game/src/sim.js) drive each replay, and this file checks the result
// with its own code: placement legality (terrain, shire flood fill, touch, cost, limits), tile
// bounds, resources never negative, a separate happiness / goal evaluator that must agree with
// the sim, every goal met at the last 4 day-ends (met, then held 3 more days: the gathering
// countdown 3, 2, 1), and nobody hungry at the end.
import { readFileSync } from 'node:fs';
import { LEVELS, B, FOLK, RANGE, INN_RANGE } from '../../game/src/data.js';
import * as S from '../../game/src/sim.js';

const SIZES = [[22, 13], [24, 14], [26, 15], [28, 16], [30, 17]];
// Recorded from the sim: final pop, harmony, neighbours, day the level completed.
const EXPECT = {
  '1-a': { pop: 16, harmony: 70.00, nb: 0, day: 10 },
  '1-b': { pop: 16, harmony: 70.00, nb: 0, day: 10 },
  '2-a': { pop: 28, harmony: 80.61, nb: 5, day: 12 },
  '2-b': { pop: 28, harmony: 74.54, nb: 5, day: 16 },
  '3-a': { pop: 37, harmony: 80.81, nb: 7, day: 22 },
  '3-b': { pop: 41, harmony: 77.95, nb: 9, day: 29 },
  '4-a': { pop: 51, harmony: 79.02, nb: 12, day: 19 },
  '4-b': { pop: 55, harmony: 75.82, nb: 12, day: 23 },
  '5-a': { pop: 60, harmony: 84.62, nb: 15, day: 40 },
  '5-b': { pop: 60, harmony: 84.67, nb: 16, day: 39 },
};
let fail = 0;
const bad = m => { fail++; console.log('  FAIL ' + m); };
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// ---------- independent rules ----------
const T = { '.': 'grass', T: 'forest', '~': 'water', '^': 'rock', L: 'rock', W: 'grass' };
const ter = (lv, x, y) => T[lv.map[y][x]];
const at = (s, x, y) => s.b.find(b => b.x === x && b.y === y);
function shire(s) {
  const lv = s.lv, well = s.b.find(b => b.kind === 'well'), seen = new Set([well.x + ',' + well.y]), q = [[well.x, well.y]];
  while (q.length) {
    const [x, y] = q.pop();
    for (const [dx, dy] of N4) {
      const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
      if (nx < 0 || ny < 0 || nx >= lv.w || ny >= lv.h || seen.has(k)) continue;
      const o = at(s, nx, ny);
      if (ter(lv, nx, ny) === 'water' && !(o && (o.kind === 'bridge' || o.kind === 'troll'))) continue;
      seen.add(k); q.push([nx, ny]);
    }
  }
  return seen;
}
function legal(s, kind, x, y) {
  const lv = s.lv, d = B[kind];
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= lv.w || y >= lv.h) return 'out of bounds';
  if (!lv.tools.includes(kind)) return 'not unlocked';
  if (at(s, x, y)) return 'occupied';
  const ch = lv.map[y][x], sh = shire(s);
  if (kind === 'lair' ? ch !== 'L' : d.on !== ter(lv, x, y)) return 'wrong terrain';
  if (d.bridge) { if (!sh.has((x - 1) + ',' + y) && !sh.has((x + 1) + ',' + y)) return 'bridge not from the shire bank'; }
  else if (!sh.has(x + ',' + y)) return 'not in the shire';
  if (d.touch && !N4.some(([dx, dy]) => { const nx = x + dx, ny = y + dy; return nx >= 0 && ny >= 0 && nx < lv.w && ny < lv.h && d.touch.includes(ter(lv, nx, ny)); })) return 'does not touch ' + d.touch;
  if (d.max && s.b.filter(b => b.kind === kind).length >= d.max) return 'over the limit';
  if (s.wood < d.cost[0] || s.stone < d.cost[1]) return 'cannot afford';
  return null;
}
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const isHome = b => !!FOLK_OF[b.kind];
const FOLK_OF = Object.fromEntries(Object.entries(FOLK).map(([f, v]) => [v.home, f]));
function food(s) { return s.b.reduce((a, b) => a + (B[b.kind].food || 0), 0); }
function pop(s) { return s.b.filter(isHome).reduce((a, b) => a + b.res, 0); }
function nbr(s, h) { return s.b.some(o => o !== h && isHome(o) && o.res > 0 && FOLK_OF[o.kind] !== FOLK_OF[h.kind] && cheb(o, h) <= RANGE); }
function happy(s, h, warm = true) {
  const f = FOLK[FOLK_OF[h.kind]], lv = s.lv;
  const kinds = new Set(), ters = new Set();
  for (let y = h.y - RANGE; y <= h.y + RANGE; y++) for (let x = h.x - RANGE; x <= h.x + RANGE; x++) {
    if (x < 0 || y < 0 || x >= lv.w || y >= lv.h) continue;
    ters.add(ter(lv, x, y)); const o = at(s, x, y); if (o && o !== h) kinds.add(o.kind);
  }
  const has = k => kinds.has(k) || ters.has(k);
  let v = 50;
  if (pop(s) > food(s)) v -= 15;
  for (const k of f.loves) if (has(k)) v += 10;
  const inn = s.b.some(o => o.kind === 'inn' && cheb(o, h) <= INN_RANGE), green = kinds.has('green');
  for (const k of f.hates) if (has(k)) { if (k === 'lair' && green) continue; v -= inn ? 6 : 12; }
  if (green) v += 10;
  if (nbr(s, h)) v += 5;
  if (warm && h.kind !== 'lair') {
    const lair = s.b.find(b => b.kind === 'lair');
    if (lair && lair.res === 1 && Math.max(0, Math.min(100, happy(s, lair, false))) >= 70) v += 5;
  }
  return Math.max(0, Math.min(100, v));
}
function goalsMet(s) {
  const g = s.lv.goal, hs = s.b.filter(isHome), res = pop(s);
  const harm = res ? hs.reduce((a, h) => a + happy(s, h) * h.res, 0) / res : 0;
  if (res < g.pop || harm < g.harmony) return false;
  for (const [f, n] of Object.entries(g.folk || {})) if (hs.filter(h => FOLK_OF[h.kind] === f).reduce((a, h) => a + h.res, 0) < n) return false;
  for (const [f, n] of Object.entries(g.households || {})) if (hs.filter(h => FOLK_OF[h.kind] === f && h.res > 0).length < n) return false;
  if (g.dragon) { const l = s.b.find(b => b.kind === 'lair'); if (!l || l.res < 1 || happy(s, l) < 70) return false; }
  if (g.greenAll) {
    const greens = s.b.filter(b => b.kind === 'green');
    if (!greens.length || !g.greenAll.every(f => hs.some(h => h.res > 0 && FOLK_OF[h.kind] === f && greens.some(gr => cheb(gr, h) <= RANGE)))) return false;
  }
  if (g.neighbours && hs.filter(h => h.res > 0 && nbr(s, h)).length < g.neighbours) return false;
  return true;
}

// ---------- maps ----------
for (const [i, lv] of LEVELS.entries()) {
  console.log(`L${i + 1} ${lv.name} (${lv.w}x${lv.h})`);
  const [ew, eh] = SIZES[i];
  if (lv.w !== ew || lv.h !== eh || lv.map.length !== eh || lv.map.some(r => r.length !== ew)) bad(`map is not ${ew}x${eh}`);
  const s0 = S.newState(i);
  if (S.residents(s0) > S.foodProd(s0)) bad('hamlet is hungry');
  for (const h of S.homes(s0)) if (h.res > 0 && S.happiness(s0, h) < 40) bad('hamlet home grumpy at ' + h.x + ',' + h.y);
  for (const b of s0.b) if (b.kind !== 'well') {
    const t = ter(lv, b.x, b.y), d = B[b.kind];
    if (b.kind === 'lair' ? lv.map[b.y][b.x] !== 'L' : d.on !== t) bad('hamlet ' + b.kind + ' on ' + t);
  }
  const sh = shire(s0);
  const touching = want => { for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) if (sh.has(x + ',' + y) && ter(lv, x, y) === 'grass' && !at(s0, x, y) &&
    N4.some(([dx, dy]) => { const nx = x + dx, ny = y + dy; return nx >= 0 && ny >= 0 && nx < lv.w && ny < lv.h && ter(lv, nx, ny) === want; })) return true; return false; };
  if (!touching('forest')) bad('no grass touching forest in the shire at the start');
  if (i > 0 && !touching('rock')) bad('no grass touching rock in the shire at the start');
  for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) if (lv.map[y][x] === 'L' && !sh.has(x + ',' + y)) bad('lair shelf not reachable at ' + x + ',' + y);
  // water that needs crossing runs top to bottom, and one row of bridges spans it
  for (let y = 0; y < lv.h; y++) {
    let x = 0;
    while (x < lv.w) {
      if (ter(lv, x, y) !== 'water') { x++; continue; }
      const x0 = x; while (x < lv.w && ter(lv, x, y) === 'water') x++;
      const x1 = x - 1;
      if (x0 === 0 || x1 === lv.w - 1) continue;
      if (sh.has((x0 - 1) + ',' + y) && sh.has((x1 + 1) + ',' + y)) continue; // a pond: land on both sides already joined
      const c = { lv, b: [...s0.b] }; for (let bx = x0; bx <= x1; bx++) c.b.push({ kind: 'bridge', x: bx, y });
      if (!shire(c).has((x1 + 1) + ',' + y)) bad(`row ${y}: bridges at ${x0}-${x1} don't join the far bank`);
      let top = false, bot = false; const seen = new Set(), q = [[x0, y]];
      while (q.length) { const [qx, qy] = q.pop(), k = qx + ',' + qy; if (seen.has(k)) continue; seen.add(k); if (qy === 0) top = true; if (qy === lv.h - 1) bot = true;
        for (const [dx, dy] of N4) { const nx = qx + dx, ny = qy + dy; if (nx >= 0 && ny >= 0 && nx < lv.w && ny < lv.h && ter(lv, nx, ny) === 'water') q.push([nx, ny]); } }
      if (!top || !bot) bad(`row ${y}: crossing water at ${x0}-${x1} doesn't run top to bottom`);
    }
  }

  // ---------- the two layouts ----------
  for (const tag of ['a', 'b']) {
    const name = `${i + 1}-${tag}`, e = EXPECT[name];
    let steps;
    try { steps = JSON.parse(readFileSync(new URL(`./level-${name}.json`, import.meta.url))); } catch (err) { bad(`level-${name}.json missing or unreadable`); continue; }
    const s = S.newState(i); let metRun = 0, places = 0, ok = true;
    const neg = () => { if (s.wood < 0 || s.stone < 0) { bad(`${name}: resources negative on day ${s.day}`); ok = false; } };
    for (const st of steps) {
      if (st.op === 'place') {
        const r = legal(s, st.tool, st.tile[0], st.tile[1]);
        if (r) { bad(`${name}: ${st.tool} ${st.tile} is illegal: ${r}`); ok = false; break; }
        try { S.place(s, st.tool, st.tile[0], st.tile[1]); } catch (err) { bad(`${name}: the game refused ${st.tool} ${st.tile}: ${err.message}`); ok = false; break; }
        places++;
      } else if (st.op === 'clear') {
        try { S.clear(s, st.tile[0], st.tile[1]); } catch (err) { bad(`${name}: clear refused: ${err.message}`); ok = false; break; }
      } else if (st.op === 'advanceDays') {
        for (let k = 0; k < st.n && !s.complete; k++) {
          S.tick(s);
          metRun = goalsMet(s) ? metRun + 1 : 0;
          if (s.gather !== metRun) { bad(`${name}: day ${s.day}: the game counts ${s.gather} met days, this check ${metRun}`); ok = false; }
        }
      }
      neg(); if (!ok) break;
    }
    if (!ok) continue;
    for (const h of S.homes(s)) if (S.happiness(s, h) !== happy(s, h)) bad(`${name}: happiness differs at ${h.x},${h.y}: game ${S.happiness(s, h)}, check ${happy(s, h)}`);
    const hv = S.harmony(s), nb = S.neighbourCount(s);
    console.log(`  ${tag}: ${places} buildings, complete=${s.complete} on day ${s.day}, pop ${S.residents(s)}/${lv.goal.pop}, harmony ${hv.toFixed(2)}/${lv.goal.harmony}, neighbours ${nb}${lv.goal.neighbours ? '/' + lv.goal.neighbours : ''}, food ${S.foodProd(s)}`);
    if (!s.complete) bad(`${name}: level not complete`);
    if (metRun < S.GATHER_DAYS + 1) bad(`${name}: goals were met only ${metRun} day-ends running`);
    if (S.hungry(s)) bad(`${name}: hungry at the end`);
    if (s.day < 8 || s.day > 60) bad(`${name}: finished on day ${s.day}, outside 8–60`);
    if (!e) { bad(`${name}: no expected numbers recorded`); continue; }
    if (S.residents(s) !== e.pop) bad(`${name}: pop ${S.residents(s)} != ${e.pop}`);
    if (Math.abs(hv - e.harmony) > 0.006) bad(`${name}: harmony ${hv.toFixed(2)} != ${e.harmony}`);
    if (nb !== e.nb) bad(`${name}: neighbours ${nb} != ${e.nb}`);
    if (s.day !== e.day) bad(`${name}: day ${s.day} != ${e.day}`);
  }
}

console.log('Hunger scenario (L2): a Burrow away from food loses a resident while hungry, and refills once fed');
{
  const hs = JSON.parse(readFileSync(new URL('./hunger.json', import.meta.url)));
  const s = S.newState(1); const seen = [];
  for (const st of hs) {
    if (st.op === 'place') S.place(s, st.tool, ...st.tile);
    else if (st.op === 'clear') S.clear(s, ...st.tile);
    else { for (let k = 0; k < st.n; k++) S.tick(s); seen.push(s.grid[3][3].res); }
  }
  console.log('  Burrow 3,3 residents after each wait: ' + seen.join(' → '));
  if (seen.join() !== '4,3,4') bad('expected 4 → 3 → 4, got ' + seen.join(' → '));
}
console.log(fail ? `${fail} problem(s)` : 'All checks passed');
process.exit(fail ? 1 : 0);
