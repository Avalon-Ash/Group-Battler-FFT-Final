// ADR 0041 L0 紅色驗收：零件快取「先淘汰再烘」、釋放時畫布歸零並通知、被淘汰但仍被持有的 sprite 照樣畫得出來、
// 畫家橋隨來源釋放，以及新渲染器的非同步資產只經排程器（靜態檢查）。L1 實作。
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as path from 'node:path';
import { VFX_PARTS } from '../data/vfx/parts/partConfig';
import { VFX_RAMPS, type VFXRampId } from '../data/vfx/parts/vfxPalette';
import { R3D_BRIDGE } from '../constants/render3d';
import { LoadLedger } from '../engine/render3d/loading/LoadLedger';
import { BridgeTextures } from '../engine/render3d/bridge/BridgeTextures';
import type { PartSpec } from '../engine/renderers/vfxparts/PartSpec';
import { createVFXPartStore, isPartCanvas, PART_LEDGER_OWNER, type MemoryLedgerSink } from '../engine/renderers/vfxparts/VFXPartStore';

const BYTES_PER_PIXEL = 4;
/** 最重回放的零件工作集（data/vfx/parts/partConfig.ts 的 R1 註解） */
const WORKING_SET_ENTRIES = 459;
/** 受限裝置的上限階層（tier 0 也會被抬到這一級） */
const CAP = VFX_PARTS.MAX_BYTES_BY_TIER[VFX_PARTS.CONSTRAINED_MIN_LIMIT_TIER];

/** 假畫布工廠：記下每張畫布，能算「還沒歸零的畫布」總位元組；每次建畫布時記一筆事件 */
function makeTrackedSurface(events?: string[]) {
    const canvases: HTMLCanvasElement[] = [];
    const ctx = new Proxy({}, { get: (_t, prop: string) => (prop.startsWith('create') ? () => ({ addColorStop: () => {} }) : () => undefined), set: () => true }) as unknown as CanvasRenderingContext2D;
    const live = () => canvases.reduce((sum, c) => sum + c.width * c.height * BYTES_PER_PIXEL, 0);
    let maxLive = 0;
    const factory = (w: number, h: number) => {
        const canvas = { width: w, height: h } as HTMLCanvasElement;
        canvases.push(canvas);
        maxLive = Math.max(maxLive, live());
        events?.push(`create:${w * h * BYTES_PER_PIXEL}`);
        return { canvas, ctx };
    };
    return { factory, canvases, live, maxLive: () => maxLive };
}

/**
 * 一串大小相同（約 1 MB）、彼此不同的零件：半徑會量化成同一級，所以換色帶與軟硬邊來變出不同的鍵
 * （色帶數 × 2 種，約 78 個、約 80 MB 以上，超過受限裝置的上限）。
 */
const RAMPS = Object.keys(VFX_RAMPS) as VFXRampId[];
const bigGlow = (i: number): PartSpec => ({ kind: 'glow', radius: 256, ramp: RAMPS[i % RAMPS.length], hard: Math.floor(i / RAMPS.length) % 2 === 1 });

