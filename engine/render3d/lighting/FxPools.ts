// ╔══════════════════════════════════════════════════════════╗
// ║  FxPools：技能與特效的光打在地面上（新渲染器）              ║
// ║  職責：每幀讀畫家橋記錄到的零件光（EventLightCandidates），  ║
// ║    照 2D 仿光效零件的規則（LIGHTING.PART_LIGHT：範圍＝半徑  ║
// ║    × RANGE_PER_RADIUS、強度＝主色 × 不透明度 × INTENSITY、  ║
// ║    名目離地高度 HEIGHT_AIR／HEIGHT_GROUND、膝點 KNEE）算出   ║
// ║    光池，交給地形著色器（衰減式和 UnitPools 共用            ║
// ║    poolLightGlsl）。fft-anchor 包 4。                       ║
// ║  上游：EventLightCandidates（BridgeCapture／BridgeDrape／   ║
// ║    HazardEmit 填）、R3D_FX_POOLS、WorldSpace。              ║
// ║  [ARCH] 位置只取換算後的地面 xz（WorldSpace.fromGroundPlane ║
// ║    ／fromUprightPlane）；直立零件的地面線是排序鍵（含        ║
// ║    sortBias，空中特效約往鏡頭 1 格的 2/3），和 2D 把畫點     ║
// ║    往下 HEIGHT_AIR 當腳底的偏移同方向、同量級，不另外補正。  ║
// ║  [ARCH] 高度用名目值、不用零件真實高度：半徑 × 6 的光從     ║
// ║    單位身高照不到地面（2D 也是名目值）。                    ║
// ║  [ARCH] 同一格（MERGE_PX）併成一盞（光色相加，同 2D 的光    ║
// ║    疊加），取最強 MAX 盞；第 MAX＋1 盞的強度當軟門檻從每盞  ║
// ║    扣掉，名單進出時亮度連續、不跳。                         ║
// ║  [ARCH] 只打在地形上、不多一次繪製；四盞點光（EventLights） ║
// ║    照舊負責單位與障礙物。                                   ║
// ╚══════════════════════════════════════════════════════════╝

import { Vector3 } from 'three';
import { LIGHTING } from '../../../constants/lighting';
import { R3D_FX_POOLS as F } from '../../../constants/render3d';
import type { EventLightCandidates } from '../../renderers/bridge/EventLightCandidates';
import { WorldSpace } from '../WorldSpace';
import { poolLightGlsl, UNIT_POOL_STRIDE } from './UnitPools';

/** 地形著色器裡的特效光池函式 r3dFxPools（uniform 前綴 uFx；Pos.y 是名目離地高度） */
export const FX_POOL_GLSL = poolLightGlsl('r3dFxPools', 'uFx', F.MAX, true);

const P = LIGHTING.PART_LIGHT;
const mergeSq = WorldSpace.groundLength(F.MERGE_PX) ** 2;
const liftAir = WorldSpace.groundLength(P.HEIGHT_AIR);
const liftGround = WorldSpace.groundLength(P.HEIGHT_GROUND);

function pool() {
    return { x: 0, z: 0, lift: 0, radius: 0, power: 0, r: 0, g: 0, b: 0 };
}
type Pool = ReturnType<typeof pool>;

export class FxPools {
    public readonly pos = new Float32Array(F.MAX * UNIT_POOL_STRIDE);
    public readonly col = new Float32Array(F.MAX * UNIT_POOL_STRIDE);
    public count = 0;
    private readonly pools: Pool[];
    private readonly ranked = new Int32Array(F.MAX + 1);
    private readonly taken: Uint8Array;
    private readonly point = new Vector3();

    /** @param capacity 候選緩衝的容量（併格前最多這麼多盞） */
    constructor(capacity: number) {
        this.pools = Array.from({ length: capacity }, pool);
        this.taken = new Uint8Array(capacity);
    }

    /** 這一幀的特效光池；candidates 為 null（橋沒畫）時清空 */
    public collect(candidates: EventLightCandidates | null): number {
        const used = this.merge(candidates);
        const picked = this.pick(used);
        const n = Math.min(picked, F.MAX);
        const floor = picked > F.MAX ? this.pools[this.ranked[F.MAX]].power : 0;
        for (let i = 0; i < n; i++) {
            const p = this.pools[this.ranked[i]];
            const keep = (1 - floor / p.power) * P.INTENSITY * F.GAIN;
            const o = i * UNIT_POOL_STRIDE;
            this.pos[o] = p.x;
            this.pos[o + 1] = p.lift;
            this.pos[o + 2] = p.z;
            this.pos[o + 3] = WorldSpace.groundLength(p.radius * P.RANGE_PER_RADIUS);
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
                const p = this.pools[j];
                if ((p.x - pt.x) ** 2 + (p.z - pt.z) ** 2 <= mergeSq) { to = p; break; }
            }
            if (!to) {
                to = this.pools[used++];
                to.x = pt.x; to.z = pt.z; to.lift = 0; to.radius = 0; to.power = 0; to.r = to.g = to.b = 0;
            }
            const share = power / (to.power + power);
            to.power += power;
            to.x += (pt.x - to.x) * share;
            to.z += (pt.z - to.z) * share;
            to.lift += ((c.ground ? liftGround : liftAir) - to.lift) * share;
            to.radius = Math.max(to.radius, c.radius);
            to.r += c.color[0] * c.alpha;
            to.g += c.color[1] * c.alpha;
            to.b += c.color[2] * c.alpha;
        }
        return used;
    }

    /** 依 power 由大到小挑前 MAX＋1 格進 ranked；回傳挑到幾格 */
    private pick(used: number): number {
        this.taken.fill(0, 0, used);
        let n = 0;
        for (; n < this.ranked.length; n++) {
            let best = -1;
            for (let j = 0; j < used; j++) {
                if (!this.taken[j] && (best < 0 || this.pools[j].power > this.pools[best].power)) best = j;
            }
            if (best < 0) break;
            this.taken[best] = 1;
            this.ranked[n] = best;
        }
        return n;
    }
}
