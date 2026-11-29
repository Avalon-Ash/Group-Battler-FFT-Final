import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { BUILD_ID, RULES_ID, exportReplay } from '../engine/core/Replay';
import { readReplayFile } from '../engine/presentation/ReplayIO';
import { buildBattle, emit } from './contracts/simState';

/**
 * 回放檔載入時的版本偵測（engine/presentation/ReplayIO.ts）：
 * 格式版本 v 不對、結構不對一律拒收；產生它的程式版本（build）和現在不同只標 versionMismatch（照樣能播，由呼叫端警告）。
 * 模擬規則改過（例如 K2 奧義逐步扣魔）的回放重播會不同：rules（指紋基準檔雜湊）不同才是規則改過的訊號；
 * 沒有 rules 的舊檔是「規則未知」，只有 build 也不同才提示（docs/plans/play-leftovers.md §3）。
 */
const fileOf = (patch: Record<string, unknown> = {}): Blob => {
    const e = buildBattle('TEAMS', 41);
    emit(e, { type: 'START_GAME', seed: 7 });
    return new Blob([JSON.stringify({ ...exportReplay(e), ...patch })]);
};
/** 舊檔：沒有 rules 欄（這個欄位出現之前錄的） */
const oldFileOf = (patch: Record<string, unknown> = {}): Blob => fileOf({ rules: undefined, ...patch });

describe('回放檔載入：版本偵測', () => {
    it('同一個 build：versionMismatch 為 false', async () => {
        expect((await readReplayFile(fileOf())).versionMismatch).toBe(false);
    });

    it('別的 build 錄的檔：照樣載入，標 versionMismatch', async () => {
        const loaded = await readReplayFile(fileOf({ build: `${BUILD_ID}-older` }));
        expect(loaded.versionMismatch).toBe(true);
        expect(loaded.file.build).toBe(`${BUILD_ID}-older`);
    });

    it('exportReplay 寫入目前的規則版本 rules', () => {
        const e = buildBattle('TEAMS', 41);
        emit(e, { type: 'START_GAME', seed: 7 });
        expect(exportReplay(e).rules).toBe(RULES_ID);
        expect(RULES_ID).toMatch(/^[0-9a-f]{12}$/);
    });

    it('RULES_ID 是指紋基準檔內容（去掉 CR）的 sha1 前 12 碼：基準檔一重錄它就變', () => {
        const text = readFileSync('tools/balance/fingerprint.baseline.json', 'utf8').replace(/\r/g, '');
        expect(RULES_ID).toBe(createHash('sha1').update(text).digest('hex').slice(0, 12));
    });

    it('同規則：不提示', async () => {
        const loaded = await readReplayFile(fileOf());
        expect([loaded.rulesMismatch, loaded.versionMismatch, loaded.mayDiffer]).toEqual([false, false, false]);
    });

    it('同規則、別的 build：規則沒改，versionMismatch 但不提示', async () => {
        const loaded = await readReplayFile(fileOf({ build: `${BUILD_ID}-older` }));
        expect([loaded.rulesMismatch, loaded.versionMismatch, loaded.mayDiffer]).toEqual([false, true, false]);
    });

    it('不同規則：rulesMismatch，提示（不管 build 同不同）', async () => {
        const sameBuild = await readReplayFile(fileOf({ rules: `${RULES_ID}-older` }));
        expect([sameBuild.rulesMismatch, sameBuild.versionMismatch, sameBuild.mayDiffer]).toEqual([true, false, true]);
        const otherBuild = await readReplayFile(fileOf({ rules: `${RULES_ID}-older`, build: `${BUILD_ID}-older` }));
        expect([otherBuild.rulesMismatch, otherBuild.versionMismatch, otherBuild.mayDiffer]).toEqual([true, true, true]);
    });

    it('沒有 rules 的舊檔、同 build：規則未知，不提示', async () => {
        const loaded = await readReplayFile(oldFileOf());
        expect(loaded.file.rules).toBeUndefined();
        expect([loaded.rulesMismatch, loaded.versionMismatch, loaded.mayDiffer]).toEqual([false, false, false]);
    });

    it('沒有 rules 的舊檔、別的 build：規則未知，只有 build 也不同才提示', async () => {
        const loaded = await readReplayFile(oldFileOf({ build: `${BUILD_ID}-older` }));
        expect([loaded.rulesMismatch, loaded.versionMismatch, loaded.mayDiffer]).toEqual([false, true, true]);
    });

    it('rules 不是字串：拒收', async () => {
        await expect(readReplayFile(fileOf({ rules: 5 }))).rejects.toThrow('不是看得懂的回放檔');
    });

    it('檔案格式版本 v 不認得、或缺必要欄位：拒收', async () => {
        await expect(readReplayFile(fileOf({ v: 999 }))).rejects.toThrow('不是看得懂的回放檔');
        await expect(readReplayFile(fileOf({ commands: null }))).rejects.toThrow('不是看得懂的回放檔');
    });
});
