// ╔══════════════════════════════════════════════════════════╗
// ║  NoiseTable — 地形雜訊的查表（ADR 0081）                    ║
// ║  職責：地形著色器的雜訊（色塊、泥斑、裂紋、起伏）都由       ║
// ║        「格點的雜湊」拼出來，格點的值固定不變，所以開場算   ║
// ║        一次存成貼圖，像素查表，不再逐像素重算。             ║
// ║  上游：TerrainShading 建構時建一份，三個材質共用。          ║
// ║  [ARCH] 值和著色器裡的 r3dHash 相同（這裡照 32 位元浮點的   ║
// ║  捨入算），取格點、不內插，所以拉近不會糊、也沒有階梯。     ║
// ║  座標超出 ±SIZE／2 個格點時繞回來，圖樣重複。               ║
// ╚══════════════════════════════════════════════════════════╝

import { DataTexture, FloatType, NearestFilter, RGBAFormat, RepeatWrapping } from 'three';

/** 一邊幾個格點（2 的次方：著色器用位元與繞回） */
const SIZE = 256;
const CHANNELS = 4;
/** 裂紋每格第二個亂數的座標偏移（特徵點的 y） */
const SECOND = 57.3;
/** 雜湊的兩個常數（Dave Hoskins 的 hash12），這裡與著色器共用 */
const HASH_STEP = 0.1031;
const HASH_MIX = 33.33;
const f32 = Math.fround;

/** 和 NOISE_GLSL 的 r3dHash 逐步相同 */
export function terrainHash(x: number, y: number): number {
    const fract = (v: number): number => f32(v - Math.floor(v));
    const step = f32(HASH_STEP), k = f32(HASH_MIX);
    let a = fract(f32(x * step)), b = fract(f32(y * step)), c = a;
    const d = f32(f32(f32(a * f32(b + k)) + f32(b * f32(c + k))) + f32(c * f32(a + k)));
    a = f32(a + d); b = f32(b + d); c = f32(c + d);
    return fract(f32(f32(a + b) * c));
}

function table(at: (x: number, y: number) => readonly number[]): DataTexture {
    const data = new Float32Array(SIZE * SIZE * CHANNELS);
    // 貼圖第 k 格放格點 k 與 k − SIZE 裡落在 ±SIZE／2 的那一個
    const signed = (k: number): number => (k < SIZE / 2 ? k : k - SIZE);
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) data.set(at(signed(x), signed(y)), (y * SIZE + x) * CHANNELS);
    const texture = new DataTexture(data, SIZE, SIZE, RGBAFormat, FloatType);
    texture.minFilter = texture.magFilter = NearestFilter;
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.needsUpdate = true;
    return texture;
}

/** corners：這個格點與右、上、右上三個鄰點的雜湊；cells：這一格與右邊那一格的特徵點（各兩個數） */
export function createNoiseTables(): { corners: DataTexture; cells: DataTexture } {
    const h = terrainHash;
    return {
        corners: table((x, y) => [h(x, y), h(x + 1, y), h(x, y + 1), h(x + 1, y + 1)]),
        cells: table((x, y) => [h(x, y), h(f32(x + SECOND), f32(y + SECOND)), h(x + 1, y), h(f32(x + 1 + SECOND), f32(y + SECOND))]),
    };
}

export const NOISE_GLSL = /* glsl */ `
uniform highp sampler2D uNoiseCorners;
uniform highp sampler2D uNoiseCells;
// 只給「不在格點上」的種子用（每格、每塊一個數）；格點的查表
float r3dHash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * ${HASH_STEP});
    q += dot(q, q.yzx + ${HASH_MIX});
    return fract((q.x + q.y) * q.z);
}
float r3dValueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = p - i;
    f = f * f * (3.0 - 2.0 * f);
    vec4 h = texelFetch(uNoiseCorners, ivec2(i) & ${SIZE - 1}, 0);
    vec2 row = mix(h.xz, h.yw, f.x);
    return mix(row.x, row.y, f.y);
}
float r3dBlotch(vec2 p) {
    return 0.6 * r3dValueNoise(p) + 0.4 * r3dValueNoise(p * 2.07 + 17.3);
}
// 到最近兩個格點的距離差（Voronoi 的邊上接近 0）：裂紋線與裂紋中線都由它切出來。先比平方距離，最後才開根號
float r3dCrackDist(vec2 p) {
    vec2 i = floor(p);
    vec2 f = p - i;
    ivec2 c = ivec2(i);
    vec2 d = vec2(64.0);
    for (int y = -1; y <= 1; y++) {
        vec4 left = texelFetch(uNoiseCells, (c + ivec2(-1, y)) & ${SIZE - 1}, 0);
        vec4 right = texelFetch(uNoiseCells, (c + ivec2(1, y)) & ${SIZE - 1}, 0);
        vec2 a = left.xy + vec2(-1.0, float(y)) - f, b = left.zw + vec2(0.0, float(y)) - f, e = right.xy + vec2(1.0, float(y)) - f;
        vec3 q = vec3(dot(a, a), dot(b, b), dot(e, e));
        d = q.x < d.x ? vec2(q.x, d.x) : vec2(d.x, min(d.y, q.x));
        d = q.y < d.x ? vec2(q.y, d.x) : vec2(d.x, min(d.y, q.y));
        d = q.z < d.x ? vec2(q.z, d.x) : vec2(d.x, min(d.y, q.z));
    }
    d = sqrt(d);
    return d.y - d.x;
}
`;
