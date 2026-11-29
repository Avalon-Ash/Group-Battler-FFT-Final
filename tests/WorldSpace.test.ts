// 新渲染器的座標契約 K2（docs/plans/render-arch.md §4.2、RenderSpec §15）：
// 3D 場景經正交相機投到主畫布的點，要和現有 Canvas 2D 的公式（CameraSystem.applyTransform ＋ VisualMath.getIsoVisualY）
// 是同一個點（差 < R3D_SPACE.K2_TOLERANCE_PX）。這條成立，點選、HUD 錨點、導播、鏡頭平移縮放都不用改。
import { describe, it, expect } from 'vitest';
import { OrthographicCamera, Vector3 } from 'three';
import { WorldSpace } from '../engine/render3d/WorldSpace';
import { CameraSystem } from '../engine/presentation/CameraSystem';
import { VisualMath } from '../engine/math/VisualMath';
import { PointerProjector } from '../engine/math/PointerProjector';
import { HexUtils, type MapConfig } from '../engine/utils';
import { createRandomStream } from '../engine/math/rng';
import { BLOCK_HEIGHT, GRID_TRANSITION_PARAM, HEX_SIZE, ISO_SCALE_Y, UI_SETTINGS } from '../constants';
import { R3D_SPACE } from '../constants/render3d';
import type { HexLayout } from '../types';

const SAMPLES = 400;
const SEED = 20261130;
/** 取樣範圍：格座標 ±MAP_RADIUS、高度到 MAX_TIERS 階再加空中高度、畫布從手機直向到桌機 */
const MAP_RADIUS = 14;
const MAX_TIERS = 6;
const MAX_AIR_PX = 220;
const VIEWPORTS: readonly (readonly [number, number])[] = [[393, 695], [844, 390], [1280, 720], [2560, 1440]];
const LAYOUTS: readonly HexLayout[] = ['FLAT', 'POINTY'];
/** 地塊繪製 Y 的螢幕位移取樣範圍：轉場位移的裁切上限（GRID_TRANSITION_PARAM.CULL_OFFSET_PX） */
const TILE_SHIFT_PX = GRID_TRANSITION_PARAM.CULL_OFFSET_PX;

/** 只記平移與縮放的假 2D context：算出 CameraSystem.applyTransform 之後世界點落在畫布的哪裡 */
function recordTransform(apply: (ctx: CanvasRenderingContext2D) => void): (x: number, y: number) => { x: number; y: number } {
    let tx = 0, ty = 0, s = 1;
    const ctx = {
        translate(x: number, y: number) { tx += x * s; ty += y * s; },
        scale(k: number) { s *= k; },
    };
    apply(ctx as unknown as CanvasRenderingContext2D);
    return (x, y) => ({ x: x * s + tx, y: y * s + ty });
}

