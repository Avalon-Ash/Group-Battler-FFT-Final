// ╔══════════════════════════════════════════════════════════╗
// ║  TileLights — 每格地面照得到哪幾盞特效光、踩著哪幾個單位   ║
// ║  職責：每幀替每一格列出範圍蓋得到它的光池與腳點（編號打包  ║
// ║        進實例屬性）；地塊著色器只算名單裡的，不逐像素查全部。║
// ║  上游：TerrainMesh（FxPools、ContactShadows 收好之後）。    ║
// ║  [ARCH] 名單只排除「一定照不到」的：編號照原順序，結果和   ║
// ║  全部查一遍相同（ADR 0077）。放不下時丟編號大的＝較弱的光。║
// ╚══════════════════════════════════════════════════════════╝

import { WorldSpace } from '../WorldSpace';
import { R3D_CONTACT_SHADOW } from '../../../constants/render3d';
import { CONTACT_SHADOW_STRIDE } from './ContactShadows';
import { FX_POOL_STRIDE } from './FxPools';

interface ListFormat {
    /** 片段著色器裡的變數：哪幾個分量放名單 */
    words: readonly string[];
    /** 一個分量放幾個編號、一個編號幾位元；全 1＝名單到此為止 */
    per: number;
    bits: number;
    /** 屬性一筆幾個分量、名單從第幾個開始 */
    stride: number;
    offset: number;
}
/** 一個分量用的位元要在 24 以內（Float32 存得下的整數） */
export const TILE_POOLS: ListFormat = { words: ['x', 'y', 'z', 'w'].map((c) => `vTilePools.${c}`), per: 4, bits: 5, stride: 4, offset: 0 };
/** 和草量同一個屬性（aTileCover 的 y、z）：地塊的屬性已經用到上限 16 個 */
export const TILE_FEET: ListFormat = { words: ['vR3dCover.y', 'vR3dCover.z'], per: 3, bits: 6, stride: 3, offset: 1 };
/** 光池名單的實例屬性 */
export const TILE_POOLS_ATTR = 'aTilePools';

/** 實例矩陣（column-major）一筆的長度，與位移的 x、z 在第幾個 */
const MATRIX_SIZE = 16, MATRIX_X = 12, MATRIX_Z = 14;
const FOOT_REACH = WorldSpace.groundLength(R3D_CONTACT_SHADOW.RADIUS_PX);
const emptyOf = (f: ListFormat): number => (1 << f.bits) - 1;

/** 逐分量展開（動態索引向量在部分後端是模擬的，慢）；讀到空編號就回傳 */
const glslList = (f: ListFormat, result: string, each: string): string => `${f.words.map((word) => `{
        int word = int(${word} + 0.5);
        for (int k = 0; k < ${f.per}; k++) {
            int i = (word >> (k * ${f.bits})) & ${emptyOf(f)};
            if (i == ${emptyOf(f)}) return ${result};
            ${each}
        }
    }`).join('\n    ')}
    return ${result};`;

/** 接在 CONTACT_SHADOW_GLSL、FX_POOL_GLSL 與 varying vR3dCover 之後（用它們的單盞函式） */
export const TILE_LIGHTS_FRAGMENT = `
varying vec4 vTilePools;
vec3 r3dTilePools(vec3 P, vec3 N) {
    vec3 sum = vec3(0.0);
    ${glslList(TILE_POOLS, 'sum', 'sum += r3dFxPool(i, P, N);')}
}
float r3dTileFeet(vec3 P) {
    float dark = 0.0;
    ${glslList(TILE_FEET, 'dark', 'dark = max(dark, r3dFoot(i, P));')}
}
`;

/**
 * 把範圍蓋得到 (x, z) 半徑 radius 內的項目編號寫進 out 的第 row 筆。
 * @param reachOf 第 i 項照多遠（場景單位）
 */
function pack(f: ListFormat, out: Float32Array, row: number, x: number, z: number, radius: number, pos: Float32Array, stride: number, count: number, reachOf: (i: number) => number): void {
    const o = row * f.stride + f.offset, slots = f.words.length * f.per, empty = emptyOf(f);
    let k = 0, word = 0;
    const put = (id: number): void => {
        word |= id << ((k % f.per) * f.bits);
        if (++k % f.per === 0) { out[o + k / f.per - 1] = word; word = 0; }
    };
    for (let i = 0; i < count && k < slots; i++) {
        const dx = pos[i * stride] - x, dz = pos[i * stride + 2] - z, reach = reachOf(i) + radius;
        if (dx * dx + dz * dz < reach * reach) put(i);
    }
    while (k < slots) put(empty);
}

/**
 * 這一幀每格的光池名單。
 * @param matrices 地塊的實例矩陣（格心在位移欄）
 * @param radius 一格的外接半徑（場景單位）
 */
export function listPools(out: Float32Array, matrices: ArrayLike<number>, tiles: number, radius: number, pos: Float32Array, count: number): void {
    const reach = (i: number): number => pos[i * FX_POOL_STRIDE + 3];
    for (let t = 0; t < tiles; t++) pack(TILE_POOLS, out, t, matrices[t * MATRIX_SIZE + MATRIX_X], matrices[t * MATRIX_SIZE + MATRIX_Z], radius, pos, FX_POOL_STRIDE, count, reach);
}

/** 這一幀每格的腳點名單 */
export function listFeet(out: Float32Array, matrices: ArrayLike<number>, tiles: number, radius: number, pos: Float32Array, count: number): void {
    const reach = (): number => FOOT_REACH;
    for (let t = 0; t < tiles; t++) pack(TILE_FEET, out, t, matrices[t * MATRIX_SIZE + MATRIX_X], matrices[t * MATRIX_SIZE + MATRIX_Z], radius, pos, CONTACT_SHADOW_STRIDE, count, reach);
}
