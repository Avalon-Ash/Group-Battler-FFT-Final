// ╔══════════════════════════════════════════════════════════╗
// ║  ContactShadows：單位腳下的接地暗影                        ║
// ║  職責：每幀從 RenderOps 收單位，算出每隻腳下一塊圓形暗影   ║
// ║    的位置、半徑、強度，交給地形與地被的著色器。            ║
// ║  上游：RenderOpsView（UNIT／CORPSE 的 unitFrame）、         ║
// ║    R3D_CONTACT_SHADOW、WorldSpace。                         ║
// ║  [ARCH] 單位不把地面打亮（ADR 0072）：這裡只壓暗。多隻取   ║
// ║    最暗的一塊、不相加，擠在一起也不會連成一片黑。           ║
// ║  [ARCH] 只給地形頂面、格線與地被；側面不吃，單位身上的     ║
// ║    亮度由單位材質負責。不多一次繪製（寫在地形材質裡）。     ║
// ║  [ARCH] 離地（跳起、被打飛、往下掉都算）越遠越淡；屍體跟著 ║
// ║    本體的不透明度與彈起的高度，躺平後淡出之前還有影子。       ║
// ║  feet 另外給地被（GroundCover）壓低腳下的草。               ║
// ╚══════════════════════════════════════════════════════════╝

import { Vector3 } from 'three';
import { R3D_CONTACT_SHADOW as C } from '../../../constants/render3d';
import { computeDeathFade, deathKnockOffset, type DeathFade } from '../../../data/units/appearance/deathMotion';
import { RenderOpType, type RenderOpsView } from '../../renderers/RenderList';
import { WorldSpace } from '../WorldSpace';

/** uFootPos 一塊一組 vec4：腳底的場景位置＋強度（0～1） */
export const CONTACT_SHADOW_STRIDE = 4;

const invRadiusSq = 1 / WorldSpace.groundLength(C.RADIUS_PX) ** 2;
const invReach = 1 / WorldSpace.heightLength(C.REACH_PX);

/**
 * 著色器函式 r3dContactShadow（P＝場景位置）：回傳地面出射光要壓掉的比例（0～1）。
 * 腳底最暗、到 RADIUS_PX 是 0；高度差超過 REACH_PX 的地面吃不到（站在高一階的單位不染矮一階的鄰格）。
 * 每圈一個點積、沒有除法與開根號。
 */
export const CONTACT_SHADOW_GLSL = /* glsl */ `
uniform vec4 uFootPos[${C.MAX}];
uniform int uFootCount;
float r3dFoot(int i, vec3 P) {
    vec3 d = P - uFootPos[i].xyz;
    float t = max(0.0, 1.0 - dot(d.xz, d.xz) * ${invRadiusSq.toFixed(4)} - abs(d.y) * ${invReach.toFixed(4)});
    return uFootPos[i].w * t * t;
}
float r3dContactShadow(vec3 P) {
    float dark = 0.0;
    for (int i = 0; i < ${C.MAX}; i++) {
        if (i >= uFootCount) break;
        dark = max(dark, r3dFoot(i, P));
    }
    return dark;
}
`;

export class ContactShadows {
    /** uFootPos 的內容 */
    public readonly pos = new Float32Array(C.MAX * CONTACT_SHADOW_STRIDE);
    /** 同一批單位的腳點（場景 x、z 兩兩一組） */
    public readonly feet = new Float32Array(C.MAX * 2);
    public count = 0;
    private readonly fade: DeathFade = { fall: 0, alpha: 1, sink: 0 };
    private readonly foot = new Vector3();

    /** 這一幀的暗影（超過 MAX 的不畫） */
    public collect(frame: RenderOpsView): number {
        let n = 0;
        for (let i = 0; i < frame.count && n < C.MAX; i++) {
            const op = frame.ops[i];
            if (op.type !== RenderOpType.UNIT && op.type !== RenderOpType.CORPSE) continue;
            const f = op.unitFrame;
            if (!f) continue;
            const life = f.isCorpse ? computeDeathFade(f.agent.deathTimer, f.agent.DEATH_ANIM_DURATION, this.fade).alpha : 1;
            if (life <= 0) continue;
            // 屍體被打飛的高度不在 physics.z（死亡時歸零），在擊飛位移裡
            const lift = Math.abs(f.agent.physics.z || 0) + (f.isCorpse ? deathKnockOffset(f.agent).lift : 0);
            const p = WorldSpace.fromUnitFrame(f, 0, this.foot);
            this.feet[n * 2] = p.x;
            this.feet[n * 2 + 1] = p.z;
            const o = n * CONTACT_SHADOW_STRIDE;
            this.pos[o] = p.x;
            this.pos[o + 1] = p.y;
            this.pos[o + 2] = p.z;
            this.pos[o + 3] = C.STRENGTH * life * C.LIFT_HALF_PX / (C.LIFT_HALF_PX + lift);
            n++;
        }
        this.count = n;
        return n;
    }
}
