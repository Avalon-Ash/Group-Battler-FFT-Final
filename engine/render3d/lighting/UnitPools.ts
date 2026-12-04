// ╔══════════════════════════════════════════════════════════╗
// ║  UnitPools：單位腳前的暖色光池（新渲染器）                 ║
// ║  職責：每幀從 RenderOps 收單位，照 2D 腳前光（LIGHTING.     ║
// ║    UNIT_LIGHT）的位置、光色、衰減算出光池，交給地形著色器   ║
// ║    在真正的地面位置上加光（高低差會照著地面走）。           ║
// ║  上游：RenderOpsView（UNIT／CORPSE 的 unitFrame）、         ║
// ║    LIGHTING.UNIT_LIGHT、R3D_UNIT_POOLS、WorldSpace。        ║
// ║  [ARCH] 衰減公式和 2D 的 lightFrag（engine/renderers/       ║
// ║    lighting/shaders.ts）同一條；刪 2D 時收成一份。          ║
// ║  [ARCH] 地形全量照；單位材質（UnitMaterial）照 2D 的        ║
// ║    ON_UNIT 倍率吃同一份光池（只一點暖色）。不多一次繪製。    ║
// ║  [ARCH] uniform 物件全場一份（unitPoolUniforms），兩邊都     ║
// ║    引用它，每幀由 publishUnitPools 換陣列與數量。            ║
// ╚══════════════════════════════════════════════════════════╝

import { Vector3 } from 'three';
import { LIGHTING } from '../../../constants/lighting';
import { R3D_UNIT_POOLS } from '../../../constants/render3d';
import { computeDeathFade, type DeathFade } from '../../../data/units/appearance/deathMotion';
import { RenderOpType, type RenderOpsView } from '../../renderers/RenderList';
import { WorldSpace } from '../WorldSpace';

/** 每盞光兩組 vec4：位置＋範圍（場景單位）、光色（已乘強度與死亡淡出）＋未用 */
export const UNIT_POOL_STRIDE = 4;

/** 地形著色器裡的光池函式（片段著色器；P＝場景位置，N＝表面法線，回傳要乘上底色的光） */
export const UNIT_POOL_GLSL = /* glsl */ `
uniform vec4 uPoolPos[${R3D_UNIT_POOLS.MAX}];
uniform vec4 uPoolCol[${R3D_UNIT_POOLS.MAX}];
uniform int uPoolCount;
uniform float uPoolKnee;
uniform float uPoolHeightScale;
vec3 r3dUnitPools(vec3 P, vec3 N) {
    vec3 sum = vec3(0.0);
    for (int i = 0; i < ${R3D_UNIT_POOLS.MAX}; i++) {
        if (i >= uPoolCount) break;
        vec3 d = uPoolPos[i].xyz - P;
        // 2D 的光空間：高度和地面同一種像素（場景的 Y 多除了 cos 仰角，換回去）
        d.y *= uPoolHeightScale;
        float dist2 = dot(d, d), r2 = uPoolPos[i].w * uPoolPos[i].w;
        float fall = max(0.0, 1.0 - dist2 / r2);
        if (fall <= 0.0) continue;
        fall = fall * fall / (1.0 + dist2 / (r2 * uPoolKnee));
        float ndl = max(dot(N, d * inversesqrt(max(dist2, 1e-6))), 0.0);
        sum += uPoolCol[i].rgb * (ndl * fall);
    }
    return sum;
}
`;

/** 從腳底換到 2D 光源位置：往上 HEIGHT＋空中高度、往鏡頭 FRONT（世界像素） */
const U = LIGHTING.UNIT_LIGHT;

export class UnitPools {
    /** uPoolPos、uPoolCol 的內容（three 的 uniform 陣列用 Vector4 也可，這裡直接給平鋪的 Float32Array） */
    public readonly pos = new Float32Array(R3D_UNIT_POOLS.MAX * UNIT_POOL_STRIDE);
    public readonly col = new Float32Array(R3D_UNIT_POOLS.MAX * UNIT_POOL_STRIDE);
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
            const o = n * UNIT_POOL_STRIDE;
            this.pos[o] = p.x;
            this.pos[o + 1] = p.y + WorldSpace.heightLength(U.HEIGHT + f.agent.physics.z);
            this.pos[o + 2] = p.z + WorldSpace.groundLength(U.FRONT);
            this.pos[o + 3] = range;
            const c = U.COLOR[f.agent.team] ?? U.FALLBACK;
            const k = U.INTENSITY * life * R3D_UNIT_POOLS.GAIN;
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

/**
 * 光池的 uniform（全場一份，本模組擁有）：地形著色器與單位材質（UnitMaterial）都引用這些物件，
 * 每幀由 publishUnitPools 換成這一幀的陣列與數量。沒有收光池（?pools=0）時數量維持 0。
 */
export const unitPoolUniforms = {
    uPoolPos: { value: new Float32Array(R3D_UNIT_POOLS.MAX * UNIT_POOL_STRIDE) },
    uPoolCol: { value: new Float32Array(R3D_UNIT_POOLS.MAX * UNIT_POOL_STRIDE) },
    uPoolCount: { value: 0 },
    uPoolKnee: { value: LIGHTING.UNIT_LIGHT.KNEE },
    uPoolHeightScale: { value: UNIT_POOL_HEIGHT_SCALE },
};

/** 這一幀的光池（UnitPools.collect 之後；陣列是同一份，只換數量） */
export function publishUnitPools(pools: UnitPools): void {
    unitPoolUniforms.uPoolPos.value = pools.pos;
    unitPoolUniforms.uPoolCol.value = pools.col;
    unitPoolUniforms.uPoolCount.value = pools.count;
}
