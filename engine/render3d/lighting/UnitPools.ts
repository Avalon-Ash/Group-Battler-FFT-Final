// ╔══════════════════════════════════════════════════════════╗
// ║  UnitPools：單位腳前的暖色光池（新渲染器）                 ║
// ║  職責：每幀從 RenderOps 收單位，照 2D 腳前光（LIGHTING.     ║
// ║    UNIT_LIGHT）的位置、光色、衰減算出光池，交給地形著色器   ║
// ║    在真正的地面位置上加光（高低差會照著地面走）。           ║
// ║  上游：RenderOpsView（UNIT／CORPSE 的 unitFrame）、         ║
// ║    LIGHTING.UNIT_LIGHT、R3D_UNIT_POOLS、WorldSpace。        ║
// ║  [ARCH] 衰減公式和 2D 的 lightFrag（engine/renderers/       ║
// ║    lighting/shaders.ts）同一條；刪 2D 時收成一份。          ║
// ║  [ARCH] 只打在地形上：單位身上的亮度由單位材質負責（2D 的   ║
// ║    ON_UNIT 也只留一點），不多一次繪製（寫在地形材質裡）。   ║
// ╚══════════════════════════════════════════════════════════╝

import { Vector3 } from 'three';
import { LIGHTING } from '../../../constants/lighting';
import { R3D_LIGHT_LEVEL, R3D_UNIT_POOLS } from '../../../constants/render3d';
import { computeDeathFade, type DeathFade } from '../../../data/units/appearance/deathMotion';
import { RenderOpType, type RenderOpsView } from '../../renderers/RenderList';
import { WorldSpace } from '../WorldSpace';

/** 每盞光兩組 vec4：位置＋範圍（場景單位）、光色（已乘強度與死亡淡出）＋未用 */
export const UNIT_POOL_STRIDE = 4;

/**
 * 地形著色器裡的光池函式（片段著色器；P＝場景位置，N＝表面法線，回傳要乘上底色的光）。
 * 單位光池與特效光池（FxPools）共用這一條衰減式（同 2D 的 lightFrag）：
 * fixedLift＝false 時光的高度是真實位置（場景 Y 經 HeightScale 換回地面長度）；
 * fixedLift＝true 時 Pos.y 是名目離地高度（地面長度），光永遠在受光點上方這麼高。
 */
export function poolLightGlsl(fn: string, prefix: string, max: number, fixedLift: boolean): string {
    return /* glsl */ `
uniform vec4 ${prefix}Pos[${max}];
uniform vec4 ${prefix}Col[${max}];
uniform int ${prefix}Count;
uniform float ${prefix}Knee;
${fixedLift ? '' : `uniform float ${prefix}HeightScale;`}
vec3 ${fn}(vec3 P, vec3 N) {
    vec3 sum = vec3(0.0);
    for (int i = 0; i < ${max}; i++) {
        if (i >= ${prefix}Count) break;
        vec3 d = ${prefix}Pos[i].xyz - P;
        // 2D 的光空間：高度和地面同一種像素（場景的 Y 多除了 cos 仰角，換回去）
        ${fixedLift ? `d.y = ${prefix}Pos[i].y;` : `d.y *= ${prefix}HeightScale;`}
        float dist2 = dot(d, d), r2 = ${prefix}Pos[i].w * ${prefix}Pos[i].w;
        float fall = max(0.0, 1.0 - dist2 / r2);
        if (fall <= 0.0) continue;
        fall = fall * fall / (1.0 + dist2 / (r2 * ${prefix}Knee));
        float ndl = max(dot(N, d * inversesqrt(max(dist2, 1e-6))), 0.0);
        sum += ${prefix}Col[i].rgb * (ndl * fall);
    }
    return sum;
}
`;
}

/** 單位光池的著色器函式 r3dUnitPools（uniform 前綴 uPool） */
export const UNIT_POOL_GLSL = poolLightGlsl('r3dUnitPools', 'uPool', R3D_UNIT_POOLS.MAX, false);

/** 單盞的光色倍率（光色 × 這個數＝uPoolCol） */
const POOL_SCALE = LIGHTING.UNIT_LIGHT.INTENSITY * R3D_UNIT_POOLS.GAIN * R3D_LIGHT_LEVEL;

/**
 * 單盞光源正下方（距離＝HEIGHT、法線正對光）的亮度，取最亮的光色分量；衰減式同 poolLightGlsl。
 * 多盞相加超過它之後才開始壓縮，單人時的亮心不受影響。
 */
