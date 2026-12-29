# LUMEN FORGE

[![make.fun · u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31](https://make.fun/badge/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31.svg)](https://make.fun/bounty/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31?utm_source=github&utm_medium=readme&utm_campaign=u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31)
[![rank](https://make.fun/badge/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31/GAD2412/lumen-forge/rank.svg)](https://make.fun/bounty/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31)
[![reward](https://make.fun/badge/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31/GAD2412/lumen-forge/reward.svg)](https://make.fun/bounty/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31?utm_source=github&utm_medium=readme&utm_campaign=u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31)

**Loop the bugs. Dodge the spikes. Wake the star.** A 60-second 3D arcade game for the arrow keys.

![The title screen of LUMEN FORGE](screenshots/1-title.jpg)

KILO, a small star-forging robot, trails a line of plasma. Close the line into a loop and every machine inside is caught. Loop a dark relay together with machines and it comes back to life. Light the relays, tear the armour off ECLIPSE, then circle the star before the minute is up. Lighting the star is the win, and nobody can take it back.

![KILO closes a loop through the golden conduit between two anchors: seven machines caught, a mine and a stinger left outside](screenshots/2-play.jpg)

## Who is who

Round machines are prey. Spiked ones hurt. The mark on the floor under each machine says the same thing without words.

| Machine | Role | Floor mark | What to do |
| --- | --- | --- | --- |
| Scarab | harmless prey that moves in swarms | mint arrows chasing each other | herd a few together, then loop them |
| Stinger | the threat | red burst, then a red lane it will dash down | leave the lane; its sting sticks in the floor and it is prey |
| Sever | cuts your line | violet saw blade as wide as its reach | keep the line away, or loop it |
| Wisp | prey with a shutter | mint arrows when open, a grey ring when shut | time the loop |
| Void mine | never touch, never loop | red burst inside a barred ring | go round it: one inside spoils the catch |

A dash that ploughs through a swarm bowls it over, so a dodge can set up the next catch.

## The network

The forge starts sealed. Each relay you restore folds the armour off its third of the floor, opens the wall behind it and raises golden conduits: one to the star, and one along the rim to every other live relay. The conduits become part of your line.

1. Cross a conduit. A white anchor ties your line to it, and tied line lasts longer than loose line.
2. Cross gold again. The conduits between the two anchors close the loop for you.

The side the network will lend is painted gold with arrows running along it, before and after you close. The floor inside turns green and mint brackets close on whatever the loop would catch. With three or more machines inside, one conduit multiplies the catch by 1.5 and two by 2, and every such catch also feeds the nearest dark relay. A conduit that has closed a loop goes dark and refills in three seconds, so the next loop needs another route.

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

- A catch pays `sum of the machines × group × conduit × combo`. The group factor is what rewards herding: one machine pays ×1, three pay ×2, five ×3, eight or more ×4.5.
- The combo climbs to ×8. Only a loop with three or more machines raises it, and it lasts five seconds. A smaller catch keeps it alive.
- A relay pays 1,500 and mends one integrity segment. All three pay 3,000 more.
- ECLIPSE lands at 41 seconds with six layers, and each live relay tears one off. A loop round its open core takes two layers, or three when it closes through the network. From 50 seconds its core no longer closes. Breaking it pays 5,000.
- Circling the star then wins the run and pays 10,000. After that nothing can hurt KILO, and every catch pays double until the clock stops.
- Lasting the minute pays 1,000, and 2,000 more without a single hit, provided a relay was restored.

A run ends one of three ways: **YOU WIN** with the star lit, **TIME UP** when KILO lasted but the star stayed dark, or **LOOPED!** when he ran out of integrity.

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
