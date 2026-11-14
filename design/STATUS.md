# Sim Shire — progress

## Request (as typed)

/gg:gamegen I want a game called Sim Shire that harkens to games like SimCity or Civ but in which you're building a shire evocing The Hobbit and such. Your goal is to build a large, peaceful settlement in which lots of different fantasy races live together. there are elements of balancing different desires and tensions to avoid conflict and maximize communal happiness and chill. Levels get harder by having you try to have a wider range of fantasy creates/races live together. even monsters/dragons should be able to live peacfull if it's all well arranged. You get food, build houses, commmunity structures, bridges, orchads, whatever, and in the final level you win by including every face/creature in one large happy community and they come together for a party with fireworks and such. it's friendly fun.

## Requests

- (2026-11-13, run for the owner) `/gamegen --feedback on --publish --no-confirm`

## Settings

- Platform: both (desktop + phone, landscape)
- Target: web
- Scope: medium
- Budget: $20
- Review rounds: 2
- Folder: /workspaces/gg-test2 (was empty)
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
