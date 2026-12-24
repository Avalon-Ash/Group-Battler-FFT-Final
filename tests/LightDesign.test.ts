import { afterEach, describe, expect, it, vi } from 'vitest';
import { Color, MeshLambertMaterial, PointLight, Scene, ShaderLib, Vector3, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three';
import { LIGHTING } from '../constants/lighting';
import {
    R3D_BIOMES, R3D_BIOME_PARAM, R3D_EVENT_LIGHT, R3D_FLOOR_MATERIAL, R3D_FX_POOLS, R3D_LIGHT_DESIGN, R3D_LIGHT_DIR, R3D_LIGHT_MOOD, R3D_POST, R3D_SKY,
    R3D_UNIT_POOLS, type R3dBiome, type R3dLightDesign, type R3dLightMood,
} from '../constants/render3d';
import { computeDeathFade } from '../data/units/appearance/deathMotion';
import { biomesOf, faintGate, lightDesign, lookBiomes, resolveLightDesign, sideFloorOf, skyOf } from '../engine/render3d/lighting/LightDesign';
import { contactShadowGlsl, UNIT_CONTACT_SHADOW, UNIT_POOL_CAPPED_GLSL, UNIT_POOL_GLSL, UNIT_POOL_STRIDE, UnitPools } from '../engine/render3d/lighting/UnitPools';
import { TerrainShading } from '../engine/render3d/scene/terrain/TerrainShading';
import { WorldSpace } from '../engine/render3d/WorldSpace';
import { EventLightCandidates } from '../engine/renderers/bridge/EventLightCandidates';
import { RenderOpType, type RenderOpsView } from '../engine/renderers/RenderList';
import { normalizePartSpec, partLight } from '../engine/renderers/vfxparts/PartSpec';

const STEPS = R3D_LIGHT_DESIGN.STEPS;
const NOW = STEPS[0];
const UP = new Vector3(0, 1, 0);
const luma = (c: Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const query = (step: number | string) => `?${R3D_LIGHT_DESIGN.QUERY_KEY}=${step}`;
const stepWith = (has: (s: R3dLightDesign) => boolean) => STEPS.findIndex(has);
const BIOME_KEYS = Object.keys(R3D_BIOMES) as (keyof typeof R3D_BIOMES)[];

/** 照在朝上的面的光（主光、補光、天光；mood＝光的氣氛檔位的倍率） */
function topLight(design: R3dLightDesign, b: R3dBiome, mood: R3dLightMood): Color {
    const sun = new Vector3(...design.SUN_DIR).normalize(), fill = new Vector3(...design.FILL_DIR).normalize();
    return new Color(0, 0, 0)
        .add(new Color(b.sunColor).multiplyScalar(b.sunIntensity * mood.SUN * Math.max(0, sun.dot(UP))))
        .add(new Color(b.fillColor).multiplyScalar(b.fillIntensity * mood.FILL * Math.max(0, fill.dot(UP))))
        .add(new Color(b.hemiSky).multiplyScalar(b.hemiIntensity * mood.HEMI));
}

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

/** 換到某一步再載入模組（那一步的著色器字串與數值在模組載入時就定了） */
async function atStep<T>(step: number, load: () => Promise<T>): Promise<T> {
    vi.resetModules();
    vi.stubGlobal('location', { search: query(step) });
    return load();
}

/** 把 TerrainShading 補到 three 的 Lambert 片段著色器上，拿補完的字串 */
function patchedFragment(shading: { patch(material: MeshLambertMaterial, kind: 'top' | 'rim' | 'side'): void }, kind: 'top' | 'rim' | 'side'): string {
    const material = new MeshLambertMaterial();
    shading.patch(material, kind);
    const shader = { uniforms: {}, vertexShader: ShaderLib.lambert.vertexShader, fragmentShader: ShaderLib.lambert.fragmentShader } as unknown as WebGLProgramParametersWithUniforms;
    material.onBeforeCompile(shader, {} as WebGLRenderer);
    return shader.fragmentShader;
}

describe('LightDesign（?lightv）', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.resetModules();
    });

    it('沒寫、不是整數、超出範圍都是第 0 步；寫了就是那一步', () => {
        for (const search of ['', '?other=1', query(0), query('abc'), query(1.5), query(-1), query(STEPS.length)]) {
            expect(resolveLightDesign(search), search).toBe(NOW);
        }
        for (let i = 1; i < STEPS.length; i++) expect(resolveLightDesign(query(i))).toBe(STEPS[i]);
    });

    it('第 0 步＝現在的畫面：方向、暖色比例指回原常數，倍率是 1、覆寫是空的，群系表與天空就是原表，著色器是光池那一版', () => {
        expect(NOW.CONTACT).toBeNull();
        expect(NOW.SUN_DIR).toBe(R3D_LIGHT_DIR.SUN);
        expect(NOW.FILL_DIR).toBe(R3D_LIGHT_DIR.FILL);
        expect([NOW.EVENT_DISTANCE, NOW.FX_POOL_RANGE, NOW.RIM_GLOW_SHADOW]).toEqual([1, 1, 1]);
        expect([NOW.EVENT_POWER_FULL, NOW.FAINT_ALPHA]).toEqual([0, null]);
        for (const alpha of [0, 0.05, 0.5, 1]) expect(faintGate(alpha, NOW)).toBe(1);
        expect(NOW.EVENT_WARM_MIX).toBe(R3D_EVENT_LIGHT.WARM_MIX);
        expect(biomesOf(NOW)).toBe(R3D_BIOMES);
        expect(skyOf(NOW)).toEqual(R3D_SKY);
        for (const floor of Object.values(R3D_FLOOR_MATERIAL.BIOMES)) if (floor?.SIDE) expect(sideFloorOf(floor.SIDE, NOW)).toBe(floor.SIDE.SIDE_FLOOR);
        // 沒有 window 的測試環境就是第 0 步
        expect(lightDesign).toBe(NOW);
        expect(lookBiomes).toBe(R3D_BIOMES);
        expect(UNIT_CONTACT_SHADOW).toBe(false);
        expect(UNIT_POOL_GLSL).toContain('vec3 r3dUnitPools(');
        expect(UNIT_POOL_GLSL).not.toContain('r3dContactShadow');
        expect(UNIT_POOL_CAPPED_GLSL).toContain('r3dUnitPools(P, N)');
        const shading = new TerrainShading(1);
        for (const kind of ['top', 'rim', 'side'] as const) {
            const frag = patchedFragment(shading, kind);
            expect(frag, kind).toContain('r3dUnitPoolsCapped(vR3dPos');
            expect(frag, kind).not.toContain('r3dContactShadow');
            expect(frag, kind).not.toContain('r3dSunSeen');
        }
    });

    it('後一步包含前一步：前一步和現在不同的每一欄，後一步都還在', () => {
        for (let i = 2; i < STEPS.length; i++) {
            const prev = STEPS[i - 1], next = STEPS[i];
            for (const key of Object.keys(prev) as (keyof R3dLightDesign)[]) {
                if (JSON.stringify(prev[key]) === JSON.stringify(NOW[key])) continue;
                if (key === 'BIOMES' || key === 'SKY' || key === 'SIDE_FLOOR') expect(next[key], `step ${i} ${key}`).toMatchObject(prev[key]);
                else expect(next[key], `step ${i} ${key}`).toEqual(prev[key]);
            }
        }
        // 每一步都真的有改東西
        for (let i = 1; i < STEPS.length; i++) expect(JSON.stringify(STEPS[i]), `step ${i}`).not.toBe(JSON.stringify(STEPS[i - 1]));
    });

    it('便宜的排前面：第 1、2 步不移太陽與補光、不動群系表（其餘四個地形的光不變），移太陽只在最後一步', () => {
        const moved = stepWith((s) => s.SUN_DIR !== NOW.SUN_DIR);
        expect(moved).toBe(STEPS.length - 1);
        for (let i = 1; i < moved; i++) {
            expect(STEPS[i].FILL_DIR, `step ${i}`).toBe(NOW.FILL_DIR);
            expect(biomesOf(STEPS[i]), `step ${i}`).toBe(R3D_BIOMES);
            expect(STEPS[i].SIDE_FLOOR).toEqual({});
        }
        expect(stepWith((s) => s.CONTACT !== null)).toBe(1);
    });

    it('主光只轉方位：仰角與長度不變（頂面照度、單位曝光、烘焙樹的受光都跟著不變），而且不從鏡頭這一側照；強度沒有任何一步去動', () => {
        const [x0, y0, z0] = NOW.SUN_DIR;
        for (let i = 1; i < STEPS.length; i++) {
            const [x, y, z] = STEPS[i].SUN_DIR;
            expect(y, `step ${i}`).toBe(y0);
            expect(Math.hypot(x, y, z), `step ${i}`).toBeCloseTo(Math.hypot(x0, y0, z0), 10);
            // 換過方向的步驟：主光不在鏡頭這一側（場景 Z 朝鏡頭），落影才看得到；仍在左邊
            if (STEPS[i].SUN_DIR !== NOW.SUN_DIR) {
                expect(z, `step ${i}`).toBeLessThanOrEqual(0);
                expect(x, `step ${i}`).toBeLessThan(0);
            }
            for (const key of BIOME_KEYS) {
                expect(biomesOf(STEPS[i])[key].sunIntensity, `step ${i} ${key}`).toBe(R3D_BIOMES[key].sunIntensity);
                expect(biomesOf(STEPS[i])[key].sunColor, `step ${i} ${key}`).toBe(R3D_BIOMES[key].sunColor);
                expect(biomesOf(STEPS[i])[key].hemiIntensity, `step ${i} ${key}`).toBe(R3D_BIOMES[key].hemiIntensity);
            }
        }
    });

    it('曝光對齊：每一步、每個地形、兩個光的氣氛檔位，頂面的總照度（主光＋補光＋天光）亮度和現在差不到 0.5%', () => {
        for (let i = 1; i < STEPS.length; i++) {
            const biomes = biomesOf(STEPS[i]);
            expect(new Vector3(...STEPS[i].FILL_DIR).normalize().dot(UP), `step ${i} fill above horizon`).toBeGreaterThan(0.05);
            for (const key of BIOME_KEYS) {
                for (const mood of [R3D_LIGHT_MOOD.NORMAL, R3D_LIGHT_MOOD.LOW]) {
                    const ratio = luma(topLight(STEPS[i], biomes[key], mood)) / luma(topLight(NOW, R3D_BIOMES[key], mood));
                    expect(Math.abs(ratio - 1), `step ${i} ${key}`).toBeLessThan(0.005);
                }
            }
        }
    });

    it('每一步、每個地形：影內保底對受光頂面的比照 Render3DBiome 的算式仍在 0.25～0.45，頂面與格線不進泛光', () => {
        for (let i = 0; i < STEPS.length; i++) {
            const design = STEPS[i];
            const sunDir = new Vector3(...design.SUN_DIR).normalize(), fillDir = new Vector3(...design.FILL_DIR).normalize();
            for (const [name, b] of Object.entries(biomesOf(design))) {
                const floor = new Color(b.shadowFloor);
                const ambient = new Color(b.hemiSky).multiplyScalar(b.hemiIntensity)
                    .add(new Color(b.fillColor).multiplyScalar(b.fillIntensity * Math.max(0, fillDir.dot(UP)))).multiplyScalar(1 / Math.PI);
                const lit = ambient.clone().add(new Color(b.sunColor).multiplyScalar((b.sunIntensity * Math.max(0, sunDir.dot(UP))) / Math.PI));
                expect(luma(floor) / luma(lit), `step ${i} ${name} floor/lit`).toBeGreaterThan(0.25);
                expect(luma(floor) / luma(lit), `step ${i} ${name} floor/lit`).toBeLessThan(0.45);
                const light = topLight(design, b, R3D_LIGHT_MOOD.NORMAL);
                const top = new Color(b.tileTop).multiply(light).multiplyScalar((1 + b.topJitter) / Math.PI);
                expect(luma(top), `step ${i} ${name} top`).toBeLessThan(R3D_POST.BLOOM_THRESHOLD * R3D_BIOME_PARAM.TOP_MAX_OF_BLOOM);
                expect(luma(top), `step ${i} ${name} top`).toBeGreaterThan(0.02);
                const rim = new Color(b.tileRim).multiply(light).multiplyScalar(1 / Math.PI).add(new Color(b.tileRim).multiplyScalar(b.rimGlow));
                expect(luma(rim), `step ${i} ${name} rim`).toBeLessThan(R3D_POST.BLOOM_THRESHOLD * R3D_BIOME_PARAM.RIM_MAX_OF_BLOOM);
            }
        }
    });

    it('崖面保底只換這一步點名的地形', () => {
        const step = stepWith((s) => Object.keys(s.SIDE_FLOOR).length > 0);
        const design = STEPS[step];
        for (const [key, floor] of Object.entries(R3D_FLOOR_MATERIAL.BIOMES)) {
            if (!floor?.SIDE) continue;
            const over = design.SIDE_FLOOR[key as keyof typeof design.SIDE_FLOOR];
            expect(sideFloorOf(floor.SIDE, design), key).toBe(over ?? floor.SIDE.SIDE_FLOOR);
        }
        expect(Object.keys(design.SIDE_FLOOR).length).toBeGreaterThan(0);
    });

    it('接地暗影的衰減：腳底最暗、往外單調變淡、半徑外是 0、高度差太多吃不到、兩隻重疊等於較暗的那一隻、離地與屍體照規則變淡', async () => {
        const step = stepWith((s) => s.CONTACT !== null);
        const contact = STEPS[step].CONTACT!;
        const pools = await atStep(step, () => import('../engine/render3d/lighting/UnitPools'));
        const radius = WorldSpace.groundLength(contact.RADIUS_PX);
        const one = new pools.UnitPools();
        expect(one.collect(frameOf(unitOp(100, 50)))).toBe(1);
        const [fx, fy, fz] = [one.pos[0], one.pos[1], one.pos[2]];
        const at = (p: InstanceType<typeof pools.UnitPools>, dx: number, dy = 0) => pools.contactShadowAt(p, fx + dx, fy + dy, fz, contact);
        expect(at(one, 0)).toBeCloseTo(contact.STRENGTH, 6);
        let last = at(one, 0);
        for (const t of [0.2, 0.4, 0.6, 0.8]) {
            const v = at(one, radius * t);
            expect(v, `t=${t}`).toBeLessThan(last);
            expect(v, `t=${t}`).toBeGreaterThan(0);
            last = v;
        }
        expect(at(one, radius * 1.001)).toBe(0);
        expect(at(one, radius * 1.5)).toBe(0);
        // 比腳底高或低超過 REACH_PX 的地面吃不到
        expect(at(one, 0, WorldSpace.heightLength(contact.REACH_PX * 1.01))).toBe(0);
        expect(at(one, 0, -WorldSpace.heightLength(contact.REACH_PX * 1.01))).toBe(0);
        expect(at(one, 0, WorldSpace.heightLength(contact.REACH_PX * 0.5))).toBeGreaterThan(0);
        // 兩隻離半個半徑：每一點都等於「各自單獨算」裡較暗的那一個，不是相加
        const gap = contact.RADIUS_PX * 0.5;
        const other = new pools.UnitPools();
        other.collect(frameOf(unitOp(100 + gap, 50)));
        const both = new pools.UnitPools();
        expect(both.collect(frameOf(unitOp(100, 50), unitOp(100 + gap, 50)))).toBe(2);
        for (const t of [-0.5, 0, 0.25, 0.5, 0.9]) {
            const dx = radius * t;
            expect(at(both, dx), `t=${t}`).toBeCloseTo(Math.max(at(one, dx), at(other, dx)), 6);
        }
        expect(at(both, radius * 0.25)).toBeLessThanOrEqual(contact.STRENGTH);
        // 離地 LIFT_HALF_PX：剩一半
        const air = new pools.UnitPools();
        air.collect(frameOf(unitOp(100, 50, { z: contact.LIFT_HALF_PX })));
        expect(air.col[0]).toBeCloseTo(contact.STRENGTH / 2, 6);
        // 屍體：倒下播完、還沒開始淡出時暗影還在（跟著不透明度）；淡出到底才沒有
        const duration = 100;
        let fallen = 0;
        while (computeDeathFade(fallen, duration).fall < 1) fallen += 0.05;
        expect(computeDeathFade(fallen, duration).alpha).toBe(1);
        const corpse = new pools.UnitPools();
        expect(corpse.collect(frameOf(unitOp(100, 50, { corpse: { deathTimer: fallen, duration } })))).toBe(1);
        expect(corpse.col[0]).toBeCloseTo(contact.STRENGTH, 6);
        expect(corpse.collect(frameOf(unitOp(100, 50, { corpse: { deathTimer: duration, duration } })))).toBe(0);
        // 現在的光池：同一隻倒下播完的屍體已經沒有光（對照）
        expect(new UnitPools().collect(frameOf(unitOp(100, 50, { corpse: { deathTimer: fallen, duration } })))).toBe(0);
        // 腳點（地被壓草用）照舊收
        expect(both.feet[0]).toBe(both.pos[0]);
        expect(both.feet[1]).toBe(both.pos[2]);
        expect(both.feet[2]).toBe(both.pos[UNIT_POOL_STRIDE]);
    });

    it('接地暗影的著色器：同一組 uniform、迴圈上限不變，每圈沒有除法與開根號，高度範圍和 JS 版同一個數', () => {
        const contact = STEPS.find((s) => s.CONTACT)!.CONTACT!;
        const glsl = contactShadowGlsl('r3dContactShadow', 'uPool', R3D_UNIT_POOLS.MAX, contact);
        expect(glsl).toContain(`uniform vec4 uPoolPos[${R3D_UNIT_POOLS.MAX}]`);
        expect(glsl).toContain(`i < ${R3D_UNIT_POOLS.MAX}`);
        const loop = glsl.slice(glsl.indexOf('for ('), glsl.indexOf('return dark'));
        expect(loop.match(/for \(/g)).toHaveLength(1);
        expect(loop).not.toMatch(/inversesqrt|sqrt|\/|normalize|pow|exp/);
        expect(loop).toContain('dark = max(dark,');
        expect(loop).toContain(`abs(d.y) * ${(1 / WorldSpace.heightLength(contact.REACH_PX)).toFixed(4)}`);
    });

    it('接線：有接地暗影的步驟，地形的頂面與格線在影內保底之後乘暗影、側面不乘，單位不再加光', async () => {
        const step = stepWith((s) => s.CONTACT !== null);
        const [pools, terrain] = await atStep(step, async () => [await import('../engine/render3d/lighting/UnitPools'), await import('../engine/render3d/scene/terrain/TerrainShading')] as const);
        expect(pools.UNIT_CONTACT_SHADOW).toBe(true);
        expect(pools.UNIT_POOL_GLSL).toContain('float r3dContactShadow(vec3 P)');
        expect(pools.UNIT_POOL_CAPPED_GLSL).toContain('vec3 r3dUnitPoolsCapped(vec3 P, vec3 N) { return vec3(0.0); }');
        const shading = new terrain.TerrainShading(1);
        for (const kind of ['top', 'rim'] as const) {
            const frag = patchedFragment(shading, kind);
            const multiply = frag.indexOf('outgoingLight *= 1.0 - r3dContactShadow(vR3dPos);');
            expect(multiply, kind).toBeGreaterThan(frag.indexOf('vec3 r3dFloor = uShadowFloor'));
            expect(frag, kind).not.toContain('r3dUnitPoolsCapped(vR3dPos');
            expect(frag, kind).toContain('r3dFxPools(vR3dPos');
        }
        const side = patchedFragment(shading, 'side');
        expect(side).not.toContain('outgoingLight *= 1.0 - r3dContactShadow');
        expect(side).not.toContain('r3dUnitPoolsCapped(vR3dPos');
    });

    it('接線：格線自發光跟著主光的步驟，只有格線材質把 RE_Direct 換成轉手、讀主光那一次的顏色；前面的步驟沒有', async () => {
        const step = stepWith((s) => s.RIM_GLOW_SHADOW < 1);
        const terrain = await atStep(step, () => import('../engine/render3d/scene/terrain/TerrainShading'));
        const shading = new terrain.TerrainShading(1);
        const rim = patchedFragment(shading, 'rim');
        expect(rim).toContain('#define RE_Direct r3dDirectLambert');
        expect(rim).toContain('r3dSunSeen = directLight.color');
        expect(rim.indexOf('#define RE_Direct r3dDirectLambert')).toBeGreaterThan(rim.indexOf('#include <lights_lambert_pars_fragment>'));
        // 扣自發光那一段在光池與保底之前，而且不看法線
        const dim = rim.indexOf('outgoingLight -= totalEmissiveRadiance');
        expect(dim).toBeGreaterThan(0);
        expect(dim).toBeLessThan(rim.indexOf('vec3 r3dFloor = uShadowFloor'));
        expect(rim.slice(rim.indexOf('if (r3dSunSeen.r >= 0.0)'), dim)).not.toContain('normal');
        for (const kind of ['top', 'side'] as const) expect(patchedFragment(shading, kind), kind).not.toContain('r3dSunSeen');
        const before = await atStep(step - 1, () => import('../engine/render3d/scene/terrain/TerrainShading'));
        expect(patchedFragment(new before.TerrainShading(1), 'rim')).not.toContain('r3dSunSeen');
    });

    it('接線：技能光收小的步驟，事件點光的距離用該步的值、又小又淡的零件光弱很多；光池範圍與名目高度一起縮、池心亮度不變、很淡的零件不照地面', async () => {
        const step = stepWith((s) => s.EVENT_DISTANCE !== 1);
        const design = STEPS[step];
        const [events, fx] = await atStep(step, async () => [await import('../engine/render3d/lighting/EventLights'), await import('../engine/render3d/lighting/FxPools')] as const);
        const L = R3D_EVENT_LIGHT;
        const glow = partLight(normalizePartSpec({ kind: 'glow', radius: 48, ramp: 'ASH_FIRE' }))!;
        const lightsIn = (scene: Scene) => {
            const out: PointLight[] = [];
            scene.traverse((node) => { if (node instanceof PointLight) out.push(node); });
            return out;
        };
        const brightest = (scale: number, alpha: number) => {
            const scene = new Scene();
            const lights = events.createEventLights(scene, '')!;
            lights.candidates.add(0, 0, 0, true, glow, scale, alpha);
            lights.update(lights.candidates, 2);
            const points = lightsIn(scene);
            for (const p of points) expect(p.distance).toBeCloseTo(WorldSpace.groundLength(L.DISTANCE_PX * design.EVENT_DISTANCE), 6);
            return Math.max(...points.map((p) => p.intensity));
        };
        expect(design.EVENT_DISTANCE).toBeLessThan(1);
        expect(design.EVENT_WARM_MIX).toBeLessThan(L.WARM_MIX);
        const big = brightest(1, 1);
        expect(big).toBeGreaterThan(0);
        // 天氣的霧：半徑大、不透明度 0.05～0.16，整片不算光；孢子：半徑 4、不透明度 0.55，不到滿強度的三成；不透明的小特效不受不透明度門檻影響
        const [faintFrom, faintTo] = design.FAINT_ALPHA!;
        for (const alpha of [0.05, 0.16]) {
            expect(alpha).toBeLessThan(faintFrom);
            expect(faintGate(alpha, design)).toBe(0);
            expect(brightest(1.5, alpha)).toBe(0);
        }
        expect(faintGate(faintTo, design)).toBe(1);
        expect(faintGate(1, design)).toBe(1);
        expect(faintGate((faintFrom + faintTo) / 2, design)).toBeCloseTo(0.5, 6);
        expect(brightest(4 / 48, 0.55)).toBeLessThan(big * 0.3);

        const P = LIGHTING.PART_LIGHT;
        const poolOf = (radius: number, alpha: number, ground: boolean) => {
            const candidates = new EventLightCandidates(L.CANDIDATES_MAX, 0);
            candidates.add(0, 0, 0, ground, { radius, color: [0.5, 0.25, 1] } as unknown as Parameters<EventLightCandidates['add']>[4], 1, alpha);
            const pools = new fx.FxPools(L.CANDIDATES_MAX);
            expect(pools.collect(candidates)).toBe(1);
            return { lift: pools.pos[1], reach: pools.pos[3], color: pools.col[0] + pools.col[1] + pools.col[2] };
        };
        /** poolLightGlsl 池心（光源正下方）的衰減：只看 高度 ÷ 範圍 */
        const centre = (lift: number, reach: number) => { const t = (lift * lift) / (reach * reach); return Math.max(0, 1 - t) ** 2 / (1 + t / P.KNEE); };
        for (const [radius, ground] of [[10, false], [10, true], [8, false], [30, true]] as const) {
            const pool = poolOf(radius, 1, ground);
            expect(pool.reach, `r=${radius}`).toBeCloseTo(WorldSpace.groundLength(radius * P.RANGE_PER_RADIUS * design.FX_POOL_RANGE), 6);
            const nominal = ground ? P.HEIGHT_GROUND : P.HEIGHT_AIR;
            expect(pool.lift, `r=${radius}`).toBeCloseTo(WorldSpace.groundLength(nominal * design.FX_POOL_RANGE), 6);
            // 池心亮度和現在（高度、範圍都沒縮）一樣
            expect(centre(pool.lift, pool.reach), `r=${radius}`).toBeCloseTo(centre(nominal, radius * P.RANGE_PER_RADIUS), 6);
            expect(pool.color, `r=${radius}`).toBeCloseTo((0.5 + 0.25 + 1) * P.INTENSITY * R3D_FX_POOLS.GAIN, 5);
        }
        expect(centre(P.HEIGHT_AIR, 10 * P.RANGE_PER_RADIUS)).toBeGreaterThan(0);
        // 很淡的零件（天氣的霧，不透明度 0.16 以下）：光池沒有光；門檻以上照不透明度等比例
        expect(poolOf(60, 0.16, false).color).toBe(0);
        expect(poolOf(60, 0.6, false).color).toBeCloseTo(poolOf(60, 1, false).color * 0.6, 5);
    });
});
