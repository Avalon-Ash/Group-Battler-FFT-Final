// 群系表雜湊（測試與 r3d-shots 用）。獨立一檔：biomePalette.ts 被 2.5D 入口讀，不能 import 3D 常數。
import { R3D_BACKDROP_COLORS, R3D_BIOMES } from '../../constants/render3d';
import { fnv1a32 } from '../../engine/math/hash';

/**
 * 3D 外觀定調中（ADR 0051，使用者 2026-12-10）：true 時群系表可以直接調，2.5D 對齊色表不跟著即時重取，
 * tests/BiomePalette 的雜湊比對暫停。定調完改回 false，同一個提交重取色表（npm run r3d:shots → r3d:palette）
 * 並照 rebaseline-fidelity 附證據板重錄保真基準；false 時雜湊不符照樣紅。只定義在這裡。
 */
export const BIOME_PALETTE_TUNING = false;

/** 群系表（3D 的正本）內容的雜湊：FNV-1a 32 位，輸入是兩張表的 JSON（鍵排序） */
export function biomePaletteSourceHash(): string {
    const text = JSON.stringify({ biomes: R3D_BIOMES, backdrop: R3D_BACKDROP_COLORS }, (_k, v: unknown) =>
        v && typeof v === 'object' && !Array.isArray(v)
            ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)))
            : v);
    return fnv1a32(text).toString(16).padStart(8, '0');
}
