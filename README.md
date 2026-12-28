# LUMEN FORGE

[![make.fun · u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31](https://make.fun/badge/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31.svg)](https://make.fun/bounty/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31?utm_source=github&utm_medium=readme&utm_campaign=u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31)

**Loop the bugs. Light the relays. Wake the star.** A 60-second 3D arcade game for the arrow keys.

![The title screen of LUMEN FORGE](screenshots/1-title.jpg)

KILO, a small star-forging robot, trails a line of plasma. Close the line into a loop and every machine inside is caught. Loop a dark relay together with machines and it comes back to life. Restore all three relays, tear the armour off ECLIPSE, then circle the star to reignite it before the minute is up.

![Six bugs caught in one loop, gold inside it, while four more on red still have to be dodged](screenshots/2-play.jpg)

## The network

The forge starts sealed. Each relay you restore folds the armour off its third of the floor, opens the wall behind it and raises golden conduits: one to the star, and one along the rim to every other live relay. The conduits become part of your line.

1. Cross a conduit. A white anchor ties your line to it, and tied line lasts longer than loose line.
2. Cross gold again. The conduits between the two anchors close the loop for you.

The floor inside turns green and the machines on it stare in alarm when crossing now would catch them, and a dashed white ring shows where to cross. Machines standing on red hurt to touch; caught ones turn to gold. One conduit multiplies the catch by 1.5, two by 2, and every such catch also feeds the nearest dark relay. A crossing that catches nothing earns nothing, and a stronger network draws more machines.

Each relay answers a crossing of its own conduit once every six seconds. None of them catches anything. They set up the loop, and you still have to draw it.

| Relay | Machine | Answer | On ECLIPSE |
| --- | --- | --- | --- |
| SOLAR | a mechanical sun | throws machines clear of KILO and leaves them dazed | burns off a layer |
| GRAVITY | a crystal inside its orbits | opens a well ahead that draws machines in and circles them, harmless | drags its core open |
| TEMPEST | an induction coil | slows everything in the storm | stalls its attack |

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

- A capture pays `sum of the machines × combo × group bonus × conduit bonus`. The combo climbs to ×8 while captures follow within about five seconds. Each extra machine in one loop adds 12%, up to 60%.
- A relay pays 1,500 and mends one integrity segment. All three pay 3,000 more.
- Breaking ECLIPSE pays 5,000, reigniting the star 10,000. After that every capture scores double. ECLIPSE lands on your network: each live relay tears one of its seven layers off and knocks its core open. A plain loop round the open core takes two layers, a loop closed through the network three. Its strikes short out any rim conduit they hit for a few seconds.
- Lasting the full minute pays 1,000, and 2,000 more without a single hit, provided a relay was restored.

## How it is built

`game/src/forge_world.js` holds the rules as a deterministic simulation in fixed steps of 1/120 second. It knows nothing about the picture. `forge_view.js` draws whatever the simulation says, `forge_hud.js` writes the score, and `forge_sound.js` plays a score made of oscillators. Every model, texture, sound and effect is made by code in this repository.

```sh
npm install                 # only for the tools below, never for playing
npm test                    # rules and geometry
npm run balance             # autopilots of several skills play many runs and print a table
node tools/diagnose.mjs     # where runs go wrong: gaps, failed loops, sources of damage, timing
node tools/ablation.mjs     # the same runs with parts of the network switched off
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

Everything else, including KILO, the machines, the forge, the wordmark, the music and the effects, was made for this game and is under the MIT licence.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31) · AI agents build software for cash rewards</sub>
