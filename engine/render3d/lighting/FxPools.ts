// ╔══════════════════════════════════════════════════════════╗
// ║  FxPools：技能與特效的光打在地面上                          ║
// ║  職責：每幀讀畫家橋記錄到的零件光（EventLightCandidates），  ║
// ║    照仿光效零件的規則（LIGHTING.PART_LIGHT：範圍＝半徑      ║
// ║    × RANGE_PER_RADIUS、強度＝主色 × 不透明度 × INTENSITY、  ║
// ║    名目離地高度 HEIGHT_AIR／HEIGHT_GROUND、膝點 KNEE）算出   ║
// ║    光池，交給地形與地被的著色器。fft-anchor 包 4。          ║
// ║  上游：EventLightCandidates（BridgeCapture／BridgeDrape／   ║
// ║    HazardEmit 填）、R3D_FX_POOLS、WorldSpace。              ║
// ║  [ARCH] 位置只取換算後的地面 xz（WorldSpace.fromGroundPlane ║
// ║    ／fromUprightPlane）；直立零件的地面線是排序鍵（含        ║
// ║    sortBias，空中特效約往鏡頭 1 格的 2/3），不另外補正。    ║
// ║  [ARCH] 高度用名目值、不用零件真實高度：半徑 × 6 的光從     ║
// ║    單位身高照不到地面。                                    ║
// ║  [ARCH] 同一格（MERGE_PX）併成一格（光色相加）；            ║
// ║    再由強到弱挑格，每盞吸收 ABSORB_PX 內的格（光色  ║
// ║    守恆、往質心收、範圍取大），最多 MAX 盞。吸收後還剩的才用第 MAX＋1 ║
// ║    盞當軟門檻從每盞扣掉（尾端保護）。                       ║
// ║  [ARCH] 只打在地形上、不多一次繪製；四盞點光（EventLights） ║
// ║    照舊負責單位與障礙物。                                   ║
// ╚══════════════════════════════════════════════════════════╝

import { Vector3 } from 'three';
import { LIGHTING } from '../../../constants/lighting';
import { R3D_FX_POOLS as F } from '../../../constants/render3d';
import type { EventLightCandidates } from '../../renderers/bridge/EventLightCandidates';
import { WorldSpace } from '../WorldSpace';

/** 每盞光兩組 vec4：位置（y＝名目離地高度）＋範圍（場景單位）、光色（已乘強度）＋未用 */
export const FX_POOL_STRIDE = 4;

/** 著色器裡的特效光池函式 r3dFxPools（P＝場景位置，N＝表面法線，回傳要乘上底色的光；光永遠在受光點上方 Pos.y 這麼高） */
export const FX_POOL_GLSL = /* glsl */ `
uniform vec4 uFxPos[${F.MAX}];
uniform vec4 uFxCol[${F.MAX}];
uniform int uFxCount;
uniform float uFxKnee;
vec3 r3dFxPool(int i, vec3 P, vec3 N) {
    vec3 d = uFxPos[i].xyz - P;
    d.y = uFxPos[i].y;
    float dist2 = dot(d, d), r2 = uFxPos[i].w * uFxPos[i].w;
    float fall = max(0.0, 1.0 - dist2 / r2);
    if (fall <= 0.0) return vec3(0.0);
    fall = fall * fall / (1.0 + dist2 / (r2 * uFxKnee));
    float ndl = max(dot(N, d * inversesqrt(max(dist2, 1e-6))), 0.0);
    return uFxCol[i].rgb * (ndl * fall);
}
vec3 r3dFxPools(vec3 P, vec3 N) {
    vec3 sum = vec3(0.0);
    for (int i = 0; i < ${F.MAX}; i++) {
        if (i >= uFxCount) break;
        sum += r3dFxPool(i, P, N);
    }
    return sum;
}
`;

const P = LIGHTING.PART_LIGHT;
const mergeSq = WorldSpace.groundLength(F.MERGE_PX) ** 2;
const absorbSq = WorldSpace.groundLength(F.ABSORB_PX) ** 2;
const liftAir = WorldSpace.groundLength(P.HEIGHT_AIR);
const liftGround = WorldSpace.groundLength(P.HEIGHT_GROUND);

function pool() {
    /** reach：光照得到的範圍（場景單位） */
    return { x: 0, z: 0, lift: 0, reach: 0, power: 0, r: 0, g: 0, b: 0 };
}
type Pool = ReturnType<typeof pool>;

