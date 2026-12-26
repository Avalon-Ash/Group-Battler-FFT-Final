import { describe, it, expect, vi } from 'vitest';
import { CAMERA_PLAYER } from '../constants';
import { buildBattle, runTicks, emit } from './contracts/simState';

/**
 * 導播跟著玩家操控的單位（契約 G3 的試玩回饋）：玩家單位一直是主角，鏡頭框在它身上；
 * 沒有玩家單位時站定看全場（SpectatorRig.test.ts）。
 */
const setup = () => {
    const e = buildBattle('TEAMS', 41);
    emit(e, { type: 'SET_ZONE_CONFIG', config: { enabled: false } });
    emit(e, { type: 'SET_VIEWPORT', width: 1280, height: 720 });
    const frames: { x: number; y: number; zoom: number }[] = [];
    e.bus.on('CAMERA_MOVE', (f) => { frames.push({ x: f.x, y: f.y, zoom: f.zoom }); });
    return { e, hero: e.agents[0], frames };
};

describe('導播：玩家操控的單位', () => {
    it('玩家單位一直是主角，別人打得再熱鬧也不換', () => {
        const { e, hero } = setup();
        emit(e, { type: 'SET_CONTROLLER', agentId: hero.id, controller: 'PLAYER' });
        emit(e, { type: 'START_GAME', seed: 1 });
        let checked = 0;
        runTicks(e, 600, () => {
            if (e.state.time.tick > 1 && hero.hp > 0 && !hero.outOfBounds) { expect(e.state.director.targetId).toBe(hero.id); checked++; }
        });
        expect(checked).toBeGreaterThan(200);
    }, 60000);

    it('開戰就框在玩家單位身上（不先看全場），四周留得出視野', () => {
        const { e, hero, frames } = setup();
        emit(e, { type: 'SET_CONTROLLER', agentId: hero.id, controller: 'PLAYER' });
        emit(e, { type: 'START_GAME', seed: 1 });
        // 鏡頭有緩動：給它一點時間移過去（單位原地堅守，不會跑）
        runTicks(e, 240);
        expect(hero.hp).toBeGreaterThan(0);
        const last = frames[frames.length - 1];
        const off = Math.hypot(last.x - hero.px, last.y - hero.py);
        // 焦點在單位附近：遠小於「四周視野」的半徑（視窗死區與地形高度會讓它不剛好在正中央）
        expect(off).toBeLessThan(CAMERA_PLAYER.VIEW_RADIUS_PX);
        // 看得到四周：畫面短邊的一半（720/2）換算成世界距離不小於視野半徑
        // 小畫面被縮放下限卡住時除外
        expect(last.zoom).toBeLessThanOrEqual(Math.max(CAMERA_PLAYER.MIN_ZOOM, 360 / CAMERA_PLAYER.VIEW_RADIUS_PX));
    }, 60000);

    it('玩家單位被放逐時鏡頭留在它身上，不飛去跟別人', () => {
        const { e, hero } = setup();
        emit(e, { type: 'SET_CONTROLLER', agentId: hero.id, controller: 'PLAYER' });
        emit(e, { type: 'START_GAME', seed: 1 });
        runTicks(e, 5);
        hero.banished = true;
        e.director.update(e, 1 / 60);
        expect(e.state.director.targetId).toBe(hero.id);
    });

    it('玩家單位站在高地時，取景跟著地面抬高（否則它會偏到畫面上緣）', () => {
        const focusY = (ground: number) => {
            const { e, hero, frames } = setup();
            emit(e, { type: 'SET_CONTROLLER', agentId: hero.id, controller: 'PLAYER' });
            emit(e, { type: 'START_GAME', seed: 1 });
            vi.spyOn(e, 'getTerrainHeight').mockReturnValue(ground);
            for (let i = 0; i < 240; i++) e.director.update(e, 1 / 60);
            return frames[frames.length - 1].y;
        };
        expect(focusY(0) - focusY(120)).toBeCloseTo(120, 0);
    });

    it('有好幾個玩家單位時跟點選中的那一個', () => {
        const { e, hero } = setup();
        const other = e.agents.find((a) => a !== hero && a.side === hero.side)!;
        emit(e, { type: 'SET_CONTROLLER', agentId: hero.id, controller: 'PLAYER' });
        emit(e, { type: 'SET_CONTROLLER', agentId: other.id, controller: 'PLAYER' });
        emit(e, { type: 'SET_WATCH_AGENT', agentId: other.id });
        emit(e, { type: 'START_GAME', seed: 1 });
        runTicks(e, 5);
        expect(e.state.director.targetId).toBe(other.id);
        emit(e, { type: 'SET_WATCH_AGENT', agentId: hero.id });
        runTicks(e, 3);
        expect(e.state.director.targetId).toBe(hero.id);
    });

    it('切回 AI 之後退回全景：慢慢退，不跳', () => {
        const { e, hero, frames } = setup();
        // 大畫面：跟主角時比全景近
        e.screenW = 2560;
        e.screenH = 1440;
        emit(e, { type: 'SET_CONTROLLER', agentId: hero.id, controller: 'PLAYER' });
        emit(e, { type: 'START_GAME', seed: 1 });
        runTicks(e, 30);
        const close = frames[frames.length - 1];
        emit(e, { type: 'SET_CONTROLLER', agentId: hero.id, controller: 'AI' });
        runTicks(e, 1);
        expect(frames[frames.length - 1].zoom).toBeCloseTo(close.zoom, 1);
        runTicks(e, 300);
        expect(frames[frames.length - 1].zoom).toBeLessThan(close.zoom);
    }, 60000);
});
