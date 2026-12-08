// Saved games: as many slots as the player makes (gamegen's saves.js, loaded before this module),
// each a whole shire (levels unlocked, best days, finished levels, the level in progress).
// Music and sound are shared by every slot, in their own key.
import { LEVELS } from './data.js';

const SETTINGS = 'simshire-settings', OLD = 'simshire-save-v1';
const N = LEVELS.length;

export const fresh = () => ({ v: 2, unlocked: 1, done: Array(N).fill(false), best: Array(N).fill(0), won: false, seenHowTo: false, current: null, lastLevel: 0, redrawn: false });

// Any saved object (this version, or the old single save) into a well-formed game.
export function normalize(o) {
  const f = fresh();
  if (!o || typeof o !== 'object') return f;
  const arr = (a, fill, map) => Array.from({ length: N }, (_, i) => Array.isArray(a) && a[i] !== undefined ? map(a[i]) : fill);
  const best = arr(o.best, 0, v => Math.max(0, v | 0));
  return {
    v: 2,
    unlocked: Math.min(N, Math.max(1, o.unlocked | 0)),
    best,
    done: Array.isArray(o.done) ? arr(o.done, false, v => !!v) : arr(o.stars, false, v => v > 0).map((d, i) => d || best[i] > 0),
    won: !!o.won, seenHowTo: !!o.seenHowTo,
    current: o.current && typeof o.current === 'object' ? o.current : null,
    lastLevel: Math.min(N - 1, Math.max(0, (o.lastLevel ?? (o.current && o.current.level) ?? 0) | 0)),
    redrawn: !!o.redrawn,
  };
}

export function loadSettings() {
  try { const o = JSON.parse(localStorage.getItem(SETTINGS)); if (o) return { musicMuted: !!o.musicMuted, sfxMuted: !!o.sfxMuted }; } catch (e) {}
  return { musicMuted: false, sfxMuted: false };
}
export function storeSettings(st) {
  try { localStorage.setItem(SETTINGS, JSON.stringify({ musicMuted: !!st.musicMuted, sfxMuted: !!st.sfxMuted })); } catch (e) {}
}

// The old single save held the settings too: copy them out once, before its progress moves into slot 1.
try {
  if (localStorage.getItem(SETTINGS) === null) {
    const old = JSON.parse(localStorage.getItem(OLD));
    if (old && typeof old === 'object') storeSettings(old);
  }
} catch (e) {}

// What a slot shows on the Load screen.
export function summaryOf(game, sim = null) {
  const c = sim ? null : game.current;
  if (sim) return { level: sim.level, day: sim.day, folk: sim.b.reduce((a, b) => a + (b.res || 0), 0), t: Date.now() };
  if (c && Array.isArray(c.buildings)) return { level: c.level | 0, day: c.day | 0, folk: c.buildings.reduce((a, b) => a + (b.res | 0), 0), t: Date.now() };
  return { level: game.lastLevel | 0, day: null, folk: null, done: !!game.done[game.lastLevel | 0], won: !!game.won, t: Date.now() };
}

export const saves = window.gameSaves.setup({
  key: 'simshire', slots: Infinity, version: 2, oldKey: OLD,
  // The old level in progress was on a 16x9 map: it's dropped, and the slot says so once when loaded.
  fromOld: old => {
    const data = normalize({ ...old, current: null, lastLevel: old && old.current ? old.current.level : 0, redrawn: !!(old && old.current) });
    return { data, summary: summaryOf(data) };
  },
});
