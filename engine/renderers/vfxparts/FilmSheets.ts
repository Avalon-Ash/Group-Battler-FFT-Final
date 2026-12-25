/**
 * FilmSheets — 奧義與身上狀態的連續圖（零件 kind 'film'）的下載、切格與排格
 * -----------------------------------------------------------------------------
 *  - 圖檔在 public/assets/vfx/<id>.webp，由 tools/assets/vfx-film/bake.mjs 產生；格子排法與尺寸在 filmManifest。
 *  - preloadFilm 只先抓壓縮檔（單位出場時呼叫）；解碼要等真的施放，解完交給 VFXPartStore，記憶體只算在零件快取裡。
 *  - 照原尺寸播、格數沒減的（電腦的一般情形）：解碼好的整張原圖直接當來源（filmSource），取格＝來源矩形，不經 2D 畫布（ADR 0084）。
 *    每一格的邊緣都是透明的（tests/FilmLoopSheet.test.ts 檢查），格子之間不必留空隙。
 *  - 要縮小或減格的（手機、低品質階層）：切成影格、原圖立刻釋放。循環的切完排回同一張畫布（filmSheet），播一次的一格一張。
 */

import { VFX_FILMS, type VFXFilmId } from '../../../data/vfx/parts/filmManifest';
import { VFX_PARTS } from '../../../data/vfx/parts/partConfig';
import { assetUrl } from '../assetUrl';
import type { PartBounds } from './PartSpec';

/** 循環的連續圖一圈幾秒；播一次的（奧義）是 0 */
export function filmLoop(id: VFXFilmId): number {
    const f = VFX_FILMS[id];
    return 'loop' in f ? f.loop : 0;
}

/** 奧義的連續圖（id 形如 tr_u4）：大、單獨處理；小招與登記特效不是 */
export function isUltFilm(id: string): boolean {
    return /^\w\w_u\d$/.test(id);
}

/** 有別的畫法代替、不必下載也不必解碼的連續圖（3D 的即時奧義，LiveUlts 是唯一寫入者） */
const replaced = new Set<VFXFilmId>();

export function setFilmReplaced(id: VFXFilmId, on: boolean): void {
    if (on) replaced.add(id);
    else replaced.delete(id);
}

export function filmReplaced(id: VFXFilmId): boolean {
    return replaced.has(id);
}

const files = new Map<VFXFilmId, Promise<Blob>>();
const inFlight = new Set<Promise<unknown>>();

/**
 * 抓檔與解碼都告一段落（成功或失敗）；量測工具在凍結畫面前等它，讓「已經過了真實時間」的畫面不被還沒解碼的圖弄空。
 * @public tools/ui-e2e/r3d-fidelity.mjs 用網址匯入，knip 看不到
 */
export async function filmsSettled(): Promise<void> {
    while (inFlight.size) await Promise.allSettled([...inFlight]);
}

function track<T>(p: Promise<T>): Promise<T> {
    inFlight.add(p);
    void p.finally(() => inFlight.delete(p)).catch(() => {});
    return p;
}

export function preloadFilm(id: VFXFilmId): Promise<Blob> {
    let file = files.get(id);
    if (!file) {
        file = fetch(assetUrl(`assets/vfx/${id}.webp`)).then((r) => {
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            return r.blob();
        });
        files.set(id, track(file));
        file.catch(() => files.delete(id)); // 斷線不記住，下次再抓
    }
    return file;
}

const decoding = new Set<VFXFilmId>();

export function decodeFilm(id: VFXFilmId, ready: (sheet: ImageBitmap) => void): void {
    if (decoding.has(id) || typeof createImageBitmap === 'undefined') return;
    decoding.add(id);
    track(preloadFilm(id).then((blob) => createImageBitmap(blob, { premultiplyAlpha: 'premultiply' }))).then(
        (sheet) => { decoding.delete(id); ready(sheet); },
        (e) => { decoding.delete(id); console.error(`[FilmSheets] 奧義連續圖 ${id} 載入失敗，這次施放只有地面特效`, e); },
    );
}

/** 一張排好格的連續圖：count 格、一列 cols 格，每格 w×h 個像素，右邊與下面各留 gap；width、height 是整張 */
export interface FilmSheet { count: number; cols: number; w: number; h: number; gap: number; width: number; height: number }

/** 原圖本身的排法（清單給的，格子緊鄰） */
export function filmSource(id: VFXFilmId): FilmSheet {
    const f = VFX_FILMS[id];
    return { count: f.frames, cols: f.cols, w: f.fw, h: f.fh, gap: 0, width: f.cols * f.fw, height: Math.ceil(f.frames / f.cols) * f.fh };
}

/** 排格：邊長不超過 MAX_SIDE、空著的格子最少的排法 */
export function filmSheet(count: number, w: number, h: number): FilmSheet {
    const { GAP, MAX_SIDE } = VFX_PARTS.FILM_SHEET;
    const rows = (cols: number): number => Math.ceil(count / cols);
    let best = Math.max(1, Math.min(count, Math.floor(MAX_SIDE / (w + GAP))));
    for (let cols = best - 1; cols >= 1 && rows(cols) * (h + GAP) <= MAX_SIDE; cols--) {
        if (cols * rows(cols) < best * rows(best)) best = cols;
    }
    return { count, cols: best, w, h, gap: GAP, width: best * (w + GAP), height: rows(best) * (h + GAP) };
}

/** 第 i 格左上角在整張裡的位置（畫布像素） */
export const filmCellX = (s: FilmSheet, i: number): number => (i % s.cols) * (s.w + s.gap);
export const filmCellY = (s: FilmSheet, i: number): number => Math.floor(i / s.cols) * (s.h + s.gap);

/** 把第 frame 格（共 frames 格；品質階層減格時取等距的格）畫進零件畫布，ctx 原點在錨點 */
export function drawFilmFrame(ctx: CanvasRenderingContext2D, id: VFXFilmId, frame: number, frames: number, b: PartBounds, sheet: ImageBitmap | undefined): void {
    if (!sheet) return;
    const f = VFX_FILMS[id];
    const i = Math.floor((frame + 0.5) / frames * f.frames);
    ctx.drawImage(sheet, (i % f.cols) * f.fw, Math.floor(i / f.cols) * f.fh, f.fw, f.fh, -b.anchorX, -b.anchorY, b.width, b.height);
}
