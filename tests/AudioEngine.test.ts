import { describe, it, expect, vi, beforeEach, afterEach, afterAll } from 'vitest';
import { AUDIO, AUDIO_AMBIENCE, AUDIO_ASSET_RETRY, AUDIO_ENGINE_PARAM, AUDIO_MIX, AUDIO_TIERS, AUDIO_REVERB_BY_SCENE } from '../constants';
import {
    AudioEngine,
    acquireSharedAudioEngine,
    releaseSharedAudioEngine,
    getSharedAudioEngineOwnerCount,
    peekSharedAudioEngine
} from '../engine/audio/AudioEngine';
import { CUE_TABLE, type CueId } from '../data/audio/cues';
import { battleGain, cueGain, dbGain, measureCueLevel } from '../engine/audio/cueLevel';
import { MUSIC_TABLE, SCENE_AMBIENCE, type TrackId } from '../data/audio/music';
import { AudioPRNG, createSynthBuffer, clearSynthCache } from '../engine/audio/Synth';

// Mock Web Audio Context & Nodes
function createMockAudioContext({ offline = false, effects = false } = {}) {
    let currentTime = 0;
    let state: AudioContextState = 'suspended';

    const createMockGainNode = () => {
        return {
            gain: {
                value: 1,
                setValueAtTime: vi.fn(function (val: number) { this.value = val; }),
                linearRampToValueAtTime: vi.fn(function (val: number) { this.value = val; }),
                exponentialRampToValueAtTime: vi.fn(function (val: number) { this.value = val; }),
                cancelScheduledValues: vi.fn(),
            },
            connect: vi.fn(),
            disconnect: vi.fn()
        };
    };

    const createMockBufferSource = () => {
        return {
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
        };
    };

    const createMockBuffer = (channels: number, length: number, sampleRate: number): AudioBuffer => {
        const channelData = Array.from({ length: channels }, () => new Float32Array(length));
        return {
            numberOfChannels: channels,
            length,
            sampleRate,
            duration: length / sampleRate,
            getChannelData: (channel: number) => channelData[channel],
            copyFromChannel: vi.fn(),
            copyToChannel: vi.fn()
        } as unknown as AudioBuffer;
    };

    const createMockStereoPanner = () => {
        return {
            pan: {
                value: 0,
                setValueAtTime: vi.fn(function (val: number) { this.value = val; })
            },
            connect: vi.fn(),
            disconnect: vi.fn()
        };
    };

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
        ...(offline ? { startRendering: vi.fn() } : {
            resume: vi.fn(async () => { state = 'running'; }),
            suspend: vi.fn(async () => { state = 'suspended'; }),
            close: vi.fn(async () => { state = 'closed'; }),
        }),
        decodeAudioData: vi.fn(async () => createMockBuffer(1, 4410, 44100))
    };
    const node = () => ({ connect: vi.fn(), disconnect: vi.fn() });
    const createBiquadFilter = vi.fn(() => ({ ...node(), type: 'lowpass', frequency: { value: 0 }, Q: { value: 0 } }));
    const createConvolver = vi.fn(() => ({ ...node(), normalize: true, buffer: null as AudioBuffer | null }));
    const createDynamicsCompressor = vi.fn(() => ({
        ...node(), threshold: { value: 0 }, ratio: { value: 0 }, knee: { value: 0 }, attack: { value: 0 }, release: { value: 0 },
    }));
    const raw = ctx;
    if (effects) Object.assign(raw, { createBiquadFilter, createConvolver, createDynamicsCompressor });
    const gains = () => raw.createGain.mock.results.map(r => r.value);
    const sources = () => raw.createBufferSource.mock.results.map(r => r.value);
    return { ctx: raw as unknown as AudioContext, gains, sources, createMockBuffer,
        createBiquadFilter, createConvolver, createDynamicsCompressor,
        decode: raw.decodeAudioData, getMockState: () => state, setTime: (t: number) => { currentTime = t; } };
}

describe('AudioPRNG (Deterministic Non-Math.random RNG)', () => {
    it('never calls Math.random and produces deterministic sequences', () => {
        const mathRandomSpy = vi.spyOn(Math, 'random');

        const prng1 = new AudioPRNG(12345);
        const val1_a = prng1.next();
        const val1_b = prng1.next();

        const prng2 = new AudioPRNG(12345);
        const val2_a = prng2.next();
        const val2_b = prng2.next();

        expect(val1_a).toBe(val2_a);
        expect(val1_b).toBe(val2_b);
        expect(mathRandomSpy).not.toHaveBeenCalled();

        mathRandomSpy.mockRestore();
    });

    it('createSynthBuffer generates valid AudioBuffers without calling Math.random', () => {
        clearSynthCache();
        const mathRandomSpy = vi.spyOn(Math, 'random');
        const { ctx } = createMockAudioContext();

        const bufHit = createSynthBuffer(ctx, 'HIT_LIGHT');
        expect(bufHit).toBeDefined();
        expect(bufHit.length).toBeGreaterThan(0);
        expect(mathRandomSpy).not.toHaveBeenCalled();

        const bufMusic = createSynthBuffer(ctx, 'BGM_PAD');
        expect(bufMusic).toBeDefined();
        expect(bufMusic.length).toBe(44100 * 4);
        expect(mathRandomSpy).not.toHaveBeenCalled();

        mathRandomSpy.mockRestore();
    });
});

