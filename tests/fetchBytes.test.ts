// 模型下載的重試（engine/render3d/loading/fetchBytes）：一次 503 或斷線不該讓一個單位整場看不見；404 不白等。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchBytes } from '../engine/render3d/loading/fetchBytes';
import { R3D_LOAD } from '../constants/render3d';

const bytes = new ArrayBuffer(4);
const ok = { ok: true, status: 200, arrayBuffer: async () => bytes };
const status = (code: number) => ({ ok: false, status: code, statusText: 'x' });
const fetchMock = vi.fn();

beforeEach(() => { vi.useFakeTimers(); fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

/** 跑完（含中間的等待）：回結果或錯誤訊息 */
async function run(): Promise<ArrayBuffer | string> {
    const done = fetchBytes('unit.glb').catch((e: Error) => e.message);
    await vi.runAllTimersAsync();
    return done;
}

describe('fetchBytes', () => {
    it('503、429、斷線、下載到一半斷掉：再抓一次就好', async () => {
        const broken = { ok: true, status: 200, arrayBuffer: async () => { throw new TypeError('network error'); } };
        for (const first of [status(503), status(429), new TypeError('Failed to fetch'), broken]) {
            fetchMock.mockReset();
            if (first instanceof Error) fetchMock.mockRejectedValueOnce(first);
            else fetchMock.mockResolvedValueOnce(first);
            fetchMock.mockResolvedValue(ok);
            expect(await run()).toBe(bytes);
            expect(fetchMock).toHaveBeenCalledTimes(2);
        }
    });

    it('404 不重試', async () => {
        fetchMock.mockResolvedValue(status(404));
        expect(await run()).toContain('HTTP 404');
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('一直失敗：試滿次數就放棄，等待的時間逐次加倍', async () => {
        fetchMock.mockResolvedValue(status(503));
        const start = Date.now();
        expect(await run()).toContain('HTTP 503');
        expect(fetchMock).toHaveBeenCalledTimes(R3D_LOAD.FETCH_TRIES);
        expect(Date.now() - start).toBe(R3D_LOAD.FETCH_RETRY_MS * (2 ** (R3D_LOAD.FETCH_TRIES - 1) - 1));
    });
});
