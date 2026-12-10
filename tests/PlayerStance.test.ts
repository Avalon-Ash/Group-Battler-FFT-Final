import { describe, it, expect, vi } from 'vitest';
import { captureMatch, restoreMatch } from '../engine/core/MatchSnapshot';
import { buildBattle, emit, runTicks, SCENARIOS } from './contracts/simState';
import { buildHeadlessBattle } from '../tools/sim/headlessBattle';
import { CCManager } from '../engine/systems/combat/CCManager';
import { HexUtils } from '../engine/utils';
import { PLAY_PARAM } from '../constants';
import type { Agent } from '../types';

/** 找「被不在身邊、反擊距離內的敵人打到」場面時依序試的種子 */
const STANCE_SEEDS = [73, 74, 75, 76, 77, 78, 79, 80];
/** 守位不變式除了隨機地形，另外強制跑的場景（沙漠是階地配方、森林是舊碗；buildHeadlessBattle 找不到場景會丟錯） */
const HOLD_SCENES = ['DESERT', 'FOREST'] as const;
/** 每場跑的 tick 數（和反擊那則相同） */
const STANCE_TICKS = 1200;

/** 控場期間（恐懼）由 ControlSystem 替單位排逃跑路徑，蓋過堅守；自己起步的判斷要排除它 */
const isFeared = (a: Agent): boolean => a.effects.FEAR.remaining > 0;

/**
 * PLAY P7：玩家單位沒有指令時的姿態。COUNTER＝被打了就去打最後打自己的敵人（PLAY_PARAM.COUNTER_LEASH_HEX 內）；
 * HOLD＝原地堅守（契約 G3，預設）。手動模式的玩家單位不受影響。
 */
const setup = (seed: number) => {
    const e = buildBattle('TEAMS', seed);
    emit(e, { type: 'SET_ZONE_CONFIG', config: { enabled: false } });
    const hero = e.agents.find((a) => a.side === 0);
    if (!hero) throw new Error('沒有藍方單位');
    emit(e, { type: 'SET_CONTROLLER', agentId: hero.id, controller: 'PLAYER' });
    return { e, hero };
};

