# Sim Shire — progress

## Request (as typed)

/gg:gamegen I want a game called Sim Shire that harkens to games like SimCity or Civ but in which you're building a shire evocing The Hobbit and such. Your goal is to build a large, peaceful settlement in which lots of different fantasy races live together. there are elements of balancing different desires and tensions to avoid conflict and maximize communal happiness and chill. Levels get harder by having you try to have a wider range of fantasy creates/races live together. even monsters/dragons should be able to live peacfull if it's all well arranged. You get food, build houses, commmunity structures, bridges, orchads, whatever, and in the final level you win by including every face/creature in one large happy community and they come together for a party with fireworks and such. it's friendly fun.

## Requests

- (2026-11-13, run for the owner) `/gamegen --feedback on --publish --no-confirm`
- (2026-12-08) `/gamegen:gamegen --fix all --publish --no-confirm --out simshire` — #1 House popup has icon/title overlap; #2 Hard to tell what people want; #3 Map too tight; #4 Star ratings are meh; #5 Save/load; #6 More levels? (a question: left for the owner); #7 Heart goal "outlines" never go away; #8 "The people are gathering" is confusing; #9 "Food" is a weird category title; #10 "Inn" should have wider range (https://github.com/zeveck/simshire/issues)
- (2026-12-11) `--gamepad` (the owner: "Do --gamepad everywhere")

## Settings

