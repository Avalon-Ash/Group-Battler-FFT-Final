import { describe, expect, it } from 'vitest';
import { Color, MeshLambertMaterial, PointLight, Scene, ShaderLib, Vector3, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three';
import { HEX_SIZE } from '../constants';
import { LIGHTING } from '../constants/lighting';
import { R3D_CONTACT_SHADOW as C, R3D_EVENT_LIGHT as L } from '../constants/render3d';
import { computeDeathFade } from '../data/units/appearance/deathMotion';
import { CONTACT_SHADOW_GLSL, CONTACT_SHADOW_STRIDE, ContactShadows } from '../engine/render3d/lighting/ContactShadows';
import { createEventLights } from '../engine/render3d/lighting/EventLights';
import { GroundCover } from '../engine/render3d/scene/terrain/GroundCover';
import { TerrainShading } from '../engine/render3d/scene/terrain/TerrainShading';
import { WorldSpace } from '../engine/render3d/WorldSpace';
import { RenderOpType, type RenderOpsView } from '../engine/renderers/RenderList';
import { normalizePartSpec, partLight } from '../engine/renderers/vfxparts/PartSpec';

// 打光設計（ADR 0072）：單位腳下是暗影不是光；技能光只染旁邊、留著自己的顏色

/** 一隻站在 (footX, footY) 的單位（或屍體）的 RenderOp */
function unitOp(footX: number, footY: number, extra: { z?: number; corpse?: { deathTimer: number; duration: number } } = {}) {
    return {
        type: extra.corpse ? RenderOpType.CORPSE : RenderOpType.UNIT,
        unitFrame: {
            footX, footY, drawY: footY, isCorpse: !!extra.corpse,
            agent: { team: 0, physics: { z: extra.z ?? 0 }, deathTimer: extra.corpse?.deathTimer ?? 0, DEATH_ANIM_DURATION: extra.corpse?.duration ?? 1 },
        },
    };
}
const frameOf = (...ops: ReturnType<typeof unitOp>[]) => ({ count: ops.length, ops }) as unknown as RenderOpsView;
const strengthOf = (op: ReturnType<typeof unitOp>) => {
    const contacts = new ContactShadows();
    return contacts.collect(frameOf(op)) ? contacts.pos[3] : 0;
};

/** 把材質的補丁套到 three 的 Lambert 片段著色器上，拿補完的字串 */
function patchedFragment(material: MeshLambertMaterial): string {
    const shader = { uniforms: {}, vertexShader: ShaderLib.lambert.vertexShader, fragmentShader: ShaderLib.lambert.fragmentShader } as unknown as WebGLProgramParametersWithUniforms;
    material.onBeforeCompile(shader, {} as WebGLRenderer);
    return shader.fragmentShader;
}

describe('接地暗影', () => {
    it('著色器：腳底最暗，到半徑或高度差的上限剛好是 0，多隻取最暗的一塊', () => {
        const [, ground, height] = /float t = max\(0\.0, 1\.0 - dot\(d\.xz, d\.xz\) \* ([\d.]+) - abs\(d\.y\) \* ([\d.]+)\);/.exec(CONTACT_SHADOW_GLSL)!;
        expect(Number(ground) * WorldSpace.groundLength(C.RADIUS_PX) ** 2).toBeCloseTo(1, 3);
        expect(Number(height) * WorldSpace.heightLength(C.REACH_PX)).toBeCloseTo(1, 3);
        expect(CONTACT_SHADOW_GLSL).toContain('dark = max(dark, uFootPos[i].w * t * t);');
        expect(CONTACT_SHADOW_GLSL).toContain(`i < ${C.MAX}`);
    });

    it('每隻單位一塊，位置就是腳底；腳點另外給地被', () => {
        const contacts = new ContactShadows();
        expect(contacts.collect(frameOf(unitOp(100, 50), unitOp(300, 80)))).toBe(2);
        const foot = WorldSpace.fromUnitFrame(unitOp(300, 80).unitFrame as unknown as Parameters<typeof WorldSpace.fromUnitFrame>[0], 0, new Vector3());
        const o = CONTACT_SHADOW_STRIDE;
        expect([contacts.pos[o], contacts.pos[o + 1], contacts.pos[o + 2]].map((v) => +v.toFixed(4))).toEqual([foot.x, foot.y, foot.z].map((v) => +v.toFixed(4)));
        expect([contacts.feet[2], contacts.feet[3]]).toEqual([contacts.pos[o], contacts.pos[o + 2]]);
    });

    it('離地越遠越淡，往上飛和往下掉一樣；屍體跟著本體的不透明度', () => {
        expect(strengthOf(unitOp(0, 0))).toBeCloseTo(C.STRENGTH, 6);
        for (const z of [C.LIFT_HALF_PX, -C.LIFT_HALF_PX]) expect(strengthOf(unitOp(0, 0, { z }))).toBeCloseTo(C.STRENGTH / 2, 6);
        expect(strengthOf(unitOp(0, 0, { z: -400 }))).toBeLessThan(C.STRENGTH * 0.1);
        const duration = 2;
        for (const deathTimer of [0.5, 1, 1.5, 1.9]) {
            const { alpha } = computeDeathFade(deathTimer, duration, { fall: 0, alpha: 1, sink: 0 });
            expect(strengthOf(unitOp(0, 0, { corpse: { deathTimer, duration } }))).toBeCloseTo(C.STRENGTH * Math.max(0, alpha), 5);
        }
    });

    it('地形頂面與格線在影內保底之後乘暗影、側面不乘；地被吃同一塊', () => {
        const shading = new TerrainShading(1);
        const patch = (kind: 'top' | 'rim' | 'side') => {
            const material = new MeshLambertMaterial();
            shading.patch(material, kind);
            return patchedFragment(material);
        };
        const use = 'outgoingLight *= 1.0 - r3dContactShadow(';
        for (const kind of ['top', 'rim'] as const) {
            const frag = patch(kind);
            expect(frag.indexOf(use), kind).toBeGreaterThan(frag.indexOf('uShadowFloor * diffuseColor.rgb'));
        }
        expect(patch('side')).not.toContain(use);
        const cover = new GroundCover(null, shading.poolUniforms(), 1) as unknown as { material: MeshLambertMaterial };
        expect(patchedFragment(cover.material)).toContain(use);
    });
});

describe('技能光', () => {
    const lit = (ramp: 'STATUS_ICE' | 'ASH_FIRE') => {
        const scene = new Scene();
        const events = createEventLights(scene, '')!;
        events.candidates.add(0, 0, 0, true, partLight(normalizePartSpec({ kind: 'glow', radius: 48, ramp }))!, 1, 1);
        events.update(events.candidates, 2);
        const lights: PointLight[] = [];
        scene.traverse((node) => { if (node instanceof PointLight) lights.push(node); });
        return lights.sort((a, b) => b.intensity - a.intensity)[0];
    };

    it('只染旁邊：點光照不到三格半外', () => {
        expect(lit('ASH_FIRE').distance).toBeLessThanOrEqual(WorldSpace.groundLength(HEX_SIZE * Math.sqrt(3) * 3.5));
    });

    it('留著自己的顏色：冰的光是冷的、火的光是暖的', () => {
        const ice: Color = lit('STATUS_ICE').color, fire: Color = lit('ASH_FIRE').color;
        expect(ice.b).toBeGreaterThan(ice.r * 2);
        expect(fire.r).toBeGreaterThan(fire.b * 2);
    });

    it('小投射物（半徑 10）的光池也照得到地面：名目高度在範圍之內', () => {
        const P = LIGHTING.PART_LIGHT;
        for (const height of [P.HEIGHT_AIR, P.HEIGHT_GROUND]) expect((height / (10 * P.RANGE_PER_RADIUS)) ** 2).toBeLessThan(0.5);
    });
});