describe('Cue mix levels', () => {
    it('assigns a configured tier to every cue and preserves non-combat gain', () => {
        for (const cue of Object.values(CUE_TABLE)) {
            expect(AUDIO_TIERS[cue.tier]).toBeDefined();
            expect(cue).not.toHaveProperty('gain');
            expect(cue).not.toHaveProperty('priority');
        }
        const expected = {
            UI_CLICK: 0.45, UI_HOVER: 0.30, UI_START: 0.75, VICTORY: 0.85, DEFEAT: 0.80,
            KILL_SPREE_1: 0.90, KILL_SPREE_2: 0.90, KILL_SPREE_3: 0.90, KILL_SPREE_4: 0.90,
            KILL_SPREE_5: 0.90, KILL_SPREE_6: 0.90, KILL_SPREE_7: 0.90,
        } as const;
        const buffer = createMockAudioContext().createMockBuffer(1, 150, 1000);
        for (const [id, gain] of Object.entries(expected)) {
            const profile = AUDIO_TIERS[CUE_TABLE[id as CueId].tier];
            expect({ highpassHz: profile.highpassHz, duck: profile.duck, reverbSend: profile.reverbSend })
                .toEqual({ highpassHz: 0, duck: false, reverbSend: 0 });
            expect(cueGain(buffer, CUE_TABLE[id as CueId].tier, 1.02)).toBeCloseTo(gain * 1.02);
        }
    });

    it('uses the loudest 150 ms from both channels, caches it, and limits sample peaks', () => {
        const { createMockBuffer } = createMockAudioContext();
        const buffer = createMockBuffer(2, 500, 1000);
        buffer.getChannelData(0).fill(0.06, 350);
        buffer.getChannelData(1).fill(0.08, 350);
        // 玩家用預設音量時聽到的增益
        const heard = (gain: number) => gain * AUDIO.DEFAULT_MASTER_VOLUME ** 2 * AUDIO.DEFAULT_SFX_VOLUME ** 2;
        const level = measureCueLevel(buffer);
        expect(level.rms).toBeCloseTo(Math.sqrt((0.06 ** 2 + 0.08 ** 2) / 2));
        expect(level.peak).toBeCloseTo(0.08);
        expect(measureCueLevel(buffer)).toBe(level);
        expect(heard(cueGain(buffer, 'MID')) * level.rms).toBeCloseTo(dbGain(AUDIO_TIERS.MID.targetDb));

        const spike = createMockBuffer(1, 150, 1000);
        spike.getChannelData(0)[149] = 1;
        expect(heard(cueGain(spike, 'LEAD', 1.25))).toBeCloseTo(dbGain(-7));
        expect(heard(cueGain(spike, 'LEAD', 1.25, true))).toBeCloseTo(dbGain(-13));
    });
});

