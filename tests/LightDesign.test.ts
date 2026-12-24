import { afterEach, describe, expect, it, vi } from 'vitest';
import { Color, Vector3 } from 'three';
import { R3D_BIOMES, R3D_BIOME_PARAM, R3D_EVENT_LIGHT, R3D_LIGHT_DESIGN, R3D_LIGHT_DIR, R3D_POST, R3D_SKY, R3D_UNIT_POOLS, type R3dLightDesign } from '../constants/render3d';
import { biomesOf, lightDesign, lookBiomes, resolveLightDesign, skyOf } from '../engine/render3d/lighting/LightDesign';
import { contactShadowGlsl, UNIT_CONTACT_SHADOW, UNIT_POOL_CAPPED_GLSL, UNIT_POOL_GLSL } from '../engine/render3d/lighting/UnitPools';

const STEPS = R3D_LIGHT_DESIGN.STEPS;
const NOW = STEPS[0];
const UP = new Vector3(0, 1, 0);
const luma = (c: Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const query = (step: number | string) => `?${R3D_LIGHT_DESIGN.QUERY_KEY}=${step}`;

/** 主光打在朝上的面的照度（強度 × N·L） */
function sunOnTop(design: R3dLightDesign, biome: keyof typeof R3D_BIOMES): number {
    return biomesOf(design)[biome].sunIntensity * Math.max(0, new Vector3(...design.SUN_DIR).normalize().dot(UP));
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

    it('第 0 步＝現在的畫面：方向、暖色比例指回原常數，倍率是 1，群系表與天空就是原表，著色器是光池那一版', () => {
        expect(NOW.CONTACT).toBeNull();
        expect(NOW.SUN_DIR).toBe(R3D_LIGHT_DIR.SUN);
        expect(NOW.FILL_DIR).toBe(R3D_LIGHT_DIR.FILL);
        expect([NOW.EVENT_DISTANCE, NOW.EVENT_INTENSITY, NOW.FX_POOL_RANGE, NOW.FX_POOL_GAIN, NOW.RIM_GLOW_SHADOW]).toEqual([1, 1, 1, 1, 1]);
        expect(NOW.EVENT_WARM_MIX).toBe(R3D_EVENT_LIGHT.WARM_MIX);
        expect(biomesOf(NOW)).toBe(R3D_BIOMES);
        expect(skyOf(NOW)).toEqual(R3D_SKY);
        // 沒有 window 的測試環境就是第 0 步
        expect(lightDesign).toBe(NOW);
        expect(lookBiomes).toBe(R3D_BIOMES);
        expect(UNIT_CONTACT_SHADOW).toBe(false);
        expect(UNIT_POOL_GLSL).toContain('vec3 r3dUnitPools(');
        expect(UNIT_POOL_GLSL).not.toContain('r3dContactShadow');
        expect(UNIT_POOL_CAPPED_GLSL).toContain('r3dUnitPools(P, N)');
    });

    it('後一步包含前一步：前一步換掉的做法、群系表欄位、天空，後一步都還在', () => {
        for (let i = 2; i < STEPS.length; i++) {
            const prev = STEPS[i - 1], next = STEPS[i];
            if (prev.CONTACT) expect(next.CONTACT, `step ${i} contact`).toEqual(prev.CONTACT);
            if (prev.SUN_DIR !== NOW.SUN_DIR) expect(next.SUN_DIR).toEqual(prev.SUN_DIR);
            if (prev.FILL_DIR !== NOW.FILL_DIR) expect(next.FILL_DIR).toEqual(prev.FILL_DIR);
            for (const [biome, fields] of Object.entries(prev.BIOMES)) {
                expect(next.BIOMES[biome as keyof typeof R3D_BIOMES], `step ${i} ${biome}`).toMatchObject(fields);
            }
            for (const [biome, sky] of Object.entries(prev.SKY)) expect(next.SKY[biome as keyof typeof R3D_SKY]).toEqual(sky);
        }
        // 每一步都真的有改東西（和前一步不是同一列的複製）
        for (let i = 1; i < STEPS.length; i++) expect(STEPS[i], `step ${i}`).not.toEqual(STEPS[i - 1]);
    });

    it('每一步、每個地形：太陽在地平線上、不從鏡頭那一側照；頂面與格線離泛光門檻的距離和現在同一把尺', () => {
        for (let i = 0; i < STEPS.length; i++) {
            const design = STEPS[i];
            const sunDir = new Vector3(...design.SUN_DIR).normalize();
            const fillDir = new Vector3(...design.FILL_DIR).normalize();
            expect(sunDir.y, `step ${i} sun above horizon`).toBeGreaterThan(0.4);
            // 換過方向的步驟：主光不在鏡頭這一側（場景 Z 朝鏡頭），落影才看得到
            if (design.SUN_DIR !== NOW.SUN_DIR) expect(sunDir.z, `step ${i} sun side`).toBeLessThanOrEqual(0);
            for (const [name, b] of Object.entries(biomesOf(design))) {
                const light = new Color(0, 0, 0)
                    .add(new Color(b.sunColor).multiplyScalar(b.sunIntensity * Math.max(0, sunDir.dot(UP))))
                    .add(new Color(b.fillColor).multiplyScalar(b.fillIntensity * Math.max(0, fillDir.dot(UP))))
                    .add(new Color(b.hemiSky).multiplyScalar(b.hemiIntensity));
                const top = new Color(b.tileTop).multiply(light).multiplyScalar((1 + b.topJitter) / Math.PI);
                expect(luma(top), `step ${i} ${name} top`).toBeLessThan(R3D_POST.BLOOM_THRESHOLD * R3D_BIOME_PARAM.TOP_MAX_OF_BLOOM);
                expect(luma(top), `step ${i} ${name} top`).toBeGreaterThan(0.02);
                const rim = new Color(b.tileRim).multiply(light).multiplyScalar(1 / Math.PI).add(new Color(b.tileRim).multiplyScalar(b.rimGlow));
                expect(luma(rim), `step ${i} ${name} rim`).toBeLessThan(R3D_POST.BLOOM_THRESHOLD * R3D_BIOME_PARAM.RIM_MAX_OF_BLOOM);
            }
        }
    });

    it('森林換太陽方向時頂面的主光照度補回來（和現在差不到 5%）：對照板比的是設計，不是曝光', () => {
        for (let i = 1; i < STEPS.length; i++) {
            expect(sunOnTop(STEPS[i], 'FOREST') / sunOnTop(NOW, 'FOREST'), `step ${i}`).toBeGreaterThan(0.95);
            expect(sunOnTop(STEPS[i], 'FOREST') / sunOnTop(NOW, 'FOREST'), `step ${i}`).toBeLessThan(1.05);
        }
    });

    it('接地暗影的著色器：同一組 uniform、迴圈上限不變，每圈沒有除法與開根號', () => {
        const contact = STEPS.find((s) => s.CONTACT)!.CONTACT!;
        expect(contact.STRENGTH).toBeGreaterThan(0);
        expect(contact.STRENGTH).toBeLessThan(1);
        const glsl = contactShadowGlsl('r3dContactShadow', 'uPool', R3D_UNIT_POOLS.MAX, contact);
        expect(glsl).toContain(`uniform vec4 uPoolPos[${R3D_UNIT_POOLS.MAX}]`);
        expect(glsl).toContain(`i < ${R3D_UNIT_POOLS.MAX}`);
        const loop = glsl.slice(glsl.indexOf('for ('), glsl.indexOf('return dark'));
        expect(loop.match(/for \(/g)).toHaveLength(1);
        expect(loop).not.toMatch(/inversesqrt|sqrt|\/|normalize|pow|exp/);
        // 多隻取最暗的一塊，不相加
        expect(loop).toContain('dark = max(dark,');
    });

    it('有接地暗影的步驟：光池的同名函式回 0（地被照舊呼叫它），地形改乘 r3dContactShadow', async () => {
        const step = STEPS.findIndex((s) => s.CONTACT);
        vi.resetModules();
        vi.stubGlobal('location', { search: query(step) });
        const pools = await import('../engine/render3d/lighting/UnitPools');
        expect(pools.UNIT_CONTACT_SHADOW).toBe(true);
        expect(pools.UNIT_POOL_GLSL).toContain('float r3dContactShadow(vec3 P)');
        expect(pools.UNIT_POOL_GLSL).not.toContain('r3dUnitPools');
        expect(pools.UNIT_POOL_CAPPED_GLSL).toContain('vec3 r3dUnitPoolsCapped(vec3 P, vec3 N) { return vec3(0.0); }');
        expect(pools.UNIT_POOL_CAPPED_GLSL).not.toContain('for (');
    });
});