export const UNIT_POOL_PEAK = (() => {
    const U0 = LIGHTING.UNIT_LIGHT;
    const t = (U0.HEIGHT * U0.HEIGHT) / (U0.RANGE * U0.RANGE);
    const fall = ((1 - t) * (1 - t)) / (1 + t / U0.KNEE);
    const brightest = Math.max(...[U0.FALLBACK, ...Object.values(U0.COLOR)].flat());
    return brightest * POOL_SCALE * fall;
})();

/** 多盞相加的上限（R3D_UNIT_POOLS.SUM_HEADROOM） */
const POOL_SUM_MAX = UNIT_POOL_PEAK * R3D_UNIT_POOLS.SUM_HEADROOM;

/**
 * 加上限的單位光池 r3dUnitPoolsCapped：超過單盞亮心（UNIT_POOL_PEAK）的部分依最大分量等比壓縮，
 * 以指數曲線趨近 POOL_SUM_MAX（不逐通道壓，暖色不往黃白偏）。只套單位光池，特效光池不受影響。
 */
export const UNIT_POOL_CAPPED_GLSL = /* glsl */ `
vec3 r3dUnitPoolsCapped(vec3 P, vec3 N) {
    vec3 s = r3dUnitPools(P, N);
    float m = max(max(s.r, s.g), s.b);
    const float K = ${UNIT_POOL_PEAK.toFixed(4)};
    const float H = ${(POOL_SUM_MAX - UNIT_POOL_PEAK).toFixed(4)};
    if (m <= K) return s;
    return s * ((K + H * (1.0 - exp(-(m - K) / H))) / m);
}
`;

/** 從腳底換到 2D 光源位置：往上 HEIGHT＋空中高度、往鏡頭 FRONT（世界像素） */
const U = LIGHTING.UNIT_LIGHT;

export class UnitPools {
    /** uPoolPos、uPoolCol 的內容（three 的 uniform 陣列用 Vector4 也可，這裡直接給平鋪的 Float32Array） */
    public readonly pos = new Float32Array(R3D_UNIT_POOLS.MAX * UNIT_POOL_STRIDE);
    public readonly col = new Float32Array(R3D_UNIT_POOLS.MAX * UNIT_POOL_STRIDE);
    /** 同一批光池的腳點（場景 x、z 兩兩一組；地被層 GroundCover 拿去壓低腳下的草） */
    public readonly feet = new Float32Array(R3D_UNIT_POOLS.MAX * 2);
    public count = 0;
    private readonly fade: DeathFade = { fall: 0, alpha: 1, sink: 0 };
    private readonly foot = new Vector3();

    /** 這一幀的光池（2D 規則：活著＝1，屍體跟著死亡動畫減弱；超過 MAX 的不畫） */
    public collect(frame: RenderOpsView): number {
        let n = 0;
        const range = WorldSpace.groundLength(U.RANGE);
        for (let i = 0; i < frame.count && n < R3D_UNIT_POOLS.MAX; i++) {
            const op = frame.ops[i];
            if (op.type !== RenderOpType.UNIT && op.type !== RenderOpType.CORPSE) continue;
            const f = op.unitFrame;
            if (!f) continue;
            const life = f.isCorpse ? 1 - computeDeathFade(f.agent.deathTimer, f.agent.DEATH_ANIM_DURATION, this.fade).fall : 1;
            if (life <= 0) continue;
            const p = WorldSpace.fromUnitFrame(f, 0, this.foot);
            this.feet[n * 2] = p.x;
            this.feet[n * 2 + 1] = p.z;
            const o = n * UNIT_POOL_STRIDE;
            this.pos[o] = p.x;
            this.pos[o + 1] = p.y + WorldSpace.heightLength(U.HEIGHT + f.agent.physics.z);
            this.pos[o + 2] = p.z + WorldSpace.groundLength(U.FRONT);
            this.pos[o + 3] = range;
            const c = U.COLOR[f.agent.team] ?? U.FALLBACK;
            const k = POOL_SCALE * life;
            this.col[o] = c[0] * k;
            this.col[o + 1] = c[1] * k;
            this.col[o + 2] = c[2] * k;
            n++;
        }
        this.count = n;
        return n;
    }
}

/** 場景 Y 換回和地面同一種長度的比例（高度 1 像素在場景裡比地面 1 像素長） */
export const UNIT_POOL_HEIGHT_SCALE = WorldSpace.heightLength(1) > 0 ? WorldSpace.groundLength(1) / WorldSpace.heightLength(1) : 1;
