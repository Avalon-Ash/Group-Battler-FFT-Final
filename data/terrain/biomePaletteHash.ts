// 群系表雜湊（測試與 r3d-shots 用）。獨立一檔：biomePalette.ts 被 2.5D 入口讀，不能 import 3D 常數。
import { R3D_BACKDROP_COLORS, R3D_BIOMES } from '../../constants/render3d';
import { fnv1a32 } from '../../engine/math/hash';

/**
 * 3D 專用的頂面材質欄位（地板材質美術輪，docs/plans/floor-material.md）：三階色塊的平均由 TerrainShading.paintNorm 除回底色、
 * 葉形只畫在格內，不改色表取的底色，所以不進雜湊。之後重取色表（r3d:palette）要在這些欄位關掉的狀態下拍（見待辦）。
 */
const MATERIAL_ONLY_KEYS: ReadonlySet<string> = new Set(['paintShade', 'paintLight', 'paintAmp', 'paintScale', 'leafAmp']);

/** 群系表（3D 的正本）內容的雜湊：FNV-1a 32 位，輸入是兩張表的 JSON（鍵排序；MATERIAL_ONLY_KEYS 不算） */
export function biomePaletteSourceHash(): string {
    const text = JSON.stringify({ biomes: R3D_BIOMES, backdrop: R3D_BACKDROP_COLORS }, (_k, v: unknown) =>
        v && typeof v === 'object' && !Array.isArray(v)
            ? Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([k]) => !MATERIAL_ONLY_KEYS.has(k)).sort(([a], [b]) => a.localeCompare(b)))
            : v);
    return fnv1a32(text).toString(16).padStart(8, '0');
}
