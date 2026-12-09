// ╔══════════════════════════════════════════════════════════╗
// ║ alignTint — 2.5D 對齊版的精靈換色（階段 4）               ║
// ║ 職責：障礙物與地被圖集（整張圖）換成指定底色，保留原本    ║
// ║   明暗：foliage 只換綠多於紅的像素（樹幹不動），all 全換。 ║
// ║   每張來源圖、每種色只算一次（WeakMap 快取）。            ║
// ║   也放色表色的反解（unlight），runtime 與本檔共用。        ║
// ║ 上游：alignRuntime 裝進 ObstacleSpriteStore 的濾鏡。       ║
// ║ [ARCH] 只隨 alignRuntime 動態載入，不進 2.5D 入口。        ║
// ╚══════════════════════════════════════════════════════════╝
import { ALIGN_LUMA, type LitModel } from '../../../data/terrain/align25';
import { createCanvas } from '../../graphics/CanvasUtils';

export type Rgb = readonly [number, number, number];
export type SizedImage = CanvasImageSource & { width: number; height: number };

/** 位元組最大值與 RGBA 步距 */
const BYTE_MAX = 255;
const RGBA = 4;

const cache = new WeakMap<object, Map<string, HTMLCanvasElement>>();

export function lumaOf(c: Rgb): number {
    return c[0] * ALIGN_LUMA[0] + c[1] * ALIGN_LUMA[1] + c[2] * ALIGN_LUMA[2];
}

/** a → b 線性混 t */
export function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
    return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])];
}

/** 往亮度收彩度（1＝不收） */
export function withChroma(c: Rgb, chroma: number): Rgb {
    const l = lumaOf(c);
    return mixRgb([l, l, l], c, chroma);
}

/** 色表色（3D 畫面上的色）→ 2.5D 要烘的底色：反解 ALIGN_LIT 的打光模型，彩度放大以 BOOST_MAX 為上限 */
export function unlight(rgb: Rgb, m: LitModel): Rgb {
    const v: Rgb = [(rgb[0] - m.OFFSET[0]) / m.GAIN, (rgb[1] - m.OFFSET[1]) / m.GAIN, (rgb[2] - m.OFFSET[2]) / m.GAIN];
    return withChroma(v, Math.min(1 / m.CHROMA, m.BOOST_MAX));
}

/**
 * 換色：每個像素的權重 w（foliage＝clamp((綠 − 紅) / soft, 0, 1)，all＝1）；
 * 新色＝color × (像素亮度 / 整張被換像素的平均亮度)，再依 w 與原色混合。
 */
export function tintImage(src: SizedImage, color: Rgb, foliage: boolean, soft: number): HTMLCanvasElement {
    const key = `${color.map(Math.round).join(',')}|${foliage}|${soft}`;
    let byKey = cache.get(src);
    if (!byKey) { byKey = new Map(); cache.set(src, byKey); }
    const hit = byKey.get(key);
    if (hit) return hit;
    const { canvas, ctx } = createCanvas(src.width, src.height);
    ctx.drawImage(src, 0, 0);
    const img = ctx.getImageData(0, 0, src.width, src.height);
    const d = img.data;
    const weight = (i: number) => (foliage ? Math.min(1, Math.max(0, (d[i + 1] - d[i]) / soft)) : 1);
    let sum = 0;
    let n = 0;
    for (let i = 0; i < d.length; i += RGBA) {
        if (d[i + 3] === 0 || weight(i) === 0) continue;
        sum += lumaOf([d[i], d[i + 1], d[i + 2]]);
        n++;
    }
    const ref = n > 0 && sum > 0 ? sum / n : 1;
    for (let i = 0; i < d.length; i += RGBA) {
        if (d[i + 3] === 0) continue;
        const w = weight(i);
        if (w === 0) continue;
        const s = lumaOf([d[i], d[i + 1], d[i + 2]]) / ref;
        for (let c = 0; c < 3; c++) {
            const v = Math.min(BYTE_MAX, color[c] * s);
            d[i + c] = d[i + c] + (v - d[i + c]) * w;
        }
    }
    ctx.putImageData(img, 0, 0);
    byKey.set(key, canvas);
    return canvas;
}
