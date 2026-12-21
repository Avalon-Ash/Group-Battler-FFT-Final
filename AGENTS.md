# AGENTS.md — TACTICAL.OS 實作代理合約
> **System**: TACTICAL.OS is a designer-driven 5v5 hex tactical combat simulation built with Vite, React 19, TypeScript, and HTML5 Canvas 2.5D isometric rendering.
> **Your role**: You are an implementation agent. You carry out the task prompt you were given (usually `docs/<NAME>_AGENT_PROMPT.md`). A main agent reviews your diff before anything reaches `main`. Follow this contract strictly. If your task prompt conflicts with this contract, stop and report the conflict instead of choosing.

---

## 1. Core Architectural Invariants (Non-Negotiable)

1. **Single Source of Truth (SSOT)**:
   - **Types**: `types.ts` is the master contract. VFX particle/decal schemas are in `types/VFXSchema.ts`. Check types here before implementing.
   - **Parameters**: `constants/*.ts` holds all physics, combat, color, and layout constants, one file per domain (`geometry`, `combat`, `palette`, `units`, `hud`, `terrain`, `vfx`, `ui`, `render`, `audio`). `constants.ts` only re-exports them: keep importing from `constants`, but add new constants to the matching domain file. Never hardcode numbers or colors in engine/renderer code.
   - **Unit appearance**: `data/units/appearance/` (`sprite.ts`, `bodyTypes.ts`, `selectSpriteFrame.ts`) defines sprite atlas mappings, body types, and frame selection consumed by `SpriteUnitRenderer`. Renderers only consume these profiles; they never define visual config or colors.
   - **Procedural VFX**: `data/vfx/materialConfig.ts` controls bake-time material parameters (terrain grain, obstacle weathering, pedestal tokens, hazard cracks); baked VFX part shapes live in `data/vfx/parts/partConfig.ts` (`VFX_PARTS`) with colours in `data/vfx/parts/vfxPalette.ts`.
   - **Agent entity**: `Agent` (`engine/core/Agent.ts`) is pure data. **Never add methods to `Agent`.** All logic lives in Systems.
   - **One writer per field**: each state field is written by exactly one system. Before writing a field, `git grep` for other writers. (A timer once had two writers — one adding, one subtracting — so it stayed at 0 and death animations never played.)
   - **No coupling — one rule, one place**: a concept's properties (material, state, setting, rule) are defined in exactly one table or module; everything else reads it. If the same judgement appears in two or more places, centralise it instead of branching on ids or strings in each place. This includes test and demo fixtures: names, models and values that can change are taken from the source table (e.g. a function that builds fixtures from config), not hardcoded in each test. Existing coupling you run into: report it, don't add another copy; decoupling is an architecture change that needs a proposal first.
   - **Animation derivation**: visual/animation states are derived at the end of each tick in `AnimationSystem` (`engine/presentation/`).
   - **Status effects**: all control / over-time effects live in `agent.effects` (fixed slots, `engine/core/Effects.ts`); their rules (polarity, hard CC, cleanses) are data in `data/status/effect_defs.ts`. Add an effect by adding a kind + def, not new `xxxTimer` fields (`tests/EffectFieldsRatchet.test.ts`).
   - **Visual fields**: `agent.view` (`visualStatus`, `hitFlashTimer`, `visualOffset`) is written only by presentation code and `engine/core/ViewCommands.ts` (`triggerHitFlash`, `triggerHitShake`); simulation code calls those commands.

2. **Facade and barrel files**:
   - **Facades** (public API / lifecycle orchestration): `engine/renderer.ts`, `engine/game.ts`, `engine/systems/grid.ts`, `engine/systems/map.ts`. Do not modify them unless the task explicitly changes a public signature or the tick order.
   - **Barrels** (`// [BARREL]` header, e.g. `engine/systems/combat.ts`, `movement.ts`, `engine/presentation/unit.ts`, `vfx.ts`, and `constants.ts`): re-exports only. Put code in the matching subdirectory (`engine/systems/combat/`, `constants/<domain>.ts`, etc.), never in the barrel.

