// ╔══════════════════════════════════════════════════════════╗
// ║  GroundScorch：技能光走了以後地面留下的焦痕（last-mile A4） ║
// ║  職責：每幀把特效光池（FxPools）照在地面上的光累積成熱度，  ║
// ║    照遊戲時間淡掉；交給地形頂面著色器（壓暗＋剛燒過的餘燼）。║
// ║  上游：FxPools 的 pos／col／count、R3D_SCORCH。            ║
// ║  [ARCH] 不偵測「技能結束」：施放中痕被光池蓋住，光走了才露  ║
// ║    出來。只寫 uniform 陣列，不多繪製；只在 ?light=low 開。  ║
// ║  [ARCH] 換地圖時由 TerrainMesh.resetTransient 清空（和      ║
// ║    EventLights.reset 同一個條件）。                         ║
// ╚══════════════════════════════════════════════════════════╝

import { R3D_SCORCH as S } from '../../../constants/render3d';
import type { FxPools } from './FxPools';
import { UNIT_POOL_STRIDE } from './UnitPools';

/** 每塊痕兩組 vec4：位置 x、z、半徑、熱度；色相 r、g、b（最大色頻＝1）、未用 */
export const SCORCH_STRIDE = 4;

export class GroundScorch {
    public readonly pos = new Float32Array(S.MAX * SCORCH_STRIDE);
    public readonly col = new Float32Array(S.MAX * SCORCH_STRIDE);
    public count = 0;

    public reset(): void {
        this.count = 0;
    }

    /**
     * @param pools 這一幀的特效光池（collect 之後）
     * @param dtS 遊戲時間經過的秒數（暫停為 0、倒退當 0）
     */
    public update(pools: FxPools, dtS: number): void {
        const dt = Math.max(0, dtS);
        if (dt === 0) return;
        this.decay(dt);
        for (let i = 0; i < pools.count; i++) {
            const o = i * UNIT_POOL_STRIDE;
            const r = pools.col[o], g = pools.col[o + 1], b = pools.col[o + 2];
            const light = Math.max(r, g, b);
            if (light < S.MIN_LIGHT) continue;
            this.add(pools.pos[o], pools.pos[o + 2], pools.pos[o + 3] * S.RADIUS_OF_REACH, light * dt * S.HEAT_RATE, r / light, g / light, b / light);
        }
    }

    private decay(dt: number): void {
        const step = dt / S.FADE_S;
        let n = 0;
        for (let i = 0; i < this.count; i++) {
            const o = i * SCORCH_STRIDE;
            const heat = this.pos[o + 3] - step;
            if (heat <= 0) continue;
            if (n !== i) this.copySlot(i, n);
            this.pos[n * SCORCH_STRIDE + 3] = heat;
            n++;
        }
        this.count = n;
    }

    private add(x: number, z: number, radius: number, heat: number, r: number, g: number, b: number): void {
        let slot = -1;
        for (let i = 0; i < this.count; i++) {
            const o = i * SCORCH_STRIDE;
            const reach = this.pos[o + 2] * S.MERGE_OF_RADIUS;
            if ((this.pos[o] - x) ** 2 + (this.pos[o + 1] - z) ** 2 <= reach * reach) { slot = i; break; }
        }
        if (slot >= 0) {
            const o = slot * SCORCH_STRIDE;
            const old = this.pos[o + 3];
            const share = heat / (old + heat);
            this.pos[o] += (x - this.pos[o]) * share;
            this.pos[o + 1] += (z - this.pos[o + 1]) * share;
            this.pos[o + 2] = Math.max(this.pos[o + 2], radius);
            this.pos[o + 3] = Math.min(1, old + heat);
            this.col[o] += (r - this.col[o]) * share;
            this.col[o + 1] += (g - this.col[o + 1]) * share;
            this.col[o + 2] += (b - this.col[o + 2]) * share;
            return;
        }
        if (this.count < S.MAX) {
            slot = this.count++;
        } else {
            // 滿了：換掉最淡的那一塊（比新的還熱就不換）
            slot = 0;
            for (let i = 1; i < S.MAX; i++) if (this.pos[i * SCORCH_STRIDE + 3] < this.pos[slot * SCORCH_STRIDE + 3]) slot = i;
            if (this.pos[slot * SCORCH_STRIDE + 3] >= heat) return;
        }
        const o = slot * SCORCH_STRIDE;
        this.pos[o] = x;
        this.pos[o + 1] = z;
        this.pos[o + 2] = radius;
        this.pos[o + 3] = Math.min(1, heat);
        this.col[o] = r;
        this.col[o + 1] = g;
        this.col[o + 2] = b;
    }

    private copySlot(from: number, to: number): void {
        const a = from * SCORCH_STRIDE, b = to * SCORCH_STRIDE;
        for (let k = 0; k < SCORCH_STRIDE; k++) {
            this.pos[b + k] = this.pos[a + k];
            this.col[b + k] = this.col[a + k];
        }
    }
}
