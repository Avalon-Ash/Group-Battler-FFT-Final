import { describe, it, expect, beforeEach } from 'vitest';
import { ShakeDirector } from '../engine/presentation/ShakeDirector';
import { CameraSystem } from '../engine/presentation/CameraSystem';
import { GameEngine } from '../engine/game';
import { CAMERA_SHAKE } from '../constants';

describe('ShakeDirector', () => {
    let director: ShakeDirector;

    beforeEach(() => {
        director = new ShakeDirector();
    });

    it('同 tick 兩個衝擊取最大不加總', () => {
        director.report({ kind: 'HIT', intensity: 0.2, targetId: 'agent-1' }, 'agent-1');
        director.report({ kind: 'HIT', intensity: 0.3, targetId: 'agent-1' }, 'agent-1');
        expect(director.consume(1)).toBe(0.3);
    });

    it('MINOR 打在非焦點單位乘 OFF_FOCUS_SCALE (0.4)', () => {
        director.report({ kind: 'HIT', intensity: 0.5, targetId: 'agent-2' }, 'agent-1');
        expect(director.consume(1)).toBeCloseTo(0.5 * CAMERA_SHAKE.OFF_FOCUS_SCALE);
    });

    it('MINOR 打在焦點單位不打折', () => {
        director.report({ kind: 'HIT', intensity: 0.5, targetId: 'agent-1' }, 'agent-1');
        expect(director.consume(1)).toBe(0.5);
    });

    it('MASSIVE 打在非焦點單位不打折', () => {
        director.report({ kind: 'MASSIVE', intensity: 0.5, targetId: 'agent-2' }, 'agent-1');
        expect(director.consume(1)).toBe(0.5);
    });

    it('觀戰全景（focusId 為 null）沒有正在看的單位，MINOR 一律打折', () => {
        director.report({ kind: 'HIT', intensity: 0.5, targetId: 'agent-2' }, null);
        expect(director.consume(1)).toBeCloseTo(0.5 * CAMERA_SHAKE.OFF_FOCUS_SCALE);
    });

    it('輸出上限為 MAX_TRAUMA (0.7)', () => {
        director.report({ kind: 'MASSIVE', intensity: 1.0, targetId: 'agent-1' }, 'agent-1');
        expect(director.consume(1)).toBe(CAMERA_SHAKE.MAX_TRAUMA);
    });

    it('consume() 之後再 consume() 回傳 0', () => {
        director.report({ kind: 'HIT', intensity: 0.4, targetId: 'agent-1' }, 'agent-1');
        expect(director.consume(1)).toBe(0.4);
        expect(director.consume(1)).toBe(0);
    });

    it('沒有任何衝擊時 consume() 回傳 0', () => {
        expect(director.consume(1)).toBe(0);
    });
});

describe('CameraSystem trauma integration', () => {
    it('連續 addTrauma(0.3)、addTrauma(0.2) 後 getTrauma() 是 0.3', () => {
        const camera = new CameraSystem();
        camera.addTrauma(0.3);
        camera.addTrauma(0.2);
        expect(camera.getTrauma()).toBe(0.3);
    });
});

describe('DirectorSystem shake integration', () => {
    it('導演 enabled = false 時 CAMERA_IMPACT 仍會在下一次 update 產生 CAMERA_SHAKE', () => {
        const engine = new GameEngine({ audio: false });
        engine.director.user.auto = false;
        let receivedShake: { intensity: number } | null = null;
        engine.bus.on('CAMERA_SHAKE', (data) => {
            receivedShake = data;
        });

        engine.bus.emit('CAMERA_IMPACT', { kind: 'MASSIVE', intensity: 0.5 });
        expect(receivedShake).toBeNull();

        engine.director.update(engine, 0.016);
        expect(receivedShake).toEqual({ intensity: 0.5 });
    });
});

describe('使用者的震動強度', () => {
    it('乘在輸出上，0＝不震，仍不超過上限', () => {
        const director = new ShakeDirector();
        for (const [strength, out] of [[0, 0], [1.5, 0.6], [9, CAMERA_SHAKE.MAX_TRAUMA]]) {
            director.report({ kind: 'MASSIVE', intensity: 0.4 }, null);
            expect(director.consume(strength)).toBeCloseTo(out);
        }
    });

    it('SET_CAMERA_USER 改到的值就是 CAMERA_SHAKE 用的值', () => {
        const engine = new GameEngine({ audio: false });
        const out: number[] = [];
        engine.bus.on('CAMERA_SHAKE', (d) => out.push(d.intensity));
        engine.bus.emit('UI_COMMAND', { type: 'SET_CAMERA_USER', shake: 0.5 });
        engine.bus.emit('CAMERA_IMPACT', { kind: 'MASSIVE', intensity: 0.4 });
        engine.director.update(engine, 0.016);
        expect(out).toEqual([0.2]);
    });
});