2b. **Simulation / presentation boundary**:
   - Simulation = `engine/systems/**`, `engine/ai/**`, `engine/physics/**`, `engine/core/**`, `engine/events/**`, `engine/math/**`, `engine/types/**`. Presentation = `engine/presentation/**` (VFX, event visuals, unit submission, HUD, animation derivation, camera/director), `engine/renderers/**`, `engine/graphics/**`, `engine/renderer.ts`. `engine/game.ts` is the composition root.
   - **Simulation must never import presentation** (not even `import type`); `tests/LayerBoundary.test.ts` holds this at 0. Presentation may read simulation state but never write it.

3. **Event-driven communication**:
   - To change state that another system owns, call the API that field's owner exports (owners are listed in `engine/core/AgentOwnership.ts`); never write another system's fields directly. `engine.bus` (`EventBus`) is for notifications only: its subscribers are presentation, audio, UI and the composition layer. Simulation code must not subscribe to the bus (except `UI_COMMAND`), because replay fast-forward mutes it (`tests/SimBusListeners.test.ts`, ADR 0019, ADR 0027).
   - Create events with `createGameEvent` (`engine/events/GameEventPool.ts`; a plain factory, there is no object pool). Visual/game events pushed with `engine.pushEvent` are queued and dispatched at the end of the tick; `engine.bus` is the synchronous notification channel.

4. **Rendering technique is not restricted (ADR 0036, 2026-11-29)**:
   - Libraries, graphics API, 2D or 3D, real-time lighting, post-processing and shader effects are all allowed. What the project actually uses is decided by the architecture plan `docs/plans/render-arch.md` (ADR 0037: real-time 3D world on three.js with a WebGL2 baseline, built in `engine/render3d/`), not by individual tasks.
   - Two pipelines coexist permanently (ADR 0048, 0049). The 3D renderer is the default; the 2.5D renderer (Canvas 2D world plus the WebGL2 lighting pass in `engine/renderers/lighting/`, ADR 0029 to 0034) stays, selected by `?r3d=0`, the DISPLAY settings, or automatic fallback. They share simulation, UI and VFX, so a change to shared presentation must be verified on both. When a task edits the 2.5D renderer, its ADRs and `engine/renderers/RenderSpec.ts` still apply, and with the lighting pass off or WebGL2 unavailable the frame must equal the Canvas 2D path. They do not constrain the 3D renderer.
   - Display options (renderer, lighting, camera and effect toggles) are defined only in `constants/displayOptions.ts` and read through `engine/settings/DisplayOptions.ts`; do not read `URLSearchParams` or `localStorage` for them elsewhere. Measurement and e2e tools open pages through `tools/ui-e2e/lib/renderer-pin.mjs`, which pins 2.5D unless the URL names a renderer.
   - In the new renderer, import three.js only under `engine/render3d/` and build tools, and never upload a 2D canvas (or an `ImageBitmap` made from one) as a texture inside the render loop.

5. **Mutation gate**:
   - Combat and status changes go through their System pipelines.
   - *Deliberate exception*: ring-out / void fall (zone shrink) writes `hp = 0` and `banished` directly as a terrain outcome.
   - UI writes to the engine only through `UICommandSystem` (`engine/systems/ui/UICommandSystem.ts`, via `UI_COMMAND` events).
   - While a battle runs, a `GameCommand` is queued and applied at the start of the next tick, then logged with its tick number (`engine/core/CommandQueue.ts`); same seed + same log = same battle. Do not read engine state right after emitting a `GameCommand` during battle, and do not mutate simulation state outside a tick. `engine.tick(dt)` always gets the fixed step; time scale only changes how many ticks run per frame (`engine/core/FixedStep.ts`), so no system may read `timeScale` to change simulation results.
   - Match flow (`engine/systems/match/MatchFlowSystem.ts`): the composition layer (`hooks/useGameApp.ts`, `hooks/useGameLoop.ts`) calls its methods directly (`setShowcase`, `newBattlefield`, `update`); the flow itself changes the engine only by emitting `UI_COMMAND`. It derives its phase from engine state and must not subscribe to `engine.bus`. UI reads match state through `selectSessionView` / `selectBoardView`, never through React state mirrored from the engine.
   - Player control (contract G3): a unit's `controller` picks its mode graph (`AI_MODE_GRAPH` or `PLAYER_MODE_GRAPH` in `data/ai_profiles.ts`). Orders arrive only as `GameCommand`s (`ORDER_*`, `SET_CONTROLLER`); `UICommandSystem` validates them and hands them to `applyOrder` in `engine/systems/orders/OrderIntake.ts` (the single place that applies an order's interrupts), `engine/core/Orders.ts` is the only writer of `Agent.order`, and the order nodes in `engine/ai/BTRegistry.ts` execute them by calling the existing AI nodes. The tap-to-order rule lives in `engine/systems/ui/tapIntent.ts`; input code only sends what it returns.
   - *Deliberate UI exceptions*: drag-preview transient coordinates (`px/py/dragOverQ/dragOverR`); the state change itself still goes through a command (e.g. `MOVE_AGENT`). The composition-root binding `engine.renderer = ...` stays in `GameCanvas`.

