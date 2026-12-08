# Change 1 — the player's issues #1–#5 and #7–#10 (2026-12-08)

Request: `/gamegen:gamegen --fix all --publish --no-confirm --out simshire`, for the open issues in
zeveck/simshire, all filed by the owner. #6 ("More levels?") is a question the owner left open ("Not sure
of the best way"); it's left for them to decide, not built here.

The game's feel stays: a calm, no-lose shire builder. Everything not named here stays as it is.

## Map: bigger, roomier, and it scrolls (#3, #10)

- **Tiles 96 logical** (were 64): buildings 1.5x bigger on every screen. Sprites stay the 128x176
  sources, drawn at 96 wide (sprite height 132), anchored as now.
- **Maps grow**, and the map **scrolls**: the map viewport is the same rect as now (0, 48, 1024, 576),
  about 10.7 x 6 tiles at 96. Map sizes: level 1 **22 x 13**, level 2 **24 x 14**, level 3 **26 x 15**,
  level 4 **28 x 16**, level 5 **30 x 17**. New hand-made maps keep each level's character (Level 1's
  meadow and pond, Level 2's brook and rock, Level 3's central copse, Level 4's marsh with two banks,
  Level 5's Ember Fell and lair shelf), with **open space**: no goal should need homes packed shoulder
  to shoulder. "All water that needs crossing runs top to bottom" still holds.
- **Range 3** (the 7 x 7 square, max(|dx|,|dy|) ≤ 3) for every rule that said range 2 (likes,
  grudges, neighbours, Festival Green).
- **The Inn reaches farther (#10):** its grudge-halving works on homes within **5** (11 x 11). It's
  still "liked" only within the usual range 3. Its preview draws both squares (the 7 x 7 in the usual
  colour, the 11 x 11 dashed: "calms grudges").
- **Camera:**
  - Drag the map to pan (mouse: press and move more than 8 CSS px; touch: one-finger drag). A press
    that doesn't move that far is a click/tap as now, so tap-to-preview, tap-again-to-build still work.
  - Mouse wheel / trackpad scroll pans (shift+wheel pans sideways). Arrow keys / WASD still move the
    tile cursor, and the camera follows the cursor when it nears the edge (one tile margin).
  - **Zoom out / in:** a button (magnifier) in the top button row (it takes the fullscreen slot's
    place on iPhone where fullscreen is hidden; elsewhere the four buttons become five of 83 wide), key
    **Z**, and pinch on touch. Two levels: **close** (96 tiles) and **whole map** (the whole map fitted
    into the viewport). Building, previews and inspecting work at both.
  - The camera starts centred on the Well (or the starter hamlet), clamped so no space beyond the map
    shows; a map smaller than the viewport on an axis is centred on it.
  - Info cards and the goal card still slide over the map half away from the selected tile (in screen
    space). Toasts stay inside the viewport.
- **Level select mini maps** draw the new maps.
- **Goals are rebalanced** for the new maps and range: keep each level's story and the folk counts
  roughly the same or a little higher (bigger maps), harmony targets as now unless the reference
  solution shows they're out of reach or trivial. Every level gets a **new reference layout** in this
  file's "Reference layouts" appendix (written by the builder), checked headlessly by
  `design/solutions/verify.mjs` (updated): each goal met, every building legal, no hunger.

## Saves: several games, Continue picks the latest (#5)

`Saves: many`, with gamegen's saves.js (references/saves.md): the title shows **Continue** (the latest
save), **Load**, **New Game** (and Levels, How to play as now). A save holds the whole shire: levels
unlocked, best days and the in-progress level. Each slot shows: the level name, day, folk count and
"last played" (e.g. "Elderwood · day 14 · 23 folk · 5 min ago"). Music and sound settings are shared,
not per slot. The old `simshire-save-v1` moves into slot 1 once (settings copied out first). It still
autosaves after every tick, placement and clear, into the slot being played. The pause menu gets
**Save as new** (copies the current game into a new slot, so a player can branch), and the Load screen
has Delete (asks first) and shows unreadable slots as "This save can't be read" with Delete.

## No more stars (#4)

Stars and par are gone everywhere (level-complete card, level select, victory card, save). The
level-complete card says what the player made: "Green Hollow is thriving: 14 folk, harmony 71, in 11
days" with a small line of the folk who live there (portraits), and Next. The level select shows a green
tick on finished levels. Best days stay saved but are shown only as "Your best: 11 days" in small
text on the level-select card, never as a grade.

## Clear goals and honest gathering (#7, #8)

