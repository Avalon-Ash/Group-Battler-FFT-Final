import { describe, expect, it } from 'vitest';
import { Color, type InstancedMesh, MeshLambertMaterial, PointLight, Scene, ShaderLib, Vector3, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three';
import { DEFAULT_HEX_LAYOUT, HEX_SIZE } from '../constants';
import { LIGHTING } from '../constants/lighting';
import { R3D_BIOMES, R3D_CONTACT_SHADOW as C, R3D_LUMA_709, R3D_OBSTACLE, R3D_SKY } from '../constants/render3d';
import { computeDeathFade, computeDeathOffset } from '../data/units/appearance/deathMotion';
import { CONTACT_SHADOW_GLSL, CONTACT_SHADOW_STRIDE, ContactShadows } from '../engine/render3d/lighting/ContactShadows';
import { createEventLights } from '../engine/render3d/lighting/EventLights';
import { GroundCover } from '../engine/render3d/scene/terrain/GroundCover';
import { TerrainMesh } from '../engine/render3d/scene/terrain/TerrainMesh';
import { TerrainShading } from '../engine/render3d/scene/terrain/TerrainShading';
import { TILE_LIGHTS_FRAGMENT } from '../engine/render3d/lighting/TileLights';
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
        expect(CONTACT_SHADOW_GLSL).toContain('return uFootPos[i].w * t * t;');
        for (const glsl of [CONTACT_SHADOW_GLSL, TILE_LIGHTS_FRAGMENT]) expect(glsl).toContain('dark = max(dark, r3dFoot(i, P));');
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
        // 被打飛的屍體：彈起的高度在擊飛位移裡，不在 physics.z
        const flung = unitOp(0, 0, { corpse: { deathTimer: 0.2, duration: 2 } });
        (flung.unitFrame.agent as unknown as { ragdoll: object[] }).ragdoll = [{ id: 'torso', vx: 0, vy: 0, vz: 150 }];
        const { lift } = computeDeathOffset(0, 0, 150, 0.2);
        expect(lift).toBeGreaterThan(10);
        expect(strengthOf(flung)).toBeCloseTo(C.STRENGTH * C.LIFT_HALF_PX / (C.LIFT_HALF_PX + lift), 5);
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
        // 地塊只查踩著那一格的單位（TileLights），地被全查：同一個單塊函式
        const use = 'outgoingLight *= 1.0 - r3dTileFeet(', useAll = 'outgoingLight *= 1.0 - r3dContactShadow(';
        for (const kind of ['top', 'rim'] as const) {
            const frag = patch(kind);
            expect(frag.indexOf(use), kind).toBeGreaterThan(frag.indexOf('uShadowFloor * diffuseColor.rgb'));
        }
        for (const any of [use, useAll]) expect(patch('side')).not.toContain(any);
        // 側面的保底乘底色一次就好：底色已含縫與牆腳的壓暗，再乘一次牆腳會黑成一塊
        const side = patch('side');
        expect(side).toContain('uSideFloor * diffuseColor.rgb * smoothstep(');
        expect(side).not.toMatch(/uSideFloor[^;]*r3dSide(Seam|Foot)/);
        const cover = new GroundCover(null, shading.poolUniforms(), 1) as unknown as { material: MeshLambertMaterial };
        expect(patchedFragment(cover.material)).toContain(useAll);
    });
});

describe('地形每幀收腳下暗影', () => {
    it('TerrainMesh.sync 把這一幀的單位交給著色器（地形與地被共用同一份 uniform）', () => {
        const terrain = new TerrainMesh('');
        const { uFootCount, uFootPos } = (terrain as unknown as { shading: TerrainShading }).shading.poolUniforms();
        terrain.sync(frameOf(unitOp(100, 50), unitOp(300, 80)), { w: 4, h: 4, offsetX: 0, offsetY: 0, layout: DEFAULT_HEX_LAYOUT }, []);
        expect(uFootCount.value).toBe(2);
        expect(uFootPos.value[3]).toBeCloseTo(C.STRENGTH, 6);
        terrain.sync(frameOf(), { w: 4, h: 4, offsetX: 0, offsetY: 0, layout: DEFAULT_HEX_LAYOUT }, []);
        expect(uFootCount.value).toBe(0);
    });

    it('地塊網格一建好就有實例色：還沒有地塊的那一幀不會編出另一支著色器', () => {
        const terrain = new TerrainMesh('');
        terrain.sync(frameOf(), { w: 4, h: 4, offsetX: 0, offsetY: 0, layout: DEFAULT_HEX_LAYOUT }, []);
        expect((terrain as unknown as { mesh: InstancedMesh }).mesh.instanceColor).not.toBeNull();
    });
});

describe('背景與發光物不搶戲', () => {
    const luma = (hex: number) => { const c = new Color(hex); return c.r * R3D_LUMA_709[0] + c.g * R3D_LUMA_709[1] + c.b * R3D_LUMA_709[2]; };

    it('天空最亮的雲比格線暗得多（格線是島上受光最亮的線）', () => {
        for (const [biome, sky] of Object.entries(R3D_SKY)) {
            const line = luma(R3D_BIOMES[biome as keyof typeof R3D_BIOMES].tileRim);
            for (const key of ['deep', 'haze', 'cloudLit', 'cloudShade', 'glow'] as const) expect(luma(sky[key]) / line, `${biome} ${key}`).toBeLessThan(0.4);
        }
    });

    it('只亮尖端的模型檔都是冰晶真的在用的檔', () => {
        const spec = R3D_OBSTACLE.MODELS.ICE_CRYSTAL;
        const used = new Set([spec.link, ...Object.values(spec.roles).flat()].map((s) => s?.file));
        for (const file of R3D_OBSTACLE.GLOW_TIP.FILES) expect(used.has(file), file).toBe(true);
        expect(R3D_OBSTACLE.GLOW_TIP.FROM).toBeGreaterThan(0);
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

    it('特效光池只染旁邊一格半（半徑 32 的命中光暈）；小投射物（半徑 10）也照得到地面：名目高度在範圍之內', () => {
        const P = LIGHTING.PART_LIGHT;
        expect(32 * P.RANGE_PER_RADIUS).toBeLessThan(HEX_SIZE * Math.sqrt(3) * 1.5);
        for (const height of [P.HEIGHT_AIR, P.HEIGHT_GROUND]) expect((height / (10 * P.RANGE_PER_RADIUS)) ** 2).toBeLessThan(0.5);
    });
});