- Platform: both (desktop + phone, landscape)
- Target: web
- Scope: medium
- Budget: $20
- Review rounds: 2
- Folder: gg-test2 (was empty)
- Saves: many (from #5)
- Gamepad: yes
- Walkthrough: https://synapticnoise.com/plans/sim-shire/walkthrough/
- Trailer: https://synapticnoise.com/plans/sim-shire/trailer/
- Feedback: on ("Report a bug" on the title and pause menus; shortcut Ctrl+Shift+F; F alone is the speed key)

## Available

- OpenAI key ok (imagegen2, anim8gen)
- Gemini key ok (nanogen)
- ElevenLabs key ok — plan: PAID (mp3_44100_128 worked) → no credit line needed
- Python3 + Pillow (installed this run), node, playwright-cli ok
- Not a git repo (no commits)

## Phases

- [x] Preflight
- [x] 1 Brief — BRIEF.md written
- [x] 2 Design — 5 levels, 6 folk, ~40 images, 5 songs, ~15 sfx
- [x] 3 Design review — 2 rounds, converged (see REVIEW_LOG.md)
- [x] 4 Assets — all done, ~$6.17 of $20 (see ASSETS.md)
- [x] 5 Build — all modules done; icons, manifest, sw; pond corners polished
- [x] 6 Play-test — all 5 levels replayed by real clicks (desktop 1280x720) and taps (iPhone 15 734x343); hunger 4→3→4; keyboard, mute, pause, blur, save/continue, portrait overlay, offline all OK; no console errors
- [x] 7 Final review — no must-fix; ~20 fixes applied; all levels re-verified
- [x] 8 Wrap up — social card, README, Pages workflow; served at http://localhost:1937
- [x] Change (2026-11-13): `--feedback on` — gh-feedback bundled in game/vendor, "Report a bug" on the title and pause menus (mouse, touch, and keyboard: arrows/Tab move a focus ring, Enter picks), Ctrl+Shift+L, keys with Ctrl/Cmd held ignored; play-tested at 1280x720, 800x600, iPhone 15 sideways and upright; all 5 solutions replayed with 0 report opens
- [x] Change (2026-11-14): Report a bug: updated to the fixed form (gh-feedback 2026.11.14), and the shortcut is now Ctrl+Shift+F

## Change 1 (2026-12-08): issues #1–#5, #7–#10

- [x] Design change: design/CHANGE_1.md; one review round (Player, Builder), all must-fix resolved (REVIEW_LOG.md)
- [x] Build: d5a5ff8 camera/zoom, 2778c8f five bigger valleys (22x13 to 30x17) each proved by two independent layouts (verify.mjs: All checks passed), 7a0899a save slots (Saves: many), a2d51d8 cards/Would like/tabs/harmony toggle/gathering/no stars, 647b61d play-test fixes; every layout played to its level-complete card at 1280x720 (clicks) and 852x393 (taps), no console errors. No goal lowered. A level now completes on the 4th goal-met day-end in a row (the countdown shows 3 more days).
- [x] Final review: bug hunter (1 must-fix: ctrl+wheel zoom flip-flop; should: glide vs pan) and playtester (no must-fix; 4 should + nice) — fixed in c80e8ca, 7f572c6, 795b1f9
- [x] Polish pass: no must-fix; 8 should + nice fixed in 7e05b87 (real lantern, cards sized to content, Inn label, intro layout, full names, overview outlines, banner wrap, folk book, level select Play pill, red-preview reason toast); README pictures retaken from the new game. Not re-run: first-load filmstrip, offline check.
- [x] README updated (Work/Places, panning and zoom, Would like, saves, no stars, the fix request); pages.yml moved to the two-job template. Published; issues #1–#5 and #7–#10 closed by the push. #6 (a question) left for the owner.
Budget for this change: $20 (no new art planned).

## Change 2 (2026-12-11): `--gamepad`

- [x] Design: the Controller table in GAME_DESIGN.md (a tile cursor on the left stick; the tool column as a build menu on square; L1/R1 step through the buildings)
- [x] Build: game/src/gamepad.js (reading one, button shapes) and game/src/padplay.js (what each button does); small hooks in main.js, draw.js, data.js
- [x] Play-test with the pretend controller, desktop 1280x720 and phone 852x393: every screen; levels 1 and 5 from their recorded solutions by controller, to the next valley and to the party; PlayStation, Xbox and Nintendo names; unplugged; switching to mouse, keys and touch. Without a controller, the same frames pixel for pixel as before (mouse and keyboard, and touch), except "or button" in the title's sound note.
- [x] Published 2026-12-11.

## Fix (2026-12-12): issue #11, then publish

- `/gamegen --fix #11 #12 --publish --no-confirm` (2026-12-12) — #11: Keyboard: with nothing picked, the map cursor is invisible (https://github.com/zeveck/simshire/issues/11); #12: The walkthrough (and likely the trailer) show the game from before the 2026-12-08 changes (https://github.com/zeveck/simshire/issues/12). #6 ("More levels?") left for now, as the owner asked.
- [x] #11 the arrow-key cursor gets the controller's corner marks (padplay.js cornerMarks/drawKeyCursor) when no building is picked, and in the overview (which draws no preview); a valley starting clears it. Checked in play: valley 1 at 1280x720, arrows with nothing picked show the marks; picking the Burrow shows its preview instead; Escape brings the marks back; a mouse move clears them; valley 5's overview shows them and Enter zooms in on that tile. Fresh review: two findings (the overview), both fixed. Drawing only: no replays.
- [x] #12 walkthrough and trailer remade from the current game: a whole new run from New Game through all five valleys and the party at 1280x720, by mouse on the recorded routes (level-N-a; every valley matched its recorded day, folk and harmony; no console errors), with one mistake on purpose (a burrow by the woodcutter in Green Hollow: grumpy card, a wish, then the spade). Walkthrough: 7 chapters, 52 pictures (title with Load, bigger valleys with zoom and the overview, Would like, goals and heart outlines, pause menu, Folk book, Save as new and the Load list; no stars), checked at desktop and phone sizes. Trailer: 49 s from real play of valleys 1 to 3 and the first bridge of Fenmarsh Crossing, title theme under it, ending on the share picture; its page is built as before. Published to the gallery, old pictures removed: https://synapticnoise.com/plans/sim-shire/walkthrough/ and https://synapticnoise.com/plans/sim-shire/trailer/
- [x] Change (2026-12-27): "Report a bug" files reports itself through the shared report server, with the screenshot, Speak and the controller in the form, on gamegen's report.js. Holding Create for a second opens it from anywhere; a tap still changes the speed, now as it's let go. The controller in use is the one being pressed, not the first listed.
