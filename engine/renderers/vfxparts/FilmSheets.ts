/**
 * FilmSheets — 奧義與身上狀態的連續圖（零件 kind 'film'）的下載與切格
 * -----------------------------------------------------------------------------
 *  - 圖檔在 public/assets/vfx/<id>.webp，由 tools/assets/vfx-film/bake.mjs 產生；格子排法與尺寸在 filmManifest。
 *  - preloadFilm 只先抓壓縮檔（單位出場時呼叫）；解碼要等真的施放，解完由 VFXPartStore 切成影格、原圖立刻釋放，
 *    記憶體只算在零件快取裡。
 */

import { VFX_FILMS, type VFXFilmId } from '../../../data/vfx/parts/filmManifest';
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
        file = fetch(`${import.meta.env.BASE_URL}assets/vfx/${id}.webp`).then((r) => {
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
    track(preloadFilm(id).then((blob) => createImageBitmap(blob))).then(
        (sheet) => { decoding.delete(id); ready(sheet); },
        (e) => { decoding.delete(id); console.error(`[FilmSheets] 奧義連續圖 ${id} 載入失敗，這次施放只有地面特效`, e); },
    );
}

/** 把第 frame 格（共 frames 格；品質階層減格時取等距的格）畫進零件畫布，ctx 原點在錨點 */
export function drawFilmFrame(ctx: CanvasRenderingContext2D, id: VFXFilmId, frame: number, frames: number, b: PartBounds, sheet: ImageBitmap | undefined): void {
    if (!sheet) return;
    const f = VFX_FILMS[id];
    const i = Math.floor((frame + 0.5) / frames * f.frames);
    ctx.drawImage(sheet, (i % f.cols) * f.fw, Math.floor(i / f.cols) * f.fh, f.fw, f.fh, -b.anchorX, -b.anchorY, b.width, b.height);
}
