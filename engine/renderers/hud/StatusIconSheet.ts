/**
 * StatusIconSheet — 增減益圖示（血條上方的圖示列與 Inspector 共用同一份字形）
 *  - 圖集 public/assets/ui/status-icons.webp 由 tools/assets/status-icons.py 切出，格子順序＝STATUS_ICON_CELLS。
 *  - bakeStatusIcon：底盤、字形、增減益色框；圖集載到前（或載入失敗）用狀態零件的字形代替。
 */

import { HUD_STATUS_STRIP } from '../../../constants';
import { STATUS_PARTS, type StatusPartKey } from '../../../data/vfx/status_parts';
import { createCanvas } from '../../graphics/CanvasUtils';
import { vfxPartStore, drawPart, partBakersReady } from '../vfxparts/VFXPartStore';

const H = HUD_STATUS_STRIP;
const TAU = Math.PI * 2;

const STATUS_ICON_CELLS: readonly StatusPartKey[] = [
    'STUN', 'SILENCE', 'BANISH', 'ROOT', 'FEAR',
    'TAUNT', 'POLYMORPH', 'FROZEN', 'STASIS', 'BLIND',
    'SLOW', 'VULNERABLE', 'BURN', 'POISON', 'REGEN',
    'HASTE', 'REFLECT', 'LIFESTEAL', 'INVINCIBLE', 'SHIELD',
];
const COLS = 5;
const CELL = 64;

let sheet: HTMLImageElement | null = null;

function loadSheet(): Promise<void> {
    if (typeof Image === 'undefined') return Promise.resolve();
    const image = new Image();
    image.src = `${import.meta.env.BASE_URL}assets/ui/status-icons.webp`;
    return image.decode().then(() => { sheet = image; }, (e) => console.error('[StatusIconSheet] 狀態圖示載入失敗，改用零件字形', e));
}

/** 圖集與零件畫法都有結果後解決；各快取在這之前烘的圖示要重烘 */
export const statusIconsReady: Promise<void> = Promise.all([loadSheet(), partBakersReady]).then(() => undefined);

/** 後備字形：縮到字形框內（不放大），以零件外框中心對齊圖示中心 */
function drawPartGlyph(ctx: CanvasRenderingContext2D, key: StatusPartKey, c: number): void {
    for (const glyph of STATUS_PARTS[key].icon ?? []) {
        const sprite = vfxPartStore.get(glyph.spec, 0);
        const k = H.BAKE_SCALE * Math.min(1, H.ICON * H.GLYPH_FIT / Math.max(sprite.width, sprite.height)) * (glyph.scale ?? 1);
        ctx.save();
        ctx.translate(c, c);
        ctx.rotate(glyph.rotation ?? 0);
        drawPart(ctx, sprite, (sprite.anchorX - sprite.width / 2) * k, (sprite.anchorY - sprite.height / 2) * k, { scale: k, frame: 0 });
        ctx.restore();
    }
}

export function bakeStatusIcon(key: StatusPartKey): HTMLCanvasElement {
    const px = Math.ceil(H.ICON * H.BAKE_SCALE);
    const { canvas, ctx } = createCanvas(px, px);
    const c = px / 2;
    ctx.fillStyle = H.BG;
    ctx.beginPath();
    ctx.arc(c, c, c, 0, TAU);
    ctx.fill();
    ctx.lineWidth = H.BORDER_WIDTH * H.BAKE_SCALE;
    ctx.strokeStyle = STATUS_PARTS[key].category === 'BUFF' ? H.BORDER_BUFF : H.BORDER_DEBUFF;
    ctx.beginPath();
    ctx.arc(c, c, c - ctx.lineWidth / 2, 0, TAU);
    ctx.stroke();
    const cell = STATUS_ICON_CELLS.indexOf(key);
    if (sheet && cell >= 0) {
        const size = px * H.GLYPH_FIT;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(sheet, (cell % COLS) * CELL, Math.floor(cell / COLS) * CELL, CELL, CELL, c - size / 2, c - size / 2, size, size);
    } else drawPartGlyph(ctx, key, c);
    return canvas;
}
