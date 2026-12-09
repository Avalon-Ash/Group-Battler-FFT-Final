// 群系表（constants/render3d.ts 的 R3D_BIOMES，開案書 render-arch §4.4）：每個地形一列，唯一的套用點是 BiomeLook。
// 這裡不經 GL：只驗表本身、套用函式送出去的值、以及「地塊是最暗的一層」這條明度規則（算的，不是量的）。
import { describe, it, expect } from 'vitest';
import { Color, Scene, Vector3 } from 'three';
import { BiomeLook, type LookState } from '../engine/render3d/lighting/BiomeLook';
import { R3D_BIOMES, R3D_BIOME_PARAM, R3D_LIGHT_DIR, R3D_LIGHT_LEVEL, R3D_POST, R3D_SHADOW, R3D_UNIT, type R3dBiome } from '../constants/render3d';
import { SCENE_DB } from '../data/scenes';

const UP = new Vector3(0, 1, 0);
const luma = (c: Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

/** 記下 BiomeLook 送出去的值的假接收端 */
function harness() {
    const scene = new Scene();
    const sent: { lighting: LookState | null; terrain: LookState | null; exposure: number | null } = { lighting: null, terrain: null, exposure: null };
    const look = new BiomeLook({
        scene,
        lighting: { setLook: (l) => { sent.lighting = l; } },
        terrain: { setLook: (l) => { sent.terrain = l; } },
        obstacles: { setLook: () => undefined },
        backend: { setExposure: (e) => { sent.exposure = e; } },
    });
    return { scene, sent, look };
}

describe('群系表', () => {
    it('單位受光上限（R3D_UNIT.DIRECT_LIGHT_CAP）高於每個地形平常的日光加補光：只擋貼近的事件光', () => {
        const peak = (hex: number) => Math.max((hex >> 16) & 0xff, (hex >> 8) & 0xff, hex & 0xff) / 0xff;
        for (const b of Object.values(R3D_BIOMES)) {
            const normal = (b.sunIntensity * peak(b.sunColor) + b.fillIntensity * peak(b.fillColor)) * R3D_LIGHT_LEVEL;
            expect(R3D_UNIT.DIRECT_LIGHT_CAP).toBeGreaterThan(normal);
        }
    });

    it('data/scenes.ts 的每個 textureType 都有一列，沒有多的', () => {
        const used = [...new Set(SCENE_DB.map((s) => s.textureType))].sort();
        expect(Object.keys(R3D_BIOMES).sort()).toEqual(used);
    });

    it('套用函式把一列的每個欄位都送出去（加了欄位沒接上就紅）', () => {
        const { sent, look, scene } = harness();
        look.update('MAGMA', 0, false);
        const row = R3D_BIOMES.MAGMA;
        const state = sent.terrain;
        expect(state).not.toBeNull();
        expect(sent.lighting).toBe(state);
        for (const key of Object.keys(row) as (keyof R3dBiome)[]) {
            const value = state![key];
            if (value instanceof Color) expect(value.getHex(), key).toBe(row[key]);
            else expect(value, key).toBe(row[key]);
        }
        expect(sent.exposure).toBe(row.exposure);
        expect((scene.background as Color).getHex()).toBe(row.background);
        expect(scene.fog?.color.getHex()).toBe(row.fogColor);
    });

    it('第一次直接套用；換地形時整組內插，走完 BLEND_S 就是新的那一列', () => {
        const { sent, look } = harness();
        look.update('FOREST', 0, false);
        expect(look.describe()).toEqual({ biome: 'FOREST', blend: 1 });
        expect(sent.terrain!.tileTop.getHex()).toBe(R3D_BIOMES.FOREST.tileTop);

        look.update('ICE', 0, false);
        expect(look.describe().blend).toBe(0);
        // 剛換的那一幀還是舊的樣子，不跳
        expect(sent.terrain!.tileTop.getHex()).toBe(R3D_BIOMES.FOREST.tileTop);
        look.update('ICE', R3D_BIOME_PARAM.BLEND_S / 2, false);
        const mid = sent.terrain!.sunIntensity;
        expect(mid).toBeCloseTo((R3D_BIOMES.FOREST.sunIntensity + R3D_BIOMES.ICE.sunIntensity) / 2, 6);
        look.update('ICE', R3D_BIOME_PARAM.BLEND_S, false);
        expect(look.describe()).toEqual({ biome: 'ICE', blend: 1 });
        expect(sent.terrain!.tileTop.getHex()).toBe(R3D_BIOMES.ICE.tileTop);
        expect(sent.exposure).toBe(R3D_BIOMES.ICE.exposure);

        // 走完之後不再重送
        sent.terrain = null;
        look.update('ICE', 1, false);
        expect(sent.terrain).toBeNull();
    });

    it('轉場中換地形（黑幕蓋著）直接套用，不內插：新地圖不會帶著上一個地形的顏色升上來', () => {
        const { sent, look } = harness();
        look.update('ICE', 0, false);
        look.update('VOID', 0, true);
        expect(look.describe()).toEqual({ biome: 'VOID', blend: 1 });
        expect(sent.terrain!.tileTop.getHex()).toBe(R3D_BIOMES.VOID.tileTop);
        expect(sent.lighting!.sunIntensity).toBe(R3D_BIOMES.VOID.sunIntensity);
        // 內插到一半時進了轉場、地形沒再換：照原來的內插走完，不跳
        look.update('MAGMA', 0, false);
        look.update('MAGMA', R3D_BIOME_PARAM.BLEND_S / 2, true);
        expect(look.describe().blend).toBeCloseTo(0.5, 6);
    });

    it('影內保底（shadowFloor）：偏冷、亮度是受光頂面的 0.25～0.45 倍（線性光，算的；量到的 0.35～0.6 在 tools/ui-e2e/r3d-shots），而且不影響受光面', () => {
        const sunDir = new Vector3(...R3D_LIGHT_DIR.SUN).normalize();
        const fillDir = new Vector3(...R3D_LIGHT_DIR.FILL).normalize();
        for (const [name, b] of Object.entries(R3D_BIOMES)) {
            const floor = new Color(b.shadowFloor);
            // 偏冷：藍分量不低於紅分量（暖色的影子會讓暗部更髒）
            expect(floor.b, `${name} cool`).toBeGreaterThanOrEqual(floor.r);
            const ambient = new Color(b.hemiSky).multiplyScalar(b.hemiIntensity)
                .add(new Color(b.fillColor).multiplyScalar(b.fillIntensity * Math.max(0, fillDir.dot(UP)))).multiplyScalar(1 / Math.PI);
            const lit = ambient.clone().add(new Color(b.sunColor).multiplyScalar((b.sunIntensity * Math.max(0, sunDir.dot(UP))) / Math.PI));
            // 受光的頂面比保底亮得多：max(受光, 保底) 在受光處等於受光（保底不會把亮處墊高）
            expect(lit.r, `${name} r`).toBeGreaterThan(floor.r);
            expect(lit.g, `${name} g`).toBeGreaterThan(floor.g);
            expect(lit.b, `${name} b`).toBeGreaterThan(floor.b);
            expect(luma(floor) / luma(lit), `${name} floor/lit`).toBeGreaterThan(0.25);
            expect(luma(floor) / luma(lit), `${name} floor/lit`).toBeLessThan(0.45);
        }
    });

    it('影子邊緣的柔度：兩個陰影圖尺寸各有自己的 PCF 半徑，桌機（圖較大）的半徑不小於受限裝置', () => {
        expect(R3D_SHADOW.RADIUS).toBeGreaterThanOrEqual(2);
        expect(R3D_SHADOW.RADIUS_DESKTOP).toBeGreaterThanOrEqual(R3D_SHADOW.RADIUS);
        expect(R3D_SHADOW.MAP_SIZE_DESKTOP).toBeGreaterThanOrEqual(R3D_SHADOW.MAP_SIZE);
    });

    it('地塊是最暗的一層：每個地形的頂面受光後離泛光門檻很遠（冰原、沙漠不會自己發亮）', () => {
        const sunDir = new Vector3(...R3D_LIGHT_DIR.SUN).normalize();
        const fillDir = new Vector3(...R3D_LIGHT_DIR.FILL).normalize();
        for (const [name, b] of Object.entries(R3D_BIOMES)) {
            // three 的 Lambert：出射＝底色 ×（各光的顏色 × 強度 × N·L 加總）÷ π；半球光對朝上的面是整個天空色
            const light = new Color(0, 0, 0)
                .add(new Color(b.sunColor).multiplyScalar(b.sunIntensity * Math.max(0, sunDir.dot(UP))))
                .add(new Color(b.fillColor).multiplyScalar(b.fillIntensity * Math.max(0, fillDir.dot(UP))))
                .add(new Color(b.hemiSky).multiplyScalar(b.hemiIntensity));
            const top = new Color(b.tileTop).multiply(light).multiplyScalar((1 + b.topJitter) / Math.PI);
            expect(luma(top), name).toBeLessThan(R3D_POST.BLOOM_THRESHOLD * R3D_BIOME_PARAM.TOP_MAX_OF_BLOOM);
            // 也不能暗到只剩輪廓
            expect(luma(top), name).toBeGreaterThan(0.02);
            // 格線（倒角，法線大致朝上）：受光加上自己發的光，看得清楚但不進泛光
            const rim = new Color(b.tileRim).multiply(light).multiplyScalar(1 / Math.PI).add(new Color(b.tileRim).multiplyScalar(b.rimGlow));
            expect(luma(rim), `${name} rim`).toBeLessThan(R3D_POST.BLOOM_THRESHOLD * R3D_BIOME_PARAM.RIM_MAX_OF_BLOOM);
        }
    });
});
