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

## Reference layouts (written by the builder)

Every goal above is kept as fixed; none needed lowering. Each level has two layouts, made separately
(different Well side or crossing, different home spots), and `node design/solutions/verify.mjs`
replays both: every building legal when placed (its own checks of terrain, the shire flood fill,
touch rules, cost and limits), every tile in bounds, wood and stone never negative, its own
happiness and goal code agreeing with the game's, all goals met at the last 4 day-ends, nobody
hungry at the end, and the final numbers equal to the ones below. The step lists were made with
`node tools/layout.mjs <level> "<tool x,y; …>" --write <file>`, which waits days whenever the next
building isn't affordable yet, then runs days until the level completes.

**Gathering timing.** The banner counts honestly: the first day-end with every goal met shows
"All goals met! Hold them 3 more days: 3", then 2, then 1, and at the next met day-end (0) the folk
gather. So a level completes at the 4th day-end in a row with every goal met (`GATHER_DAYS = 3` in
sim.js). The days below include that.

**Maps.** Legend as in GAME_DESIGN.md (`.` grass, `T` forest, `~` water, `^` rock, `L` lair shelf,
`W` Old Well); the exact rows are in `game/src/data.js` and drawn in the layouts below. Starter
hamlets (residents in brackets): L2 Farm 5,5 · Orchard 8,5 · Burrow 6,6 (4) · Burrow 8,6 (4), 8
folk, food 8/12. L3 Farm 4,6 · Orchard 6,7 · Burrow 6,5 (4) · Burrow 7,7 (4) · Mine 21,6 · Stone
Hall 22,8 (3), 11 folk, food 11/12. L4 Farm 1,5 · Farm 1,6 · Orchard 3,7 · Garden 3,4 · Tree House
1,1 (3) · Burrow 4,5 (4) · Burrow 4,7 (4) · Stone Hall 3,9 (3), 14 folk, food 14/20. L5 Farm 5,9 ·
Farm 6,9 · Orchard 4,7 · Burrow 5,5 (4) · Tree House 1,4 (3) · Burrow 4,8 (4) · Stone Hall 1,9 (3),
14 folk, food 14/20. Crossings: L2's brook at x 12 (1 wide), L4's fen at x 13–14 (2 wide), L5's
river at x 20; L1's and L3's ponds need no crossing. L5's lair shelf is at 16,2 and 16,3, four
tiles from the river, so one Festival Green can reach the Lair and a Troll Bridge.

**Hunger** (`design/solutions/hunger.json`, level 2): Burrow 3,3 (away from the Orchard), 2 days
(it fills to 4), clear the hamlet Farm 5,5 (food 4 for 12: Burrow 3,3 drops to 35, Grumpy), 3 days
(one halfling leaves: 3), the Farm again, 1 day (back to 4).

| Level | Layout | Buildings | Done on day | Pop / goal | Harmony / goal | Neighbours / goal |
|---|---|---|---|---|---|---|
| 1 | A | 9 | 10 | 16 / 14 | 70.00 / 65 | — |
| 1 | B | 10 | 10 | 16 / 14 | 70.00 / 65 | — |
| 2 | A | 14 | 12 | 28 / 26 (12 dwarves) | 80.61 / 72 | 5 / 5 |
| 2 | B | 16 | 16 | 28 / 26 (12 dwarves) | 74.54 / 72 | 5 / 5 |
| 3 | A | 18 | 22 | 37 / 36 (12 elves) | 80.81 / 75 | 7 / 7 |
| 3 | B | 20 | 29 | 41 / 36 (12 elves) | 77.95 / 75 | 9 / 7 |
| 4 | A | 22 | 19 | 51 / 46 (6 trolls, 20 goblins) | 79.02 / 75 | 12 / 11 |
| 4 | B | 22 | 23 | 55 / 46 (6 trolls, 20 goblins) | 75.82 / 75 | 12 / 11 |
| 5 | A | 28 | 40 | 60 / 58 | 84.62 / 82 | 15 / 15 |
| 5 | B | 30 | 39 | 60 / 58 | 84.67 / 82 | 16 / 15 |

