// ╔══════════════════════════════════════════════════════════╗
// ║  record-bench — 錄效能基準用的回放檔（契約 S3）            ║
// ║  用法：node tools/replay/record-bench.mjs                  ║
// ║        [--plan=auto]                                       ║
// ║        [--scene=MAGMA] [--factions=2] [--units=10]         ║
// ║        [--seed=1] [--w=13] [--h=11]                        ║
// ║        [--out=public/replays/bench-magma-20.json]          ║
// ║  職責：單份模式依命令列參數錄一份；--plan=<name> 依        ║
// ║        data/bench/benchPlans.ts 一次錄完該劇本全部回放檔。  ║
// ║  上游：data/bench/benchPlans.ts（劇本檔名與單位數）、      ║
// ║        tools/sim/headlessBattle.ts、engine/core/Replay.ts。║
// ║  做法：Vite ssrLoadModule 載入引擎（Node，無渲染），佈陣、  ║
// ║        開戰、用 stepSimulation 跑到分出勝負，exportReplay   ║
// ║        存成 JSON。開機網址 ?replay=<檔名> 直接播它，         ║
// ║        perf:frames 與手機 A/B 用同一場，固定站位與奧義序列。 ║
// ║  [ARCH] 回放檔只記開戰快照＋種子＋指令：模擬改了（平衡、AI） ║
// ║  它仍然播得出來，但已不是同一場；要固定的場景就重錄並在      ║
// ║  commit 訊息寫明原因。                                       ║
// ║  [ARCH] 佈陣只經 tools/sim/headlessBattle.ts（ADR 0028）， ║
// ║  不自己挑出生格、不洗牌、不自己放人。                    ║
// ╚══════════════════════════════════════════════════════════╝
import { createServer } from 'vite';
import { writeFileSync, mkdirSync } from 'fs';
import { dirname } from 'path';

const arg = (name, fallback) => {
    const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
    return hit ? hit.slice(name.length + 3) : fallback;
};
const PLAN = arg('plan', '');
const SCENE = arg('scene', 'MAGMA');
const FACTIONS = Number(arg('factions', '2'));
const UNITS = Number(arg('units', '10'));
const SEED = Number(arg('seed', '1'));
const W = Number(arg('w', '13'));
const H = Number(arg('h', '11'));
const OUT = arg('out', `public/replays/bench-${SCENE.toLowerCase()}-${FACTIONS * UNITS}.json`);
/** 跑太久就放棄（秒）：展示模式的對局不會超過這個長度 */
const MAX_BATTLE_S = 300;
const REPLAY_DIR = 'public/replays';

/** 劇本各組的固定錄製預設（檔名與單位數取自 data/bench/benchPlans.ts，不在此重複定義） */
const PLAN_GROUP_PRESETS = {
    u20: { scene: 'MAGMA', factions: 2, w: 15, h: 13, seed: 7, ultStorm: false },
    u40: { scene: 'MAGMA', factions: 2, w: 16, h: 13, seed: 2, ultStorm: false },
    u40ult: { scene: 'MAGMA', factions: 2, w: 16, h: 13, seed: 3, ultStorm: true },
};

/** 連放奧義組開戰前經既有 UICommand 套用的調整（結果會寫進開戰快照） */
const ULT_STORM_CONFIG = {
    ultCost: 0,
    ultCd: 1.5,
    hpScale: 8,
};

function recordOne(mods, spec) {
    const { buildHeadlessBattle, SIM_STEP_S, stepSimulation, exportReplay } = mods;
    const { engine: e } = buildHeadlessBattle({
        seed: spec.seed,
        setup: { factions: spec.factions, unitsPerFaction: spec.unitsPerFaction },
        map: { sceneId: spec.scene, w: spec.w, h: spec.h },
    });
    const emit = (cmd) => e.bus.emit('UI_COMMAND', cmd);

    if (spec.ultStorm) {
        for (const skill of e.skillDB) {
            if (skill.tag !== 'ULT') continue;
            emit({ type: 'UPDATE_SKILL', skillId: skill.id, field: 'cost', value: ULT_STORM_CONFIG.ultCost });
            emit({ type: 'UPDATE_SKILL', skillId: skill.id, field: 'cd', value: ULT_STORM_CONFIG.ultCd });
        }
        for (const a of e.agents) {
            const hp = Math.round(a.maxHp * ULT_STORM_CONFIG.hpScale);
            emit({ type: 'EDIT_AGENT', agentId: a.id, maxHp: hp, hp });
        }
    }

    emit({ type: 'START_GAME', seed: spec.seed });
    const maxTicks = Math.round(MAX_BATTLE_S / SIM_STEP_S);
    while (e.isRunning && e.state.time.tick < maxTicks) stepSimulation(e);
    if (e.isRunning) throw new Error(`${spec.out}: 跑了 ${MAX_BATTLE_S} 秒還沒分出勝負`);

    const file = exportReplay(e);
    mkdirSync(dirname(spec.out), { recursive: true });
    writeFileSync(spec.out, JSON.stringify(file));
    console.log(JSON.stringify({
        out: spec.out, scene: spec.scene, units: file.start.snapshot.units.length, seed: spec.seed, build: file.build,
        endTick: file.endTick, seconds: +(file.endTick * SIM_STEP_S).toFixed(1),
        winner: e.state.victory.winningTeam, tiles: file.start.snapshot.tiles.length,
    }));
}

const server = await createServer({ root: process.cwd(), server: { middlewareMode: true }, logLevel: 'error', appType: 'custom' });
let failed = false;
try {
    const { buildHeadlessBattle } = await server.ssrLoadModule('/tools/sim/headlessBattle.ts');
    const { SIM_STEP_S, stepSimulation, exportReplay } = await server.ssrLoadModule('/engine/core/Replay.ts');
    const mods = { buildHeadlessBattle, SIM_STEP_S, stepSimulation, exportReplay };

    if (PLAN) {
        const { BENCH_PLANS } = await server.ssrLoadModule('/data/bench/benchPlans.ts');
        const groups = BENCH_PLANS[PLAN];
        if (!groups) throw new Error(`未知的量測劇本：${PLAN}`);
        for (const group of groups) {
            const preset = PLAN_GROUP_PRESETS[group.id];
            if (!preset) throw new Error(`劇本 ${PLAN} 的組別 ${group.id} 沒有錄製預設`);
            if (group.units % preset.factions !== 0) {
                throw new Error(`組別 ${group.id} 的單位數 ${group.units} 無法平分給 ${preset.factions} 個陣營`);
            }
            recordOne(mods, {
                scene: preset.scene,
                factions: preset.factions,
                unitsPerFaction: group.units / preset.factions,
                seed: preset.seed,
                w: preset.w,
                h: preset.h,
                ultStorm: preset.ultStorm,
                out: `${REPLAY_DIR}/${group.replay}`,
            });
        }
    } else {
        recordOne(mods, {
            scene: SCENE,
            factions: FACTIONS,
            unitsPerFaction: UNITS,
            seed: SEED,
            w: W,
            h: H,
            ultStorm: false,
            out: OUT,
        });
    }
} catch (err) {
    failed = true;
    console.error(err);
} finally {
    await server.close();
}
process.exit(failed ? 1 : 0);