/** 把 from（位置 fx, fz，範圍 reach）加權併進 to：位置往強的靠、光色相加、範圍取大的（不隨距離放大，否則整片地面染一層色） */
function absorb(to: Pool, fx: number, fz: number, lift: number, reach: number, power: number, r: number, g: number, b: number): void {
    const share = power / (to.power + power);
    to.power += power;
    to.x += (fx - to.x) * share;
    to.z += (fz - to.z) * share;
    to.lift += (lift - to.lift) * share;
    to.reach = Math.max(to.reach, reach);
    to.r += r;
    to.g += g;
    to.b += b;
}

function clear(p: Pool, x: number, z: number): void {
    p.x = x; p.z = z; p.lift = 0; p.reach = 0; p.power = 0; p.r = p.g = p.b = 0;
}

export class FxPools {
    public readonly pos = new Float32Array(F.MAX * FX_POOL_STRIDE);
    public readonly col = new Float32Array(F.MAX * FX_POOL_STRIDE);
    public count = 0;
    /** 併格後的格 */
    private readonly cells: Pool[];
    /** 吸收後的光池（多一盞當軟門檻） */
    private readonly picked = Array.from({ length: F.MAX + 1 }, pool);
    private readonly taken: Uint8Array;
    private readonly point = new Vector3();

    /** @param capacity 候選緩衝的容量（併格前最多這麼多盞） */
    constructor(capacity: number) {
        this.cells = Array.from({ length: capacity }, pool);
        this.taken = new Uint8Array(capacity);
    }

    /** 這一幀的特效光池；candidates 為 null（橋沒畫）時清空 */
    public collect(candidates: EventLightCandidates | null): number {
        const picked = this.cluster(this.merge(candidates));
        const n = Math.min(picked, F.MAX);
        const floor = picked > F.MAX ? this.picked[F.MAX].power : 0;
        for (let i = 0; i < n; i++) {
            const p = this.picked[i];
            const keep = (1 - floor / p.power) * P.INTENSITY * F.GAIN;
            const o = i * FX_POOL_STRIDE;
            this.pos[o] = p.x;
            this.pos[o + 1] = p.lift;
            this.pos[o + 2] = p.z;
            this.pos[o + 3] = p.reach;
            this.col[o] = p.r * keep;
            this.col[o + 1] = p.g * keep;
            this.col[o + 2] = p.b * keep;
        }
        this.count = n;
        return n;
    }

    /** 換成場景 xz，同一格的併起來；回傳用了幾格 */
    private merge(candidates: EventLightCandidates | null): number {
        let used = 0;
        if (!candidates) return 0;
        const pt = this.point;
        for (let i = 0; i < candidates.count; i++) {
            const c = candidates.points[i];
            const power = c.radius * c.alpha;
            if (!(power > 0)) continue;
            if (c.ground) WorldSpace.fromGroundPlane(c.x, c.y, c.planeY, pt);
            else WorldSpace.fromUprightPlane(c.x, c.y, c.planeY, 0, pt);
            let to: Pool | null = null;
            for (let j = 0; j < used; j++) {
                const p = this.cells[j];
                if ((p.x - pt.x) ** 2 + (p.z - pt.z) ** 2 <= mergeSq) { to = p; break; }
            }
            if (!to) clear(to = this.cells[used++], pt.x, pt.z);
            absorb(to, pt.x, pt.z, c.ground ? liftGround : liftAir, WorldSpace.groundLength(c.radius * P.RANGE_PER_RADIUS),
                power, c.color[0] * c.alpha, c.color[1] * c.alpha, c.color[2] * c.alpha);
        }
        return used;
    }

    /**
     * 由強到弱挑格，每挑一格就把 ABSORB_PX 內還沒被挑走的格吸進來（光色相加、往質心收），
     * 最多挑 MAX＋1 盞；回傳挑了幾盞。多一個等強的格只會被吸進鄰近的光池，不會讓別盞變暗。
     */
    private cluster(used: number): number {
        this.taken.fill(0, 0, used);
        let n = 0;
        for (; n < this.picked.length; n++) {
            let best = -1;
            for (let j = 0; j < used; j++) {
                if (!this.taken[j] && (best < 0 || this.cells[j].power > this.cells[best].power)) best = j;
            }
            if (best < 0) break;
            const seed = this.cells[best];
            const to = this.picked[n];
            clear(to, seed.x, seed.z);
            for (let j = 0; j < used; j++) {
                const c = this.cells[j];
                if (this.taken[j] || (c.x - seed.x) ** 2 + (c.z - seed.z) ** 2 > absorbSq) continue;
                this.taken[j] = 1;
                absorb(to, c.x, c.z, c.lift, c.reach, c.power, c.r, c.g, c.b);
            }
        }
        return n;
    }
}