Map letters: b Burrow, h Stone Hall, t Tree House, r Troll Bridge, g Goblin Warren, D Dragon Lair,
f Farm, o Orchard, w Woodcutter, m Mine, s Smithy, k Fishing Dock, u Mushroom Patch, = Bridge,
I Inn, n Garden, M Market, G Music Glade, F Festival Green, W the Well. Each home line: tile,
residents, happiness, and how it adds up.

#### Level 1: Green Hollow (22x13)

**Layout A** (`design/solutions/level-1-a.json`): build Woodcutter 6,8 · Burrow 12,5 · Farm 9,4 · Orchard 13,6 · Garden 13,7 · Burrow 14,5 · Farm 10,4 · Burrow 12,7 · Burrow 14,7.

```
    0123456789012345678901
  0 TTTTTT................
  1 TTTT............~~....
  2 TTT............~~~~...
  3 TT..............~~~...
  4 T........ff......~....
  5 ............b.b.......
  6 ..........W..o........
  7 ............bnb.......
  8 ....TTw...............
  9 ...TTT..............TT
 10 ..TTTT.............TTT
 11 ..TTT.............TTTT
 12 .TTTT............TTTTT
```

```
Burrow        12,5 4/4  70  50 +10 Orchard +10 Garden
Burrow        14,5 4/4  70  50 +10 Orchard +10 Garden
Burrow        12,7 4/4  70  50 +10 Orchard +10 Garden
Burrow        14,7 4/4  70  50 +10 Orchard +10 Garden
day 10 complete=true pop 16 food 20 harmony 70.00 neighbours 0 wood 15 stone 0
goals: pop=16/14✓ harmony=70/65✓
```

**Layout B** (`design/solutions/level-1-b.json`): build Woodcutter 18,10 · Farm 8,7 · Burrow 6,3 · Garden 7,4 · Orchard 5,4 · Burrow 8,3 · Farm 9,8 · Burrow 6,5 · Burrow 4,3 · Orchard 4,5.

```
    0123456789012345678901
  0 TTTTTT................
  1 TTTT............~~....
  2 TTT............~~~~...
  3 TT..b.b.b.......~~~...
  4 T....o.n.........~....
  5 ....o.b...............
  6 ..........W...........
  7 ........f.............
  8 ....TT...f............
  9 ...TTT..............TT
 10 ..TTTT............wTTT
 11 ..TTT.............TTTT
 12 .TTTT............TTTTT
```

```
Burrow        6,3 4/4  70  50 +10 Orchard +10 Garden
Burrow        8,3 4/4  70  50 +10 Orchard +10 Garden
Burrow        6,5 4/4  70  50 +10 Orchard +10 Garden
Burrow        4,3 4/4  70  50 +10 Orchard +10 Garden
day 10 complete=true pop 16 food 24 harmony 70.00 neighbours 0 wood 9 stone 0
goals: pop=16/14✓ harmony=70/65✓
```

#### Level 2: Stonebrook (24x14)

**Layout A** (`design/solutions/level-2-a.json`): build Woodcutter 3,1 · Mine 7,10 · Stone Hall 6,9 · Inn 6,7 · Smithy 5,8 · Stone Hall 4,8 · Garden 9,8 · Burrow 10,7 · Farm 4,5 · Stone Hall 3,9 · Farm 4,4 · Burrow 10,5 · Stone Hall 7,11 · Farm 3,5.

```
    012345678901234567890123
  0 TTTT........~.......^^^^
  1 TTTw........~........^^^
  2 TT..........~.........^^
  3 T...........~..........^
  4 ....f.......~...........
  5 ...fff..o.b.~...........
  6 ......bWb...~...........
  7 ......I...b.~.........^^
  8 ....hs...n..~........^^^
  9 ...h^^h.....~.......^^^^
 10 ...^^^^m....~......^^^^^
 11 ..^^^^^h....~.....^^^^^^
 12 ..^^^^......~....^^^^^^^
 13 .TT.........~....^^^^^^^
```