describe('AudioEngine', () => {
    beforeEach(() => {
        clearSynthCache();
        vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })));
        vi.spyOn(console, 'warn').mockImplementation(() => {});
    });

    // 背景預載鏈會跨測試持續執行，fetch stub 與 console.warn 靜音需維持到整個檔案結束
    afterAll(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('with forceMute / ?mute, does not create AudioContext or play any sounds', () => {
        const engine = new AudioEngine({ forceMute: true, skipUrlCheck: true });
        expect(engine.isUrlMuted()).toBe(true);

        const played = engine.playCue('HIT_LIGHT');
        expect(played).toBe(false);

        engine.playMusic('SHOWCASE_AMBIENT');
        expect(engine.isAudioUnlocked()).toBe(false);
        expect(engine.getActiveMusicSourceCount()).toBe(0);
    });

    it('requires unlock() before playing cues (auto-play policy)', () => {
        const { ctx } = createMockAudioContext();
        const engine = new AudioEngine({ audioContext: ctx, skipUrlCheck: true, forceMute: false });

        expect(engine.isAudioUnlocked()).toBe(false);

        // Before unlock, cues are silently dropped
        const playedBefore = engine.playCue('HIT_LIGHT');
        expect(playedBefore).toBe(false);

        // Unlock
        engine.unlock();
        expect(engine.isAudioUnlocked()).toBe(true);

        // After unlock, cue plays
        const playedAfter = engine.playCue('HIT_LIGHT');
        expect(playedAfter).toBe(true);
    });

    it('throttles duplicate cues within CUE_THROTTLE_MS', () => {
        const { ctx } = createMockAudioContext();
        const engine = new AudioEngine({ audioContext: ctx, skipUrlCheck: true, forceMute: false });
        engine.unlock();

        const first = engine.playCue('HIT_LIGHT');
        expect(first).toBe(true);

        // Immediately triggering the same cue must be throttled
        const second = engine.playCue('HIT_LIGHT');
        expect(second).toBe(false);
    });

    it('admits a full tier again once the onsets have passed, without cutting long tails', async () => {
        const { ctx, sources, setTime, decode, createMockBuffer } = createMockAudioContext();
        const engine = new AudioEngine({ audioContext: ctx });
        decode.mockResolvedValue(createMockBuffer(1, ctx.sampleRate, ctx.sampleRate));
        const lightCues = (Object.keys(CUE_TABLE) as CueId[]).filter(id => CUE_TABLE[id].tier === 'LIGHT').slice(0, AUDIO_TIERS.LIGHT.maxVoices);
        await Promise.all(lightCues.map(id => engine.loadBuffer(CUE_TABLE[id].files[0])));
        engine.unlock();
        expect(lightCues).toHaveLength(AUDIO_TIERS.LIGHT.maxVoices);
        for (const id of lightCues) expect(engine.playCue(id)).toBe(true);
        setTime(0.2);
        expect(engine.playCue(lightCues[0])).toBe(false);
        expect(sources()).toHaveLength(AUDIO_TIERS.LIGHT.maxVoices);
        for (const source of sources()) expect(source.stop).not.toHaveBeenCalled();
        expect(engine.playCue('HIT_HEAVY')).toBe(true);
        setTime(AUDIO_MIX.voiceHoldS + 0.01);
        expect(engine.playCue(lightCues[0])).toBe(true);
        for (const source of sources()) expect(source.stop).not.toHaveBeenCalled();
        engine.destroy();
    });

    it('ducks combat and music on the context clock, with no duck or sub for a secondary lead', async () => {
        const { ctx, gains, sources, setTime, decode, createMockBuffer } = createMockAudioContext({ offline: true });
        const engine = new AudioEngine({ audioContext: ctx });
        const buffer = createMockBuffer(1, 150, 1000);
        buffer.getChannelData(0)[0] = 1;
        decode.mockResolvedValue(buffer);
        await engine.loadBuffer(CUE_TABLE.ULT_FIRE.files[0]);
        const [master, music, sfx, ui, musicDuck, ambienceDuck, heavyDuck, midDuck, lightDuck] = gains();
        const battleDucks = [ambienceDuck, heavyDuck, midDuck, lightDuck];

        expect(engine.playCue('ULT_FIRE')).toBe(true);
        const sub = sources()[1];
        expect(sub.buffer?.duration).toBeCloseTo(0.45);
        expect(sub.connect).toHaveBeenCalledWith(sfx);
        expect(gains().at(-1)?.gain.setValueAtTime).toHaveBeenCalledWith(battleGain(AUDIO_MIX.voicePeakDb), 0);
        for (const { gain } of battleDucks) {
            expect(gain.exponentialRampToValueAtTime).toHaveBeenCalledWith(dbGain(AUDIO_MIX.duck.battleDb), 0.01);
            expect(gain.setValueAtTime).toHaveBeenCalledWith(dbGain(AUDIO_MIX.duck.battleDb), 0.25);
            expect(gain.exponentialRampToValueAtTime).toHaveBeenLastCalledWith(1, 1.6);
        }
        expect(musicDuck.gain.exponentialRampToValueAtTime).toHaveBeenCalledWith(dbGain(-6), 0.01);
        expect(musicDuck.connect).toHaveBeenCalledWith(music);

        const secondAt = 0.05;
        setTime(secondAt);
        expect(engine.playCue('ULT_FIRE')).toBe(true);
        expect(sources()).toHaveLength(3);
        expect(gains().at(-1)?.gain.setValueAtTime).toHaveBeenCalledWith(battleGain(AUDIO_MIX.voicePeakDb) * dbGain(AUDIO_MIX.secondaryLeadDb), secondAt);
        for (const { gain } of [...battleDucks, musicDuck]) expect(gain.cancelScheduledValues).toHaveBeenCalledTimes(1);
        expect(engine.playCue('ULT_FIRE')).toBe(false);
        expect(engine.playCue('UI_CLICK')).toBe(true);
        expect(gains().at(-1)?.connect).toHaveBeenCalledWith(ui);

        engine.setVolume('music', 0.4);
        engine.setVolume('sfx', 0.5);
        expect(music.gain.setValueAtTime).toHaveBeenLastCalledWith(0.4 ** 2, secondAt);
        expect(sfx.gain.setValueAtTime).toHaveBeenLastCalledWith(0.5 ** 2, secondAt);

        setTime(AUDIO_MIX.leadGapS);
        expect(engine.playCue('ULT_FIRE')).toBe(true);
        expect(sources()).toHaveLength(6);
        expect(musicDuck.gain.cancelScheduledValues).toHaveBeenCalledTimes(2);
        expect(music.gain.value).toBe(0.4 ** 2);
        expect(sfx.gain.value).toBe(0.5 ** 2);
        expect(ui.gain.value).toBe(AUDIO.DEFAULT_UI_VOLUME ** 2);
        expect(master.gain.value).toBe(AUDIO.DEFAULT_MASTER_VOLUME ** 2);
        engine.destroy();
    });

    it('always plays a primary lead, even when secondary leads fill the tier', () => {
        const { ctx, setTime } = createMockAudioContext({ offline: true });
        const engine = new AudioEngine({ audioContext: ctx });
        expect(engine.playCue('ULT_FIRE')).toBe(true);
        for (const at of [0.5, 0.6]) {
            setTime(at);
            expect(engine.playCue('ULT_FIRE')).toBe(true);
        }
        setTime(0.7);
        expect(engine.playCue('ULT_FIRE')).toBe(false);
        setTime(AUDIO_MIX.leadGapS);
        expect(engine.playCue('ULT_FIRE')).toBe(true);
        engine.destroy();
    });

    it('starts a charge late or partway in so it ends on the landing, and fades out only its owner', async () => {
        const { ctx, gains, sources, setTime, decode, createMockBuffer } = createMockAudioContext({ offline: true });
        const engine = new AudioEngine({ audioContext: ctx });
        decode.mockResolvedValue(createMockBuffer(1, 1450, 1000));
        for (const id of ['CHARGE_FIRE', 'CHARGE_ICE'] as const) await engine.loadBuffer(CUE_TABLE[id].files[0]);
        engine.playCue('CHARGE_FIRE', { owner: 'a', delayS: 0.3 });
        engine.playCue('CHARGE_ICE', { owner: 'b', delayS: -0.5 });
        expect(sources()[0].start).toHaveBeenCalledWith(0.3, 0);
        expect(sources()[1].start).toHaveBeenCalledWith(0, 0.5);
        setTime(1);
        engine.stopOwned('a');
        expect(sources()[0].stop).toHaveBeenCalledWith(1 + AUDIO_ENGINE_PARAM.OWNED_FADE_S);
        expect(sources()[1].stop).not.toHaveBeenCalled();
        expect(gains().at(-1)?.gain.linearRampToValueAtTime).not.toHaveBeenCalled();
        engine.destroy();
    });

    it('plays a charge even when small skills fill the tier, and still caps the small skills', () => {
        const { ctx } = createMockAudioContext({ offline: true });
        const engine = new AudioEngine({ audioContext: ctx });
        const small = (['MAGIC_FIRE', 'MAGIC_ICE', 'MAGIC_HOLY', 'MAGIC_DARK', 'MAGIC_POISON', 'MAGIC_ARCANE'] as const).map(id => engine.playCue(id));
        expect(small.filter(Boolean)).toHaveLength(AUDIO_TIERS.MID.maxVoices);
        expect(engine.playCue('CHARGE_FIRE', { owner: 'a' })).toBe(true);
        expect(engine.playCue('WIND')).toBe(false);
        engine.destroy();
    });

    it('loops one map ambience at a time, keeps only its buffer, and ignores a map left before it loaded', async () => {
        const { ctx, sources } = createMockAudioContext({ offline: true });
        const engine = new AudioEngine({ audioContext: ctx });
        engine.setScene('ICE');
        engine.setScene('MAGMA');
        await flush();
        const beds = () => sources().filter(s => s.loop);
        expect(beds()).toHaveLength(1);
        engine.setScene('MAGMA');
        await flush();
        expect(beds()).toHaveLength(1);
        engine.setScene('DESERT');
        await flush();
        expect(beds()).toHaveLength(2);
        expect(beds()[0].stop).toHaveBeenCalledWith(AUDIO_AMBIENCE.fadeS);
        beds()[0].onended?.();
        const kept = (scene: string) => (engine as unknown as { bufferCache: Map<string, AudioBuffer> }).bufferCache.has(SCENE_AMBIENCE[scene]!);
        expect(['ICE', 'MAGMA', 'DESERT'].map(kept)).toEqual([false, false, true]);
        engine.destroy();
        expect(beds()[1].stop).toHaveBeenCalled();
    });

    it('makes up the 3 dB a mono file loses in the stereo panner, for combat cues only', async () => {
        const { ctx, gains, decode, createMockBuffer } = createMockAudioContext({ offline: true });
        const gainOf = async (channels: number, id: CueId, x?: number) => {
            const buffer = createMockBuffer(channels, 150, 1000);
            for (let c = 0; c < channels; c++) buffer.getChannelData(c).fill(0.1);
            decode.mockResolvedValue(buffer);
            const e = new AudioEngine({ audioContext: ctx });
            e.setAnnouncerEnabled(true);
            await Promise.all(CUE_TABLE[id].files.map(f => e.loadBuffer(f)));
            expect(e.playCue(id, { x })).toBe(true);
            const value = gains().at(-1)!.gain.value;
            e.destroy();
            return value;
        };
        const mono = await gainOf(1, 'SLASH');
        expect(await gainOf(1, 'SLASH', 0.5)).toBeCloseTo(mono * Math.SQRT2);
        expect(await gainOf(2, 'SLASH', 0.5)).toBeCloseTo(mono);
        expect(await gainOf(1, 'KILL_SPREE_1', 0.5)).toBeCloseTo(await gainOf(1, 'KILL_SPREE_1'));
    });

    it('keeps offline crossfades on the audio clock and routes result music around ducking', async () => {
        const { ctx, gains, sources, setTime } = createMockAudioContext({ offline: true });
        const engine = new AudioEngine({ audioContext: ctx });
        const [, music, , , duck] = gains();

        engine.playMusic('BATTLE_NORMAL', 0.2);
        await flush();
        const battle = sources()[0];
        expect(gains().at(-1)?.connect).toHaveBeenCalledWith(duck);
        setTime(1);
        engine.playMusic('VICTORY_STING', 0.2);
        await flush();
        expect(gains().at(-1)?.connect).toHaveBeenCalledWith(music);
        expect(battle.stop).toHaveBeenCalledWith(1.2);
        expect(battle.disconnect).not.toHaveBeenCalled();
        expect(engine.getFadingMusicSourceCount()).toBe(1);
        setTime(1.2);
        battle.onended?.();
        expect(battle.disconnect).toHaveBeenCalledTimes(1);
        expect(engine.getFadingMusicSourceCount()).toBe(0);
        engine.destroy();
    });

    it('routes dry sound to the destination when convolver and compressor are unavailable', () => {
        const { ctx, gains, sources } = createMockAudioContext({ offline: true });
        const engine = new AudioEngine({ audioContext: ctx });
        const [master, , sfx, , , , , , light] = gains();
        expect(engine.playCue('HIT_LIGHT')).toBe(true);
        const voice = gains().at(-1)!;
        expect(sources()[0].connect).toHaveBeenCalledWith(voice);
        expect(voice.gain.value).toBeGreaterThan(0);
        expect(voice.connect).toHaveBeenCalledWith(light);
        expect(light.connect).toHaveBeenCalledWith(sfx);
        expect(sfx.connect).toHaveBeenCalledWith(master);
        expect(master.connect).toHaveBeenCalledWith(ctx.destination);
        engine.destroy();
    });

    it('reuses one deterministic convolver, fades before the map swap, and limits the whole mix', () => {
        const mock = createMockAudioContext({ offline: true, effects: true });
        const { ctx, createConvolver, createDynamicsCompressor, gains, sources, setTime } = mock;
        const engine = new AudioEngine({ audioContext: ctx });
        const convolver = createConvolver.mock.results[0].value;
        const compressor = createDynamicsCompressor.mock.results[0].value;
        const wet = convolver.connect.mock.calls[0][0];
        const initial = convolver.buffer;
        expect(initial?.duration).toBeCloseTo(AUDIO_REVERB_BY_SCENE.VOID!.durationS);
        expect(convolver.normalize).toBe(false);
        expect(gains()[0].connect).toHaveBeenCalledWith(compressor);
        expect(compressor.threshold.value).toBe(-1.5);
        // 限幅器自動補的增益要扣掉：滿刻度壓 1.425 dB，規範補它的 0.6 倍
        const trim = compressor.connect.mock.calls[0][0];
        expect(20 * Math.log10(trim.gain.value)).toBeCloseTo(-0.855);
        expect(trim.connect).toHaveBeenCalledWith(ctx.destination);

        setTime(1);
        engine.setScene('ICE');
        expect(convolver.buffer).toBe(initial);
        expect(wet.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0, 1 + AUDIO_MIX.reverb.swapFadeS);
        engine.setScene('DESERT');
        expect(sources()).toHaveLength(1);
        setTime(1.05);
        sources()[0].onended?.();
        expect(convolver.buffer?.duration).toBeCloseTo(AUDIO_REVERB_BY_SCENE.DESERT!.durationS);
        expect(wet.gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(1, 1.05 + AUDIO_MIX.reverb.swapFadeS);
        expect(createConvolver).toHaveBeenCalledTimes(1);

        const replay = createMockAudioContext({ offline: true, effects: true });
        const replayEngine = new AudioEngine({ audioContext: replay.ctx });
        replayEngine.setScene('DESERT');
        const impulse = replay.createConvolver.mock.results[0].value.buffer;
        expect(impulse?.getChannelData(0)).toEqual(convolver.buffer?.getChannelData(0));
        engine.destroy();
        replayEngine.destroy();
    });

    it('applies perceptual dB curve on volume changes', () => {
        const { ctx } = createMockAudioContext();
        const engine = new AudioEngine({ audioContext: ctx, skipUrlCheck: true, forceMute: false });

        engine.setVolume('master', 0.5);
        expect(engine.getVolume('master')).toBe(0.5);

        // Test muting
        engine.setMuted(true);
        expect(engine.isMuted()).toBe(true);

        engine.setMuted(false);
        expect(engine.isMuted()).toBe(false);
    });

    const flush = async () => {
        for (let i = 0; i < 10; i++) await Promise.resolve();
        await new Promise(r => setTimeout(r, 0));
    };

    it('plays and crossfades background music (loads files on demand, real file not synth pad)', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })));
        const { ctx } = createMockAudioContext();
        const engine = new AudioEngine({ audioContext: ctx, skipUrlCheck: true, forceMute: false });
        engine.unlock();

        engine.playMusic('SHOWCASE_AMBIENT', 1.0);
        await flush();
        expect(ctx.createBufferSource).toHaveBeenCalled();
        expect(engine.getActiveMusicSourceCount()).toBe(1);
        expect(engine.getCurrentTrackId()).toBe('SHOWCASE_AMBIENT');

        // Same track does not trigger redundant restart
        const countBefore = (ctx.createBufferSource as ReturnType<typeof vi.fn>).mock.calls.length;
        engine.playMusic('SHOWCASE_AMBIENT', 1.0);
        await flush();
        expect((ctx.createBufferSource as ReturnType<typeof vi.fn>).mock.calls.length).toBe(countBefore);

        // Switching track triggers crossfade
        engine.playMusic('BATTLE_NORMAL', 1.0);
        await flush();
        expect((ctx.createBufferSource as ReturnType<typeof vi.fn>).mock.calls.length).toBe(countBefore + 1);
        expect(engine.getActiveMusicSourceCount()).toBe(1);
        expect(engine.getCurrentTrackId()).toBe('BATTLE_NORMAL');

        engine.stopMusic(1.0);
        expect(engine.getActiveMusicSourceCount()).toBe(0);
    });

    it('keeps only the music it still needs decoded: no idle preload, old tracks and stale loads are dropped', async () => {
        const fetched: string[] = [];
        vi.stubGlobal('fetch', vi.fn(async (url: string) => { fetched.push(url); return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }; }));
        const { ctx } = createMockAudioContext();
        const engine = new AudioEngine({ audioContext: ctx, skipUrlCheck: true, forceMute: false });
        const cached = () => [...(engine as unknown as { bufferCache: Map<string, unknown> }).bufferCache.keys()].filter(f => f.includes('/music/'));
        engine.playMusic('SHOWCASE_AMBIENT', 0);
        engine.unlock();
        for (let i = 0; i < 20; i++) await flush();
        expect(fetched.filter(f => f.includes('/music/'))).toEqual([MUSIC_TABLE.SHOWCASE_AMBIENT.files[0]]);

        // 快速連換：過期的載入不留
        engine.playMusic('BATTLE_ICE', 0);
        engine.playMusic('BATTLE_FOREST', 0);
        engine.playMusic('BATTLE_VOID', 0);
        await flush();
        expect(engine.getCurrentTrackId()).toBe('BATTLE_VOID');
        expect(cached().sort()).toEqual([MUSIC_TABLE.BATTLE_FOREST.files[0], MUSIC_TABLE.BATTLE_VOID.files[0], MUSIC_TABLE.SHOWCASE_AMBIENT.files[0]].sort());

        // 氛圍曲只解碼一次、一直留著；切回舊曲要能再載入
        engine.playMusic('VICTORY_STING', 0);
        for (let i = 0; i < 3; i++) await flush();
        expect(cached()).toContain(MUSIC_TABLE.SHOWCASE_AMBIENT.files[0]);
        expect(cached()).toContain(MUSIC_TABLE.BATTLE_VOID.files[0]);
        engine.playMusic('BATTLE_VOID', 0);
        for (let i = 0; i < 3; i++) await flush();
        expect(engine.getCurrentTrackId()).toBe('BATTLE_VOID');
        expect(cached().sort()).toEqual([MUSIC_TABLE.BATTLE_FOREST.files[0], MUSIC_TABLE.BATTLE_VOID.files[0], MUSIC_TABLE.SHOWCASE_AMBIENT.files[0]].sort());
        expect(fetched.filter(f => f === MUSIC_TABLE.SHOWCASE_AMBIENT.files[0])).toHaveLength(1);
        // 連打三場同一張圖（戰鬥曲、緊張曲、勝利短曲、氛圍曲）：戰鬥曲與緊張曲各只解碼一次
        const settle = async (id: TrackId) => { engine.playMusic(id, 0); for (let k = 0; k < 3; k++) await flush(); };
        fetched.length = 0;
        for (let round = 0; round < 3; round++) {
            for (const id of ['BATTLE_MAGMA', 'BATTLE_TENSE', 'VICTORY_STING', 'SHOWCASE_AMBIENT'] as const) await settle(id);
        }
        for (const id of ['BATTLE_MAGMA', 'BATTLE_TENSE'] as const) {
            expect(fetched.filter(f => f === MUSIC_TABLE[id].files[0])).toHaveLength(1);
        }
        expect(cached()).not.toContain(MUSIC_TABLE.BATTLE_VOID.files[0]);
        // 音效留著
        expect(engine.getMemoryInfo()!.buffers).toBeGreaterThan(1);
        engine.destroy();
    });

    it('falls back to synth pad only when the music file permanently fails to load', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404 })));
        const { ctx } = createMockAudioContext();
        const engine = new AudioEngine({ audioContext: ctx, skipUrlCheck: true, forceMute: false });
        engine.unlock();

        engine.playMusic('BATTLE_NORMAL', 1.0);
        await flush();
        // Pad fallback started after load failure
        expect(ctx.createBufferSource).toHaveBeenCalled();
        const count = (ctx.createBufferSource as ReturnType<typeof vi.fn>).mock.calls.length;

        // Same (fallback) track is not restarted
        engine.playMusic('BATTLE_NORMAL', 1.0);
        await flush();
        expect((ctx.createBufferSource as ReturnType<typeof vi.fn>).mock.calls.length).toBe(count);
        engine.stopMusic(0.1);
    });

    it('does not start the synth pad while the real file is still loading', async () => {
        let resolveFetch = null as ((v: unknown) => void) | null;
        vi.stubGlobal('fetch', vi.fn(() => new Promise(res => { resolveFetch = res; })));
        const { ctx } = createMockAudioContext();
        const engine = new AudioEngine({ audioContext: ctx, skipUrlCheck: true, forceMute: false });
        engine.unlock();
        engine.playMusic('SHOWCASE_AMBIENT', 1.0);
        await flush();
        expect(ctx.createBufferSource).not.toHaveBeenCalled();
        resolveFetch?.({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
        await flush();
        expect(ctx.createBufferSource).toHaveBeenCalled();
    });

    it('Task T2: rapid A -> B -> C switching ensures at most 1 active BGM source and only C plays at the end', async () => {
        const { ctx } = createMockAudioContext();
        const engine = new AudioEngine({ audioContext: ctx, skipUrlCheck: true, forceMute: false });
        engine.unlock();
        await flush();

        // Rapidly switch A -> B -> C
        engine.playMusic('SHOWCASE_AMBIENT', 0.05);
        expect(engine.getActiveMusicSourceCount()).toBeLessThanOrEqual(1);
        engine.playMusic('BATTLE_NORMAL', 0.05);
        expect(engine.getActiveMusicSourceCount()).toBeLessThanOrEqual(1);
        engine.playMusic('BATTLE_TENSE', 0.05);
        expect(engine.getActiveMusicSourceCount()).toBeLessThanOrEqual(1);

        await flush();
        expect(engine.getActiveMusicSourceCount()).toBe(1);
        expect(engine.getCurrentTrackId()).toBe('BATTLE_TENSE');

        // Wait for fade cleanup timers to complete
        await new Promise(r => setTimeout(r, 120));
        expect(engine.getFadingMusicSourceCount()).toBe(0);
        expect(engine.getActiveMusicSourceCount()).toBe(1);
        expect(engine.getCurrentTrackId()).toBe('BATTLE_TENSE');
    });

    it('Task T2: stopping a non-looping sting (VICTORY_STING) manually does not re-trigger SHOWCASE_AMBIENT via onended', async () => {
        const { ctx } = createMockAudioContext();
        const engine = new AudioEngine({ audioContext: ctx, skipUrlCheck: true, forceMute: false });
        engine.unlock();
        await flush();

        // Preload VICTORY_STING and BATTLE_NORMAL
        engine.playMusic('VICTORY_STING', 0.05);
        await flush();
        expect(engine.getCurrentTrackId()).toBe('VICTORY_STING');

        // Immediately switch to BATTLE_NORMAL (rematch before sting finishes)
        engine.playMusic('BATTLE_NORMAL', 0.05);
        await flush();

        expect(engine.getActiveMusicSourceCount()).toBe(1);
        expect(engine.getCurrentTrackId()).toBe('BATTLE_NORMAL');
    });

    it('Task T2: shared singleton reference counting handles interleaved "new engine created BEFORE old engine destroyed"', async () => {
        // Ensure clean state first
        const existing = peekSharedAudioEngine();
        if (existing) existing.destroy();

        const { ctx, getMockState } = createMockAudioContext();
        const tokenA = Symbol('EngineA');
        const tokenB = Symbol('EngineB');

        // 1. Old engine A acquires shared AudioEngine
        const sharedA = acquireSharedAudioEngine(tokenA, { audioContext: ctx, skipUrlCheck: true, forceMute: false });
        sharedA.unlock();
        await flush();
        sharedA.playMusic('SHOWCASE_AMBIENT', 0.05);
        await flush();
        expect(getSharedAudioEngineOwnerCount()).toBe(1);
        expect(sharedA.getActiveMusicSourceCount()).toBe(1);

        // 2. New engine B is created BEFORE old engine A is destroyed (React StrictMode / HMR interleaved order)
        const sharedB = acquireSharedAudioEngine(tokenB);
        expect(sharedB).toBe(sharedA);
        expect(getSharedAudioEngineOwnerCount()).toBe(2);

        // Engine B switches music
        sharedB.playMusic('BATTLE_NORMAL', 0.05);
        await flush();
        expect(sharedB.getCurrentTrackId()).toBe('BATTLE_NORMAL');
        expect(sharedB.getActiveMusicSourceCount()).toBe(1);

        // 3. Old engine A is now destroyed — must NOT close AudioContext or stop Engine B's music!
        const closedOnA = releaseSharedAudioEngine(tokenA);
        expect(closedOnA).toBe(false);
        expect(getSharedAudioEngineOwnerCount()).toBe(1);
        expect(sharedB.isEngineDestroyed()).toBe(false);
        expect(getMockState()).not.toBe('closed');
        expect(sharedB.getActiveMusicSourceCount()).toBe(1);
        expect(sharedB.getCurrentTrackId()).toBe('BATTLE_NORMAL');

        // 4. Finally, Engine B is destroyed — last owner leaves, so AudioContext closes and sources become 0
        const closedOnB = releaseSharedAudioEngine(tokenB);
        expect(closedOnB).toBe(true);
        expect(getSharedAudioEngineOwnerCount()).toBe(0);
        expect(sharedB.isEngineDestroyed()).toBe(true);
        expect(sharedB.getActiveMusicSourceCount()).toBe(0);
        expect(getMockState()).toBe('closed');
    });

    describe('asset load retry (AUDIO_ASSET_RETRY)', () => {
        const URL = 'assets/audio/local/retry-probe.mp3';
        let nowMs = 0;
        const callsFor = (fetchMock: ReturnType<typeof vi.fn>, url: string) =>
            fetchMock.mock.calls.filter(c => c[0] === url).length;

        let nowSpy: ReturnType<typeof vi.spyOn> | null = null;
        beforeEach(() => {
            nowMs = 1000;
            nowSpy = vi.spyOn(performance, 'now').mockImplementation(() => nowMs);
        });
        // 時鐘 stub 只活在這一組：之後的測試（節流等）要用真的 performance.now
        afterEach(() => {
            nowSpy?.mockRestore();
            nowSpy = null;
            vi.useRealTimers();
        });

        it('schedules its own retry for a failed music file, so a pad-only battle recovers without another playMusic call', async () => {
            const MUSIC_FILE = 'assets/audio/music/battle_normal.ogg';
            vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
            let ok = false;
            const fetchMock = vi.fn(async () => (ok
                ? { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }
                : { ok: false, status: 404 }));
            vi.stubGlobal('fetch', fetchMock);
            const { ctx } = createMockAudioContext();
            const engine = new AudioEngine({ audioContext: ctx, skipUrlCheck: true, forceMute: false });
            engine.unlock();

            engine.playMusic('BATTLE_NORMAL', 1.0);
            await vi.advanceTimersByTimeAsync(0);
            const attempts = callsFor(fetchMock, MUSIC_FILE);
            expect(attempts).toBeGreaterThan(0);
            const sourcesOnPad = (ctx.createBufferSource as ReturnType<typeof vi.fn>).mock.calls.length;
            expect(sourcesOnPad).toBeGreaterThan(0);

            // 檔案恢復、間隔到了：計時器自己重試，成功後換成真實曲目（沒有再叫 playMusic）
            ok = true;
            nowMs += AUDIO_ASSET_RETRY.MIN_INTERVAL_MS + AUDIO_ASSET_RETRY.TIMER_MARGIN_MS;
            await vi.advanceTimersByTimeAsync(AUDIO_ASSET_RETRY.MIN_INTERVAL_MS + AUDIO_ASSET_RETRY.TIMER_MARGIN_MS);
            expect(callsFor(fetchMock, MUSIC_FILE)).toBe(attempts + 1);
            expect((ctx.createBufferSource as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(sourcesOnPad);

            // 之後不再排計時器
            const afterRecovery = callsFor(fetchMock, MUSIC_FILE);
            await vi.advanceTimersByTimeAsync(AUDIO_ASSET_RETRY.MIN_INTERVAL_MS * 3);
            expect(callsFor(fetchMock, MUSIC_FILE)).toBe(afterRecovery);
            engine.stopMusic(0.1);
            engine.destroy();
        });

        it('gives up scheduling music retries after MAX_ATTEMPTS and destroy clears the pending timer', async () => {
            const MUSIC_FILE = 'assets/audio/music/battle_normal.ogg';
            vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
            const fetchMock = vi.fn(async () => ({ ok: false, status: 404 }));
            vi.stubGlobal('fetch', fetchMock);
            const { ctx } = createMockAudioContext();
            const engine = new AudioEngine({ audioContext: ctx, skipUrlCheck: true, forceMute: false });
            engine.unlock();

            engine.playMusic('BATTLE_NORMAL', 1.0);
            await vi.advanceTimersByTimeAsync(0);
            for (let i = 0; i < AUDIO_ASSET_RETRY.MAX_ATTEMPTS + 3; i++) {
                nowMs += AUDIO_ASSET_RETRY.MIN_INTERVAL_MS + AUDIO_ASSET_RETRY.TIMER_MARGIN_MS;
                await vi.advanceTimersByTimeAsync(AUDIO_ASSET_RETRY.MIN_INTERVAL_MS + AUDIO_ASSET_RETRY.TIMER_MARGIN_MS);
            }
            expect(callsFor(fetchMock, MUSIC_FILE)).toBe(AUDIO_ASSET_RETRY.MAX_ATTEMPTS);
            expect(vi.getTimerCount()).toBe(0);

            // destroy 清掉還沒觸發的計時器
            engine.destroy();
            expect(vi.getTimerCount()).toBe(0);
        });

        it('when the wanted track changes while a retry timer is pending, the timer retries the track that is wanted now', async () => {
            const FILE_B = 'assets/audio/music/battle_void.ogg';
            vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
            let ok = false;
            const fetchMock = vi.fn(async () => (ok
                ? { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }
                : { ok: false, status: 404 }));
            vi.stubGlobal('fetch', fetchMock);
            const { ctx } = createMockAudioContext();
            const engine = new AudioEngine({ audioContext: ctx, skipUrlCheck: true, forceMute: false });
            engine.unlock();
            // 時鐘與計時器一起小步前進（unlock 的背景預載也是計時器，不能讓它在 performance.now 已經跳過間隔時才跑）
            const SLICE_MS = 100;
            const step = async (ms: number) => {
                for (let left = ms; left > 0; left -= SLICE_MS) {
                    const dt = Math.min(SLICE_MS, left);
                    nowMs += dt;
                    await vi.advanceTimersByTimeAsync(dt);
                }
                await vi.advanceTimersByTimeAsync(0);
            };

            // 曲目 A 失敗並排了計時器；之後場景換成曲目 B，B 也失敗（計時器還是 A 的那一個）
            engine.playMusic('BATTLE_NORMAL', 1.0);
            await step(0);
            await step(1000);
            engine.playMusic('BATTLE_VOID', 1.0);
            await step(0);
            const bAttempts = callsFor(fetchMock, FILE_B);
            expect(bAttempts).toBeGreaterThan(0);

            // 檔案恢復：A 的計時器到期時改補試 B；B 的間隔還沒到就再排一次，到期後成功，沒有再叫 playMusic
            ok = true;
            await step(AUDIO_ASSET_RETRY.MIN_INTERVAL_MS + AUDIO_ASSET_RETRY.TIMER_MARGIN_MS);
            await step(AUDIO_ASSET_RETRY.MIN_INTERVAL_MS);
            expect(callsFor(fetchMock, FILE_B)).toBe(bAttempts + 1);
            engine.destroy();
        });

        it('retries a failed asset after the interval and loads it once the fetch succeeds', async () => {
            let ok = false;
            const fetchMock = vi.fn(async () => (ok
                ? { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }
                : { ok: false, status: 503 }));
            vi.stubGlobal('fetch', fetchMock);
            const { ctx } = createMockAudioContext();
            const engine = new AudioEngine({ audioContext: ctx, skipUrlCheck: true, forceMute: false });

            expect(await engine.loadBuffer(URL)).toBeNull();
            // 間隔內不重試（也不呼叫 fetch）
            ok = true;
            nowMs += AUDIO_ASSET_RETRY.MIN_INTERVAL_MS - 1;
            expect(await engine.loadBuffer(URL)).toBeNull();
            expect(callsFor(fetchMock, URL)).toBe(1);
            // 隔夠久就重試，成功後進快取
            nowMs += 1;
            expect(await engine.loadBuffer(URL)).not.toBeNull();
            expect(callsFor(fetchMock, URL)).toBe(2);
            // 已在快取，不再 fetch
            expect(await engine.loadBuffer(URL)).not.toBeNull();
            expect(callsFor(fetchMock, URL)).toBe(2);
        });

        it('stops retrying after MAX_ATTEMPTS when the asset keeps failing', async () => {
            const fetchMock = vi.fn(async () => ({ ok: false, status: 404 }));
            vi.stubGlobal('fetch', fetchMock);
            const { ctx } = createMockAudioContext();
            const engine = new AudioEngine({ audioContext: ctx, skipUrlCheck: true, forceMute: false });

            for (let i = 0; i < AUDIO_ASSET_RETRY.MAX_ATTEMPTS + 5; i++) {
                expect(await engine.loadBuffer(URL)).toBeNull();
                nowMs += AUDIO_ASSET_RETRY.MIN_INTERVAL_MS;
            }
            expect(callsFor(fetchMock, URL)).toBe(AUDIO_ASSET_RETRY.MAX_ATTEMPTS);
        });

        it('replaces the synth pad with the real music file when a later retry succeeds', async () => {
            const MUSIC_FILE = 'assets/audio/music/battle_normal.ogg';
            let ok = false;
            const fetchMock = vi.fn(async () => (ok
                ? { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }
                : { ok: false, status: 404 }));
            vi.stubGlobal('fetch', fetchMock);
            const { ctx } = createMockAudioContext();
            const engine = new AudioEngine({ audioContext: ctx, skipUrlCheck: true, forceMute: false });
            engine.unlock();

            engine.playMusic('BATTLE_NORMAL', 1.0);
            await flush();
            const afterPad = (ctx.createBufferSource as ReturnType<typeof vi.fn>).mock.calls.length;
            expect(afterPad).toBeGreaterThan(0);
            const attemptsAfterPad = callsFor(fetchMock, MUSIC_FILE);

            // 間隔內再叫一次：不重試，鋪底照舊
            engine.playMusic('BATTLE_NORMAL', 1.0);
            await flush();
            expect(callsFor(fetchMock, MUSIC_FILE)).toBe(attemptsAfterPad);

            // 隔夠久、檔案恢復：重試成功，換成真實曲目
            ok = true;
            nowMs += AUDIO_ASSET_RETRY.MIN_INTERVAL_MS;
            engine.playMusic('BATTLE_NORMAL', 1.0);
            await flush();
            expect(callsFor(fetchMock, MUSIC_FILE)).toBe(attemptsAfterPad + 1);
            expect((ctx.createBufferSource as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(afterPad);
            engine.stopMusic(0.1);
        });
    });

    it('exclusive ANNOUNCER group: one line at a time, higher rank interrupts, same or lower rank is dropped', async () => {
        // kill_7 刻意缺檔（unlock 會背景預載全部 SFX）：缺檔的高階不得打斷正在播的那一條
        vi.stubGlobal('fetch', vi.fn(async (url: string) => url.endsWith('kill_7.ogg')
            ? { ok: false, status: 404 }
            : { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }));
        const { ctx } = createMockAudioContext();
        const engine = new AudioEngine({ audioContext: ctx, skipUrlCheck: true, forceMute: false });
        engine.unlock();
        for (let tier = 1; tier <= 7; tier++) await engine.loadBuffer(`assets/audio/voice/kill_${tier}.ogg`);
        const lastSource = () => (ctx.createBufferSource as ReturnType<typeof vi.fn>).mock.results.at(-1)!.value;

        // 播報開關預設關閉
        expect(engine.getSettings().announcer).toBe(false);
        expect(engine.playCue('KILL_SPREE_3')).toBe(false);
        engine.setAnnouncerEnabled(true);

        expect(engine.playCue('KILL_SPREE_3')).toBe(true);
        const rampage = lastSource();
        expect(engine.playCue('KILL_SPREE_2')).toBe(false);
        expect(engine.playCue('KILL_SPREE_7')).toBe(false);
        expect(rampage.stop).not.toHaveBeenCalled();

        // 其他音效不受互斥群組影響
        expect(engine.playCue('HIT_LIGHT')).toBe(true);

        expect(engine.playCue('KILL_SPREE_5')).toBe(true);
        const unstoppable = lastSource();
        expect(rampage.stop).toHaveBeenCalledTimes(1);
        expect(engine.playCue('KILL_SPREE_4')).toBe(false);

        // 播完自然結束後，低階又可以播
        unstoppable.onended();
        expect(engine.playCue('KILL_SPREE_1')).toBe(true);

        // 關掉開關會停掉正在播的那一條，之後都不播
        const firstBlood = lastSource();
        engine.setAnnouncerEnabled(false);
        expect(firstBlood.stop).toHaveBeenCalledTimes(1);
        expect(engine.playCue('KILL_SPREE_6')).toBe(false);
        if (typeof window !== 'undefined') window.localStorage?.removeItem(AUDIO.STORAGE_KEY);
    });
});
