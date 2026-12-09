// 群系表雜湊（測試與 r3d-shots 用）。獨立一檔：biomePalette.ts 被 2.5D 入口讀，不能 import 3D 常數。
import { R3D_BACKDROP_COLORS, R3D_BIOMES } from '../../constants/render3d';

/** 群系表（3D 的正本）內容的雜湊：FNV-1a 32 位，輸入是兩張表的 JSON（鍵排序） */
export function biomePaletteSourceHash(): string {
    const text = JSON.stringify({ biomes: R3D_BIOMES, backdrop: R3D_BACKDROP_COLORS }, (_k, v: unknown) =>
        v && typeof v === 'object' && !Array.isArray(v)
            ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)))
            : v);
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
}