```
Burrow        6,6 4/4  79  50 +10 Orchard +10 Garden +10 Inn -6 Smithy (Inn) +5 Neighbours
Burrow        8,6 4/4  79  50 +10 Orchard +10 Garden +10 Inn -6 Smithy (Inn) +5 Neighbours
Stone Hall    6,9 3/3  95  50 +10 Rock +10 Mine +10 Smithy +10 Inn +5 Neighbours
Stone Hall    4,8 3/3  95  50 +10 Rock +10 Mine +10 Smithy +10 Inn +5 Neighbours
Burrow        10,7 4/4  70  50 +10 Orchard +10 Garden
Stone Hall    3,9 3/3  85  50 +10 Rock +10 Smithy +10 Inn +5 Neighbours
Burrow        10,5 4/4  70  50 +10 Orchard +10 Garden
Stone Hall    7,11 3/3  80  50 +10 Rock +10 Mine +10 Smithy
day 12 complete=true pop 28 food 36 harmony 80.61 neighbours 5 wood 11 stone 20
goals: pop=28/26✓ folk:dwarf=12/6✓ neighbours=5/5✓ harmony=80.61/72✓
```

**Layout B** (`design/solutions/level-2-b.json`): build Woodcutter 2,2 · Bridge 12,6 · Mine 20,8 · Stone Hall 18,10 · Farm 3,7 · Inn 17,7 · Smithy 18,8 · Stone Hall 21,7 · Garden 14,8 · Burrow 15,7 · Farm 3,6 · Orchard 16,9 · Burrow 15,9 · Stone Hall 16,12 · Farm 2,7 · Stone Hall 17,11.

```
    012345678901234567890123
  0 TTTT........~.......^^^^
  1 TTT.........~........^^^
  2 TTw.........~.........^^
  3 T...........~..........^
  4 ............~...........
  5 .....f..o...~...........
  6 ...f..bWb...=...........
  7 ..ff........~..b.I...h^^
  8 ............~.n...s.m^^^
  9 ....^^......~..bo...^^^^
 10 ...^^^^.....~.....h^^^^^
 11 ..^^^^^.....~....h^^^^^^
 12 ..^^^^......~...h^^^^^^^
 13 .TT.........~....^^^^^^^
```

```
Burrow        6,6 4/4  60  50 +10 Orchard
Burrow        8,6 4/4  60  50 +10 Orchard
Stone Hall    18,10 3/3  95  50 +10 Rock +10 Mine +10 Smithy +10 Inn +5 Neighbours
Stone Hall    21,7 3/3  80  50 +10 Rock +10 Mine +10 Smithy
Burrow        15,7 4/4  79  50 +10 Orchard +10 Garden +10 Inn -6 Smithy (Inn) +5 Neighbours
Burrow        15,9 4/4  79  50 +10 Orchard +10 Garden +10 Inn -6 Smithy (Inn) +5 Neighbours
Stone Hall    16,12 3/3  65  50 +10 Rock +5 Neighbours
Stone Hall    17,11 3/3  85  50 +10 Rock +10 Mine +10 Smithy +5 Neighbours
day 16 complete=true pop 28 food 40 harmony 74.54 neighbours 5 wood 13 stone 26
goals: pop=28/26✓ folk:dwarf=12/6✓ neighbours=5/5✓ harmony=74.54/72✓
```

#### Level 3: Elderwood (26x15)

**Layout A** (`design/solutions/level-3-a.json`): build Woodcutter 2,10 · Tree House 11,7 · Garden 9,6 · Music Glade 13,6 · Tree House 12,8 · Farm 4,7 · Fishing Dock 10,3 · Tree House 10,8 · Burrow 9,9 · Inn 8,5 · Farm 3,6 · Tree House 13,7 · Smithy 20,8 · Stone Hall 21,5 · Burrow 14,9 · Farm 4,8 · Stone Hall 22,9 · Orchard 15,8.