- **Harmony outlines toggle (#7):** tapping the harmony chip turns the outlines on and opens its card;
  closing the card keeps them on, with a small pill over the map "Unhappy homes outlined · tap ♥ to
  hide"; tapping the chip again (or the pill) turns them off. When the card opens, it slides over the
  half of the map with fewer outlined homes, and the camera pans (whole-map zoom if they don't fit) so
  the outlined homes are visible beside it.
- **Gathering (#8):** when all goals are met at a day's end, the banner says "All goals met! Keep them
  for 3 days and the folk will gather: 3" (then 2, 1). When it reaches 0, the gathering happens: for
  about 3 seconds every resident walks out to the Well (the same walkers as the level-5 party, simpler:
  no fireworks), lanterns glow, sfx-gathering, banner "The folk gather at the Well to celebrate!", then
  the level-complete card. If a goal breaks during the countdown, "Gathering paused: a goal slipped"
  as now. Level 5 keeps its full party.

## What people want (#2)

- **Home info card:** under the happiness lines, a **"Would like"** section: up to 4 entries, each an
  icon + short text, for what would raise this home most, worked out with the same happiness function
  (try each candidate and keep the gains): a loved kind not yet in range ("An Orchard within 3 tiles
  +10"), "A neighbour of another folk +5" if missing, "An Inn within 5 tiles: halves their grudges +6"
  if a grudge is in range and no Inn reaches, "Food: they're hungry +15" when hungry. If nothing would
  help: "Nothing more: they're as happy as can be".
- **Home tool preview:** the loves/grudges strip already shows a folk's loves and grudges; the ghost's
  card line adds the predicted happiness as now.

## Clean cards and menus (#1, #9)

- **Card layout (#1):** every info card (homes, food and work buildings, gathering places, the Well,
  terrain tiles, goal cards) lays out icon, title and text in a fixed grid: icon box 96 x 96 at the
  top-left, title to its right, wrapped to the remaining width (2 lines max, then smaller), body below
  both. Nothing overlaps at any size; checked on every building kind.
- **Menus (#9):** the three tabs become **Homes**, **Work** and **Places**:
  - Homes: Burrow, Stone Hall, Tree House, Troll Bridge, Goblin Warren, Dragon Lair (keys 1–6).
  - Work (food, wood and stone, and the workshop): Farm, Orchard, Fishing Dock, Mushroom Patch,
    Woodcutter, Mine, Market, Smithy (keys 1–8).
  - Places (to enjoy, and to cross): Garden, Inn, Music Glade, Festival Green, Bridge (keys 1–5).
  - Clear is slot 9 on every tab (key 9 or X). Tab labels: icon + the word; the HUD, cards, how-to-play,
    level intros and folk book use the same names.

## Proof (play-test)

- verify.mjs: every level's reference layout meets its goals; numbers in this file match the code.
- Every level played to the level-complete card by real clicks at 1280x720 and by real taps at a
  phone landscape size (iPhone 15, 852x393 with insets), using panning and both zoom levels.
- Saves: the four checks in references/saves.md; an old `simshire-save-v1` moves into slot 1.
- Every card for every building kind, at both sizes, through the text scanner: no overlaps.
- The harmony outline toggles off; the gathering plays and leads to the card; no stars anywhere.

## Decisions after review round 1 (these override anything above)

**Zoom and camera**
- Three zoom levels: **close** (tiles 96), **mid** (tiles 64, the old size) and **overview** (the whole
  map fitted: `min(1024/(w*96), 576/(h*96))` of close; about 32-logical tiles on level 5). Close and mid
  are for building. **Overview is for finding your way:** a tap there zooms to mid centred on that
  tile (no preview, no build); outlines, mood icons and the gathering show there. A map that fits the
  viewport at close has no overview level.
- **Zoom controls:** a + / − pair of 96 x 96 buttons on the map's bottom-right corner (semi-opaque
  parchment, inside the viewport, above the goal strip), key **Z** (cycles in) and **Shift+Z** (out),
  ctrl+wheel (also a trackpad pinch) one step per notch, and a two-finger pinch on touch that steps one
  level when the finger distance passes 1.25x or 0.8x of its start (no continuous zoom). Zooming keeps
  the point under the pinch/pointer (or the viewport centre for keys and buttons) fixed. The top button
  row stays four buttons.
- **One camera:** `cam = { x, y, z }` (world px of the viewport's top-left at close scale, and the zoom
  level); `worldToScreen` / `screenToWorld` / `tileToScreen` / `screenToTile` used everywhere (no
  `MX + x*TS` left). `W`, `H` come from the level (`lv.w`, `lv.h`), not constants. Pans and zooms the
  game makes on its own (harmony card, gathering, "Would like" taps) animate over 300 ms; panning by
  the player is immediate, with no inertia. Clamped so nothing beyond the map shows; an axis the map
  doesn't fill is centred.
- **Pointer rules:** a pointer map (not one `g.down`). A press becomes a pan once it moves 8 CSS px
  (mouse) or 12 (touch) from where it went down; once panning, its release never previews, builds or
  inspects, and the hover ghost doesn't change during it. A second finger landing cancels the first
  finger's pending tap and starts the pinch; taps are ignored until all fingers lift. Left-drag pans
  with a tool armed too. Plain wheel pans (shift+wheel sideways); listeners are non-passive so the page
  never scrolls; the canvas has `touch-action: none`.
- **Keyboard cursor:** arrows/WASD move the cursor; the camera follows when it's within one tile of the
  viewport edge; after a zoom the cursor is moved to the nearest visible tile.
- **Rendering on phones:** no full-map cache bigger than 4096 px on a side or 16M px in all. Cache the
  terrain in 8 x 8-tile chunks (each ≤ 1024 x 1024 device px) and draw only chunks, tiles, sprites,
  walkers and range squares in the visible rect. Grass pattern and every sprite offset scale with the
  tile size (no 64-based constants).

**Ranges:** `RANGE = 3` and `INN_RANGE = 5` in data.js, used by sim, render, previews, cards, how-to,
level intros and the folk book ("within 3 tiles", "an Inn within 5 tiles"). Range squares are clipped to
the map. With the Inn tool, the 7 x 7 square is solid and the 11 x 11 dashed.

**Saves (`Saves: many`, gamegen saves.js)**
- **Each slot is a whole game:** its own levels unlocked, best days, finished flag, "seen how to play"
  and the level in progress. Music and sound are shared, in their own key `simshire-settings`,
  copied out of the old save before `setup`.
- Slot summary: `{ level, day, folk, t }` (t = last played, a time stamp); the Load screen shows
  "Elderwood · day 14 · 23 folk · 5 min ago", the relative time worked out when the screen draws.
  Newest first, the newest marked "Latest", and it scrolls.
- **Old save:** the old `simshire-save-v1` moves into slot 1 once, keeping levels unlocked, best days,
  finished and seen-how-to. Its level in progress was a 16 x 9 map, so it's dropped, and that slot
  shows a one-time toast on loading: "The valleys were redrawn bigger, so the level you were on starts
  fresh. Your unlocked levels are kept." Every serialized level stores `mapV: 2` and its map size;
  `deserialize` refuses a mismatch (the level starts fresh with that toast), never draws garbage.
- Continue loads the latest slot and opens the level it was on (or the level select if none).
  **Save as new** (pause menu) copies the current game into a new slot and plays on in the new one,
  with a toast "Saved as a new game"; if the browser won't save: "Couldn't save: delete an old save in
  Load". Delete asks first.

**Levels, goals and proof**
- **Goals are fixed now, before any map is drawn** (folk counts a little higher for the bigger maps;
  harmony as before):
  1. Green Hollow 22x13: 14 folk; harmony 65.
  2. Stonebrook 24x14: 26 folk incl. 6 dwarves; 5 neighbours; harmony 72.
  3. Elderwood 26x15: 36 folk incl. 6 elves; 7 neighbours; harmony 75.
  4. Fenmarsh Crossing 28x16: 46 folk incl. 4 trolls and 8 goblins; 11 neighbours; harmony 75.
  5. Ember Fell 30x17: 58 folk; ≥ 2 lived-in homes of each of halflings, dwarves, elves, trolls and
     goblins; dragon in its Lair and Cheerful; a Festival Green with a lived-in home of every folk
     (dragon too) within 3; 15 neighbours; harmony 82.
  A goal may be lowered only if two honest layouts can't reach it, by at most 10%, with the reason
  written here.
- **Each level is proved twice** by verify.mjs, headlessly, with independent checks (every goal met
  for 3 days running, nobody hungry at the end, every building legal when placed, every tile in
  bounds, resources never negative): the reference layout, and a second, different layout (different
  Well-side, different home spots) written separately. Each finishes within 8–60 days. Expected numbers
  are re-recorded from the sim. hunger.json is redone on level 2's new map.
- The maps keep the old rules: every crossing water runs top to bottom and a single bridge spans it;
  level 5's lair shelf is reachable; a grass tile touching forest (and rock, levels 2–5) is in the
  shire at the start.

**Debug hook** (`window.__game`): `state()` adds `mapSize` and `cam`; new `camera()`, `setCamera(x, y,
z)`, `zoom(level)`; `tileToScreen(x, y)` returns `{ x, y, visible }` (visible false when off screen) so
tests pan first; `slotToScreen` / `toolSlot` follow the new tabs (Clear is slot 9).

**Cards and toasts:** a toast is clamped to the viewport (0, 48, 1024, 576); previewing an off-screen
tile (keyboard) pans to it first. The harmony card: take the outlined homes' bounding box; if it fits the
half of the viewport the card leaves free at close or mid, pan there; otherwise go to overview. While
outlines are on, small arrows on the viewport edge point to outlined homes off screen.

**"Would like"** lists only kinds that are unlocked and have at least one legal free tile within range
of that home (within 5 for the Inn); each entry is a button that selects that tool and pans to the best
such tile with its preview shown. Food: "Build food: they're hungry +15".

**Gathering:** the banner: "All goals met! Hold them 3 more days: 3" (2, 1). At 0 the camera animates
to overview centred on the Well, and for 3 s of real time (whatever the speed) up to 40 walkers (one
from each of the 40 fullest homes) go in a straight line to the Well, lanterns glow, sfx-gathering, "The
folk gather at the Well to celebrate!", then the level-complete card. A tap skips to the card. The debug
hook's day stepping completes it at once. Level 5 keeps its party.

**Level complete:** "Green Hollow is thriving: 14 folk, harmony 71, in 11 days", the folk portraits,
"Your best: N days" only when there was an earlier finish, and Next.

**sw.js:** the service worker version is bumped so players get the new files.
