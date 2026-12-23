<div align="center">

# TACTICAL.OS

**A self-running hex tactics simulator in the browser, built by a game designer to test combat design.**

**English** · [繁體中文](README.zh-TW.md)

[![Open it online](https://img.shields.io/badge/Open-GitHub%20Pages-2ea44f?logo=github&logoColor=white)](https://avalon-ash.github.io/Group-Battler-FFT-Final/)

![A battle in the forest](docs/readme/hero.jpg)

</div>

## What it is

TACTICAL.OS is a combat engine for a hex-grid auto-battler. Set up a battlefield, change the numbers, let two AI teams fight, and see whether the result matches the design.

It runs entirely in the browser: no install, no account, no backend. Open it and a showcase battle is already playing.

**[Open it here](https://avalon-ash.github.io/Group-Battler-FFT-Final/)** on a desktop or a phone. It needs a browser with WebGL 2.

<div align="center">

<img src="docs/readme/battle-ice.jpg" alt="A battle on the ice field" width="64%"> <img src="docs/readme/phone-1.jpg" alt="Phone, portrait" width="17%"> <img src="docs/readme/phone-2.jpg" alt="Phone, portrait" width="17%">

</div>

## Modes

| Mode | What happens |
| :-- | :-- |
| **Showcase** | Starts on load. AI teams fight on a generated map, as two sides or a battle royale, while an automatic director picks the lead unit and frames the shot. |
| **Editor** | It opens with a line-up already dealt; clear the board to place your own. Place units and obstacles, choose the terrain and hex orientation, then start. |
| **PLAY** | Pick a class and four skills and control one hero; everyone else runs on AI. It is there to check that the same fight works from a player's seat. |
| **Shrinking zone** | A rule that is on by default and can be switched off: the map collapses from the edge inward, and units standing on a falling tile drop out. With three or more teams it becomes a battle royale. |
| **Replay** | Every match records its starting snapshot, seed, and orders. The editor's result screen can play it again or save it to a file, and the menu loads a saved file. |

## Tools for the designer

- **Unit inspector**: change the HP, MP, class, body type, and four skill slots of any unit.
- **Skill database**: edit any skill and the running battle uses it at once. New battlefields keep the change; restarting the same battle goes back to the numbers it started with.
- **Behavior tree viewer**: see a unit's current AI mode, why it switched, and which nodes are running.
- **Combat log**: every event with its time, filtered by type and side, with JSON export.
- **Playback**: pause, or run at 0.1× to 5× speed.

## Classes and skills

There are **170 skills**: two factions × five classes, each with basic, active, ultimate, and mobility skills. Every unit carries four.

| Class | Role | Signature mechanics |
| :-- | :-- | :-- |
| TANK | Front line | Taunt, shield, reflect, stun, hook |
| WARRIOR | Melee damage | Execute, armor break, lifesteal, dash |
| RANGER | Ranged damage | Traps, hazard zones, pierce, slow, blind |
| MAGE | Burst magic | Area skills, chain bounce, swap, fear, polymorph |
| SUPPORT | Healing | Heal, shield, invulnerability, dispel |

A skill is a list of actions fired at four moments: cast, impact, each hit, and end. There are 9 elements and 17 kinds of status effect.

## Tech

| Layer | What it uses |
| :-- | :-- |
| App | React 19, TypeScript, Vite |
| Rendering | three.js: five terrains with their own light and weather, shadows, ambient occlusion, bloom, and color grading |
| Units | 20 characters drawn as concept sheets, turned into meshes, painted from the drawings, and skinned in Blender |
| Effects | Most ultimates and some of the other skills run live on the GPU; the rest is mostly procedural parts, baked the first time they are needed and cached |
| Simulation | Plain-data units and seeded randomness, so a replay gives the same fight every time |
| Tests | Vitest, Playwright UI tests, a pixel comparison of the 3D scene, and a balance fingerprint over 180 simulated battles |
| Deploy | GitHub Pages |

Everything borrowed is listed in [CREDITS.md](CREDITS.md).

## Run it locally

```bash
npm install
npm run dev        # http://localhost:3000
npm run lint       # type check
npm run test:fast  # unit tests
npm run build      # production build in dist/
```

Needs Node 22 (22.12 or later) or 24. The full `npm test` also needs Windows and Microsoft Edge.

URL flags: `?perf` shows the performance HUD, `?mute` turns audio off.

## Architecture in brief

- **One source of truth.** Unit state lives in `Agent` as plain data. Rendering and UI read it; the UI writes only through `UICommandSystem`.
- **One writer per field.** Each state field is owned by one system. To change another system's state, call its API.
- **One coordinate protocol.** `engine/renderers/RenderSpec.ts` defines layer order, sort keys, and anchor points for everything drawn.
- **Director and camera are separate.** One decides who to frame, the other moves smoothly.

Decisions, including the ones that were later reversed, are recorded in [`docs/adr/`](docs/adr/README.md).

## How it was built

A game designer directs the project and AI agents write the code. The designer defines the data structures and system boundaries, agents implement them, and the simulator is the test of whether the combat feels right. The rules the agents work under are in [`AGENTS.md`](AGENTS.md).

## License

All rights reserved; see [LICENSE](LICENSE). Third-party assets and libraries keep their own licenses.

<div align="center">
<sub>Designed & Directed by Avalon-Ash</sub>
</div>
