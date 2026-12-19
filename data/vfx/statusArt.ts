// ╔══════════════════════════════════════════════════════════╗
// ║ STATUS_ART — 暈眩的本體搖晃與毒材質的資料 SSOT            ║
// ║ 身上的狀態特效在 status_parts.ts（循環連續圖）。          ║
// ╚══════════════════════════════════════════════════════════╝

/** 暈眩：本體繞腳底搖晃（rad）與壓低 */
export const STATUS_ART = { stun: { sway: 0.065, scaleY: 0.96 } } as const;

export const POISON_MATERIAL = {
    width: 768, height: 1024, cellW: 96, cellH: 128, columns: 8,
    pages: 2, pageColumns: 1, framesPerPage: 30, framesPerTask: 2, unusedStamp: -2,
    sourceScale: 0.5, mix: 0.47,
    luminance: [0.2126, 0.7152, 0.0722],
    low: [45, 90, 24], range: [85, 155, 55], byteMax: 255, channels: 4,
} as const;

/** Combat pool: eight complete appearances; 8 MiB, plus the shared 48 KiB scratch.
 * POISON_MATERIAL retains the small layout used by isolated preview/cache tests. */
export const POISON_COMBAT_POOL = {
    width: 2048, height: 1024, pages: 8, pageColumns: 4,
} as const;
