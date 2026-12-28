<div align="center">

# TACTICAL.OS

### Two AI armies. 170 skills. An island that keeps falling into the clouds.

<a href="https://avalon-ash.github.io/Group-Battler-FFT-Final/"><img src="docs/readme/hero.webp" alt="A floating ice island drops its outer ring, then blood moons, a meteor, a giant red eye and a golden dome go off in three battles" width="100%"></a>

[![Watch a battle](https://img.shields.io/badge/▶_WATCH_A_BATTLE-5fd7e6?style=for-the-badge&labelColor=0d1117)](https://avalon-ash.github.io/Group-Battler-FFT-Final/)

**A browser sandbox for testing combat design: two AI teams fight, and you change the numbers while they do.**

No install, no account. Desktop or phone, with WebGL 2. Parts of the interface are in Traditional Chinese.

**English** · [繁體中文](README.zh-TW.md)

</div>

Open the page and a fight is already running. Every unit picks its own targets, decides when to spend its ultimate, and gets off ground that is about to fall. The camera watches the whole fight and pushes in for the big ultimates. The 3D is drawn live with three.js.

## 50 ultimates

<img src="docs/readme/ultimates.webp" alt="Six of the ultimates, side by side" width="100%">

<sub>Top row, the blue army (Lionheart): oath sword, stopped time, arcane vortex. Bottom row, the red army (Ashen Legion): meteor, blood moon, pillar of fire.</sub>

## The ground runs out

<img src="docs/readme/collapse.webp" alt="A forest island losing its outer rings while two teams fight on it" width="100%">

<sub>Sped up here. You can change the interval or switch it off.</sub>

By default the outer ring breaks away every ten seconds, taking anyone still standing on it. Put three or more teams on the island and it becomes a battle royale.

## Twenty fighters, two armies

<img src="docs/readme/cast.webp" alt="All twenty characters: Lionheart in blue on top, the Ashen Legion in red below" width="100%">

Tank, warrior, ranger, mage, support, with a man and a woman in each. Each one began as a character sheet, which was turned into a 3D model and then projected back onto that model as its texture.

## Change the rules mid-fight

<img src="docs/readme/editor.webp" alt="Editing an ultimate's numbers while the battle runs behind the window" width="100%">

Does a combat design hold up? Change a number while the battle is running and the next cast uses it.

- **Edit any skill.** Power, cast time, cost, cooldown, status effects.
- **See why it did that.** A unit's behavior tree shows what it is doing and which condition made it switch.
- **Run it again.** Save a match and replay it later: same seed, same orders, same fight.
- **Slow it down.** Anywhere from 0.1× to 5×, or paused.
- **Play it yourself.** Take control of one unit and see how the same fight feels from the inside.

All 170 skills share one format, from a basic swing to the blood moon: a list of actions triggered on cast, on impact, on each hit, and at the end. The battlefield is yours too: five terrains, your own obstacles, your own line-up.

## Built by a designer and AI agents

A game designer directs the project: sets the data structures and system boundaries, and judges the combat by watching it run. AI agents write the code. Two checks catch it when they break something:

- 180 seeded battles whose results must match the recorded ones exactly
- a pixel-by-pixel comparison of seven 3D scenes

The rules the agents work under are in [`AGENTS.md`](AGENTS.md). The 90-odd design decisions so far are [written down](docs/adr/README.md), including the ones that were later reversed.

## Under the hood

<details>
<summary><b>Classes</b></summary>

| Class | Role | Signature mechanics |
| :-- | :-- | :-- |
| TANK | Front line | Taunt, shield, reflect, stun, hook |
| WARRIOR | Melee damage | Execute, armor break, lifesteal, dash |
| RANGER | Ranged damage | Traps, hazard zones, pierce, slow, blind |
| MAGE | Burst magic | Area skills, chain bounce, swap, fear, polymorph |
| SUPPORT | Healing | Heal, shield, invulnerability, dispel |

Each class has basic, active, ultimate, and mobility skills in both armies. Every unit carries four. There are 9 elements and 17 kinds of status effect.

</details>

<details>
<summary><b>Tech</b></summary>

| Layer | What it uses |
| :-- | :-- |
| App | React 19, TypeScript, Vite |
| Rendering | three.js on WebGL 2: five terrains with their own light and weather, shadows, ambient occlusion, bloom, and color grading |
| Effects | Most ultimates and some of the other skills run live on the GPU; the rest is mostly procedural parts, baked the first time they are needed and cached |
| Units | Meshes made from the character sheets, painted from the drawings, and skinned in Blender |
| Simulation | Plain-data units and seeded randomness, so a replay gives the same fight every time |
| Tests | Vitest, Playwright UI tests, the 3D pixel comparison, and the 180-battle fingerprint |

</details>

<details>
<summary><b>How the code is organized</b></summary>

- **One source of truth.** Unit state lives in `Agent` as plain data. Rendering and UI read it; the UI writes only through `UICommandSystem`.
- **One writer per field.** Each state field is owned by one system. To change another system's state, call its API.
- **One coordinate protocol.** `engine/renderers/RenderSpec.ts` defines layer order, sort keys, and anchor points for everything drawn.
- **Director and camera are separate.** One decides what to frame, the other moves smoothly.

</details>

<details>
<summary><b>Run it locally</b></summary>

```bash
npm install
npm run dev        # http://localhost:3000
npm run lint       # type check
npm run test:fast  # unit tests
npm run build      # production build in dist/
```

Needs Node 22 (22.12 or later) or 24. The full `npm test` also needs Windows and Microsoft Edge.

URL flags: `?perf` shows the performance HUD, `?mute` turns audio off.

</details>

## Credits and license

Everything borrowed is listed in [CREDITS.md](CREDITS.md). The project itself is all rights reserved; see [LICENSE](LICENSE). Third-party assets and libraries keep their own licenses.

<div align="center">
<sub>Designed & Directed by Avalon-Ash</sub>
</div>
