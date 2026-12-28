import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AUDIO, AUDIO_EVENT_PARAM } from '../constants';
import { ultImpactDelay } from '../engine/math/UltFall';
import { GameEngine } from '../engine/game';
import { AudioEngine } from '../engine/audio/AudioEngine';
import { AudioSystem } from '../engine/systems/audio/AudioSystem';
import { EventBus } from '../engine/events/EventBus';
import { Team, GameEvent, BodyTypeId, Role, Skill } from '../types';
import { MUSIC_TABLE, SCENE_AMBIENCE, SCENE_BATTLE_TRACK, battleTrackForScene } from '../data/audio/music';
import { SCENE_DB } from '../data/scenes';
import { DEFAULT_SKILL_DB } from '../skillDatabase';
import { SKILL_SEQUENCES } from '../data/vfx/SkillSequences';
import { openingBeat } from '../data/vfx/ult_contact';
import { ULT_SEQUENCE } from '../data/vfx/ult_visuals';

function createMockAudioContext() {
    let currentTime = 0;
    let state: AudioContextState = 'suspended';

    const createMockGainNode = () => ({
        gain: {
            value: 1,
            setValueAtTime: vi.fn(function (val: number) { this.value = val; }),
            linearRampToValueAtTime: vi.fn(function (val: number) { this.value = val; }),
            cancelScheduledValues: vi.fn(),
        },
        connect: vi.fn(),
        disconnect: vi.fn()
    });

    const createMockBufferSource = () => ({
        buffer: null as AudioBuffer | null,
        loop: false,
        loopStart: 0,
        loopEnd: 0,
        playbackRate: { value: 1 },
        onended: null as (() => void) | null,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(function () {
            if (this.onended) this.onended();
        })
    });

    const createMockBuffer = (channels: number, length: number, sampleRate: number): AudioBuffer => {
        const channelData = new Float32Array(length);
        return {
            numberOfChannels: channels,
            length,
            sampleRate,
            duration: length / sampleRate,
            getChannelData: () => channelData,
            copyFromChannel: vi.fn(),
            copyToChannel: vi.fn()
        } as unknown as AudioBuffer;
    };

    const createMockStereoPanner = () => ({
        pan: {
            value: 0,
            setValueAtTime: vi.fn(function (val: number) { this.value = val; })
        },
        connect: vi.fn(),
        disconnect: vi.fn()
    });

    const ctx = {
        get currentTime() { return currentTime; },
        set currentTime(v: number) { currentTime = v; },
        get state() { return state; },
        sampleRate: 44100,
        destination: {} as AudioDestinationNode,
        createGain: vi.fn(createMockGainNode),
        createBufferSource: vi.fn(createMockBufferSource),
        createBuffer: vi.fn(createMockBuffer),
        createStereoPanner: vi.fn(createMockStereoPanner),
        resume: vi.fn(async () => { state = 'running'; }),
        suspend: vi.fn(async () => { state = 'suspended'; }),
        close: vi.fn(async () => { state = 'closed'; }),
        decodeAudioData: vi.fn(async () => createMockBuffer(1, 4410, 44100))
    } as unknown as AudioContext;

    return { ctx };
}

