// 單位的擺位與姿勢（開案書 render-arch §5.1 第 3 步、RenderSpec §15「單位」）。不經 GL。
//   位置：WorldSpace.fromUnitFrame 把 UnitFrame 換成場景位置，投回螢幕＝Canvas 2D 畫腳底的那一點；
//         和腳下那格的 TERRAIN op（fromTileOp）是同一把尺，轉場與漂浮時單位跟著地塊動。
//   姿勢：computeUnitPose 只由這一幀的模擬狀態與戰鬥時間導出（沒有跨幀狀態）。
import { describe, it, expect } from 'vitest';
import { OrthographicCamera, Vector3 } from 'three';
import { WorldSpace } from '../engine/render3d/WorldSpace';
import { computeUnitPose, createUnitPose } from '../engine/render3d/scene/units/UnitPose';
import { UnitFrameStore, type UnitFrame, type UnitFramePhase } from '../engine/renderers/frame/UnitFrame';
import { PointerProjector } from '../engine/math/PointerProjector';
import { VisualMath } from '../engine/math/VisualMath';
import { Agent } from '../engine/core/Agent';
import { HexUtils, type MapConfig } from '../engine/utils';
import { computeDeathFade, deathKnockOffset } from '../data/units/appearance/deathMotion';
import { windupProgress } from '../data/units/appearance/swing';
import { getAgentPhaseOffset } from '../data/units/appearance/unitAnim';
import { DEFAULT_SKILL_DB } from '../skillDatabase';
import { UNIT_BODY } from '../constants';
import { R3D_SPACE, R3D_UNIT } from '../constants/render3d';
import { ActionState, AnimState, Role, Team } from '../types';

const CFG: MapConfig = { w: 10, h: 10, offsetX: 40, offsetY: -25, layout: 'FLAT' };
const VIEW = { x: 60, y: -10, zoom: 1.3 };
const LW = 1280;
const LH = 720;
const HEIGHTS: Record<string, number> = { '0,0': 24, '1,0': 72, '2,1': 48 };
const heightAt = (q: number, r: number) => HEIGHTS[`${q},${r}`] ?? 0;

function frameOf(agent: Agent, transitionT = 0, phase: UnitFramePhase = 'IDLE', h = heightAt): UnitFrame {
    const store = new UnitFrameStore();
    store.build([agent], h, CFG, transitionT, phase);
    return store.list[0];
}

function toScreen(scene: Vector3) {
    const camera = new OrthographicCamera();
    WorldSpace.placeCamera(camera, VIEW.x, VIEW.y, VIEW.zoom, LW, LH);
    return WorldSpace.toCanvas(scene, camera, LW, LH, { x: 0, y: 0, depth: 0 });
}

/** Canvas 2D 的世界座標 → 畫布上的點（和 CameraSystem.applyTransform 同一個公式） */
function canvas2d(worldX: number, worldY: number) {
    return PointerProjector.worldToCanvas(worldX, worldY, LW, LH, VIEW);
}

describe('單位擺位：WorldSpace.fromUnitFrame', () => {
    it('腳底投回螢幕＝Canvas 2D 畫的那一點 (footX, drawY − 離地高度)', () => {
        const a = new Agent('U', Team.BLUE, 1, 0, CFG);
        a.physics.x = 7; a.physics.y = -3; a.physics.z = 31;
        const f = frameOf(a);
        const got = toScreen(WorldSpace.fromUnitFrame(f, a.physics.z, new Vector3()));
        const want = canvas2d(f.footX, f.drawY - a.physics.z);
        expect(Math.hypot(got.x - want.x, got.y - want.y)).toBeLessThan(R3D_SPACE.K2_TOLERANCE_PX);
    });

    it('站在格心、沒離地：和同一格 TERRAIN op 的頂面中心是同一個場景點（轉場落下中也是）', () => {
        for (const [phase, T] of [['IDLE', 0], ['IN', 0.4], ['OUT', 0.3]] as const) {
            const a = new Agent('U', Team.RED, 0, 0, CFG);
            const f = frameOf(a, T, phase);
            const center = HexUtils.toPx(0, 0, CFG);
            const shift = VisualMath.getTransitionOffset(center.x, center.y, CFG, T, phase);
            if (phase !== 'IDLE') expect(Math.abs(shift), '這組參數真的有轉場位移').toBeGreaterThan(1);
            const tile = WorldSpace.fromTileOp(0, 0, CFG, center.y + shift, heightAt(0, 0), new Vector3());
            const unit = WorldSpace.fromUnitFrame(f, 0, new Vector3());
            expect(unit.distanceTo(tile), `${phase} T=${T}`).toBeLessThan(1e-6);
        }
    });

    it('漂浮地形：腳下高度扣了漂浮位移，單位跟著那格一起浮', () => {
        const bob = 5;
        const a = new Agent('U', Team.BLUE, 2, 1, CFG);
        const f = frameOf(a, 0, 'IDLE', (q, r) => heightAt(q, r) - bob);
        const center = HexUtils.toPx(2, 1, CFG);
        const tile = WorldSpace.fromTileOp(2, 1, CFG, center.y + bob, heightAt(2, 1), new Vector3());
        expect(WorldSpace.fromUnitFrame(f, 0, new Vector3()).distanceTo(tile)).toBeLessThan(1e-6);
    });

    it('地面位置（X、Z）不隨高度與離地高度變：只有 Y 變', () => {
        const a = new Agent('U', Team.BLUE, 1, 0, CFG);
        const f = frameOf(a);
        const ground = WorldSpace.fromUnitFrame(f, 0, new Vector3());
        const air = WorldSpace.fromUnitFrame(f, 50, new Vector3());
        expect(air.x).toBeCloseTo(ground.x, 9);
        expect(air.z).toBeCloseTo(ground.z, 9);
        expect(air.y - ground.y).toBeCloseTo(WorldSpace.heightLength(50), 9);
    });
});