```
    01234567890123456789012345
  0 TTTTTTTT....~~~....TTTTTTT
  1 TTTTTTT....~~~~~....TTTTTT
  2 TTTTTT....~~~~~~~....TTTTT
  3 TTTT......k~~~~~......TTTT
  4 TT..........~~~.........TT
  5 T.....b.I............h^^^^
  6 ...ff...Wn...G.......m^^^^
  7 ....f.ob...tTt.........^^^
  8 ....f.....tTtT.o....s.h^^^
  9 .........bTTT.b.......h^^^
 10 TTw...................^^^^
 11 TTT...................^^^^
 12 TTTTT.............TTT...^^
 13 TTTTTT..........TTTTTT....
 14 TTTTTTT........TTTTTTTT...
```

```
Burrow        6,5 4/4  80  50 +10 Orchard +10 Garden +10 Inn
Burrow        7,7 4/4  85  50 +10 Orchard +10 Garden +10 Inn +5 Neighbours
Stone Hall    22,8 3/3  80  50 +10 Rock +10 Mine +10 Smithy
Tree House    11,7 3/3  95  50 +10 Forest +10 Water +10 Music Glade +10 Garden +5 Neighbours
Tree House    12,8 3/3  85  50 +10 Forest +10 Music Glade +10 Garden +5 Neighbours
Tree House    10,8 3/3  85  50 +10 Forest +10 Music Glade +10 Garden +5 Neighbours
Burrow        9,9 4/4  75  50 +10 Orchard +10 Garden +5 Neighbours
Tree House    13,7 3/3  85  50 +10 Forest +10 Water +10 Music Glade +5 Neighbours
Stone Hall    21,5 3/3  80  50 +10 Rock +10 Mine +10 Smithy
Burrow        14,9 4/4  65  50 +10 Orchard +5 Neighbours
Stone Hall    22,9 3/3  80  50 +10 Rock +10 Mine +10 Smithy
day 22 complete=true pop 37 food 45 harmony 80.81 neighbours 7 wood 6 stone 48
goals: pop=37/36✓ folk:elf=12/6✓ neighbours=7/7✓ harmony=80.81/75✓
```

**Layout B** (`design/solutions/level-3-b.json`): build Woodcutter 5,12 · Farm 3,7 · Tree House 18,12 · Garden 15,11 · Music Glade 18,10 · Tree House 17,13 · Fishing Dock 15,4 · Tree House 19,12 · Orchard 13,11 · Burrow 14,12 · Inn 13,9 · Burrow 15,9 · Tree House 16,13 · Farm 3,8 · Smithy 20,6 · Stone Hall 22,4 · Stone Hall 21,5 · Farm 2,7 · Inn 19,4 · Burrow 19,6.

```
    01234567890123456789012345
  0 TTTTTTTT....~~~....TTTTTTT
  1 TTTTTTT....~~~~~....TTTTTT
  2 TTTTTT....~~~~~~~....TTTTT
  3 TTTT.......~~~~~......TTTT
  4 TT..........~~~k...I..h.TT
  5 T.....b..............h^^^^
  6 ....f...W..........bsm^^^^
  7 ..ff..ob...TTT.........^^^
  8 ...f......TTTT........h^^^
  9 ..........TTTI.b.......^^^
 10 TT................G...^^^^
 11 TTT..........o.n......^^^^
 12 TTTTTw........b...ttT...^^
 13 TTTTTT..........ttTTTT....
 14 TTTTTTT........TTTTTTTT...
```

```
Burrow        6,5 4/4  60  50 +10 Orchard
Burrow        7,7 4/4  60  50 +10 Orchard
Stone Hall    22,8 3/3  85  50 +10 Rock +10 Mine +10 Smithy +5 Neighbours
Tree House    18,12 3/3  85  50 +10 Forest +10 Music Glade +10 Garden +5 Neighbours
Tree House    17,13 3/3  85  50 +10 Forest +10 Music Glade +10 Garden +5 Neighbours
Tree House    19,12 3/3  70  50 +10 Forest +10 Music Glade
Burrow        14,12 4/4  85  50 +10 Orchard +10 Garden +10 Inn +5 Neighbours
Burrow        15,9 4/4  85  50 +10 Orchard +10 Garden +10 Inn +5 Neighbours
Tree House    16,13 3/3  85  50 +10 Forest +10 Music Glade +10 Garden +5 Neighbours
Stone Hall    22,4 3/3  95  50 +10 Rock +10 Mine +10 Smithy +10 Inn +5 Neighbours
Stone Hall    21,5 3/3  95  50 +10 Rock +10 Mine +10 Smithy +10 Inn +5 Neighbours
Burrow        19,6 4/4  59  50 +10 Inn -6 Smithy (Inn) +5 Neighbours
day 29 complete=true pop 41 food 45 harmony 77.95 neighbours 9 wood 13 stone 58
goals: pop=41/36✓ folk:elf=12/6✓ neighbours=9/7✓ harmony=77.95/75✓
```

