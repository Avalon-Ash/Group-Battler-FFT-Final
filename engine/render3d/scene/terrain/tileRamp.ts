// ╔══════════════════════════════════════════════════════════╗
// ║  tileRamp — 相鄰差一層的地方，低的那格從牆腳長出的斜坡      ║
// ║  職責：坡的形狀（一份公式兩種寫法：著色器擺頂點、CPU 給      ║
// ║        地被查高度）與坡的網格頂點。                         ║
// ║  上游：aDropA／aDropB（六向鄰格落差）；R3D_RAMP。           ║
// ║  [ARCH] 純外觀：模擬的高度、走法、貼地特效的平面都不變。     ║
// ║        格心不動，坡只佔牆腳那一側，單位站的地方是平的。      ║
// ║  [ARCH] 坡的頂點寫在單位柱裡、跟著同一個 instance 矩陣：     ║
// ║        漂浮、轉場、崩塌自動一起動。                         ║
// ║  [ARCH] 差兩層以上不長坡（維持崖壁），平地也不長。           ║
// ╚══════════════════════════════════════════════════════════╝

import { R3D_RAMP as R } from '../../../../constants/render3d';

const EDGE_COUNT = 6;
const glsl = (n: number): string => n.toExponential();

/** 一格的坡面：整個六角細分成小三角（單位柱平面座標）；頂點屬性 aRamp＝平面座標，不是坡的頂點用 aRampOn＝0 */
export function rampVertices(corners: readonly { x: number; z: number }[]): { x: number; z: number }[] {
    const out: { x: number; z: number }[] = [];
    const n = R.SUBDIVISIONS;
    for (let e = 0; e < EDGE_COUNT; e++) {
        const a = corners[e], b = corners[(e + 1) % EDGE_COUNT];
        const at = (i: number, j: number) => ({ x: (a.x * i + b.x * j) / n, z: (a.z * i + b.z * j) / n });
        for (let i = 0; i < n; i++) {
            for (let j = 0; i + j < n; j++) {
                out.push(at(i, j), at(i, j + 1), at(i + 1, j));
                if (i + j + 1 < n) out.push(at(i + 1, j), at(i, j + 1), at(i + 1, j + 1));
            }
        }
    }
    return out;
}

/**
 * 坡高（場景單位）：離高一層的鄰格那條邊越近越高，用「到線段的距離」，所以相鄰兩格在共同邊上算出來一樣高、接成一整片。
 * 往低處的那一側（鄰格比較低或沒有鄰格）收回 0，不會在崖邊懸空。
 */
export const RAMP_GLSL = /* glsl */ `
attribute vec3 aRamp;   // 平面座標、是不是坡
varying float vR3dRamp;
uniform vec2 uEdgeN[${EDGE_COUNT}];
uniform float uApothem;
float r3dRampHeight(vec2 p) {
    float drops[${EDGE_COUNT}] = float[](aDropA.x, aDropA.y, aDropA.z, aDropB.x, aDropB.y, aDropB.z);
    float half_ = uApothem * ${glsl(Math.tan(Math.PI / EDGE_COUNT))};
    float h = 0.0, keep = 1.0;
    for (int f = 0; f < ${EDGE_COUNT}; f++) {
        vec2 n = uEdgeN[f];
        float away = uApothem - dot(p, n);
        float along = abs(dot(p, vec2(-n.y, n.x)));
        if (drops[f] > ${glsl(R.LOWER)}) keep *= smoothstep(0.0, ${glsl(R.LIP)}, length(vec2(away, max(0.0, along - half_))));
        float rise = -drops[f];
        if (rise < ${glsl(R.RISE_MIN)} || rise > ${glsl(R.RISE_MAX)}) continue;
        float s = clamp(length(vec2(away, max(0.0, along - half_))) / ${glsl(R.REACH)}, 0.0, 1.0);
        h = max(h, rise * ${glsl(R.TOP)} * pow(1.0 - s, ${glsl(R.CURVE)}));
    }
    return h * keep;
}
`;

/** beginnormal_vertex 的位置：坡的位置與法線先算好（法線用坡高的有限差分），後面 begin_vertex 直接用 */
export const RAMP_NORMAL_VERTEX = /* glsl */ `
#include <beginnormal_vertex>
vec3 r3dRampPos = position;
vR3dRamp = 0.0;
if (aRamp.z > 0.5) {
    // 六邊都沒有高一層的鄰格：整片縮成一點，不佔像素
    vec3 up = max(-aDropA, -aDropB);
    r3dRampPos = vec3(0.0, uRimY, 0.0);
    if (max(up.x, max(up.y, up.z)) > ${glsl(R.RISE_MIN)}) {
    float sy = instanceMatrix[1].y;
    float h = r3dRampHeight(aRamp.xy);
    const float e = 0.03;
    vec2 g = vec2(r3dRampHeight(aRamp.xy + vec2(e, 0.0)) - r3dRampHeight(aRamp.xy - vec2(e, 0.0)),
                  r3dRampHeight(aRamp.xy + vec2(0.0, e)) - r3dRampHeight(aRamp.xy - vec2(0.0, e))) / (2.0 * e);
    // 單位柱裡的高度會乘柱深：位置除回去；法線照同一個縮放換成單位柱裡的方向
    objectNormal = normalize(vec3(-g.x, sy, -g.y));
    r3dRampPos = vec3(aRamp.x, (h - ${glsl(R.SINK)}) / sy, aRamp.y);
    vR3dRamp = smoothstep(0.0, 0.08, h);
    }
}
`;

/**
 * CPU 版：單位柱平面座標 (x, z) 的坡高（場景單位；沒有坡是 0）。地被站在坡上要用。
 * @param edges 六條邊的外法線與內切半徑；@param drops 六向落差（aDropA、aDropB 的同一組）
 */
export function rampHeightAt(x: number, z: number, edges: readonly { nx: number; nz: number; apothem: number }[], drops: ArrayLike<number>): number {
    let h = 0, keep = 1;
    for (let f = 0; f < EDGE_COUNT; f++) {
        const { nx, nz, apothem } = edges[f];
        const away = apothem - (x * nx + z * nz);
        const beyond = Math.max(0, Math.abs(x * -nz + z * nx) - apothem * Math.tan(Math.PI / EDGE_COUNT));
        const dist = Math.hypot(away, beyond);
        if (drops[f] > R.LOWER) {
            const u = Math.min(1, dist / R.LIP);
            keep *= u * u * (3 - 2 * u);
        }
        const rise = -drops[f];
        if (rise < R.RISE_MIN || rise > R.RISE_MAX) continue;
        h = Math.max(h, rise * R.TOP * (1 - Math.min(1, dist / R.REACH)) ** R.CURVE);
    }
    return h * keep;
}
