import { describe, it, expect } from 'vitest';
import { BUILD_ID, exportReplay } from '../engine/core/Replay';
import { readReplayFile } from '../engine/presentation/ReplayIO';
import { buildBattle, emit } from './contracts/simState';

/**
 * 回放檔載入時的版本偵測（engine/presentation/ReplayIO.ts）：
 * 格式版本 v 不對、結構不對一律拒收；產生它的程式版本（build）和現在不同只標 versionMismatch（照樣能播，由呼叫端警告）。
 * 模擬規則改過（例如 K2 奧義逐步扣魔）的回放重播會不同，build 不同就是目前唯一的訊號（docs/plans/play-leftovers.md §3）。
 */
const fileOf = (patch: Record<string, unknown> = {}): Blob => {
    const e = buildBattle('TEAMS', 41);
    emit(e, { type: 'START_GAME', seed: 7 });
    return new Blob([JSON.stringify({ ...exportReplay(e), ...patch })]);
};

describe('回放檔載入：版本偵測', () => {
    it('同一個 build：versionMismatch 為 false', async () => {
        expect((await readReplayFile(fileOf())).versionMismatch).toBe(false);
    });

    it('別的 build 錄的檔：照樣載入，標 versionMismatch', async () => {
        const loaded = await readReplayFile(fileOf({ build: `${BUILD_ID}-older` }));
        expect(loaded.versionMismatch).toBe(true);
        expect(loaded.file.build).toBe(`${BUILD_ID}-older`);
    });

    it('檔案格式版本 v 不認得、或缺必要欄位：拒收', async () => {
        await expect(readReplayFile(fileOf({ v: 999 }))).rejects.toThrow('不是看得懂的回放檔');
        await expect(readReplayFile(fileOf({ commands: null }))).rejects.toThrow('不是看得懂的回放檔');
    });
});
