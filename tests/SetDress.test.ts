// S4 島緣佈景（scene-design §6）：用真的沙漠階地配方驗擺位的結構性質。
import { describe, expect, it } from 'vitest';
import { BLOCK_HEIGHT, HEX_SIZE, ISO_SCALE_Y } from '../constants';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { R3D_OBSTACLE, R3D_SETDRESS } from '../constants/render3d';
import { createRandomStream } from '../engine/math/rng';
import { SetDress } from '../engine/render3d/scene/setdress/SetDress';
import { captureSetDressSite, fallStreak, planSetDress, type SetDressMap } from '../engine/render3d/scene/setdress/setDressPlan';
import { planMap } from '../engine/systems/map/recipes/planMap';
import { HexUtils, type MapConfig } from '../engine/utils';
import { TERRAIN_AMBIENCE } from '../data/vfx/terrainAmbience';
import { GAME_APP_PARAM } from '../constants/ui';
import type { TerrainAmbienceBiome } from '../types';

const SEEDS = 60;
const RADIUS = 7;
const BIOME: TerrainAmbienceBiome = 'DESERT';
const SIDE = (RADIUS - 1) * 2;
const CONFIG: MapConfig = { w: SIDE, h: SIDE, offsetX: 0, offsetY: 0, layout: 'POINTY' };
/** 縮圈測試拿掉幾環 */
const SHRINK_RINGS = 3;
/** 落瀑取樣：幾個時刻、每次隔幾秒 */
const FALL_SAMPLES = 80;
const FALL_SAMPLE_SEC = 0.173;
/** 其餘地形各試幾顆種子 */
const BOWL_SEEDS = 20;


interface TestMap extends SetDressMap { generation: number; mapKeys: Set<string> }

function desertMap(seed: number): TestMap {
    const plan = planMap({ recipe: 'TERRACE', radius: RADIUS, mapConfig: CONFIG, biome: BIOME, rand: createRandomStream(seed) });
    return {
        generation: seed,
        mapKeys: new Set(plan.tiers.keys()),
        roads: new Set(plan.roads),
        obstacles: new Map([...plan.obstacles].map((key) => [key, 'SANDSTONE'])),
        getHeightByKey: (key) => (plan.tiers.get(key) ?? 0) * BLOCK_HEIGHT,
    };
}

const maps = Array.from({ length: SEEDS }, (_, seed) => desertMap(seed + 1));