#### Level 4: Fenmarsh Crossing (28x16)

**Layout A** (`design/solutions/level-4-a.json`): build Troll Bridge 13,6 · Troll Bridge 14,6 · Fishing Dock 12,5 · Woodcutter 23,10 · Inn 11,7 · Mine 19,9 · Goblin Warren 17,6 · Mushroom Patch 18,9 · Market 22,8 · Goblin Warren 17,8 · Burrow 10,5 · Goblin Warren 21,7 · Stone Hall 21,6 · Farm 8,10 · Burrow 10,8 · Troll Bridge 13,8 · Farm 7,10 · Goblin Warren 20,8 · Farm 9,11 · Orchard 9,6 · Garden 8,7 · Smithy 20,5.

```
    0123456789012345678901234567
  0 TTTT.........~~........^^^^^
  1 TtT..........~~.........^^^^
  2 TT...........~~..........^^^
  3 T............~~...........^^
  4 ...n.........~~.............
  5 .f..b.....b.k~~.....s.......
  6 .f...W...o...rr..g^^^h......
  7 ...ob...n..I.~~...^^^g......
  8 ..........b..r~..g^^g.M.....
  9 ^^.h.........~~...um........
 10 ^^^....ff....~~........wTTTT
 11 ^^^^.....f...~~........TTTTT
 12 ^^^^^........~~.......TTTTTT
 13 ^^^^.........~~......TTTTTTT
 14 ^^^..........~~......TTTTTTT
 15 ^^...........~~.....TTTTTTTT
```

```
Tree House    1,1 3/3  70  50 +10 Forest +10 Garden
Burrow        4,5 4/4  70  50 +10 Orchard +10 Garden
Burrow        4,7 4/4  75  50 +10 Orchard +10 Garden +5 Neighbours
Stone Hall    3,9 3/3  65  50 +10 Rock +5 Neighbours
Troll Bridge  13,6 2/2  85  50 +10 Water +10 Fishing Dock +10 Inn +5 Neighbours
Troll Bridge  14,6 2/2  85  50 +10 Water +10 Fishing Dock +10 Inn +5 Neighbours
Goblin Warren 17,6 5/5  75  50 +10 Mushroom Patch +10 Mine +5 Neighbours
Goblin Warren 17,8 5/5  75  50 +10 Mushroom Patch +10 Mine +5 Neighbours
Burrow        10,5 4/4  85  50 +10 Orchard +10 Garden +10 Inn +5 Neighbours
Goblin Warren 21,7 5/5  85  50 +10 Mushroom Patch +10 Mine +10 Market +5 Neighbours
Stone Hall    21,6 3/3  85  50 +10 Rock +10 Mine +10 Smithy +5 Neighbours
Burrow        10,8 4/4  85  50 +10 Orchard +10 Garden +10 Inn +5 Neighbours
Troll Bridge  13,8 2/2  85  50 +10 Water +10 Fishing Dock +10 Inn +5 Neighbours
Goblin Warren 20,8 5/5  85  50 +10 Mushroom Patch +10 Mine +10 Market +5 Neighbours
day 19 complete=true pop 51 food 61 harmony 79.02 neighbours 12 wood 9 stone 47
goals: pop=51/46✓ folk:troll=6/4✓ folk:goblin=20/8✓ neighbours=12/11✓ harmony=79.02/75✓
```

