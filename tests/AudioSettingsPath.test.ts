// 音訊設定只有一條路（稽核書 C2.12）：UI 送指令寫入、經 selector 讀回；localStorage 只由一個模組讀寫。
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { AUDIO } from '../constants';
import { GameEngine } from '../engine/game';
import { selectAudioSettingsView } from '../engine/systems/ui/views/l2';

const ROOT = path.resolve(__dirname, '..');

function sourceFiles(dir: string): string[] {
    return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
        const rel = `${dir}/${entry.name}`;
        if (entry.isDirectory()) return sourceFiles(rel);
        return /\.tsx?$/.test(entry.name) ? [rel] : [];
    });
}

describe('audio settings path', () => {
    const store = new Map<string, string>();
    const engines: GameEngine[] = [];
    const makeEngine = (audio: boolean) => {
        const engine = new GameEngine({ audio });
        engines.push(engine);
        return engine;
    };
    const saved = () => JSON.parse(store.get(AUDIO.STORAGE_KEY) ?? 'null');

    beforeEach(() => {
        store.clear();
        vi.stubGlobal('window', {
            localStorage: {
                getItem: (k: string) => store.get(k) ?? null,
                setItem: (k: string, v: string) => void store.set(k, v),
            },
            location: { search: '' },
            addEventListener: () => undefined,
            removeEventListener: () => undefined,
        });
    });

    afterEach(() => {
        engines.splice(0).forEach((e) => e.destroy());
        vi.unstubAllGlobals();
    });

    it('persists through commands when the engine has no audio system (?mute)', () => {
        const engine = makeEngine(false);
        engine.bus.emit('UI_COMMAND', { type: 'SET_AUDIO_VOLUME', bus: 'master', volume: 0.45 });
        engine.bus.emit('UI_COMMAND', { type: 'SET_AUDIO_MUTED', muted: true });
        engine.bus.emit('UI_COMMAND', { type: 'SET_AUDIO_ANNOUNCER', enabled: true });
        expect(saved()).toMatchObject({ master: 0.45, music: AUDIO.DEFAULT_MUSIC_VOLUME, muted: true, announcer: true });
        expect(selectAudioSettingsView(engine)).toMatchObject({ master: 0.45, muted: true, announcer: true });
    });

    it('reads defaults, clamps stored values and ignores broken storage', () => {
        const engine = makeEngine(false);
        expect(selectAudioSettingsView(engine)).toEqual({
            master: AUDIO.DEFAULT_MASTER_VOLUME,
            music: AUDIO.DEFAULT_MUSIC_VOLUME,
            sfx: AUDIO.DEFAULT_SFX_VOLUME,
            ui: AUDIO.DEFAULT_UI_VOLUME,
            muted: false,
            announcer: AUDIO.DEFAULT_ANNOUNCER_ENABLED,
        });
        store.set(AUDIO.STORAGE_KEY, JSON.stringify({ master: 7, music: -1, sfx: 'loud' }));
        expect(selectAudioSettingsView(engine)).toMatchObject({ master: 1, music: 0, sfx: AUDIO.DEFAULT_SFX_VOLUME });
        store.set(AUDIO.STORAGE_KEY, '{broken');
        expect(selectAudioSettingsView(engine).master).toBe(AUDIO.DEFAULT_MASTER_VOLUME);
    });

    it('returns the same object until a setting changes', () => {
        for (const engine of [makeEngine(false), makeEngine(true)]) {
            const first = selectAudioSettingsView(engine);
            expect(selectAudioSettingsView(engine)).toBe(first);
            engine.bus.emit('UI_COMMAND', { type: 'SET_AUDIO_VOLUME', bus: 'sfx', volume: first.sfx / 2 });
            const next = selectAudioSettingsView(engine);
            expect(next).not.toBe(first);
            expect(next.sfx).toBe(first.sfx / 2);
        }
    });

    it('only one module touches the storage key', () => {
        const users = ['engine', 'components', 'hooks']
            .flatMap(sourceFiles)
            .filter((file) => /AUDIO\.STORAGE_KEY/.test(fs.readFileSync(path.join(ROOT, file), 'utf8')));
        expect(users).toEqual(['engine/audio/audioSettings.ts']);
    });
});