describe('玩家單位的姿態（PLAY P7）', () => {
    it('SET_STANCE 只收玩家單位；預設 HOLD；開戰快照帶得走', () => {
        const { e, hero } = setup(71);
        expect(hero.stance).toBe('HOLD');
        const ai = e.agents.find((a) => a.controller === 'AI');
        if (!ai) throw new Error('沒有 AI 單位');
        emit(e, { type: 'SET_STANCE', agentId: ai.id, stance: 'COUNTER' });
        expect(ai.stance).toBe('HOLD');
        emit(e, { type: 'SET_STANCE', agentId: hero.id, stance: 'COUNTER' });
        expect(hero.stance).toBe('COUNTER');
        const snap = captureMatch(e);
        expect(snap.units.find((u) => u.id === hero.id)?.stance).toBe('COUNTER');
        emit(e, { type: 'SET_STANCE', agentId: hero.id, stance: 'HOLD' });
        restoreMatch(e, snap);
        expect(e.agents.find((a) => a.id === hero.id)?.stance).toBe('COUNTER');
    });

    it('COUNTER：被打後會離開原地去打攻擊者；HOLD：同一場一步都不走', () => {
        const run = (seed: number, stance: 'HOLD' | 'COUNTER') => {
            const { e, hero } = setup(seed);
            emit(e, { type: 'SET_STANCE', agentId: hero.id, stance });
            emit(e, { type: 'START_GAME', seed: 9 });
            let hitBy: string | null = null;
            let hitDist = 0;
            let chasedAttacker = false;
            let walked = false;
            runTicks(e, STANCE_TICKS, () => {
                if (hero.hp <= 0) return;
                // 自己起步才算：擊退之類的強制位移不設 isMoving（契約 G3 同一個判斷），恐懼的逃跑是控場（見下面的不變式）
                if ((hero.isMoving || hero.path.length > 0) && !isFeared(hero)) walked = true;
                if (hero.lastHitSourceId && !hitBy) {
                    hitBy = hero.lastHitSourceId;
                    const src = e.agents.find((x) => x.id === hitBy);
                    hitDist = src ? HexUtils.dist(src, hero) : 0;
                }
                if (hitBy && hero.target?.id === hitBy && hero.isMoving) chasedAttacker = true;
            });
            return { hitBy, hitDist, chasedAttacker, walked };
        };
        // 前提：主角第一次被打時攻擊者不在身邊、但在反擊距離內（貼身的原地就打得到，超過 COUNTER_LEASH_HEX 照規則不追）。
        // 不寫死種子湊站位：依序找第一個符合前提的種子，找不到就是前提失敗
        const seed = STANCE_SEEDS.find((s) => { const r = run(s, 'COUNTER'); return r.hitBy !== null && r.hitDist > 1 && r.hitDist <= PLAY_PARAM.COUNTER_LEASH_HEX; });
        if (seed === undefined) throw new Error('前提：候選種子裡沒有主角被不在身邊的敵人打到的場面');
        expect(run(seed, 'COUNTER').chasedAttacker).toBe(true);
        expect(run(seed, 'HOLD').walked).toBe(false);
    }, 120000);

    /**
     * 不變式：HOLD、沒有指令的主角自己不會走。控場蓋過堅守（和嘲諷、CONTROLLED 模式同一原則）；
     * 這批場面（STANCE_SEEDS × 隨機／HOLD_SCENES）裡出現的只有兩種：
     *  - 恐懼：ControlSystem 替它排逃跑路徑 → 路徑只在 FEAR 期間寫入；
     *  - 擊退（含拉近）：CCManager.calculateKnockback 直接換格 → 不走路徑的換格只發生在擊退裡。
     * 2026-12 待辦「守位英雄沒指令也會走」查到的就是這兩種（種子 74、78 是恐懼），不是 HOLD 行為樹下的移動。
     * 其他也會動到守位英雄的控場（嘲諷去打嘲諷者、SWAP 換位、StackingResolver 擠出）同樣合法，只是不在這批場面裡；
     * 換種子或場景後出現它們而紅，是要把來源加進來，不是 HOLD 壞了。
     * 範圍：只攔整個 path 欄位的賦值（現在排路徑的入口都是整陣列賦值；就地 push 不會被看到），
     * 判斷用「寫入當下有沒有恐懼」代替呼叫來源。
     */
    it('HOLD 無指令：路徑只在恐懼期間寫入、不走路徑的換格只來自擊退', () => {
        const orig = CCManager.calculateKnockback.bind(CCManager);
        let knocking = false;
        const spy = vi.spyOn(CCManager, 'calculateKnockback').mockImplementation((...args) => {
            knocking = true;
            try { return orig(...args); } finally { knocking = false; }
        });
        let fearPathWrites = 0;
        let knockbackMoves = 0;
        const bad: string[] = [];
        try {
            const cases = STANCE_SEEDS.flatMap((seed) => [undefined, ...HOLD_SCENES].map((sceneId) => ({ seed, sceneId })));
            for (const { seed, sceneId } of cases) {
                const base = buildBattle('TEAMS', seed);
                const { w, h } = base.mapConfig;
                const e = sceneId ? buildHeadlessBattle({ seed, setup: SCENARIOS.TEAMS, map: { sceneId, w, h } }).engine : base;
                const label = `種子 ${seed} ${e.currentScene.id}${sceneId ? '' : '（隨機）'}`;
                emit(e, { type: 'SET_ZONE_CONFIG', config: { enabled: false } });
                const hero = e.agents.find((a) => a.side === 0);
                if (!hero) throw new Error('沒有藍方單位');
                emit(e, { type: 'SET_CONTROLLER', agentId: hero.id, controller: 'PLAYER' });
                expect(hero.stance).toBe('HOLD');
                // 攔下寫入的那一刻：取樣看不出路徑是誰排的
                let path = hero.path;
                let onFearPath = false;
                Object.defineProperty(hero, 'path', {
                    configurable: true,
                    get: () => path,
                    set: (v: typeof path) => {
                        if (v.length > 0 && hero.hp > 0) {
                            if (isFeared(hero)) fearPathWrites++;
                            else bad.push(`${label}：沒有恐懼卻寫入路徑（${v.length} 格，目標 ${hero.target?.id ?? '無'}）`);
                        }
                        onFearPath = v.length > 0 && isFeared(hero);
                        path = v;
                    },
                });
                for (const key of ['q', 'r'] as const) {
                    let value = hero[key];
                    Object.defineProperty(hero, key, {
                        configurable: true,
                        get: () => value,
                        set: (v: number) => {
                            if (v !== value && hero.hp > 0) {
                                if (knocking) knockbackMoves++;
                                else if (!onFearPath) bad.push(`${label}：${key} ${value}→${v} 不是擊退也不在恐懼路徑上`);
                            }
                            value = v;
                        },
                    });
                }
                emit(e, { type: 'START_GAME', seed: 9 });
                runTicks(e, STANCE_TICKS, () => {
                    expect(hero.order).toBeNull();
                });
            }
        } finally {
            spy.mockRestore();
        }
        // 探針前提：這批場面真的有恐懼與擊退，否則上面的斷言沒驗到東西
        expect(fearPathWrites).toBeGreaterThan(0);
        expect(knockbackMoves).toBeGreaterThan(0);
        expect(bad).toEqual([]);
    }, 300000);
});