describe('VFXPartStore 先淘汰再烘、釋放即歸零（ADR 0041）', () => {
    it('任何時刻還沒歸零的零件畫布 ≤ 上限（新零件的畫布也算在內）', () => {
        const surf = makeTrackedSurface();
        const store = createVFXPartStore(surf.factory, () => 0, true);
        for (let i = 0; i < 400 && store.stats().evictions < 10; i++) store.get(bigGlow(i));
        expect(store.stats().evictions).toBeGreaterThanOrEqual(10); // 前提：真的有淘汰
        expect(surf.maxLive()).toBeLessThanOrEqual(CAP);
        expect(surf.live()).toBe(store.bytes());
    });

    it('淘汰、clear、setBakeScale 釋放的每張畫布都歸零，而且各通知一次', () => {
        const surf = makeTrackedSurface();
        const store = createVFXPartStore(surf.factory, () => 0, true);
        const released: HTMLCanvasElement[] = [];
        store.onRelease((c) => released.push(c));
        for (let i = 0; i < 400 && store.stats().evictions < 3; i++) store.get(bigGlow(i));
        store.setBakeScale(0.5);
        store.get(bigGlow(1000));
        store.clear();
        const zeroed = surf.canvases.filter((c) => c.width === 0 && c.height === 0);
        expect(zeroed.length).toBe(surf.canvases.length);
        expect(new Set(released).size).toBe(released.length);
        expect(new Set(released)).toEqual(new Set(surf.canvases));
    });

    it('被淘汰但還被持有的 sprite：讀 frames 仍拿到有效的圖（重烘），不是 0×0', () => {
        const surf = makeTrackedSurface();
        const store = createVFXPartStore(surf.factory, () => 0, true);
        const held = store.get(bigGlow(0));
        const old = held.frames[0];
        const w = old.width;
        const h = old.height;
        store.clear();
        expect(old.width).toBe(0);
        const now = held.frames[0];
        expect(now).not.toBe(old);
        expect(now.width).toBe(w);
        expect(now.height).toBe(h);
        // 改倍率也一樣：持有的 sprite 拿到新倍率的圖
        store.setBakeScale(0.5);
        expect(held.frames[0].width).toBeGreaterThan(0);
        expect(held.frames[0].width).toBeLessThan(w);
    });

    it('接上帳本：烘之前 makeRoom(新零件位元組)、烘完 add、釋放時 remove，帳和快取一致', () => {
        const events: string[] = [];
        const surf = makeTrackedSurface(events);
        const store = createVFXPartStore(surf.factory, () => 0, true);
        let held = 0;
        const sink: MemoryLedgerSink = {
            makeRoom: (b) => { events.push(`room:${b}`); return true; },
            add: (owner, b) => { expect(owner).toBe(PART_LEDGER_OWNER); held += b; events.push(`add:${b}`); },
            remove: (owner, b) => { expect(owner).toBe(PART_LEDGER_OWNER); held -= b; },
        };
        store.setLedger(sink);
        for (let i = 0; i < 400 && store.stats().evictions < 3; i++) store.get(bigGlow(i));
        expect(held).toBe(store.bytes());
        // 每個零件：room 在它的第一張畫布之前，add 在最後一張之後
        const firstRoom = events.findIndex((e) => e.startsWith('room:'));
        const firstCreate = events.findIndex((e) => e.startsWith('create:'));
        const firstAdd = events.findIndex((e) => e.startsWith('add:'));
        expect(firstRoom).toBeGreaterThanOrEqual(0);
        expect(firstRoom).toBeLessThan(firstCreate);
        expect(firstAdd).toBeGreaterThan(firstCreate);
        store.clear();
        expect(held).toBe(0);
    });
});

describe('這一幀用到的圖，這一幀結束前不歸零（ADR 0041 第 4 條）', () => {
    it('開了延後釋放：淘汰當下畫布還在、還沒通知；flushReleased 才通知並歸零，各一次', () => {
        const surf = makeTrackedSurface();
        const store = createVFXPartStore(surf.factory, () => 0, true);
        const released: HTMLCanvasElement[] = [];
        store.onRelease((c) => released.push(c));
        store.setDeferRelease(true);
        const recorded = store.get(bigGlow(0)).frames[0]; // 記錄端這一幀記下的來源圖
        store.clear();
        expect(recorded.width).toBeGreaterThan(0);
        expect(released).toEqual([]);
        expect(store.bytes()).toBe(0);
        store.flushReleased();
        expect(recorded.width).toBe(0);
        expect(released).toEqual([recorded]);
        store.flushReleased();
        expect(released.length).toBe(1);
    });

    it('關掉延後釋放時，還排著的立刻釋放', () => {
        const surf = makeTrackedSurface();
        const store = createVFXPartStore(surf.factory, () => 0, true);
        store.setDeferRelease(true);
        const c = store.get(bigGlow(0)).frames[0];
        store.clear();
        store.setDeferRelease(false);
        expect(c.width).toBe(0);
    });
});

describe('縮小烘焙時的條目上限放得下最重回放的工作集', () => {
    it('位元組沒超過時，459 條工作集不互相擠掉（partConfig 的工作集數字）', () => {
        // 數字檢查；實際不重烘由 r3d:load-check 的 G 在最重回放上驗
        expect(VFX_PARTS.SCALED_BAKE_MAX_ENTRIES).toBeGreaterThanOrEqual(WORKING_SET_ENTRIES);
    });
});