**Layout B** (`design/solutions/level-4-b.json`): build Troll Bridge 13,3 · Troll Bridge 14,3 · Fishing Dock 12,2 · Inn 11,4 · Woodcutter 19,15 · Burrow 10,2 · Troll Bridge 13,4 · Mine 19,9 · Goblin Warren 23,10 · Mushroom Patch 21,10 · Goblin Warren 22,11 · Stone Hall 20,8 · Market 20,12 · Goblin Warren 21,12 · Farm 7,3 · Burrow 10,5 · Farm 7,4 · Orchard 9,4 · Goblin Warren 20,13 · Orchard 18,12 · Burrow 19,11 · Farm 8,1.

```
    0123456789012345678901234567
  0 TTTT.........~~........^^^^^
  1 TtT.....f....~~.........^^^^
  2 TT........b.k~~..........^^^
  3 T......f.....rr...........^^
  4 ...n...f.o.I.r~.............
  5 .f..b.....b..~~.............
  6 .f...W.......~~...^^^.......
  7 ...ob........~~...^^^.......
  8 .............~~...^^h.......
  9 ^^.h.........~~....m........
 10 ^^^..........~~......u.gTTTT
 11 ^^^^.........~~....b..gTTTTT
 12 ^^^^^........~~...o.MgTTTTTT
 13 ^^^^.........~~.....gTTTTTTT
 14 ^^^..........~~......TTTTTTT
 15 ^^...........~~....wTTTTTTTT
```

```
Tree House    1,1 3/3  70  50 +10 Forest +10 Garden
Burrow        4,5 4/4  70  50 +10 Orchard +10 Garden
Burrow        4,7 4/4  75  50 +10 Orchard +10 Garden +5 Neighbours
Stone Hall    3,9 3/3  65  50 +10 Rock +5 Neighbours
Troll Bridge  13,3 2/2  85  50 +10 Water +10 Fishing Dock +10 Inn +5 Neighbours
Troll Bridge  14,3 2/2  80  50 +10 Water +10 Fishing Dock +10 Inn
Burrow        10,2 4/4  75  50 +10 Orchard +10 Inn +5 Neighbours
Troll Bridge  13,4 2/2  85  50 +10 Water +10 Fishing Dock +10 Inn +5 Neighbours
Goblin Warren 23,10 5/5  75  50 +10 Mushroom Patch +10 Market +5 Neighbours
Goblin Warren 22,11 5/5  85  50 +10 Mushroom Patch +10 Mine +10 Market +5 Neighbours
Stone Hall    20,8 3/3  75  50 +10 Rock +10 Mine +5 Neighbours
Goblin Warren 21,12 5/5  85  50 +10 Mushroom Patch +10 Mine +10 Market +5 Neighbours
Burrow        10,5 4/4  75  50 +10 Orchard +10 Inn +5 Neighbours
Goblin Warren 20,13 5/5  75  50 +10 Mushroom Patch +10 Market +5 Neighbours
Burrow        19,11 4/4  65  50 +10 Orchard +5 Neighbours
day 23 complete=true pop 55 food 65 harmony 75.82 neighbours 12 wood 14 stone 55
goals: pop=55/46✓ folk:troll=6/4✓ folk:goblin=20/8✓ neighbours=12/11✓ harmony=75.82/75✓
```

#### Level 5: Ember Fell (30x17)

**Layout A** (`design/solutions/level-5-a.json`): build Troll Bridge 20,5 · Woodcutter 26,6 · Mine 15,2 · Dragon Lair 16,3 · Goblin Warren 15,3 · Inn 18,4 · Festival Green 17,5 · Stone Hall 16,4 · Tree House 19,2 · Troll Bridge 20,6 · Fishing Dock 19,7 · Burrow 18,6 · Mushroom Patch 14,5 · Farm 10,5 · Farm 11,5 · Garden 3,6 · Inn 3,7 · Mine 2,10 · Goblin Warren 13,8 · Burrow 17,8 · Farm 10,6 · Tree House 21,1 · Tree House 22,1 · Garden 23,2 · Stone Hall 3,11 · Burrow 2,7 · Burrow 16,7 · Farm 11,6.

