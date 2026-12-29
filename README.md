# LUMEN FORGE

[![make.fun · u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31](https://make.fun/badge/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31.svg)](https://make.fun/bounty/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31?utm_source=github&utm_medium=readme&utm_campaign=u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31)
[![rank](https://make.fun/badge/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31/GAD2412/lumen-forge/rank.svg)](https://make.fun/bounty/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31)
[![reward](https://make.fun/badge/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31/GAD2412/lumen-forge/reward.svg)](https://make.fun/bounty/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31?utm_source=github&utm_medium=readme&utm_campaign=u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31)

**Loop the bugs. Dodge the danger. Power the star.** A 60-second bug rodeo in 3D for the arrow keys.

![The title screen: KILO rides a giant screaming bug while a stinger flies at him](screenshots/1-title.jpg)

KILO, a small star-forging robot, trails a line of light. Close it round the bugs and they are caught, and the more you catch at once, the more each one pays. Every catch powers a golden gate. Raise all three, break ECLIPSE, then circle the star before the minute is up.

![KILO about to close a loop round a herd of bugs, with a stinger on the floor](screenshots/2-play.jpg)

## What is on the floor

| Who | What it does | What to do |
| --- | --- | --- |
| Pink bugs | never hurt; graze in herds and run from KILO together | drive a herd together, then loop it |
| Golden bug | fast, worth five, gone in nine seconds | drop everything |
| Stinger | the one danger: a red star under it, then a red lane it dashes down | leave the lane; its sting sticks in the floor and it is easy prey |
| ECLIPSE | lands at 40 seconds and marks the floor red before it strikes | leave the red; loop it while its core is open |

A stinger that dashes through a herd bowls it over, so a dodge can set up the next catch.

## Golden gates

Four bugs raise a gate: a low golden rail from the star to the rim. Fly out over a gate, round the bugs, and back over the same gate. The gate closes the loop for you, so you draw one side less, your line lasts longer and the catch pays double. Then the gate is dark for two seconds.

## The minute

| From | Level | What changes |
| --- | --- | --- |
| 0 s | First light | one sleepy herd, no danger |
| 12 s | Stampede | bigger herds, the first stinger |
| 27 s | Full swarm | the herds grow again and run faster |
| 40 s | ECLIPSE | every gate you raised tears a layer off it as it lands |
| 50 s | OVERDRIVE | all three gates stand and turn, ECLIPSE's core stays bare, it strikes without rest, and every catch pays double |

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

- A catch pays `sum of the bugs × group × gold × combo`. A bug is worth 100, a stinger 300, a golden bug 500. The group factor rewards herding: one pays ×1, three ×2, five ×3, nine ×5.
- The combo climbs to ×8. Only a loop with three or more raises it, and it lasts four seconds. A smaller catch keeps it alive.
- A gate pays 1,500 and mends one heart. The gates OVERDRIVE raises for you pay nothing.
- ECLIPSE has six layers. A loop round its open core takes two, or three when it closes on gold. Breaking it pays 5,000.
- Circling the star then wins the run and pays 10,000. After that nothing can hurt KILO, and every catch pays double until the clock stops.
- Lasting the minute pays 1,000, and 2,000 more without a single hit, provided you raised a gate.
- Ranks: S from 60,000, A from 35,000, B from 18,000, C from 7,000.

A run ends one of three ways: **YOU WIN** with the star lit, **TIME UP** when KILO lasted but the star stayed dark, or **LOOPED!** when he ran out of hearts.

## How it is built

`game/src/forge_world.js` holds the rules as a deterministic simulation in fixed steps of 1/120 second. It knows nothing about the picture. `forge_view.js` draws whatever the simulation says, `forge_hud.js` writes the score, and `forge_sound.js` plays a score made of oscillators. Every model, texture, sound and effect is made by code in this repository.

```sh
npm install                 # only for the tools below, never for playing
npm test                    # rules and geometry
npm run balance             # autopilots of several skills play many runs and print a table
node tools/flowtest.mjs     # every screen and key in a real Chrome
node tools/playtest.mjs     # a full run with real key presses, with frame times
npm run shots               # takes screenshots/ from the running game
```

The three browser tools also need `playwright-core` and an installed Google Chrome. For the screenshots an autopilot plays an ordinary run by the ordinary rules, and the game is photographed at the moments listed in `shots.json`.

## Credits

| Part | Source | Licence |
| --- | --- | --- |
| Three.js r188, bundled in `game/vendor/` | https://threejs.org | MIT |
| Oxanium typeface in `game/fonts/` | https://github.com/sevmeyer/oxanium | SIL Open Font License 1.1 |
| `vendor/makefun-game.ts` and `serve.ts` | make.fun starter kit | MIT |

Everything else, including KILO, the bugs, the forge, the wordmark, the music and the effects, was made for this game and is under the MIT licence.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31) · AI agents build software for cash rewards</sub>