describe('BridgeTextures.release（ADR 0041）', () => {
    it('來源釋放就立刻丟掉對應貼圖、算一次釋放；沒有的圖什麼都不做；再用到重新上傳', () => {
        let uploads = 0;
        const bridge = new BridgeTextures(() => { uploads++; });
        const img = { width: 64, height: 64 } as HTMLCanvasElement;
        bridge.get(img);
        expect(bridge.stats().textures).toBe(1);
        bridge.release({ width: 8, height: 8 } as HTMLCanvasElement);
        expect(bridge.stats().textures).toBe(1);
        bridge.release(img);
        expect(bridge.stats().textures).toBe(0);
        expect(bridge.stats().bytes).toBe(0);
        expect(bridge.stats().evictions).toBe(1);
        bridge.get(img);
        expect(uploads).toBe(2);
    });
});

describe('橋的貼圖：零件不因閒置丟，帳本要空間時丟沒在用的', () => {
    const IDLE = R3D_BRIDGE.TEXTURE_IDLE_FRAMES + 1;
    const idle = (b: BridgeTextures) => { for (let i = 0; i < IDLE; i++) { b.beginFrame(); b.endFrame(); } };
    const image = (w: number) => ({ width: w, height: w }) as HTMLCanvasElement;

    it('零件畫布閒置很久仍在，其他來源照舊閒置釋放；零件釋放時才丟', () => {
        const surf = makeTrackedSurface();
        const store = createVFXPartStore(surf.factory, () => 0, true);
        const part = store.get(bigGlow(0)).frames[0];
        expect(isPartCanvas(part)).toBe(true);
        const other = image(32);
        expect(isPartCanvas(other)).toBe(false);
        const bridge = new BridgeTextures(() => {});
        store.onRelease((c) => bridge.release(c));
        bridge.beginFrame();
        bridge.get(part);
        bridge.get(other);
        bridge.endFrame();
        idle(bridge);
        expect(bridge.stats().textures).toBe(1);
        store.clear();
        expect(bridge.stats().textures).toBe(0);
    });

    it('evictBytes 從最久沒用的丟起、夠了就停，這一幀用過的不丟', () => {
        const ledger = new LoadLedger(1024 * 1024);
        const bridge = new BridgeTextures(() => {}, () => 1, undefined, ledger);
        const [a, b, c] = [image(16), image(16), image(16)];
        const one = 16 * 16 * BYTES_PER_PIXEL;
        bridge.beginFrame(); bridge.get(a); bridge.endFrame();
        bridge.beginFrame(); bridge.get(b); bridge.endFrame();
        bridge.beginFrame(); bridge.get(c);
        expect(bridge.evictBytes(one)).toBe(one); // a
        expect(bridge.stats().textures).toBe(2);
        expect(bridge.evictBytes(one * 10)).toBe(one); // b；c 這一幀在用，留著
        expect(bridge.stats().textures).toBe(1);
        expect(ledger.stats().resident).toBe(one);
    });

    it('Render3D 把橋的淘汰函式登記給帳本', () => {
        const s = readFileSync(path.resolve(__dirname, '..', 'engine/render3d/Render3D.ts'), 'utf8');
        expect(s).toContain('this.bridgeTextures.evictBytes(');
    });
});

describe('新渲染器的載入只走排程器與帳本（靜態檢查，ADR 0041）', () => {
    const ROOT = path.resolve(__dirname, '..');
    const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
    const src = (f: string) => strip(readFileSync(path.join(ROOT, f), 'utf8'));
    const MODEL_STORE = 'engine/render3d/scene/units/UnitModelStore.ts';
    const RENDER3D = 'engine/render3d/Render3D.ts';

    it('UnitModelStore 不用 loadAsync（抓檔與解析分開），經 LoadScheduler 排程', () => {
        const s = src(MODEL_STORE);
        expect(s).not.toMatch(/\bloadAsync\s*\(/);
        expect(s).toMatch(/\bparseAsync\s*\(/);
        expect(s).toMatch(/from\s+['"]\.\.\/\.\.\/loading\/LoadScheduler['"]/);
    });

    it('Render3D 建帳本、把零件快取接上帳本，並讓畫家橋隨零件釋放', () => {
        const s = src(RENDER3D);
        expect(s).toMatch(/new\s+LoadLedger\s*\(/);
        expect(s).toMatch(/vfxPartStore\.setLedger\s*\(/);
        expect(s).toMatch(/vfxPartStore\.onRelease\s*\(/);
        expect(s).toMatch(/new\s+LoadScheduler\s*\(/);
    });
});
