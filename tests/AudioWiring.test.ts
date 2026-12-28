// 音訊系統接上真正引擎時的行為（稽核書 C2.12）：存活人數、左右聲像、同一件事只觸發一次。
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AUDIO, AUDIO_EVENT_PARAM } from '../constants';
import { GameEngine } from '../engine/game';
import { exportReplay, seekTo } from '../engine/core/Replay';
import type { GameRenderer } from '../engine/renderer';
import { HexUtils } from '../engine/utils';
import { Team } from '../types';

describe('AudioSystem wired to a GameEngine', () => {
    let engine: GameEngine;
    let playCue: ReturnType<typeof vi.spyOn>;
    let playMusic: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        engine = new GameEngine();
        const audio = engine.audio!.getEngine();
        playCue = vi.spyOn(audio, 'playCue');
        playMusic = vi.spyOn(audio, 'playMusic');
        engine.bus.emit('UI_COMMAND', { type: 'SET_SHOWCASE_MODE', enabled: false });
    });

    afterEach(() => {
        engine.destroy();
    });

    const cueCalls = (id: string) => playCue.mock.calls.filter((c) => c[0] === id);
    const spawn = (count: number) => {
        const free = Array.from(engine.mapKeys)
            .map((key) => key.split(',').map(Number))
            .filter(([q, r]) => !engine.hasObstacle(q, r));
        return free.slice(0, count).map(([q, r], i) => engine.addAgent(i % 2 === 0 ? Team.BLUE : Team.RED, q, r)!);
    };
    const showCamera = (x: number) => {
        engine.renderer = { camera: { x, y: 0, zoom: 1 }, processVisualEvents: () => undefined } as unknown as GameRenderer;
    };
    const damageAt = (x: number) => engine.bus.emit('GAME_EVENT', { type: 'DAMAGE', pos: { x, y: 0 }, value: 10 });

    describe('tense music follows the units actually alive', () => {
        it(`switches only when at most ${AUDIO_EVENT_PARAM.TENSE_AGENT_COUNT} units are alive, once`, () => {
            const units = spawn(14);
            expect(units).toHaveLength(14);
            engine.bus.emit('GAME_START', {});
            playMusic.mockClear();
            const die = (i: number) => {
                units[i].hp = 0;
                engine.bus.emit('AGENT_DIED', { agent: units[i], groundZ: 0, impactX: 0, impactY: 0 });
            };
            const keep = AUDIO_EVENT_PARAM.TENSE_AGENT_COUNT;
            for (let i = 0; i < units.length - keep - 1; i++) die(i);
            expect(playMusic).not.toHaveBeenCalled();
            die(units.length - keep - 1);
            die(units.length - keep);
            expect(playMusic).toHaveBeenCalledExactlyOnceWith('BATTLE_TENSE', AUDIO.BGM_CROSSFADE_SEC);
        });
    });

    describe('stereo position is the screen position', () => {
        it('world coordinates are centred on 0, so the left half of the map is negative', () => {
            expect(HexUtils.toPx(-3, 0, engine.mapConfig).x).toBeLessThan(0);
        });

        it('projects the world X through the camera', () => {
            showCamera(0);
            damageAt(-engine.screenW / 4);
            damageAt(engine.screenW / 4);
            showCamera(engine.screenW / 4);
            damageAt(engine.screenW / 4);
            expect(playCue.mock.calls.map((c) => (c[1] as { x?: number }).x)).toEqual([0.25, 0.75, 0.5]);
        });

        it('clamps positions off screen to the edges', () => {
            showCamera(0);
            damageAt(-engine.screenW);
            damageAt(engine.screenW);
            expect(playCue.mock.calls.map((c) => (c[1] as { x?: number }).x)).toEqual([0, 1]);
        });

        it('plays without a position when there is no camera', () => {
            damageAt(-300);
            expect((playCue.mock.calls[0][1] as { x?: number }).x).toBeUndefined();
        });

        it('ground events use the world X they carry', () => {
            showCamera(0);
            engine.bus.emit('TILE_COLLAPSED', { q: -3, r: 0, worldX: engine.screenW / 4 });
            engine.bus.emit('LAST_STAND_TRIGGERED', { q: -3, r: 0, worldX: engine.screenW / 4 });
            expect(cueCalls('COLLAPSE')[0][1]).toMatchObject({ x: 0.75 });
            expect(cueCalls('RUMBLE')[0][1]).toMatchObject({ x: 0.75 });
        });
    });

    describe('one thing that happened plays one cue', () => {
        it('a death plays DEATH once, panned to where the unit stood', () => {
            showCamera(0);
            const units = spawn(4);
            engine.bus.emit('UI_COMMAND', { type: 'START_GAME' });
            playCue.mockClear();
            const victim = units[0];
            const x = victim.px;
            victim.hp = 0;
            engine.tick(1 / 60);
            expect(cueCalls('DEATH')).toHaveLength(1);
            const expected = Math.max(0, Math.min(1, x / engine.screenW + 0.5));
            expect((cueCalls('DEATH')[0][1] as { x: number }).x).toBeCloseTo(expected, 5);
        });

        it('a cast plays SPELL_CAST once, at the cast gain', () => {
            const skill = engine.skillDB.find((s) => s.id === 'mb_a1')!;
            // CombatSystem 起手時兩個事件一起發：匯流排通知，以及 tick 結尾送出的 GAME_EVENT
            engine.bus.emit('CAST_START', { sourceId: 'a', skill });
            engine.bus.emit('GAME_EVENT', { type: 'CAST_START', pos: { x: 0, y: 0 }, skill, sourceId: 'a' });
            expect(cueCalls('SPELL_CAST')).toHaveLength(1);
            expect(cueCalls('SPELL_CAST')[0][1]).toMatchObject({ intensity: AUDIO_EVENT_PARAM.CAST_GAIN });
        });

        it('starting a match plays UI_START once', () => {
            spawn(4);
            engine.bus.emit('UI_COMMAND', { type: 'START_GAME' });
            expect(cueCalls('UI_START')).toHaveLength(1);
        });

        it('fast-forwarding a replay plays no UI cue', () => {
            spawn(4);
            engine.bus.emit('UI_COMMAND', { type: 'START_GAME' });
            for (let i = 0; i < 10; i++) engine.tick(1 / 60);
            const file = exportReplay(engine);
            playCue.mockClear();
            seekTo(engine, file, 5);
            expect(engine.state.time.tick).toBe(5);
            expect(playCue).not.toHaveBeenCalled();
        });

        it('resetting a match plays the click only', () => {
            spawn(4);
            engine.bus.emit('UI_COMMAND', { type: 'START_GAME' });
            playCue.mockClear();
            engine.bus.emit('UI_COMMAND', { type: 'RESET_GAME' });
            // 戰鬥中的指令在下一個 tick 開頭套用
            engine.tick(1 / 60);
            expect(cueCalls('UI_START')).toHaveLength(0);
            expect(cueCalls('UI_CLICK')).toHaveLength(1);
        });
    });
});