6. **No coupling (one definition per concept)**:
   - The properties of a concept (a material, a state, a setting, a rule) are defined in one place (one table or one module); everything else reads it. Do not re-decide the same thing in several places by branching on the same id or string.
   - Two constants that must change together become one constant or a derived value.
   - Existing coupling: report it and do not add another copy. Removing it is an architecture change: propose it first (what changes, how you prove behaviour is unchanged, how to roll back) and wait for the user's approval.
   - Every task brief written for another agent carries three fixed clauses: stop only the processes you started (record the PID); do not change shapes or acceptance checks to get a check to pass; do not add coupling; ask before sending the user's images or files to any external service, and use only the tool the user named.

---

## 2. Pre-Read Checklist

| Task scope | Read first |
| :--- | :--- |
| **Every task** | `types.ts`, the relevant `constants/*.ts` file, your task prompt |
| **Renderers / VFX** | `engine/renderers/RenderSpec.ts`, `data/vfx/materialConfig.ts`, `VFX_PARAM` in `constants/vfx.ts` |
| **Unit appearance** | `engine/renderers/RenderSpec.ts`, `data/units/factionSkin.ts`, `data/units/appearance/sprite.ts`, `bodyTypes.ts`, `selectSpriteFrame.ts`, `engine/renderers/units/factions/SpriteUnitRenderer.ts` |
| **Anything that positions, lifts or sorts a visual** (terrain, units, pedestals, cores, VFX, projectiles, HUD over units) | `engine/renderers/RenderSpec.ts` (layer order, sortBias, coordinate protocol), `engine/math/VisualMath.ts`, and the box header of every file you edit |
| **AI** (state topology: one small tree per mode) | `data/ai_profiles.ts` (`AI_MODE_GRAPH`), `engine/ai/ModeMachine.ts`, `engine/ai/BTRegistry.ts`, `engine/behaviorTree.ts`, `engine/systems/ai.ts` |
| **Combat / skills / CC** | `engine/systems/combat/`, `data/skills/`, `skillDatabase.ts` |
| **Movement / hex grid** | `engine/systems/movement/`, `engine/systems/grid/`, `engine/math/VisualMath.ts`, `engine/math/PointerProjector.ts` |

---

## 3. What NOT to Do

- **No speculative refactoring.** Do not restructure working code or add abstractions the task did not ask for.
- **No `as any`.** `strictNullChecks` is on (ADR 0057): put a possibly-missing value in its type and handle it; use `!` only where the previous step already guarantees the value.
- **No hardcoded numbers or colors.** They belong in `constants/*.ts` or a `data/**` profile.
- **No `console.log`** in `tick()`, render loops, or particle updates.
- **No state in renderers.** Renderers read `Agent` state; they do not store their own.
- **No symptom hiding.** Fix the cause. Example of what is forbidden: "if a unit is idle, make it walk randomly."
- **No deleting "old" code by assumption.** Before deleting a file or export, `git grep` and show it has zero references. New pipelines often still depend on parts of old files.
- **No duplicate utilities.** Randomness comes from `engine/math/rng.ts` (seeded, splittable). Never write a local PRNG, LCG or integer hash; if a shared helper is missing, add it next to `rng.ts` and reuse it.
- **No committed one-off scripts.** Probes, screenshot and repro scripts go in `tools/ui-e2e/out/` (gitignored). A file you commit under `tools/` must be referenced by a `package.json` script, a test, a skill, or another committed tool.
- **No new dead code.** `npm run knip` must not report anything new compared with `main`.
- **No large blast radius.** If a step touches more than 3 files and your task prompt does not already list them, write the plan in your report/commit message before editing.

