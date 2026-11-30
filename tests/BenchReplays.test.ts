// 量測用的固定回放（public/replays/bench-*.json；劇本在 data/bench/benchPlans.ts，npm run bench:record 產生）。
// 這裡把每一份真的重播一次：單位數對、照現在的規則播得完（播到檔裡記的最後一個 tick）、夠長；
// 「連放奧義」那一份的奧義施放次數要明顯多於同樣 40 隻的一般場。規則改了、回放沒重錄，這裡會紅。
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import * as path from 'node:path';
import { GameEngine } from '../engine/game';
import { SIM_STEP_S, isReplayFile, startReplay, stepSimulation } from '../engine/core/Replay';
import { BENCH_PLANS } from '../data/bench/benchPlans';
import type { ReplayFile } from '../types';

const ROOT = path.resolve(__dirname, '..');
/** 一組至少要播這麼久（秒）：太短的場次量不到穩態，回放要靠重播湊滿量測時間 */
const MIN_BATTLE_S = 20;
/** 「連放奧義」的奧義施放次數至少是一般 40 隻那一場的幾倍 */
const ULT_RATIO = 3;

function load(name: string): ReplayFile {
    const file = path.join(ROOT, 'public', 'replays', name);
    expect(existsSync(file), `${name} 不存在（npm run bench:record）`).toBe(true);
    const data: unknown = JSON.parse(readFileSync(file, 'utf8'));
    expect(isReplayFile(data), `${name} 不是看得懂的回放檔`).toBe(true);
    return data as ReplayFile;
}

/** 重播到結束；回最後的 tick、開戰時的單位數、奧義開始詠唱的次數（每隻單位「開始詠唱一招 ULT」算一次） */
function replay(file: ReplayFile): { endTick: number; units: number; ultCasts: number } {
    const engine = new GameEngine({ audio: false });
    const session = startReplay(engine, file);
    const units = file.start.snapshot.units.length;
    const casting = new Map<string, boolean>();
    let ultCasts = 0;
    const limit = file.endTick + 10;
    for (let guard = 0; session.active && guard < limit; guard++) {
        stepSimulation(engine, session);
        for (const a of engine.agents) {
            const skill = a.castingSkillIdx !== -1 ? a.skills[a.castingSkillIdx] : undefined;
            const now = skill?.tag === 'ULT';
            if (now && !casting.get(a.id)) ultCasts++;
            casting.set(a.id, now);
        }
    }
    expect(session.active, '回放沒有在檔裡記的長度內結束').toBe(false);
    return { endTick: engine.state.time.tick, units, ultCasts };
}

describe('量測用的固定回放', () => {
    const groups = BENCH_PLANS.auto;
    const results = new Map<string, { endTick: number; units: number; ultCasts: number }>();

    for (const g of groups) {
        it(`${g.id}（${g.replay}）：${g.units} 隻、照現在的規則播得完、至少 ${MIN_BATTLE_S} 秒`, () => {
            const file = load(g.replay);
            const r = replay(file);
            results.set(g.id, r);
            expect(r.units).toBe(g.units);
            // 播到的最後一個 tick 和檔裡記的一樣：這一場在現在的規則下和錄的時候是同一場
            expect(r.endTick).toBe(file.endTick);
            expect(file.endTick * SIM_STEP_S).toBeGreaterThanOrEqual(MIN_BATTLE_S);
        });
    }

    it(`連放奧義那一份的奧義施放次數至少是一般 40 隻那一場的 ${ULT_RATIO} 倍`, () => {
        const plain = results.get('u40');
        const ult = results.get('u40ult');
        expect(plain, 'u40 沒有跑完').toBeTruthy();
        expect(ult, 'u40ult 沒有跑完').toBeTruthy();
        expect(plain!.ultCasts, '一般場也要有奧義（不然倍數沒有意義）').toBeGreaterThan(0);
        expect(ult!.ultCasts).toBeGreaterThanOrEqual(plain!.ultCasts * ULT_RATIO);
    });

    it('三份是不同的場次', () => {
        const texts = groups.map((g) => readFileSync(path.join(ROOT, 'public', 'replays', g.replay), 'utf8'));
        expect(new Set(texts).size).toBe(groups.length);
    });
});