```
    012345678901234567890123456789
  0 ^^^^^^^^^.....TTTTTT~TTTTT...^
  1 ^^^^^^^^......TTTTTT~ttT.....^
  2 TTT^^^.........mL.Tt~..n......
  3 TTT............gD...~.........
  4 Tt..............h.I.~.........
  5 T....b....ff..u..F..r.........
  6 ...n.W....ff......b.r.....wTTT
  7 ..bIo...........b..k~.....TTTT
  8 ....b.......^g...b..~.....TTTT
  9 .h...ff.............~......TTT
 10 ^^m.................~.......^^
 11 ^^^h................~......^^^
 12 ^^^^................~.....^^^^
 13 ^^^^^...............~....^^^^^
 14 ^^^^^^..............~...^^^^^^
 15 ^^^^^^^.............~..^^^^^^^
 16 ^^^^^^^^............~.^^^^^^^^
```

```
Burrow        5,5 4/4  85  50 +10 Orchard +10 Garden +10 Inn +5 Dragon's warmth
Tree House    1,4 3/3  80  50 +10 Forest +10 Garden +5 Neighbours +5 Dragon's warmth
Burrow        4,8 4/4  90  50 +10 Orchard +10 Garden +10 Inn +5 Neighbours +5 Dragon's warmth
Stone Hall    1,9 3/3  90  50 +10 Rock +10 Mine +10 Inn +5 Neighbours +5 Dragon's warmth
Troll Bridge  20,5 2/2 100  50 +10 Water +10 Fishing Dock +10 Inn +10 Festival Green +5 Neighbours +5 Dragon's warmth
Dragon Lair   16,3 1/1  85  50 +10 Rock +10 Mine +10 Festival Green +5 Neighbours
Goblin Warren 15,3 5/5  90  50 +10 Mushroom Patch +10 Mine +10 Festival Green +5 Neighbours +5 Dragon's warmth
Stone Hall    16,4 3/3  94  50 +10 Rock +10 Mine +10 Inn -6 Tree House (Inn) +10 Festival Green +5 Neighbours +5 Dragon's warmth
Tree House    19,2 3/3  90  50 +10 Forest +10 Water +10 Festival Green +5 Neighbours +5 Dragon's warmth
Troll Bridge  20,6 2/2 100  50 +10 Water +10 Fishing Dock +10 Inn +10 Festival Green +5 Neighbours +5 Dragon's warmth
Burrow        18,6 4/4  80  50 +10 Inn +0 Lair (Green) +10 Festival Green +5 Neighbours +5 Dragon's warmth
Goblin Warren 13,8 5/5  70  50 +10 Mushroom Patch +5 Neighbours +5 Dragon's warmth
Burrow        17,8 4/4  70  50 +10 Festival Green +5 Neighbours +5 Dragon's warmth
Tree House    21,1 3/3  85  50 +10 Forest +10 Water +10 Garden +5 Dragon's warmth
Tree House    22,1 3/3  85  50 +10 Forest +10 Water +10 Garden +5 Dragon's warmth
Stone Hall    3,11 3/3  80  50 +10 Rock +10 Mine +5 Neighbours +5 Dragon's warmth
Burrow        2,7 4/4  90  50 +10 Orchard +10 Garden +10 Inn +5 Neighbours +5 Dragon's warmth
Burrow        16,7 4/4  80  50 +10 Inn +10 Festival Green +5 Neighbours +5 Dragon's warmth
day 40 complete=true pop 60 food 62 harmony 84.62 neighbours 15 wood 16 stone 102
goals: pop=60/58✓ households=5/5✓ dragon=85/70✓ green=6/6✓ neighbours=15/15✓ harmony=84.62/82✓
```