describe('單位姿勢：computeUnitPose', () => {
    const T = 12.34;

    it('待機與走路是循環：時間＝（戰鬥時間＋這隻的相位）× 速率，progress 是 null', () => {
        const a = new Agent('idle-1', Team.BLUE, 0, 0, CFG);
        const idle = computeUnitPose(frameOf(a), T, createUnitPose());
        expect(idle.visible).toBe(true);
        expect(idle.anim).toBe('idle');
        expect(idle.progress).toBeNull();
        expect(idle.loopTime).toBeCloseTo((T + getAgentPhaseOffset(a.id)) * R3D_UNIT.LOOP_RATE, 9);
        expect(idle.alpha).toBe(1);
        expect(idle.airPx).toBe(0);
        a.animState = AnimState.MOVE;
        expect(computeUnitPose(frameOf(a), T, createUnitPose()).anim).toBe('walk');
    });

    it('同樣的狀態與時間算兩次結果相同；時間倒回去也得到原來的值（沒有跨幀狀態）', () => {
        const a = new Agent('det', Team.RED, 1, 0, CFG);
        a.animState = AnimState.MOVE;
        const f = frameOf(a);
        const first = { ...computeUnitPose(f, T, createUnitPose()) };
        computeUnitPose(f, T + 5, createUnitPose());
        expect(computeUnitPose(f, T, createUnitPose())).toEqual(first);
    });

    it('受擊：動作進度與閃白都讀 hitFlashTimer', () => {
        const a = new Agent('hit', Team.BLUE, 0, 0, CFG);
        a.view.hitFlashTimer = UNIT_BODY.hitFlashDuration * 0.6;
        const p = computeUnitPose(frameOf(a), T, createUnitPose());
        expect(p.anim).toBe('hit');
        expect(p.progress).toBeCloseTo(0.4, 6);
        expect(p.flash).toBeCloseTo(0.6, 6);
    });

    it('施法：有 cast clip 的職業播 cast，沒有的退回 attack', () => {
        const mage = new Agent('m', Team.BLUE, 0, 0, CFG);
        mage.role = Role.MAGE;
        mage.skills = [{ ...DEFAULT_SKILL_DB.find((s) => s.tag === 'ACTIVE')!, cast: 2 }];
        mage.castingSkillIdx = 0; mage.castTimer = 0.5;
        const p = computeUnitPose(frameOf(mage), T, createUnitPose());
        expect(p.anim).toBe('cast');
        expect(p.progress).toBeCloseTo(windupProgress(1.5, 2), 6);
        mage.skills = [{ ...mage.skills[0]!, tag: 'BASIC' }];
        expect(computeUnitPose(frameOf(mage), T, createUnitPose()).anim, '普攻揮杖，不是詠唱').toBe('attack');
        const tank = new Agent('t', Team.BLUE, 0, 0, CFG);
        tank.role = Role.TANK;
        tank.skills = mage.skills;
        tank.castingSkillIdx = 0; tank.castTimer = 0.5;
        expect(computeUnitPose(frameOf(tank), T, createUnitPose()).anim).toBe('attack');
    });

    it('面向：精靈的四個方向對到 YAW_DEG', () => {
        const east = new Agent('e', Team.BLUE, 0, 0, CFG);
        east.facing = 1;
        expect(computeUnitPose(frameOf(east), T, createUnitPose()).yawRad).toBeCloseTo(R3D_UNIT.YAW_DEG.SE * Math.PI / 180, 9);
        const west = new Agent('w', Team.BLUE, 0, 0, CFG);
        west.facing = -1;
        expect(computeUnitPose(frameOf(west), T, createUnitPose()).yawRad).toBeCloseTo(R3D_UNIT.YAW_DEG.SW * Math.PI / 180, 9);
    });

    it('跳躍與擊飛：離地高度＝physics.z', () => {
        const a = new Agent('j', Team.BLUE, 0, 0, CFG);
        a.physics.z = 44;
        const p = computeUnitPose(frameOf(a), T, createUnitPose());
        expect(p.airPx).toBe(44);
        expect(p.alpha).toBe(1);
    });

    it('掉出場外（z < 0）：跟著往下掉並淡出', () => {
        const a = new Agent('f', Team.BLUE, 0, 0, CFG);
        a.physics.z = -160;
        const p = computeUnitPose(frameOf(a), T, createUnitPose());
        expect(p.airPx).toBe(-160);
        expect(p.alpha).toBeGreaterThan(0);
        expect(p.alpha).toBeLessThan(1);
    });

    it('死亡：倒下進度、淡出、下沉讀 computeDeathFade；彈跳高度讀擊飛位移；淡完就不畫', () => {
        const a = new Agent('d', Team.RED, 0, 0, CFG);
        a.hp = 0;
        a.ragdoll = [{ id: 'torso', x: 0, y: 0, z: 0, vx: 120, vy: 0, vz: 260, angle: 0, vAngle: 0 }] as never;
        a.deathTimer = 0.2;
        const f = frameOf(a);
        expect(f.isCorpse).toBe(true);
        const early = computeUnitPose(f, T, createUnitPose());
        const fade = computeDeathFade(a.deathTimer, a.DEATH_ANIM_DURATION);
        expect(early.anim).toBe('death');
        expect(early.progress).toBeCloseTo(fade.fall, 9);
        expect(early.alpha).toBe(1);
        const lift = deathKnockOffset(a).lift;
        expect(lift, '這組初速真的有彈起來').toBeGreaterThan(1);
        expect(early.airPx).toBeCloseTo(lift, 9);
        expect(early.flash).toBe(0);

        a.deathTimer = a.DEATH_ANIM_DURATION - UNIT_BODY.deathFadeDuration / 2;
        const late = computeUnitPose(frameOf(a), T, createUnitPose());
        const lateFade = computeDeathFade(a.deathTimer, a.DEATH_ANIM_DURATION);
        expect(late.progress).toBe(1);
        expect(late.alpha).toBeCloseTo(lateFade.alpha, 9);
        expect(late.alpha).toBeLessThan(1);
        expect(late.airPx).toBeCloseTo(deathKnockOffset(a).lift - lateFade.sink, 9);

        a.deathTimer = a.DEATH_ANIM_DURATION;
        expect(computeUnitPose(frameOf(a), T, createUnitPose()).visible).toBe(false);
    });

    it('不畫的情況：放逐中、拖曳中、出界、已回收', () => {
        const banished = new Agent('b', Team.BLUE, 0, 0, CFG);
        banished.banished = true;
        expect(computeUnitPose(frameOf(banished), T, createUnitPose()).visible).toBe(false);
        // 拖曳預覽：投影不可見，只剩棋座與實體寶石（RenderSpec §4）
        const dragged = new Agent('d', Team.BLUE, 0, 0, CFG);
        dragged.dragOverQ = dragged.dragOverR = 0;
        expect(computeUnitPose(frameOf(dragged), T, createUnitPose()).visible).toBe(false);
        const out = new Agent('o', Team.BLUE, 0, 0, CFG);
        out.outOfBounds = true;
        expect(computeUnitPose(frameOf(out), T, createUnitPose()).visible).toBe(false);
        const gone = new Agent('g', Team.BLUE, 0, 0, CFG);
        gone.hp = 0; gone.fullyDead = true;
        expect(computeUnitPose(frameOf(gone), T, createUnitPose()).visible).toBe(false);
    });
});