describe('WorldSpace：3D 投影與 Canvas 2D 公式等價（K2）', () => {
    it('隨機的格、高度、位移、鏡頭與畫布尺寸下，兩邊的畫布點相差小於容許值', () => {
        const rand = createRandomStream(SEED);
        const between = (lo: number, hi: number) => lo + (hi - lo) * rand();
        const camera3 = new OrthographicCamera();
        const scene = new Vector3();
        const out = { x: 0, y: 0, depth: 0 };
        let worst = 0;
        for (let i = 0; i < SAMPLES; i++) {
            const layout = LAYOUTS[i % LAYOUTS.length];
            const cfg: MapConfig = { w: 1, h: 1, offsetX: between(-300, 300), offsetY: between(-300, 300), layout };
            const [lW, lH] = VIEWPORTS[i % VIEWPORTS.length];
            const q = Math.round(between(-MAP_RADIUS, MAP_RADIUS));
            const r = Math.round(between(-MAP_RADIUS, MAP_RADIUS));
            const cell = HexUtils.toPx(q, r, cfg);
            // 格內的位移（單位走到一半、受擊後退）與高度（地形階數加空中高度）
            const px = cell.x + between(-HEX_SIZE, HEX_SIZE);
            const py = cell.y + between(-HEX_SIZE, HEX_SIZE) * ISO_SCALE_Y;
            const height = Math.round(between(0, MAX_TIERS)) * BLOCK_HEIGHT + between(0, MAX_AIR_PX);

            const cam = new CameraSystem();
            cam.snapTo(between(-800, 800), between(-400, 400), between(UI_SETTINGS.CAMERA_ZOOM.min, UI_SETTINGS.CAMERA_ZOOM.max));
            // 一半的樣本帶震動：震動位移也要一致
            if (i % 2 === 1) {
                cam.addTrauma(between(0.2, 1));
                cam.update(0);
            }

            const expected = recordTransform((ctx) => cam.applyTransform(ctx, lW, lH))(px, VisualMath.getIsoVisualY(py, height));

            const center = cam.getViewCenter({ x: 0, y: 0 });
            WorldSpace.placeCamera(camera3, center.x, center.y, cam.zoom, lW, lH);
            const actual = WorldSpace.toCanvas(WorldSpace.fromProjected(px, py, height, scene), camera3, lW, lH, out);

            worst = Math.max(worst, Math.hypot(actual.x - expected.x, actual.y - expected.y));
            // 深度要落在近遠平面之間，否則這個點會被裁掉
            expect(Math.abs(actual.depth)).toBeLessThan(1);
        }
        expect(worst).toBeLessThan(R3D_SPACE.K2_TOLERANCE_PX);
    });

    it('沒有震動時和 PointerProjector.worldToCanvas（點選用的公式）一致', () => {
        const camera3 = new OrthographicCamera();
        const view = { x: 137.5, y: -62.25, zoom: 1.6 };
        const [lW, lH] = VIEWPORTS[0];
        const cfg: MapConfig = { w: 1, h: 1, offsetX: 0, offsetY: 0, layout: 'FLAT' };
        WorldSpace.placeCamera(camera3, view.x, view.y, view.zoom, lW, lH);
        const height = 2 * BLOCK_HEIGHT;
        const cell = HexUtils.toPx(3, -2, cfg);
        const expected = PointerProjector.worldToCanvas(cell.x, VisualMath.getIsoVisualY(cell.y, height), lW, lH, view);
        const actual = WorldSpace.toCanvas(WorldSpace.fromHex(3, -2, cfg, height, new Vector3()), camera3, lW, lH, { x: 0, y: 0, depth: 0 });
        expect(actual.x).toBeCloseTo(expected.x, 6);
        expect(actual.y).toBeCloseTo(expected.y, 6);
    });

    it('地塊 op（fromTileOp）：螢幕位移換成高度，頂面投回 Canvas 2D 畫的同一點，地面位置不動', () => {
        const rand = createRandomStream(SEED + 1);
        const between = (lo: number, hi: number) => lo + (hi - lo) * rand();
        const camera3 = new OrthographicCamera();
        const scene = new Vector3();
        const ground = new Vector3();
        const out = { x: 0, y: 0, depth: 0 };
        let worst = 0;
        for (let i = 0; i < SAMPLES; i++) {
            const layout = LAYOUTS[i % LAYOUTS.length];
            const cfg: MapConfig = { w: 1, h: 1, offsetX: between(-300, 300), offsetY: between(-300, 300), layout };
            const [lW, lH] = VIEWPORTS[i % VIEWPORTS.length];
            const q = Math.round(between(-MAP_RADIUS, MAP_RADIUS));
            const r = Math.round(between(-MAP_RADIUS, MAP_RADIUS));
            const cell = HexUtils.toPx(q, r, cfg);
            const th = Math.round(between(0, MAX_TIERS)) * BLOCK_HEIGHT;
            // 轉場落下、漂浮、崩塌掉落：都是加在繪製 Y 上的螢幕位移（往下為正）
            const shift = i % 4 === 0 ? 0 : between(-TILE_SHIFT_PX, TILE_SHIFT_PX);
            const drawY = cell.y + shift;

            const view = { x: between(-800, 800), y: between(-400, 400), zoom: between(UI_SETTINGS.CAMERA_ZOOM.min, UI_SETTINGS.CAMERA_ZOOM.max) };
            WorldSpace.placeCamera(camera3, view.x, view.y, view.zoom, lW, lH);
            // Canvas 2D：TerrainRenderer 把頂面畫在 (op.tx, op.ty − op.th)
            const expected = PointerProjector.worldToCanvas(cell.x, VisualMath.getIsoVisualY(drawY, th), lW, lH, view);
            const actual = WorldSpace.toCanvas(WorldSpace.fromTileOp(q, r, cfg, drawY, th, scene), camera3, lW, lH, out);
            worst = Math.max(worst, Math.hypot(actual.x - expected.x, actual.y - expected.y));
            expect(Math.abs(actual.depth)).toBeLessThan(1);

            // 位移只變成高度：地面位置（X、Z）和沒有位移時相同
            WorldSpace.fromHex(q, r, cfg, th, ground);
            expect(scene.x).toBeCloseTo(ground.x, 9);
            expect(scene.z).toBeCloseTo(ground.z, 9);
            expect(scene.y - ground.y).toBeCloseTo(-WorldSpace.heightLength(shift), 9);
        }
        expect(worst).toBeLessThan(R3D_SPACE.K2_TOLERANCE_PX);
    });

    it('未投影 Y（特效粒子存的那一種）和投影後的 py 對到同一個場景點', () => {
        const a = WorldSpace.fromProjected(120, 80, 30, new Vector3());
        const b = WorldSpace.fromUnprojected(120, 80 / ISO_SCALE_Y, 30, new Vector3());
        expect(b.distanceTo(a)).toBeLessThan(1e-9);
    });

    it('長度換算和位置換算是同一把尺', () => {
        const origin = WorldSpace.fromProjected(0, 0, 0, new Vector3());
        const right = WorldSpace.fromProjected(HEX_SIZE, 0, 0, new Vector3());
        const up = WorldSpace.fromProjected(0, 0, BLOCK_HEIGHT, new Vector3());
        expect(right.x - origin.x).toBeCloseTo(WorldSpace.groundLength(HEX_SIZE), 9);
        expect(up.y - origin.y).toBeCloseTo(WorldSpace.heightLength(BLOCK_HEIGHT), 9);
        // 一格的外接圓半徑是 1 個場景單位（試作頁的光與陰影參數以這個比例調的）
        expect(WorldSpace.groundLength(HEX_SIZE)).toBeCloseTo(1, 9);
    });

    it('深度取代排序（K3）：同一個螢幕點上，靠前的地面比靠後而較高的東西離相機近', () => {
        const camera3 = new OrthographicCamera();
        WorldSpace.placeCamera(camera3, 0, 0, 1, 1280, 720);
        const out = { x: 0, y: 0, depth: 0 };
        // 兩個點在螢幕上重合：後面那格的東西高出 lift，前面那格的地面往前 lift（螢幕 Y＝py − 高度）
        const lift = 3 * BLOCK_HEIGHT;
        const back = { ...WorldSpace.toCanvas(WorldSpace.fromProjected(0, 0, lift, new Vector3()), camera3, 1280, 720, out) };
        const front = { ...WorldSpace.toCanvas(WorldSpace.fromProjected(0, -lift, 0, new Vector3()), camera3, 1280, 720, out) };
        expect(front.y).toBeCloseTo(back.y, 6);
        // 這一對裡 py 較大的是高出來的那個點（py＝0 對 py＝−lift），它在前面
        expect(back.depth).toBeLessThan(front.depth);
        // 同高度時 py 越大（越靠近畫面下方）越近
        const near = { ...WorldSpace.toCanvas(WorldSpace.fromProjected(0, 40, 0, new Vector3()), camera3, 1280, 720, out) };
        const far = { ...WorldSpace.toCanvas(WorldSpace.fromProjected(0, -40, 0, new Vector3()), camera3, 1280, 720, out) };
        expect(near.depth).toBeLessThan(far.depth);
    });
});