describe('AudioSystem (Event-to-Cue Bridge)', () => {
    let bus: EventBus;
    let mockCtx: ReturnType<typeof createMockAudioContext>;
    let audioEngine: AudioEngine;
    let audioSystem: AudioSystem;
    /** 戰場現況的替身：存活數由各測試自己扣；鏡頭固定把世界 X 0..1200 對到整個畫面寬 */
    let alive: number;
    let sceneId: string;

    beforeEach(() => {
        vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })));
        bus = new EventBus();
        mockCtx = createMockAudioContext();
        audioEngine = new AudioEngine({
            audioContext: mockCtx.ctx,
            skipUrlCheck: true,
            forceMute: false
        });
        alive = 10;
        sceneId = SCENE_DB[0].id;
        const field = { sceneId: () => sceneId, aliveCount: () => alive, screenRatioX: (worldX: number) => worldX / 1200, bodyTypeOf: (id: string): BodyTypeId => (id === 'f1' ? 'FEMALE' : 'MALE'), roleOf: (id: string) => ({ tank: Role.TANK, archer: Role.RANGER, mage: Role.MAGE } as Record<string, Role>)[id] };
        audioSystem = new AudioSystem(bus, { audioEngine, field });
        // 既有測試針對手動（非展示）模式
        bus.emit('UI_COMMAND', { type: 'SET_SHOWCASE_MODE', enabled: false });
    });

    it('silently discards cues before user unlock (auto-play policy)', () => {
        const playCueSpy = vi.spyOn(audioEngine, 'playCue');
        
        bus.emit('GAME_EVENT', {
            type: 'DAMAGE',
            pos: { x: 300, y: 200 },
            value: 25
        } as GameEvent);

        expect(playCueSpy).toHaveBeenCalledWith('HIT_LIGHT', expect.objectContaining({ x: expect.any(Number) }));
        expect(playCueSpy.mock.results[0].value).toBe(false); // Discarded due to unlock policy
    });

    it('plays DEATH_FEMALE for a female unit and DEATH otherwise', () => {
        audioEngine.unlock();
        const playCueSpy = vi.spyOn(audioEngine, 'playCue');
        bus.emit('GAME_EVENT', { type: 'DEATH', pos: { x: 600, y: 300 }, targetId: 'f1' } as GameEvent);
        bus.emit('GAME_EVENT', { type: 'DEATH', pos: { x: 600, y: 300 }, targetId: 'm1' } as GameEvent);
        bus.emit('GAME_EVENT', { type: 'DEATH', pos: { x: 600, y: 300 } } as GameEvent);
        expect(playCueSpy.mock.calls.map((c) => c[0])).toEqual(['DEATH_FEMALE', 'DEATH', 'DEATH']);
    });

    it('maps DAMAGE events to HIT_LIGHT and HIT_HEAVY based on damage and crit', () => {
        audioEngine.unlock();
        const playCueSpy = vi.spyOn(audioEngine, 'playCue');

        // Normal damage
        bus.emit('GAME_EVENT', {
            type: 'DAMAGE',
            pos: { x: 600, y: 300 },
            value: 20
        } as GameEvent);

        expect(playCueSpy).toHaveBeenCalledWith('HIT_LIGHT', expect.objectContaining({ x: 0.5 }));

        // Heavy / Critical damage
        bus.emit('GAME_EVENT', {
            type: 'DAMAGE',
            pos: { x: 900, y: 300 },
            value: 120,
            crit: true
        } as GameEvent);

        expect(playCueSpy).toHaveBeenCalledWith('HIT_HEAVY', expect.objectContaining({ x: 0.75 }));
    });

    it('a hit sounds like what the attacker holds: blades cut, arrows stick, bare force thuds', () => {
        audioEngine.unlock();
        const playCueSpy = vi.spyOn(audioEngine, 'playCue');
        const hit = (role: Role, value: number) => bus.emit('GAME_EVENT', { type: 'DAMAGE', pos: { x: 600, y: 300 }, value, skill: { role }, sourceId: 'a' } as GameEvent);
        for (const role of [Role.TANK, Role.WARRIOR, Role.RANGER, Role.MAGE]) { hit(role, 20); hit(role, 200); }
        expect(playCueSpy.mock.calls.map((c) => c[0])).toEqual(['CUT_LIGHT', 'CUT_HEAVY', 'CUT_LIGHT', 'CUT_HEAVY', 'HIT_ARROW', 'HIT_ARROW', 'HIT_LIGHT', 'HIT_HEAVY']);
        expect(playCueSpy.mock.calls[5][1]).toMatchObject({ tier: 'HEAVY' });
        playCueSpy.mockClear();
        for (const killerId of ['tank', 'archer', 'mage', 'gone']) bus.emit('KILL', { killerId, victimId: 'v' });
        expect(playCueSpy.mock.calls.map((c) => c[0])).toEqual(['CUT_HEAVY', 'HIT_ARROW', 'HIT_HEAVY', 'HIT_HEAVY']);
    });

    it('a blocked hit knocks on the shield one step lighter, whether it costs health or only the barrier', () => {
        audioEngine.unlock();
        const playCueSpy = vi.spyOn(audioEngine, 'playCue');
        const hit = (e: Partial<GameEvent>) => { bus.emit('GAME_EVENT', { type: 'DAMAGE', pos: { x: 600, y: 300 }, value: 200, blocked: true, ...e } as GameEvent); return playCueSpy.mock.lastCall!; };
        expect(hit({ skill: { role: Role.WARRIOR } })).toMatchObject(['BLOCK', { tier: 'MID' }]);
        expect(hit({ skill: { role: Role.RANGER }, value: 20 })).toMatchObject(['BLOCK_ARROW', { tier: 'LIGHT' }]);
        expect(hit({ text: 'ABSORB', sourceId: 'tank', value: -20 })[0]).toBe('BLOCK');
        expect(hit({ text: 'ABSORB', sourceId: 'mage', element: 'FIRE', value: -20 })[0]).toBe('MAGIC_FIRE');
    });

    it('a spell ultimate already exploded where it landed, so each victim only adds a light burst', () => {
        audioEngine.unlock();
        const playCueSpy = vi.spyOn(audioEngine, 'playCue');
        const hit = (tag: Skill['tag'], role: Role) => bus.emit('GAME_EVENT', { type: 'DAMAGE', pos: { x: 600, y: 300 }, value: 300, skill: { role, tag, element: 'FIRE' } } as GameEvent);
        hit('ULT', Role.MAGE); hit('ACTIVE', Role.MAGE); hit('ULT', Role.WARRIOR);
        expect(playCueSpy.mock.calls.map(([id, o]) => [id, o?.tier])).toEqual([['MAGIC_FIRE', 'LIGHT'], ['MAGIC_FIRE', 'HEAVY'], ['CUT_HEAVY', 'HEAVY']]);
    });

    it('nothing struck the body, nothing thuds: poison, burning, standing in fire and side numbers stay silent', () => {
        audioEngine.unlock();
        const playCueSpy = vi.spyOn(audioEngine, 'playCue');
        const damage = (e: Partial<GameEvent>) => bus.emit('GAME_EVENT', { type: 'DAMAGE', pos: { x: 600, y: 300 }, value: 20, ...e } as GameEvent);
        damage({ periodicKind: 'DOT', value: -20 }); damage({ periodicKind: 'HAZARD', value: -20 }); damage({ periodicKind: 'DOT', text: 'ABSORB', value: -20 });
        for (const text of ['MISS', 'BLOCK', '反傷', 'RECOIL', 'BURN']) damage({ text });
        bus.emit('GAME_EVENT', { type: 'PROJECTILE_HIT', pos: { x: 600, y: 300 }, skill: { role: Role.MAGE } } as GameEvent);
        expect(playCueSpy).not.toHaveBeenCalled();
        damage({ text: 'ABSORB', sourceId: 'mage' });
        damage({ text: 'ABSORB', sourceId: 'tank' });
        damage({ text: '撞擊', sourceId: 'tank' });
        expect(playCueSpy.mock.calls.map((c) => c[0])).toEqual(['HIT_LIGHT', 'CUT_LIGHT', 'HIT_LIGHT']);
    });

    it('a swinging blade whooshes, except under an ultimate that has its own charge', () => {
        audioEngine.unlock();
        const playCueSpy = vi.spyOn(audioEngine, 'playCue');
        const swung = (tag: Skill['tag']) => bus.emit('BLADE_SWUNG', { skill: { tag } as Skill, worldX: 300 });
        swung('ULT');
        expect(playCueSpy).not.toHaveBeenCalled();
        swung('BASIC');
        expect(playCueSpy).toHaveBeenCalledWith('SLASH', { x: 0.25, intensity: AUDIO_EVENT_PARAM.SWING_GAIN });
    });

    it.each([1, 2, 3, 4, 5, 6, 7] as const)('maps KILL_SPREE value %s to KILL_SPREE_%s and preserves pan', value => {
        audioEngine.unlock();
        const playCueSpy = vi.spyOn(audioEngine, 'playCue');
        bus.emit('WATCH_SIDE', { side: 0 });
        bus.emit('GAME_EVENT', { type: 'KILL_SPREE', value, side: 0, pos: { x: 900, y: 300 } });
        expect(playCueSpy).toHaveBeenCalledExactlyOnceWith(`KILL_SPREE_${value}`, { x: 0.75 });
        // 本機音檔未載入（測試環境沒有）時靜音，不回退合成音
        expect(playCueSpy.mock.results[0].value).toBe(false);
    });

    it.each([0, -1, 8, undefined])('ignores KILL_SPREE value %s, and KILL_STREAK text events stay silent', value => {
        audioEngine.unlock();
        const playCueSpy = vi.spyOn(audioEngine, 'playCue');
        bus.emit('WATCH_SIDE', { side: 0 });
        bus.emit('GAME_EVENT', { type: 'KILL_SPREE', value, side: 0, pos: { x: 900, y: 300 } });
        bus.emit('GAME_EVENT', { type: 'KILL_STREAK', value: 2, side: 0, text: 'DOUBLE KILL', pos: { x: 900, y: 300 } });
        expect(playCueSpy).not.toHaveBeenCalled();
    });

    it('KILL_SPREE only plays for the watched side; no watch side or no event side stays silent', () => {
        audioEngine.unlock();
        const playCueSpy = vi.spyOn(audioEngine, 'playCue');
        bus.emit('GAME_EVENT', { type: 'KILL_SPREE', value: 2, side: 0, pos: { x: 900, y: 300 } });
        bus.emit('WATCH_SIDE', { side: 1 });
        bus.emit('GAME_EVENT', { type: 'KILL_SPREE', value: 2, side: 0, pos: { x: 900, y: 300 } });
        bus.emit('GAME_EVENT', { type: 'KILL_SPREE', value: 2, pos: { x: 900, y: 300 } });
        expect(playCueSpy).not.toHaveBeenCalled();
        bus.emit('GAME_EVENT', { type: 'KILL_SPREE', value: 3, side: 1, pos: { x: 900, y: 300 } });
        expect(playCueSpy).toHaveBeenCalledExactlyOnceWith('KILL_SPREE_3', { x: 0.75 });
        bus.emit('WATCH_SIDE', { side: null });
        bus.emit('GAME_EVENT', { type: 'KILL_SPREE', value: 4, side: 1, pos: { x: 900, y: 300 } });
        expect(playCueSpy).toHaveBeenCalledTimes(1);
    });

    it('maps HEAL, CC_APPLIED, and rumbling CAMERA_IMPACT events', () => {
        audioEngine.unlock();
        const playCueSpy = vi.spyOn(audioEngine, 'playCue');

        bus.emit('GAME_EVENT', {
            type: 'HEAL',
            pos: { x: 300, y: 200 },
            value: 50
        } as GameEvent);
        expect(playCueSpy).toHaveBeenCalledWith('MAGIC_HEAL', expect.anything());

        bus.emit('GAME_EVENT', {
            type: 'CC_APPLIED',
            pos: { x: 400, y: 200 },
            effectKind: 'STUN',
            statusNew: true
        } as GameEvent);
        expect(playCueSpy).toHaveBeenCalledWith('CC_STUN', expect.anything());

        // RUMBLE 只跟 FALL／KNOCKBACK／DASH 衝擊（ShakeDirector 收歸後，CAMERA_SHAKE 只驅動鏡頭）
        bus.emit('CAMERA_IMPACT', { kind: 'HIT', intensity: 0.5 });
        expect(playCueSpy).not.toHaveBeenCalledWith('RUMBLE', expect.anything());
        bus.emit('CAMERA_SHAKE', { intensity: 0.5 });
        expect(playCueSpy).not.toHaveBeenCalledWith('RUMBLE', expect.anything());
        bus.emit('CAMERA_IMPACT', { kind: 'ULT', intensity: 0.7 });
        expect(playCueSpy).not.toHaveBeenCalledWith('RUMBLE', expect.anything());
        expect(playCueSpy).toHaveBeenCalledWith('ULT_QUAKE', { intensity: 1.4 });
        bus.emit('CAMERA_IMPACT', { kind: 'ULT', intensity: 0.7, skillId: 'mr_u1' });
        expect(playCueSpy).toHaveBeenLastCalledWith('ULT_METEOR', { intensity: 1.4 });
        playCueSpy.mockClear();
        bus.emit('CAMERA_IMPACT', { kind: 'KNOCKBACK', intensity: 0.5 });
        expect(playCueSpy).toHaveBeenCalledWith('RUMBLE', expect.anything());
        expect(playCueSpy).toHaveBeenCalledTimes(1);
    });

    it('an ultimate charges up to its landing, and stops with the cast unless something is still falling', () => {
        const playCueSpy = vi.spyOn(audioEngine, 'playCue');
        const stop = vi.spyOn(audioEngine, 'stopOwned');
        const send = (type: GameEvent['type'], id: string) =>
            bus.emit('GAME_EVENT', { type, pos: { x: 600, y: 300 }, sourceId: 'caster', skill: DEFAULT_SKILL_DB.find(s => s.id === id) } as GameEvent);
        const lead = (id: string) => {
            send('CAST_START', id);
            return playCueSpy.mock.lastCall![1]!;
        };
        expect(lead('tb_u4')).toMatchObject({ owner: 'caster', delayS: expect.closeTo(1.5 - AUDIO_EVENT_PARAM.CHARGE_S) });
        expect(playCueSpy).toHaveBeenLastCalledWith('CHARGE_PHYSICAL', expect.anything());
        send('CAST_FINISH', 'tb_u4');
        expect(stop).toHaveBeenCalledExactlyOnceWith('caster');
        expect(lead('mr_u1').delayS).toBeCloseTo(1.5 + ultImpactDelay('mr_u1') - AUDIO_EVENT_PARAM.CHARGE_S);
        send('CAST_FINISH', 'mr_u1');
        expect(stop).toHaveBeenCalledTimes(1);
        send('CAST_BREAK', 'mr_u1');
        expect(stop).toHaveBeenCalledTimes(2);
        expect(lead('mr_a2')).not.toHaveProperty('owner');
        send('PROJECTILE_SPAWN', 'mb_b2');
        expect(playCueSpy).toHaveBeenLastCalledWith('SPELL_CAST', expect.objectContaining({ tier: 'LIGHT' }));
    });

    it('keeps the ultimate impact for ultimates: small skills shake below the landing floor and rumble instead', () => {
        const playCueSpy = vi.spyOn(audioEngine, 'playCue');
        for (const skill of DEFAULT_SKILL_DB) {
            const sequence = SKILL_SEQUENCES[skill.id];
            const shakes = [...(sequence?.actions ?? []), ...(sequence?.impact?.actions ?? [])].flatMap(a => a.type === 'SHAKE' ? [a.shakeIntensity ?? 0] : []);
            const strongest = Math.max(0, openingBeat(skill)?.shake ?? 0, ...shakes);
            expect(strongest >= ULT_SEQUENCE.MIN_SHAKE, `${skill.id} ${strongest}`).toBe(skill.tag === 'ULT');
        }
        bus.emit('CAMERA_IMPACT', { kind: 'ULT', intensity: ULT_SEQUENCE.MIN_SHAKE - 0.01 });
        expect(playCueSpy).toHaveBeenLastCalledWith('RUMBLE', expect.anything());
        bus.emit('CAMERA_IMPACT', { kind: 'ULT', intensity: ULT_SEQUENCE.MIN_SHAKE });
        expect(playCueSpy).toHaveBeenLastCalledWith('ULT_QUAKE', expect.anything());
    });

    it('updates reverb when the map changes and uses the start event scene for battle', () => {
        const setScene = vi.spyOn(audioEngine, 'setScene');
        sceneId = SCENE_DB[1].id;
        bus.emit('ENV_UPDATE', {});
        expect(setScene).toHaveBeenLastCalledWith(sceneId);
        const startScene = SCENE_DB[2].id;
        bus.emit('GAME_START', { sceneId: startScene });
        expect(setScene).toHaveBeenLastCalledWith(startScene);
    });

    it('GAME_START picks the battle track of the scene (per-map BGM channel)', () => {
        audioEngine.unlock();
        const playMusicSpy = vi.spyOn(audioEngine, 'playMusic');
        bus.emit('GAME_START', { sceneId: 'MAGMA' });
        expect(playMusicSpy).toHaveBeenLastCalledWith('BATTLE_MAGMA', AUDIO.BGM_CROSSFADE_SEC);
        bus.emit('GAME_START', { sceneId: 'NOT_A_SCENE' });
        expect(playMusicSpy).toHaveBeenLastCalledWith('BATTLE_NORMAL', AUDIO.BGM_CROSSFADE_SEC);
    });

    it('every scene has a battle track with at least one file', () => {
        for (const scene of SCENE_DB) {
            const track = battleTrackForScene(scene.id);
            expect(SCENE_BATTLE_TRACK[scene.id]).toBe(track);
            expect(MUSIC_TABLE[track].files.length).toBeGreaterThan(0);
            expect(MUSIC_TABLE[track].loop).toBe(true);
            expect(SCENE_AMBIENCE[scene.id], `${scene.id} ambience`).toBeDefined();
        }
    });

    it('transitions BGM on GAME_START, AGENT_DIED casualties, and GAME_OVER', () => {
        audioEngine.unlock();
        const playMusicSpy = vi.spyOn(audioEngine, 'playMusic');

        // Battle starts
        bus.emit('GAME_START', {});
        expect(playMusicSpy).toHaveBeenCalledWith('BATTLE_NORMAL', AUDIO.BGM_CROSSFADE_SEC);

        // Casualties accumulate towards tense music threshold (<= 4 remaining)
        for (let i = 0; i < 6; i++) {
            alive--;
            bus.emit('AGENT_DIED', {
                agent: {} as any,
                groundZ: 0,
                impactX: 600,
                impactY: 300
            });
        }
        expect(playMusicSpy).toHaveBeenCalledWith('BATTLE_TENSE', AUDIO.BGM_CROSSFADE_SEC);

        // Victory
        bus.emit('GAME_OVER', { winner: Team.BLUE });
        expect(playMusicSpy).toHaveBeenCalledWith('VICTORY_STING', 0.2);
    });

    it('plays a distinct victory track for Red, and DEFEAT_STING for a draw', () => {
        audioEngine.unlock();
        const playMusicSpy = vi.spyOn(audioEngine, 'playMusic');
        const playCueSpy = vi.spyOn(audioEngine, 'playCue');

        bus.emit('GAME_OVER', { winner: Team.RED });
        expect(playMusicSpy).toHaveBeenCalledWith('VICTORY_RED_STING', 0.2);
        expect(playMusicSpy).not.toHaveBeenCalledWith('VICTORY_STING', 0.2);
        // VICTORY 音效與藍方勝利曲是同一首號角：紅方贏不得播
        expect(playCueSpy).not.toHaveBeenCalledWith('VICTORY');

        bus.emit('GAME_OVER', { winner: null });
        expect(playMusicSpy).toHaveBeenCalledWith('DEFEAT_STING', 0.2);
    });

    it('cuts the result sting back to ambient on scene change (ENV_UPDATE) and on GAME_CLEAR', () => {
        audioEngine.unlock();
        bus.emit('GAME_OVER', { winner: Team.BLUE });
        const playMusicSpy = vi.spyOn(audioEngine, 'playMusic');

        bus.emit('ENV_UPDATE', {});
        expect(playMusicSpy).toHaveBeenCalledWith('SHOWCASE_AMBIENT', AUDIO.BGM_CROSSFADE_SEC);

        playMusicSpy.mockClear();
        bus.emit('GAME_CLEAR', {});
        expect(playMusicSpy).toHaveBeenCalledWith('SHOWCASE_AMBIENT', AUDIO.BGM_CROSSFADE_SEC);
    });

    it('does not interrupt battle music on ENV_UPDATE during a battle', () => {
        audioEngine.unlock();
        bus.emit('GAME_START', {});
        const playMusicSpy = vi.spyOn(audioEngine, 'playMusic');

        bus.emit('ENV_UPDATE', {});
        expect(playMusicSpy).not.toHaveBeenCalled();
    });

    it('showcase mode: ambient BGM only (no battle/tense/result music), SFX bus ducked, restored on exit', () => {
        audioEngine.unlock();
        const setMixSpy = vi.spyOn(audioEngine, 'setShowcaseMix');
        const playMusicSpy = vi.spyOn(audioEngine, 'playMusic');
        const playCueSpy = vi.spyOn(audioEngine, 'playCue');

        bus.emit('UI_COMMAND', { type: 'SET_SHOWCASE_MODE', enabled: true });
        expect(setMixSpy).toHaveBeenLastCalledWith(true);

        bus.emit('GAME_START', {});
        for (let i = 0; i < 8; i++) {
            bus.emit('AGENT_DIED', { agent: {} as any, groundZ: 0, impactX: 600, impactY: 300 });
        }
        bus.emit('GAME_OVER', { winner: Team.RED });

        const tracks = playMusicSpy.mock.calls.map(c => c[0]);
        expect(tracks.every(t => t === 'SHOWCASE_AMBIENT')).toBe(true);
        const cues = playCueSpy.mock.calls.map(c => c[0]);
        expect(cues).not.toContain('VICTORY');
        expect(cues).not.toContain('DEFEAT');
        expect(cues).not.toContain('UI_START');

        bus.emit('UI_COMMAND', { type: 'SET_SHOWCASE_MODE', enabled: false });
        expect(setMixSpy).toHaveBeenLastCalledWith(false);
    });

    it('GameEngine with ?mute does not instantiate AudioSystem', () => {
        const prevLocation = (globalThis as unknown as { location?: unknown }).location;
        (globalThis as unknown as { location?: unknown }).location = { search: `?${AUDIO.QUERY_MUTE_KEY}` };

        try {
            const engine = new GameEngine();
            expect(engine.audio).toBeUndefined();
            engine.destroy();
        } finally {
            if (prevLocation !== undefined) {
                (globalThis as unknown as { location?: unknown }).location = prevLocation;
            } else {
                delete (globalThis as unknown as { location?: unknown }).location;
            }
        }
    });

    it('Task T2: full event sequence transitions ambient -> battle_normal -> tense -> victory -> ambient without duplicate tense triggers', () => {
        audioEngine.unlock();
        const playMusicSpy = vi.spyOn(audioEngine, 'playMusic');

        // 1. Showcase mode -> SHOWCASE_AMBIENT
        bus.emit('UI_COMMAND', { type: 'SET_SHOWCASE_MODE', enabled: true });
        expect(playMusicSpy).toHaveBeenLastCalledWith('SHOWCASE_AMBIENT', AUDIO.BGM_CROSSFADE_SEC);

        // 2. Exit showcase + GAME_START -> BATTLE_NORMAL
        bus.emit('UI_COMMAND', { type: 'SET_SHOWCASE_MODE', enabled: false });
        bus.emit('GAME_START', {});
        expect(playMusicSpy).toHaveBeenLastCalledWith('BATTLE_NORMAL', AUDIO.BGM_CROSSFADE_SEC);

        // 3. 6 AGENT_DIED events (10 -> 4 remaining) -> triggers BATTLE_TENSE on 6th death
        playMusicSpy.mockClear();
        for (let i = 0; i < 6; i++) {
            alive--;
            bus.emit('AGENT_DIED', { agent: {} as never, groundZ: 0, impactX: 600, impactY: 300 });
        }
        expect(playMusicSpy).toHaveBeenCalledTimes(1);
        expect(playMusicSpy).toHaveBeenCalledWith('BATTLE_TENSE', AUDIO.BGM_CROSSFADE_SEC);

        // Additional deaths (remaining = 3, 2) do not re-invoke playMusic('BATTLE_TENSE')
        alive--;
        bus.emit('AGENT_DIED', { agent: {} as never, groundZ: 0, impactX: 600, impactY: 300 });
        expect(playMusicSpy).toHaveBeenCalledTimes(1);

        // 4. GAME_OVER -> VICTORY_STING
        bus.emit('GAME_OVER', { winner: Team.BLUE });
        expect(playMusicSpy).toHaveBeenLastCalledWith('VICTORY_STING', 0.2);

        // 5. GAME_CLEAR -> back to SHOWCASE_AMBIENT
        bus.emit('GAME_CLEAR', {});
        expect(playMusicSpy).toHaveBeenLastCalledWith('SHOWCASE_AMBIENT', AUDIO.BGM_CROSSFADE_SEC);
    });

    it('Task T2: creating and destroying two GameEngine instances in interleaved order preserves shared AudioEngine until last destroy', () => {
        const engine1 = new GameEngine();
        const engine2 = new GameEngine();

        expect(engine1.audio).toBeDefined();
        expect(engine2.audio).toBeDefined();
        const shared = engine1.audio!.getEngine();
        expect(engine2.audio!.getEngine()).toBe(shared);

        // Destroy engine1 first while engine2 is still alive
        engine1.destroy();
        expect(shared.isEngineDestroyed()).toBe(false);

        // Destroy engine2 -> last owner released, shared AudioEngine is now destroyed
        engine2.destroy();
        expect(shared.isEngineDestroyed()).toBe(true);
        expect(shared.getActiveMusicSourceCount()).toBe(0);
    });
});