describe('S4 島緣佈景', () => {
    it('每張圖主地標恰好 1 個，外加一圈小浮島（至少一半的位置有、不超過 RING.COUNT）；兩側都會出現', () => {
        const sides = new Set<boolean>();
        for (const map of maps) {
            const site = captureSetDressSite(map, CONFIG)!;
            const { anchors } = planSetDress(BIOME, site);
            expect(anchors.filter((a) => a.role === 'LANDMARK')).toHaveLength(1);
            const islets = anchors.filter((a) => a.role === 'ISLET').length;
            expect(islets).toBeLessThanOrEqual(R3D_SETDRESS.RING.COUNT);
            expect(islets).toBeGreaterThanOrEqual(R3D_SETDRESS.RING.COUNT / 2);
            sides.add(site.side < R3D_SETDRESS.SIDE_SPLIT);
        }
        expect(sides.size).toBe(2);
    });

    it('所有佈景物都在格外：最近的格不在島上，離每個格心都超過一格的外接圓半徑', () => {
        for (const map of maps) {
            const site = captureSetDressSite(map, CONFIG)!;
            // 兩種橫向擺位都要不占格（測試圖的取景長寬比都比 SIDE_ASPECT 寬，硬設才走得到側邊那支）
            const placed = [R3D_SETDRESS.SIDE_ASPECT - 0.5, R3D_SETDRESS.SIDE_ASPECT + 0.5].flatMap((fitAspect) => planSetDress(BIOME, { ...site, fitAspect }).placed);
            expect(placed.length).toBeGreaterThan(0);
            const centres = [...map.mapKeys].map((key) => {
                const hex = HexUtils.parseKey(key);
                const p = HexUtils.toPx(hex.q, hex.r, CONFIG);
                return { x: p.x, y: p.y / ISO_SCALE_Y };
            });
            for (const item of placed) {
                expect(map.mapKeys.has(HexUtils.key(HexUtils.fromPx(item.x, item.y * ISO_SCALE_Y, CONFIG)))).toBe(false);
                // 先取最近的格心再比一次（每個格心各 expect 一次在全套測試滿載時會逾時）
                expect(Math.min(...centres.map((c) => Math.hypot(item.x - c.x, item.y - c.y)))).toBeGreaterThan(HEX_SIZE);
            }
        }
    });

    it('地標與小浮島的地面都不高過最高的地塊；直立畫面的擺位一樣在格外', () => {
        for (const map of maps) {
            const site = captureSetDressSite(map, CONFIG)!;
            for (const anchor of planSetDress(BIOME, site).anchors) expect(anchor.heightPx).toBeLessThanOrEqual(site.topHeightPx);
            const behind = planSetDress(BIOME, site, 'BACK_BEHIND');
            expect(behind.anchors.filter((a) => a.role === 'LANDMARK')).toHaveLength(1);
            for (const item of behind.placed) {
                expect(map.mapKeys.has(HexUtils.key(HexUtils.fromPx(item.x, item.y * ISO_SCALE_Y, CONFIG)))).toBe(false);
            }
        }
    });

    it('落瀑：源頭在格外；每條沙條任何時刻都在源頭與底端之間', () => {
        const site = captureSetDressSite(maps[0], CONFIG)!;
        const { fall } = planSetDress(BIOME, site);
        expect(fall).not.toBeNull();
        expect(maps[0].mapKeys.has(HexUtils.key(HexUtils.fromPx(fall!.x, fall!.y * ISO_SCALE_Y, CONFIG)))).toBe(false);
        const out = { aside: 0, top: 0, bottom: 0, width: 1 };
        for (let i = 0; i < fall!.spec.STREAKS; i++) {
            for (let t = 0; t < FALL_SAMPLES; t++) {
                fallStreak(fall!.spec, i, t * FALL_SAMPLE_SEC, out);
                expect(out.top).toBeLessThanOrEqual(0);
                expect(out.bottom).toBeGreaterThanOrEqual(-fall!.spec.LENGTH_PX);
                expect(out.top).toBeGreaterThanOrEqual(out.bottom);
                expect(Math.abs(out.aside)).toBeLessThanOrEqual(fall!.spec.HALF_WIDTH_PX);
            }
        }
    });

    it('縮圈不動：同一張圖拿掉外圈幾環，佈景和開局時是同一份', () => {
        for (const map of maps.slice(0, 10)) {
            const setDress = new SetDress('');
            const before = setDress.sync(BIOME, map, CONFIG);
            expect(before.length).toBeGreaterThan(0);
            for (const key of [...map.mapKeys]) {
                if (HexUtils.dist(HexUtils.parseKey(key), { q: 0, r: 0 }) > RADIUS - SHRINK_RINGS) map.mapKeys.delete(key);
            }
            expect(setDress.sync(BIOME, map, CONFIG)).toBe(before);
        }
    });

    it('每個登記的地形（沒有路的舊碗配方）：兩側都會出現、全部在格外、主地標 1 個', () => {
        for (const biome of Object.keys(R3D_SETDRESS.LANDMARKS) as TerrainAmbienceBiome[]) {
            const sides = new Set<boolean>();
            for (let seed = 1; seed <= BOWL_SEEDS; seed++) {
                const plan = planMap({ recipe: 'BOWL', radius: RADIUS, mapConfig: CONFIG, biome, rand: createRandomStream(seed) });
                const map: TestMap = {
                    generation: seed,
                    mapKeys: new Set(plan.tiers.keys()),
                    roads: new Set(plan.roads),
                    obstacles: new Map([...plan.obstacles].map((key) => [key, 'ANY'])),
                    getHeightByKey: (key) => (plan.tiers.get(key) ?? 0) * BLOCK_HEIGHT,
                };
                const site = captureSetDressSite(map, CONFIG)!;
                sides.add(site.side < R3D_SETDRESS.SIDE_SPLIT);
                const { anchors } = planSetDress(biome, site);
                expect(anchors.filter((x) => x.role === 'LANDMARK')).toHaveLength(1);
                const placed = [R3D_SETDRESS.SIDE_ASPECT - 0.5, R3D_SETDRESS.SIDE_ASPECT + 0.5].flatMap((fitAspect) => planSetDress(biome, { ...site, fitAspect }).placed);
                for (const item of placed) {
                    expect(map.mapKeys.has(HexUtils.key(HexUtils.fromPx(item.x, item.y * ISO_SCALE_Y, CONFIG)))).toBe(false);
                }
            }
            expect(sides.size, biome).toBe(2);
        }
    });

    it('baked 的地標件（TreeGen 樹）：檔案在 public 裡、照原色畫，交給障礙物層的造形帶著 baked', () => {
        const bakedFiles = new Set<string>();
        for (const landmark of Object.values(R3D_SETDRESS.LANDMARKS)) {
            for (const p of landmark.pieces) {
                if (!p.baked) continue;
                bakedFiles.add(p.file);
                expect(p.paint, p.file).toBe(true);
                expect(existsSync(join('public', R3D_OBSTACLE.DIR, p.file)), p.file).toBe(true);
            }
        }
        expect(bakedFiles.size).toBeGreaterThan(0);
        const extras = new SetDress('').sync('FOREST', desertMap(1), CONFIG);
        const shapes = extras.filter((x) => bakedFiles.has(x.shape.file)).map((x) => x.shape);
        expect(shapes.length).toBeGreaterThan(0);
        for (const shape of shapes) expect(shape.baked).toBe(true);
    });

    it('換場長出等模型到齊：有一塊還沒載完時全部高度 0，到齊那一刻才從 0 開始長', () => {
        const setDress = new SetDress('');
        let loaded = false;
        const ready = (shape: { baked?: boolean }): boolean => loaded || shape.baked !== true;
        const grown = (extras: readonly { height: number; shape: { baked?: boolean } }[]): number[] => extras.filter((x) => x.shape.baked).map((x) => x.height);
        const map = desertMap(1);
        const first = setDress.sync('FOREST', map, CONFIG, 'BACK_SIDE', 0, ready);
        expect(grown(first).length).toBeGreaterThan(0);
        // 等的時候長出的塊都是 0、之後也一直是 0（落瀑的沙條每幀在動、不歸長出管，不看）
        const waitingAt = first.map((x) => x.height);
        expect(waitingAt.filter((h) => h === 0).length).toBeGreaterThan(grown(first).length);
        // 樹還沒到：過了好幾個長出時間，所有長出的塊（含已載好的）都還是 0
        expect(setDress.sync('FOREST', map, CONFIG, 'BACK_SIDE', R3D_SETDRESS.GROW_S * 3, ready)).toBe(first);
        first.forEach((x, i) => { if (waitingAt[i] === 0) expect(x.height, x.shape.file).toBe(0); });
        expect(grown(first).every((h) => h === 0)).toBe(true);
        loaded = true;
        const arrive = R3D_SETDRESS.GROW_WAIT_MAX_S - 0.5;
        expect(setDress.sync('FOREST', map, CONFIG, 'BACK_SIDE', arrive, ready)).toBe(first);
        expect(grown(first).every((h) => h === 0)).toBe(true);
        setDress.sync('FOREST', map, CONFIG, 'BACK_SIDE', arrive + R3D_SETDRESS.GROW_S / 2, ready);
        expect(grown(first).every((h) => h > 0)).toBe(true);
    });

    it('模型一直沒到（載入卡住）：等過 GROW_WAIT_MAX_S 照樣長', () => {
        const setDress = new SetDress('');
        const map = desertMap(1);
        const never = (shape: { baked?: boolean }): boolean => shape.baked !== true;
        const extras = setDress.sync('FOREST', map, CONFIG, 'BACK_SIDE', 0, never);
        const baked = extras.filter((x) => x.shape.baked);
        setDress.sync('FOREST', map, CONFIG, 'BACK_SIDE', R3D_SETDRESS.GROW_WAIT_MAX_S + 0.1, never);
        setDress.sync('FOREST', map, CONFIG, 'BACK_SIDE', R3D_SETDRESS.GROW_WAIT_MAX_S + 0.1 + R3D_SETDRESS.GROW_S, never);
        for (const g of baked) expect(g.height).toBeGreaterThan(0);
    });

    it('橫向擺位照預設取景哪一軸有空：取景比 SIDE_ASPECT 窄放在最側那一格外，寬的放在後緣島邊上', () => {
        for (const map of maps.slice(0, 10)) {
            const site = captureSetDressSite(map, CONFIG)!;
            expect(site.fitAspect).toBeGreaterThan(0);
            for (const [fitAspect, outside] of [[R3D_SETDRESS.SIDE_ASPECT - 0.5, true], [R3D_SETDRESS.SIDE_ASPECT + 0.5, false]] as const) {
                const landmark = planSetDress(BIOME, { ...site, fitAspect }).anchors.find((x) => x.role === 'LANDMARK')!;
                // 最側那一格正外側 GAP_PX（左或右）
                const besideSide = [site.left.x - R3D_SETDRESS.GAP_PX, site.right.x + R3D_SETDRESS.GAP_PX].some((x) => Math.abs(landmark.x - x) < 1e-6);
                expect(besideSide, `fitAspect ${fitAspect}`).toBe(outside);
            }
        }
    });

    it('沒登記的地形沒有佈景；?setdress=0 關掉', () => {
        const site = captureSetDressSite(maps[0], CONFIG)!;
        for (const biome of Object.keys(TERRAIN_AMBIENCE) as TerrainAmbienceBiome[]) {
            if (R3D_SETDRESS.LANDMARKS[biome]) continue;
            expect(planSetDress(biome, site).placed).toHaveLength(0);
        }
        expect(new SetDress('?setdress=0').sync(BIOME, desertMap(1), CONFIG)).toHaveLength(0);
    });
    it('展示模式的每種地圖大小與佈局：每個地形的佈景都在格外，離最近的格心超過外接圓半徑（守 GAP_PX 的下限）', () => {
        const { SHOWCASE_MIN_W: minW, SHOWCASE_MIN_H: minH, SHOWCASE_SIZE_RANGE: range } = GAME_APP_PARAM;
        for (const biome of Object.keys(R3D_SETDRESS.LANDMARKS) as TerrainAmbienceBiome[]) {
            for (let w = minW; w < minW + range; w++) for (let h = minH; h < minH + range; h++) for (const layout of ['POINTY', 'FLAT'] as const) {
                const config: MapConfig = { w, h, offsetX: 0, offsetY: 0, layout };
                // 半徑照 MapGenerator.rebuild
                const plan = planMap({ recipe: 'BOWL', radius: Math.floor(Math.max(w, h) / 2) + 1, mapConfig: config, biome, rand: createRandomStream(w * h) });
                const mapKeys = new Set(plan.tiers.keys());
                const site = captureSetDressSite({
                    mapKeys, roads: new Set(plan.roads),
                    obstacles: new Map([...plan.obstacles].map((key) => [key, 'ANY'])),
                    getHeightByKey: (key) => (plan.tiers.get(key) ?? 0) * BLOCK_HEIGHT,
                }, config)!;
                const centres = [...mapKeys].map((key) => {
                    const hex = HexUtils.parseKey(key);
                    const p = HexUtils.toPx(hex.q, hex.r, config);
                    return { x: p.x, y: p.y / ISO_SCALE_Y };
                });
                for (const fitAspect of [site.fitAspect, R3D_SETDRESS.SIDE_ASPECT - 0.5, R3D_SETDRESS.SIDE_ASPECT + 0.5]) {
                    for (const item of planSetDress(biome, { ...site, fitAspect }).placed) {
                        expect(Math.min(...centres.map((c) => Math.hypot(item.x - c.x, item.y - c.y))), `${biome} ${w}x${h} ${layout}`).toBeGreaterThan(HEX_SIZE);
                    }
                }
            }
        }
    });
});
