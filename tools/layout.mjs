// Turns a build list into a solution step list and reports how it plays out (headless).
//   node tools/layout.mjs <level 1-5> "<tool x,y; tool x,y; ...>" [--write design/solutions/level-N-a.json]
// When a building isn't affordable yet, day ticks run until it is; after the last building, ticks
// run until the level completes (or 120 days pass). Prints the final map and every home's score.
import { writeFileSync } from 'node:fs';
import { LEVELS, B, FOLK } from '../game/src/data.js';
import * as S from '../game/src/sim.js';

const LETTER = { burrow: 'b', hall: 'h', tree: 't', troll: 'r', warren: 'g', lair: 'D', farm: 'f', orchard: 'o', wood: 'w', mine: 'm', smithy: 's',
  dock: 'k', mush: 'u', bridge: '=', inn: 'I', garden: 'n', market: 'M', glade: 'G', green: 'F', well: 'W' };

export function plan(level, build, { quiet = false } = {}) {
  const i = level - 1, s = S.newState(i), steps = [];
  let waited = 0, hungryEver = false;
  const tickN = n => { let k = 0; for (; k < n && !s.complete; k++) { S.tick(s); if (S.hungry(s)) hungryEver = true; } if (k) steps.push({ op: 'advanceDays', n: k }); return k; };
  for (const [tool, x, y] of build) {
    if (s.complete) { console.log(`  (complete on day ${s.day} before ${tool} ${x},${y}: the rest isn't needed)`); break; }
    let r = tool === 'clear' ? S.canClear(s, x, y) : S.canPlace(s, tool, x, y), n = 0;
    while (r && /^Need \d/.test(r) && n < 60 && !s.complete) { S.tick(s); if (S.hungry(s)) hungryEver = true; n++; r = S.canPlace(s, tool, x, y); }
    if (n) { const last = steps[steps.length - 1]; if (last && last.op === 'advanceDays') last.n += n; else steps.push({ op: 'advanceDays', n }); waited += n; }
    if (s.complete) { console.log(`  (complete on day ${s.day} while waiting for ${tool} ${x},${y})`); break; }
    if (r) throw new Error(`${tool} ${x},${y}: ${r} (day ${s.day})`);
    if (tool === 'clear') S.clear(s, x, y); else S.place(s, tool, x, y);
    steps.push({ op: tool === 'clear' ? 'clear' : 'place', tool: tool === 'clear' ? undefined : tool, tile: [x, y] });
    if (S.hungry(s)) hungryEver = true;
  }
  let n = 0; while (!s.complete && n < 120) { S.tick(s); if (S.hungry(s)) hungryEver = true; n++; }
  if (n) steps.push({ op: 'advanceDays', n });
  return { s, steps, hungryEver };
}

export function report(s) {
  const lv = s.lv, out = [];
  out.push('    ' + Array.from({ length: lv.w }, (_, x) => x % 10).join(''));
  for (let y = 0; y < lv.h; y++) {
    let row = '';
    for (let x = 0; x < lv.w; x++) { const b = s.grid[y][x]; row += b ? LETTER[b.kind] : lv.map[y][x]; }
    out.push(String(y).padStart(3) + ' ' + row);
  }
  for (const h of S.homes(s)) {
    const lines = []; const v = S.happiness(s, h, lines);
    out.push(`  ${B[h.kind].name.padEnd(13)} ${h.x},${h.y} ${h.res}/${B[h.kind].cap} ${String(v).padStart(3)}  50 ${lines.map(l => (l.v >= 0 ? '+' : '') + l.v + ' ' + l.text).join(' ')}`);
  }
  const gl = S.goals(s).map(g => `${g.id}${g.folk ? ':' + g.folk : ''}=${typeof g.value === 'number' ? +g.value.toFixed(2) : g.value}/${g.target}${g.met ? '✓' : '✗'}`);
  out.push(`  day ${s.day} complete=${s.complete} pop ${S.residents(s)} food ${S.foodProd(s)} harmony ${S.harmony(s).toFixed(2)} neighbours ${S.neighbourCount(s)} wood ${s.wood} stone ${s.stone}`);
  out.push('  goals: ' + gl.join(' '));
  return out.join('\n');
}

export const parse = str => str.split(';').map(t => t.trim()).filter(Boolean).map(t => { const [tool, xy] = t.split(/\s+/); const [x, y] = xy.split(',').map(Number); return [tool, x, y]; });

if (import.meta.url === `file://${process.argv[1]}`) {
  const level = +process.argv[2], build = parse(process.argv[3] || '');
  const wi = process.argv.indexOf('--write');
  try {
    const { s, steps, hungryEver } = plan(level, build);
    console.log(report(s));
    console.log(`  placements ${build.length}, hungry at some point: ${hungryEver}`);
    if (wi > 0) { writeFileSync(process.argv[wi + 1], '[' + steps.map(x => JSON.stringify(x)).join(',\n ') + ']\n'); console.log('  wrote ' + process.argv[wi + 1]); }
  } catch (e) { console.log('FAIL ' + e.message); process.exit(1); }
}
