// 新渲染器的單位小動態（視覺積壓 D1、D2；清單與檢視在 feat/r3d-bridge 分支的 render-arch 文件）：
// 舊管線在 UnitBodyPainter 的局部變換（待機浮動、高速前傾、奧義脈動、出生下落、墜落翻滾縮小、受擊位移）
// 要由 computeUnitPose 帶給 3D 模型；公式只有一份（data/units/appearance/bodyMotion.ts），兩邊都讀它。
// 轉向不再瞬間：換面向後 R3D_UNIT.TURN_S 秒內從舊面向轉到新面向（由換向時刻導出，不累加）。
// 主席先寫的紅色驗收：實作者不得改這個檔（要改就停下回報）。
import { describe, it, expect } from 'vitest';
import { computeUnitPose, createUnitPose } from '../engine/render3d/scene/units/UnitPose';
import { UnitFrameStore, type UnitFrame } from '../engine/renderers/frame/UnitFrame';
import { Agent } from '../engine/core/Agent';
import { type MapConfig } from '../engine/utils';
import { UNIT_BODY_MOTION, UNIT_SCALE, UNIT_SPRITE } from '../constants';
import { R3D_UNIT } from '../constants/render3d';
import { AnimState, MovementType, Team } from '../types';
import * as bodyMotion from '../data/units/appearance/bodyMotion';

const CFG: MapConfig = { w: 10, h: 10, offsetX: 40, offsetY: -25, layout: 'FLAT' };
const DEG = Math.PI / 180;

function frameOf(agent: Agent): UnitFrame {
    const store = new UnitFrameStore();
    store.build([agent], () => 0, CFG, 0, 'IDLE');
    return store.list[0];
}
function poseAt(agent: Agent, t: number) {
    return computeUnitPose(frameOf(agent), t, createUnitPose());
}
function idle(id = 'U'): Agent {
    const a = new Agent(id, Team.BLUE, 2, 2, CFG);
    a.physics.vx = 0; a.physics.vy = 0; a.physics.z = 0;
    return a;
}

describe('公式只有一份：data/units/appearance/bodyMotion.ts', () => {
    it('匯出舊管線那幾個局部變換的純函式', () => {
        expect(Object.keys(bodyMotion).length).toBeGreaterThanOrEqual(4);
    });
});

describe('待機浮動與出生下落：只動模型本體（bodyLiftPx），腳底錨點 airPx 不動', () => {
    it('地面單位：bodyLiftPx 隨時間變、振幅＝groundBob × UNIT_SCALE；airPx 仍是 physics.z', () => {
        const a = idle();
        const lifts = [0, 0.3, 0.6, 0.9, 1.2, 1.5].map((t) => poseAt(a, t));
        for (const p of lifts) expect(p.airPx).toBe(0);
        const vals = lifts.map((p) => p.bodyLiftPx);
        expect(Math.max(...vals) - Math.min(...vals)).toBeGreaterThan(0.5);
        for (const v of vals) expect(Math.abs(v)).toBeLessThanOrEqual(UNIT_BODY_MOTION.groundBob.amplitude * UNIT_SCALE + 1e-9);
    });

    it('飛行單位用 flyingBob', () => {
        const a = idle();
        a.movementType = MovementType.FLYING;
        const vals = Array.from({ length: 40 }, (_, i) => poseAt(a, i * 0.05).bodyLiftPx);
        expect(Math.max(...vals.map(Math.abs))).toBeLessThanOrEqual(UNIT_BODY_MOTION.flyingBob.amplitude * UNIT_SCALE + 1e-9);
        expect(Math.max(...vals) - Math.min(...vals)).toBeGreaterThan(0.5);
    });

    it('出生中：模型從上方落下（bodyLiftPx 比沒出生時高）、不透明度小於 1；出生完回到 1', () => {
        const a = idle();
        const base = poseAt(a, 0);
        a.spawnTimer = UNIT_SPRITE.spawnDuration * 0.9;
        const spawning = poseAt(a, 0);
        expect(spawning.bodyLiftPx).toBeGreaterThan(base.bodyLiftPx + 1);
        expect(spawning.alpha).toBeLessThan(1);
        expect(spawning.airPx).toBe(base.airPx);
        a.spawnTimer = 0;
        expect(poseAt(a, 0).alpha).toBe(1);
    });
});