---

## 3a. UI Rules (docs/DECISIONS.md "UI")
- Components read only through `useView` / `useViewOf` and write only through `useCommands` (`hooks/useEnginePort.tsx`). Conditions live in selectors (`engine/systems/ui/views/`) or data tables, not components.
- Build with `components/ui/primitives/`. No arbitrary Tailwind values, palette classes, colour literals or emoji in className; tokens live in `data/ui/tokens.ts`. `npm run audit:ui -- all` and `tests/UIAudit.test.ts` must stay at 0.
- Real blur only via `.mat-blur`, never nested. No `forwards`/`both` animation fill on anything that contains blur. Layers come from `UI_Z`.
- Window, tab and section titles are uppercase English; no Chinese titles.
- Control bars (`PlaybackHUD`, `MapEditorToolbar`, any new bar) are icon-only and single-row: no visible button text, no wrapping; explanations go in `label`, numeric readouts may stay, and the slider shrinks when space runs out. Register new bars in `CONTROL_BAR_FILES` and `checkControlBars`.

## 3b. 審查與美術交圖

- **審 diff**：每個問題標「這次引入」「這次弄壞」或「本來就有」（看原因，不看它在哪一行）。只有前兩種影響結論。被刪掉的行也要讀，刪掉又沒有等效替代就算弄壞。
- **審介面**：畫在畫布上的介面只套可讀性、對比、觸控大小、只靠顏色、動態這幾類條目；報讀名稱、鍵盤焦點等 DOM 專用條目不套畫布。觸控目標最低 24×24 px（建議 44 px）。
- **美術交圖**：關卡分底線（ADR、可讀性、效能門檻、不捏造；不能破例）、反射（本專案還沒列清單，先不用）、收尾（不擋交付，但要回應）。開工前每個面向至少寫 3 分與 5 分各一句錨點，看到成品後不改。方向有爭議或要獨立觀點時，找沒看過前幾輪的評審比較新舊兩版，寫出最弱的一項。主席不替自己的圖打分。

---

## 4. Rules Learned the Hard Way

- **React StrictMode**: component cleanup runs and the component remounts. Never immediately `destroy()` an object that the remount will reuse; defer it.
- **Depth sorting**: the sort key must include any offset applied at draw time, or the sprite flickers behind tiles.
- **Coordinate protocol is a contract, not a comment.** Heights, anchors, emission points and sort keys come from the SSOT helpers named in `RenderSpec.ts` (unit ground height `VisualMath.getUnitGroundHeight`, emission origin `VisualMath.getCoreAnchor`, target/body anchor `VisualMath.getUnitAnchor`) — never recompute them locally (e.g. `getTerrainHeight(agent.q, agent.r)` in a painter). If your change alters any rule (a new offset, a new sortBias, a new layer), update `RenderSpec.ts` **and** the box header (`// ╔═ … 職責／上游／[ARCH] … ╚═`) of each touched file in the same commit. `tests/CoordinateProtocol.test.ts` enforces this with a shrink-only baseline; never add entries to it.
- **Asset URLs**: build them with `import.meta.env.BASE_URL`, never a hardcoded `/assets/...` path.
- **"All green" is not "works"**: lint/test/build can pass while the screen is frozen. If you change rendering or engine lifecycle and your prompt includes a runtime check (Playwright script), run it.

---

## 5. Git and Test Discipline

