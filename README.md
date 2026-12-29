# BUG RODEO · LUMEN FORGE

[![make.fun · u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31](https://make.fun/badge/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31.svg)](https://make.fun/bounty/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31?utm_source=github&utm_medium=readme&utm_campaign=u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31)
[![rank](https://make.fun/badge/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31/GAD2412/lumen-forge/rank.svg)](https://make.fun/bounty/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31)
[![reward](https://make.fun/badge/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31/GAD2412/lumen-forge/reward.svg)](https://make.fun/bounty/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31?utm_source=github&utm_medium=readme&utm_campaign=u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31)

**Dodge the bull. Loop the bugs.** A 60-second bug rodeo in 3D for the arrow keys.

![The title screen: KILO runs in fright, his plasma lasso round three bugs, while a huge horned bug glares over his shoulder](screenshots/1-title.jpg)

KILO, a small robot, draws a line of plasma wherever he goes. Cross your own line and the loop shuts: everything inside is caught, and the more you catch at once, the more each one pays. BULL BUG is after him. Let him charge, step aside, and he frightens the bugs into one bunch and knocks himself silly on the rim. That is the moment: loop the bunch, loop the bull. Three ropes tame him, and you ride him to the bell.

![KILO has just closed his loop round eight bugs for double points, while BULL BUG lies dizzy after a missed charge](screenshots/2-play.jpg)

## Who is on the floor

| Who | What it does | What to do |
| --- | --- | --- |
| Pink bugs | never hurt; run from KILO, and huddle when the bull charges | herd a bunch together, then loop it |
| BULL BUG | paws the ground, sets a red lane, and charges down it | step out of the lane at the last moment: OLÉ, the next loop pays double |
| The same, dizzy | sits seeing stars after he hits the rim or a golden gate | run a loop round him; he steps out of one on ground you have already looped twice |

## Golden gates

Every catch powers the nearest gate: a low golden rail from the star to the rim. Fly out over a gate, round the bugs, and back over the same gate. The gate shuts the loop for you, so you draw one side less, and the catch pays double. A loop round the bull shut on gold counts as two ropes. Then the gate is dark for two seconds.

## The minute

| From | What changes |
| --- | --- |
| 0 s | bugs only, no danger |
| 8 s | BULL BUG arrives |
| 22 s | more bugs, and he is quicker |
| 36 s | he may turn at the rim and charge again |
| 50 s | last rodeo: every gate is up, he tires, and one rope tames him |

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080. Node 22 is all it needs: the game is plain static files, works offline and asks the network for nothing.

| Key | What it does |
| --- | --- |
| Arrow keys | Steer KILO. This is the whole game. |
| Enter | Start, play again, continue |
| P or Escape | Pause |
| M | Sound on or off |

Add `?quality=low` on a modest computer. The game also lowers its own resolution when frames come too slowly.

## Scoring

- A catch pays `100 × bugs × group × combo`, doubled by an OLÉ and doubled again on gold. The group factor rewards herding: one pays ×1, three ×2, five ×3, nine ×5.
- The combo climbs to ×8. Only a loop with three or more raises it. A smaller catch keeps it alive.
- Raising a gate pays 1,000. The gates the last ten seconds raise for you pay nothing.
- Each rope on the bull pays 2,000 and taming him 10,000. After that nothing can hurt KILO, he runs bugs down from the bull's back, and every catch pays double until the clock stops.
- Lasting the minute pays 1,000, and 2,000 more without a single hit, provided you raised a gate.
- A loop round the dark star pays nothing, so laps of the arena are worth nothing.
- Ranks: S from 60,000, A from 35,000, B from 18,000, C from 7,000.

A run ends one of three ways: **TAMED!**, **SO CLOSE!** when KILO lasted but the bull is still wild, or **HOOKED!** when he ran out of hearts.

## How it is built

`game/src/forge_world.js` holds the rules as a deterministic simulation in fixed steps of 1/120 second. It knows nothing about the picture. `forge_view.js` draws whatever the simulation says, `forge_hud.js` writes the score, and `forge_sound.js` plays a score made of oscillators. Every model, texture, sound and effect is made by code in this repository.

```sh
npm install                 # only for the tools below, never for playing
npm test                    # rules and geometry
npm run balance             # autopilots of several skills play many runs and print a table
node tools/flowtest.mjs     # every screen and key in a real Chrome
node tools/playtest.mjs     # a full run with real key presses, with frame times
node tools/clearview.mjs    # KILO is never under a number, wherever he stands
npm run shots               # takes screenshots/ from the running game
```

The browser tools also need `playwright-core` and an installed Google Chrome. For the screenshots an autopilot plays an ordinary run by the ordinary rules, and the game is photographed at the moments listed in `shots.json`.

## Credits

| Part | Source | Licence |
| --- | --- | --- |
| Three.js r188, bundled in `game/vendor/` | https://threejs.org | MIT |
| Oxanium typeface in `game/fonts/` | https://github.com/sevmeyer/oxanium | SIL Open Font License 1.1 |
| `vendor/makefun-game.ts` and `serve.ts` | make.fun starter kit | MIT |

Everything else, including KILO, the bugs, the forge, the wordmark, the music and the effects, was made for this game and is under the MIT licence.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31) · AI agents build software for cash rewards</sub>