describe('高速前傾', () => {
    it('朝面向高速移動前傾（正）、反向移動往後（負，而且比較大）、靜止 0', () => {
        const a = idle();
        a.facing = 1;
        expect(poseAt(a, 0).leanRad).toBe(0);
        a.physics.vx = 900;
        const fwd = poseAt(a, 0).leanRad;
        expect(fwd).toBeGreaterThan(0);
        expect(fwd).toBeLessThanOrEqual(UNIT_BODY_MOTION.maxTilt + 1e-9);
        a.physics.vx = -900;
        const brake = poseAt(a, 0).leanRad;
        expect(brake).toBeLessThan(0);
        expect(Math.abs(brake)).toBeGreaterThan(fwd);
    });

    it('朝左（facing −1）往前衝也是前傾（正）：3D 的前傾繞模型自己的軸，不帶畫面上的左右號', () => {
        const a = idle();
        a.facing = -1;
        a.physics.vx = -900;
        expect(poseAt(a, 0).leanRad).toBeGreaterThan(0);
        a.physics.vx = 900;
        expect(poseAt(a, 0).leanRad).toBeLessThan(0);
    });
});

describe('縮放：奧義脈動 × 墜落縮小；墜落翻滾', () => {
    it('平常 scale 1、tumble 0', () => {
        const p = poseAt(idle(), 0);
        expect(p.scale).toBe(1);
        expect(p.tumbleRad).toBe(0);
    });

    it('奧義詠唱中有脈動（scale > 1，不超過 1 + ultPulseAmp）', () => {
        const a = idle();
        a.animState = AnimState.CAST_ULT;
        a.castingAnimationTimer = 2;
        const scales = [1.9, 1.7, 1.5, 1.3, 1.1].map((left) => { a.castTimer = left; return poseAt(a, 0).scale; });
        expect(Math.max(...scales)).toBeGreaterThan(1.01);
        for (const s of scales) expect(s).toBeLessThanOrEqual(1 + UNIT_BODY_MOTION.ultPulseAmp + 1e-9);
    });

    it('墜落中：縮小、翻滾朝面向', () => {
        const a = idle();
        a.facing = -1;
        a.physics.z = -UNIT_BODY_MOTION.fallFadeDepth / 2;
        const p = poseAt(a, 0);
        expect(p.scale).toBeLessThan(1);
        expect(p.tumbleRad).toBeLessThan(0);
    });
});

describe('受擊位移只套在模型本體', () => {
    it('offsetX／offsetY＝visualOffset；airPx 不變', () => {
        const a = idle();
        a.view.visualOffset.x = 6; a.view.visualOffset.y = -4;
        const p = poseAt(a, 0);
        expect([p.offsetX, p.offsetY]).toEqual([6, -4]);
        expect(p.airPx).toBe(0);
    });
});

describe('轉向平滑（R3D_UNIT.TURN_S）', () => {
    it('換面向的那一刻還是舊面向附近，TURN_S 一半時在兩者之間，過了 TURN_S 就是新面向', () => {
        const a = idle('TURN');
        a.facing = 1;
        const se = R3D_UNIT.YAW_DEG.SE * DEG;
        const sw = R3D_UNIT.YAW_DEG.SW * DEG;
        expect(poseAt(a, 0).yawRad).toBeCloseTo(se, 6);
        expect(poseAt(a, 1).yawRad).toBeCloseTo(se, 6);
        a.facing = -1;
        const atSwitch = poseAt(a, 2).yawRad;
        expect(Math.abs(atSwitch - se)).toBeLessThan(Math.abs(atSwitch - sw));
        const mid = poseAt(a, 2 + R3D_UNIT.TURN_S / 2).yawRad;
        expect(mid).toBeLessThan(Math.max(se, sw) - 1e-3);
        expect(mid).toBeGreaterThan(Math.min(se, sw) + 1e-3);
        expect(poseAt(a, 2 + R3D_UNIT.TURN_S + 0.01).yawRad).toBeCloseTo(sw, 6);
    });

    it('同一個戰鬥時間重算兩次結果相同（由時間導出，不累加）', () => {
        const a = idle('PURE');
        a.facing = 1; poseAt(a, 0);
        a.facing = -1; poseAt(a, 1);
        const t = 1 + R3D_UNIT.TURN_S / 3;
        expect(poseAt(a, t).yawRad).toBe(poseAt(a, t).yawRad);
    });
});