- Commit only on the branch named in your task prompt. **Never merge into `main`, never `git push`, never rebase or force anything.**
- **Never re-record test baselines** (`perf:fidelity:record`, `E2E_UPDATE_STYLE=1`, any `*baseline*` file) **and never loosen a threshold**, unless your task prompt explicitly says so for that baseline. When you are allowed to, first save an old/new/diff image, confirm only the expected elements changed, and list in the commit message what changed and which baselines stayed at 0 diff.
- Keep each file's existing line endings (most source files are CRLF) and encoding (UTF-8).
- If a check fails and the cause is outside your task, stop and report it. Do not "fix" unrelated code to make it pass.
- 不得刪工作資料夾，包括工作樹、clone 和暫存資料夾。內容回到 `main` 後，由派工的主代理確認並清理。
- 金鑰、憑證、個資不進報告與日誌；把使用者的圖或檔案送外部服務前先確認。權限被擋時寫進報告，不繞路；只結束自己啟動的行程。
- 在 `C:\Git` 根目錄、`C:\Git\_ext`、`C:\Git\_refs` 底下開任何資料夾（工作樹 clone、暫存、工具、參考 repo）之前，先在 `C:\Git\_contracts\FOLDERS.md` 加一列（誰放的、做什麼用、誰在用、什麼時候拆），拆掉時刪那一列；派工單要開資料夾的，由開派工單的人先登記。檢查用 `node %USERPROFILE%\.claude\skills\worktree-cleanup\folder-check.mjs`（只讀）。（使用者 2026-12-11）
- 報告、派工單與產出寫到派工單指定的 repo 路徑。

---

**文件分工**

- [交接](docs/HANDOFF.md) 放目前進度和等使用者回答的事，最多 80 行。[待辦](docs/TODO.md) 放已定做法、還沒做的事。
- 完成經過寫進 Git 提交訊息。有效的架構決策寫進 [ADR](docs/adr/README.md)，小決定寫進 [DECISIONS](docs/DECISIONS.md)。舊紀錄封存。需要時查 `docs/archive/` 或 [WORKLOG](docs/archive/WORKLOG.md)。

## 5a. Architecture Contracts (`tests/contracts/`)

- Some packages already have their types, function signatures and acceptance tests written (see the contract tables in `docs/plans/optimization-2026-11.md` and `docs/plans/play-mode.md`). The stubs throw `ContractPending` (`engine/core/ContractPending.ts`).
- When you start a package, first set it to `done` in `tests/contracts/status.ts`. Its acceptance tests turn red; implement until they are green. A finished package has no `ContractPending` left on its code paths.
- **Protected files — never edit:** `tests/contracts/*.contract.test.ts`, `tests/contracts/contractTest.ts`, `tests/contracts/simState.ts`, `tests/contracts/MANIFEST.json`. Do not change a contract type or signature either. If an acceptance test itself looks wrong (not just hard to satisfy), stop and report it.
- `status.ts` is the only contract file you may change.

---

## 6. Verification (before handing off)

Run the full set before you hand off (report done, ask for merge). While working, run only the tests affected by your change.

```bash
npm run lint        # tsc --noEmit, must be 0 errors
npm test            # unit tests, must pass
npm run build       # production build, must succeed
npm run knip        # no new findings vs main (unused files/exports/deps)
npm run perf:guard  # only if you changed renderers / materials / VFX
```

For VFX part changes, preview with `node tools/vfx/fx-shot.mjs` (single-effect screenshot) or the in-game VFX Library window.

---

## 7. Commands

| Command | Action |
| :--- | :--- |
| `npm run dev` | Vite dev server at `http://localhost:3000` |
| `npm run lint` | `tsc --noEmit` |
| `npm test` | Unit tests (`tests/`) |
| `npm run build` | Production bundle into `dist/` |
| `npm run e2e:ui` | Headless UI tests (`tools/ui-e2e/`) |
| `npm run perf:guard` | Render fidelity + performance regression check |

### Long commands: detach, then wait in short chunks (`tools/agent/run.mjs`)

**Scope: this section applies when you run inside the IDE (`/goal`) or as Codex.** If you were started headless by the Antigravity CLI (`agy -p`), skip this section: the CLI waits for every command to finish (up to 30 minutes), and only the exact commands listed in your task prompt are allowed — a `run.mjs` wrapper is not on that list and would be refused, which ends your whole run. In that case run each listed command directly, one call per command, exactly as written.

