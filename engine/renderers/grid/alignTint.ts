// ╔══════════════════════════════════════════════════════════╗
// ║ alignTint — 2.5D 對齊版的樹冠染色（階段 4）               ║
// ║ 職責：把樹的精靈圖（整張圖集或合成後的影格表）的葉子像素  ║
// ║   換成指定底色，保留原本明暗；樹幹（紅 ≥ 綠）不動。每張來源 ║
// ║   圖只算一次（WeakMap 快取）。                             ║
// ║ 上游：alignRuntime（決定哪些精靈要染、染什麼色）、         ║
// ║   AlignedIslets（島外小浮島上的樹）。                      ║
// ║ [ARCH] 只隨 alignRuntime 動態載入，不進 2.5D 入口。        ║
// ╚══════════════════════════════════════════════════════════╝
import { ALIGN_LIT, ALIGN_LUMA, ALIGN_TREE, type LitModel } from '../../../data/terrain/align25';
import { createCanvas } from '../../graphics/CanvasUtils';

type Rgb = readonly [number, number, number];
type Sized = CanvasImageSource & { width: number; height: number };

/** 位元組最大值與 RGBA 步距 */
const BYTE_MAX = 255;
const RGBA = 4;

const cache = new WeakMap<object, Map<string, HTMLCanvasElement>>();

/** 色表色（3D 畫面上的色）→ 2.5D 要烘的底色：反解 ALIGN_LIT 的打光模型，彩度放大以 BOOST_MAX 為上限 */
export function unlight(rgb: Rgb, m: LitModel): [number, number, number] {
    const v = [0, 1, 2].map((i) => (rgb[i] - m.OFFSET[i]) / m.GAIN);
    const l = v[0] * ALIGN_LUMA[0] + v[1] * ALIGN_LUMA[1] + v[2] * ALIGN_LUMA[2];
    const boost = Math.min(1 / m.CHROMA, m.BOOST_MAX);
    return [l + boost * (v[0] - l), l + boost * (v[1] - l), l + boost * (v[2] - l)];
}

/** 樹的精靈圖（或圖集）染成對齊版樹冠色 */
export function tintTree(src: Sized): HTMLCanvasElement {
    if (!canopy) {
        const c = unlight(ALIGN_TREE.CANOPY, ALIGN_LIT[ALIGN_TREE.BIOME]);
        const l = lumaOf(c[0], c[1], c[2]);
        canopy = mixRgb([l, l, l], c, ALIGN_TREE.CHROMA);
    }
    return tintFoliage(src, canopy, ALIGN_TREE.SOFT);
}
let canopy: Rgb | null = null;

/** a → b 線性混 t */
export function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
    return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])];
}

function lumaOf(r: number, g: number, b: number): number {
    return r * ALIGN_LUMA[0] + g * ALIGN_LUMA[1] + b * ALIGN_LUMA[2];
}

/**
 * 葉子染色：每個像素的葉子權重 w＝clamp((綠 − 紅) / soft, 0, 1)；
 * 葉色＝color × (像素亮度 / 整張葉子的平均亮度)，再依 w 與原色混合。
 */
export function tintFoliage(src: Sized, color: Rgb, soft: number): HTMLCanvasElement {
    const key = `${color.join(',')}|${soft}`;
    let byKey = cache.get(src);
    if (!byKey) { byKey = new Map(); cache.set(src, byKey); }
    const hit = byKey.get(key);
    if (hit) return hit;
    const { canvas, ctx } = createCanvas(src.width, src.height);
    ctx.drawImage(src, 0, 0);
    const img = ctx.getImageData(0, 0, src.width, src.height);
    const d = img.data;
    let sum = 0;
    let n = 0;
    for (let i = 0; i < d.length; i += RGBA) {
        if (d[i + 3] === 0 || d[i + 1] <= d[i]) continue;
        sum += lumaOf(d[i], d[i + 1], d[i + 2]);
        n++;
    }
    const ref = n > 0 ? sum / n : 1;
    for (let i = 0; i < d.length; i += RGBA) {
        if (d[i + 3] === 0) continue;
        const w = Math.min(1, Math.max(0, (d[i + 1] - d[i]) / soft));
        if (w === 0) continue;
        const s = lumaOf(d[i], d[i + 1], d[i + 2]) / ref;
        for (let c = 0; c < 3; c++) {
            const v = Math.min(BYTE_MAX, color[c] * s);
            d[i + c] = d[i + c] + (v - d[i + c]) * w;
        }
    }
    ctx.putImageData(img, 0, 0);
    byKey.set(key, canvas);
    return canvas;
}