**Layout B** (`design/solutions/level-5-b.json`): build Troll Bridge 20,4 · Woodcutter 26,9 · Mine 15,3 · Dragon Lair 16,2 · Troll Bridge 20,3 · Goblin Warren 15,2 · Stone Hall 17,3 · Inn 19,6 · Festival Green 18,4 · Tree House 21,1 · Fishing Dock 19,5 · Burrow 18,6 · Mushroom Patch 14,4 · Farm 22,6 · Farm 23,6 · Orchard 17,7 · Goblin Warren 25,7 · Mushroom Patch 24,8 · Garden 2,6 · Mine 2,10 · Stone Hall 4,12 · Farm 22,7 · Tree House 22,0 · Burrow 22,4 · Tree House 0,3 · Burrow 23,3 · Farm 23,7 · Burrow 3,4 · Garden 23,2 · Orchard 24,4.

```
    012345678901234567890123456789
  0 ^^^^^^^^^.....TTTTTT~TtTTT...^
  1 ^^^^^^^^......TTTTTT~tTT.....^
  2 TTT^^^.........gD.TT~..n......
  3 tTT............mLh..r..b......
  4 Tt.b..........u...F.r.b.o.....
  5 T....b.............k~.........
  6 ..n..W............bI~.ff...TTT
  7 ....o............o..~.ff.gTTTT
  8 ....b.......^.......~...u.TTTT
  9 .h...ff.............~.....wTTT
 10 ^^m.................~.......^^
 11 ^^^.................~......^^^
 12 ^^^^h...............~.....^^^^
 13 ^^^^^...............~....^^^^^
 14 ^^^^^^..............~...^^^^^^
 15 ^^^^^^^.............~..^^^^^^^
 16 ^^^^^^^^............~.^^^^^^^^
```

```
Burrow        5,5 4/4  75  50 +10 Orchard +10 Garden +5 Dragon's warmth
Tree House    1,4 3/3  80  50 +10 Forest +10 Garden +5 Neighbours +5 Dragon's warmth
Burrow        4,8 4/4  80  50 +10 Orchard +10 Garden +5 Neighbours +5 Dragon's warmth
Stone Hall    1,9 3/3  80  50 +10 Rock +10 Mine +5 Neighbours +5 Dragon's warmth
Troll Bridge  20,4 2/2 100  50 +10 Water +10 Fishing Dock +10 Inn +10 Festival Green +5 Neighbours +5 Dragon's warmth
Dragon Lair   16,2 1/1  85  50 +10 Rock +10 Mine +10 Festival Green +5 Neighbours
Troll Bridge  20,3 2/2 100  50 +10 Water +10 Fishing Dock +10 Inn +10 Festival Green +5 Neighbours +5 Dragon's warmth
Goblin Warren 15,2 5/5  90  50 +10 Mushroom Patch +10 Mine +10 Festival Green +5 Neighbours +5 Dragon's warmth
Stone Hall    17,3 3/3 100  50 +10 Rock +10 Mine +10 Inn +10 Festival Green +5 Neighbours +5 Dragon's warmth
Tree House    21,1 3/3 100  50 +10 Forest +10 Water +10 Garden +10 Festival Green +5 Neighbours +5 Dragon's warmth
Burrow        18,6 4/4  90  50 +10 Orchard +10 Inn +10 Festival Green +5 Neighbours +5 Dragon's warmth
Goblin Warren 25,7 5/5  70  50 +10 Mushroom Patch +5 Neighbours +5 Dragon's warmth
Stone Hall    4,12 3/3  75  50 +10 Rock +10 Mine +5 Dragon's warmth
Tree House    22,0 3/3  90  50 +10 Forest +10 Water +10 Garden +5 Neighbours +5 Dragon's warmth
Burrow        22,4 4/4  90  50 +10 Orchard +10 Garden +10 Inn +5 Neighbours +5 Dragon's warmth
Tree House    0,3 3/3  80  50 +10 Forest +10 Garden +5 Neighbours +5 Dragon's warmth
Burrow        23,3 4/4  80  50 +10 Orchard +10 Garden +5 Neighbours +5 Dragon's warmth
Burrow        3,4 4/4  80  50 +10 Orchard +10 Garden +5 Neighbours +5 Dragon's warmth
day 39 complete=true pop 60 food 75 harmony 84.67 neighbours 16 wood 6 stone 98
goals: pop=60/58✓ households=5/5✓ dragon=85/70✓ green=6/6✓ neighbours=16/15✓ harmony=84.67/82✓
```

