import { describe, it, expect } from 'vitest';
import { GameEngine } from '../engine/game';
import { VisualMath } from '../engine/math/VisualMath';
import { effectiveViewport, type ViewInsets } from '../engine/presentation/ViewInsets';
import { computeViewInsets, VIEW_INSET_KIND } from '../hooks/useViewInsets';
import { CAMERA_PLAYER } from '../constants';
import { Role, Team } from '../types';
import { buildBattle, emit, runTicks } from './contracts/simState';

const PHONE_VIEWPORT = { width: 390, height: 844 } as const;
const BOTTOM_INSET_PX = 200;
const BOTTOM_INSETS: ViewInsets = { top: 0, right: 0, bottom: BOTTOM_INSET_PX, left: 0 };

/** CameraSystem.applyTransform 同一條投影式：世界 Y → 畫布螢幕 Y */
function worldToScreenY(worldY: number, camY: number, zoom: number, screenH: number): number {
    return screenH / 2 + (worldY - camY) * zoom;
}

describe('契約 R3 導播避讓底部 UI', () => {
    it('200 px 底部 inset 時，玩家主角的螢幕 Y 落在有效區域的中央帶內', () => {
        const e = buildBattle('TEAMS', 41);
        emit(e, { type: 'SET_ZONE_CONFIG', config: { enabled: false } });
        emit(e, { type: 'SET_VIEWPORT', width: PHONE_VIEWPORT.width, height: PHONE_VIEWPORT.height });
        emit(e, { type: 'SET_VIEW_INSETS', ...BOTTOM_INSETS });

        const hero = e.agents[0];
        emit(e, { type: 'SET_CONTROLLER', agentId: hero.id, controller: 'PLAYER' });

        let lastFrame: { x: number; y: number; zoom: number } | null = null;
        e.bus.on('CAMERA_MOVE', (f) => { lastFrame = { x: f.x, y: f.y, zoom: f.zoom }; });

        emit(e, { type: 'START_GAME', seed: 1 });
        runTicks(e, 180);

        expect(hero.hp).toBeGreaterThan(0);
        expect(lastFrame).not.toBeNull();
        const frame = lastFrame!;

        const vp = effectiveViewport(PHONE_VIEWPORT.width, PHONE_VIEWPORT.height, BOTTOM_INSETS);
        const effectiveCenterY = PHONE_VIEWPORT.height / 2 + vp.shiftY;
        const centerBandHalfPx = CAMERA_PLAYER.WINDOW_Y * Math.min(vp.w, vp.h);

        const heroWorldY = VisualMath.getVisualBodyCenterY(hero.py + hero.physics.y, hero.physics.z)
            - VisualMath.getUnitGroundHeight(hero, (q, r) => e.getTerrainHeight(q, r), e.mapConfig);
        const heroScreenY = worldToScreenY(heroWorldY, frame.y, frame.zoom, PHONE_VIEWPORT.height);

        expect(Math.abs(heroScreenY - effectiveCenterY)).toBeLessThanOrEqual(centerBandHalfPx);
        expect(heroScreenY).toBeLessThan(PHONE_VIEWPORT.height / 2);
    }, 60000);

    it('200 px 底部 inset 時，觀戰的全景也以有效區域為中心', () => {
        const engine = new GameEngine({ audio: false });
        emit(engine, { type: 'SET_VIEWPORT', width: PHONE_VIEWPORT.width, height: PHONE_VIEWPORT.height });
        const frames: { y: number; zoom: number }[] = [];
        engine.bus.on('CAMERA_MOVE', (f) => { frames.push({ y: f.y, zoom: f.zoom }); });
        engine.director.update(engine, 1 / 60);
        emit(engine, { type: 'SET_VIEW_INSETS', ...BOTTOM_INSETS });
        engine.director.update(engine, 1 / 60);
        const [before, after] = frames;
        // 同一個世界點往上移半個面板高
        expect(worldToScreenY(before.y, after.y, after.zoom, PHONE_VIEWPORT.height)).toBeCloseTo(PHONE_VIEWPORT.height / 2 - BOTTOM_INSET_PX / 2, 4);
    });

    it('computeViewInsets 取底部面板與下方播放列的最大遮擋高度，忽略上方播放列與空尺寸', () => {
        const container = { top: 0, bottom: 844, left: 0, right: 390, width: 390, height: 844 };

        expect(computeViewInsets(container, [])).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });

        // 僅有位於下方的播放列
        expect(computeViewInsets(container, [
            { kind: VIEW_INSET_KIND.BOTTOM_BAR, rect: { top: 740, bottom: 788, left: 40, right: 350, width: 310, height: 48 } },
        ])).toEqual({ top: 0, right: 0, bottom: 104, left: 0 });

        // 播放列尚未初始化（在 0,0）或被拖到畫布上半部：不計入底部遮擋
        expect(computeViewInsets(container, [
            { kind: VIEW_INSET_KIND.BOTTOM_BAR, rect: { top: 0, bottom: 48, left: 0, right: 310, width: 310, height: 48 } },
        ])).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });

        // 底部面板與播放列同時存在：取較高的底部遮擋（面板上緣到畫布下緣）
        expect(computeViewInsets(container, [
            { kind: VIEW_INSET_KIND.BOTTOM_BAR, rect: { top: 740, bottom: 788, left: 40, right: 350, width: 310, height: 48 } },
            { kind: VIEW_INSET_KIND.BOTTOM_SHEET, rect: { top: 400, bottom: 708, left: 0, right: 390, width: 390, height: 308 } },
        ])).toEqual({ top: 0, right: 0, bottom: 444, left: 0 });
    });
});