Your IDE turns any tool call that runs longer than a few seconds into a background task, ends your turn, and waits for a "task finished" notification. That notification often never arrives, so you sit idle until the user writes to you: agents have idled 70 minutes, 2 hours, and 6.5 hours (2026-10-21, after a 10-second smoke test) on commands that had already finished. The fix is to **never let a tool call run long, and never end your turn while your own command is still running.**

- **Any command that can take more than ~5 s** (test, build, fidelity, guard, e2e, smoke, soak, batch sims, fx/ult sheets) is started detached and then polled:
  ```bash
  node tools/agent/run.mjs --detach <name> <timeoutSec> -- <command...>   # returns immediately
  node tools/agent/run.mjs --wait <name>                                   # returns within ~5 s
  # e.g. node tools/agent/run.mjs --detach guard 900 -- npm run perf:guard
  ```
  `--wait` prints one first line: `STATE=RUNNING` → **call `--wait <name>` again right away, in the same turn**; `STATE=DONE EXIT=<code>` → read the tail it prints (full log in `tools/ui-e2e/out/agent-logs/<name>.log`) and continue; `STATE=TIMEOUT` → rerun once; `STATE=LOST` → the background process never started or died: run that command once in the foreground instead (`node tools/agent/run.mjs <name> <timeoutSec> -- <command...>`). On Windows `--detach` launches through WMI so the IDE terminal's job object cannot kill it (2026-10-21: a plain detached spawn was killed instantly and the agent polled `--wait` 30 times).
- Short commands (lint, a single small test file) may run directly; if one ever comes back as "running in the background", switch to `--wait` for it instead of waiting.
- **Never end your turn while a command you started is running. Never send a message like "waiting for it to complete" or "I will report when it finishes"** — that hands the turn back and nothing wakes you up. Keep calling `--wait` until it says DONE, then move on.
- **Timeouts** (upper bounds, not estimates): lint 120, test 300, build 180, `perf:fidelity` 600, `perf:guard` 900, `e2e:ui` 600, `runtime-smoke` 180, `br-soak` 900, `balance:sim` 1000 battles 1200, screenshot/sheet tools 900. On timeout the wrapper kills only that command's own process tree (exit 124).
- **The same step fails or times out twice** → write it in your report as "not completed: <name> (log path)" and move on to the next task. One stuck command must not stall the whole round.
- `node tools/agent/run.mjs --check <name>` prints the state and the next step if you are unsure. Never start a second copy of a command that is still running (`--detach` refuses).

---

## 8. Directory Map

```text
├── components/          # React HUD, MapEditor, Inspector UI
├── data/                # Data profiles (units/appearance, skills, scenes, vfx, audio)
├── engine/
│   ├── core/Agent.ts    # Agent entity (pure data)
│   ├── systems/         # Simulation systems (combat, movement, status, zone, ai, ui, audio...)
│   ├── presentation/    # VFX, event visuals, unit submission, HUD, animation, camera/director
│   ├── ai/              # Behavior tree registry, targeting, pathfinding
│   ├── renderers/       # 2.5D pipeline: Canvas 2D world, painters, WebGL2 lighting pass
│   ├── render3d/        # 3D pipeline (three.js): backend, scene, lighting, painter bridge, loading
│   ├── settings/        # Display options parsing and persistence
│   ├── graphics/        # Procedural materials (materials/NoiseLib, MaterialPainter), factories
│   ├── math/            # Coordinate transforms, pointer projection
│   ├── events/          # EventBus, GameEventPool (event factory, no pool)
│   ├── audio/           # AudioEngine
│   ├── game.ts          # GameEngine facade and tick loop
│   └── renderer.ts      # Renderer facade
├── public/assets/       # Sprites, terrain textures, particles, audio
├── tests/               # Unit tests
├── tools/               # Preview harnesses, e2e and perf scripts
├── docs/                # Task prompts, reports, handoff
├── constants.ts         # Re-exports constants/*.ts (import from here)
├── constants/           # Parameter SSOT, one file per domain
└── types.ts             # Type contract
```
