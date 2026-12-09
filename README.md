<div align="center">

# TACTICAL.OS

**A self-running hex tactics simulator, built by a game designer to test combat design in the browser.**

**English** · [繁體中文](README.zh-TW.md)

[![Play Online](https://img.shields.io/badge/Play-GitHub%20Pages-2ea44f?logo=github&logoColor=white)](https://avalon-ash.github.io/Group-Battler-FFT-Final/)

![A battle in the forest biome](docs/readme/hero.jpg)

</div>

## What it is

TACTICAL.OS is a 5v5 hex-grid auto-battler that runs entirely in the browser. It was made so a designer can build a battlefield, change numbers, watch the AI fight, and check the result against the design, without waiting for engineering time.

It opens straight into a showcase battle. No install, no account, no backend.

**[Play it here](https://avalon-ash.github.io/Group-Battler-FFT-Final/)** (desktop or phone).

<div align="center">

<img src="docs/readme/battle-ice.jpg" alt="A battle in the ice biome" width="64%"> <img src="docs/readme/phone-1.jpg" alt="Phone, portrait" width="17%"> <img src="docs/readme/phone-2.jpg" alt="Phone, portrait" width="17%">

</div>

## What you can do

| Mode | What happens |
| :-- | :-- |
| **Showcase** | Starts on load. Two AI teams fight on a generated map while an automatic director picks the lead unit and frames the shot. |
| **PLAY** | Pick a class and four skills, then control one hero while allies and enemies run on AI. Time slows down while you aim a skill. |
| **Battle royale** | The map collapses from the edge inward. Units standing on a falling tile drop out. Supports three or more factions. |
| **Replay** | Every match records its starting snapshot, seed, and orders. Replay it, save it to a file, or load one with `?replay=<name>`. |

## Design tools

- **Map editor**: place units and obstacles, set map size and hex orientation, start or reset the fight.
- **Unit inspector**: edit HP, MP, speed, class, and the four skill slots of any unit.
- **Skill database**: edit any skill live. Changes apply to the next battle with no rebuild.
- **Behavior tree viewer**: see a unit's current AI mode, why it switched, and which nodes are running.
- **Battle log**: filter every event by time, type, and unit.
- **Playback speed**: slow motion up to 4× speed.
- **Director monitor and VFX map**: see who the director is following, and browse every baked effect part.

## Classes and skills

There are **170 skills**: two factions × five classes, each with basic, active, ultimate, and mobility skills. Every unit carries four.

| Class | Role | Signature mechanics |
| :-- | :-- | :-- |
| TANK | Front line | Taunt, shield, reflect, stun, hook |
| WARRIOR | Melee damage | Execute, armor break, lifesteal, dash |
| RANGER | Ranged damage | Traps, hazard zones, pierce, slow, blind |
| MAGE | Burst magic | Area skills, chain bounce, swap, fear, polymorph |
| SUPPORT | Healing | Heal, shield, invulnerability, dispel |

Skills are lists of actions fired at four moments (cast, impact, each hit, end), with 19 status effects and 9 elements.

## Tech

| Layer | Stack |
| :-- | :-- |
| App | React 19, TypeScript, Vite |
| Rendering | Custom 2.5D isometric renderer on Canvas 2D, with a WebGL2 lighting and post-processing pass on top |
| Effects | Procedural hex "parts" baked to sprites, then drawn with plain `drawImage` |
| Art | Units and props pre-rendered from KayKit and Kenney models (CC0 / CC-BY, see [CREDITS.md](CREDITS.md)) |
| Audio | Web Audio |
| Tests | Vitest, Playwright UI tests, pixel-fidelity and performance guards |
| Deploy | GitHub Pages |

The world renders in full 3D (three.js) by default; `?r3d=0` (or the DISPLAY window) switches to the 2.5D Canvas renderer, and 3D falls back to 2.5D automatically when WebGL2 is unavailable. Both renderers ship side by side.

## Run it locally

```bash
npm install
npm run dev      # http://localhost:3000
npm run lint     # type check
npm test         # unit tests
npm run build    # production build in dist/
```

URL flags: `?perf` shows the performance HUD, `?mute` turns audio off.

## Architecture in brief

- **One source of truth.** Unit state lives in `Agent` as plain data. Rendering and UI read it; the UI writes only through `UICommandSystem`.
- **One writer per field.** Each state field is owned by one system. To change another system's state, call its API.
- **One coordinate protocol.** `engine/renderers/RenderSpec.ts` defines layer order, sort keys, and anchor points for everything drawn.
- **Director and camera are separate.** One decides who to frame, the other moves smoothly.

Decisions are recorded in [`docs/adr/`](docs/adr/README.md).

## How it was built

A game designer directs the project and AI agents write the code. The designer defines the data structures and system boundaries, agents implement them, and the simulator is the test of whether the combat feels right. The rules the agents work under are in [`AGENTS.md`](AGENTS.md) and [`CLAUDE.md`](CLAUDE.md).

<div align="center">
<sub>Designed & Directed by Avalon-Ash</sub>
</div>
