// ╔══════════════════════════════════════════════════════════╗
// ║  GroundScorch：火燒過的地面留下的焦痕（地板材質包 2）      ║
// ║  職責：每幀讀模擬的危害場（engine.spatialHazards），火場   ║
// ║    （R3D_SCORCH.HAZARD_TYPE）在哪就在哪留一塊痕；火場結束  ║
// ║    後照遊戲時間淡掉。交給地形頂面著色器乘上手繪的痕貼圖    ║
// ║    （TerrainTextures，ADR 0053）。                         ║
// ║  上游：SpatialHazard（type、cells；模擬層擁有）、R3D_SCORCH。║
// ║  [ARCH] 「哪些技能會留痕」只由模擬的危害種類決定（火系技能 ║
// ║    的 onImpact 留 FIRE 危害場），渲染層不另列技能名單，也  ║
// ║    不看光色（12-10 前用特效光累積熱度，冰與聖光也留痕）。  ║
// ║  [ARCH] 一個危害場一塊痕，位置與半徑在第一次看到時算好就   ║
// ║    不變（危害場的格子不會移動）。只寫 uniform 陣列，不多   ║
// ║    繪製。換地圖時由 TerrainMesh.resetTransient 清空。       ║
// ╚══════════════════════════════════════════════════════════╝

import { HEX_SIZE } from '../../../constants';
import { R3D_SCORCH as S } from '../../../constants/render3d';
import type { SpatialHazard } from '../../../types';
import { WorldSpace } from '../WorldSpace';

/**
 * 焦痕的著色器片段（地形頂面與地被共用一份，ADR 0053）：uniform 宣告＋r3dScorchMul(世界位置)，回傳乘在顏色上的係數。
 * 每塊依位置雜湊轉一個角度，同一張圖不會每塊同向；多塊重疊取最暗（疊多次不會越疊越黑）。
 */
export const SCORCH_GLSL = /* glsl */ `
uniform vec4 uScorchPos[${S.MAX}];
uniform int uScorchCount;
uniform sampler2D uScorchTex;
vec3 r3dScorchMul(vec3 worldPos) {
    vec3 k = vec3(1.0);
    for (int i = 0; i < ${S.MAX}; i++) {
        if (i >= uScorchCount) break;
        vec4 sc = uScorchPos[i];
        vec2 d = (worldPos.xz - sc.xy) / sc.z;
        if (dot(d, d) >= 1.0) continue;
        vec3 h = fract(vec3(sc.xyx) * 0.1031);
        h += dot(h, h.yzx + 33.33);
        float a = fract((h.x + h.y) * h.z) * 6.2831853;
        vec2 uv = mat2(cos(a), sin(a), -sin(a), cos(a)) * d * 0.5 + 0.5;
        vec4 t = texture2D(uScorchTex, uv);
        k = min(k, mix(vec3(1.0), t.rgb, t.a * sc.w * ${S.DARK.toExponential()}));
    }
    return k;
}
`;

/** 每塊痕一組 vec4：位置 x、z、半徑、熱度（1＝火還在燒，之後淡到 0） */
export const SCORCH_STRIDE = 4;

/** 讀危害場要的欄位（測試可以只給這些） */
export type ScorchHazard = Pick<SpatialHazard, 'id' | 'type' | 'cells'>;

/** 格心的地面位置（場景座標 x、z） */
export type GroundOfHex = (q: number, r: number) => { x: number; z: number };

interface Mark {
    x: number;
    z: number;
    radius: number;
    heat: number;
    /** 最後一次看到火場還在的幀號 */
    seen: number;
}

/** 一格的地面長度（場景單位）：六角外接半徑 */
function hexLength(): number {
    return WorldSpace.groundLength(HEX_SIZE);
}

/** 相鄰格心的距離（場景單位）：六角相鄰格心距＝外接半徑 × √3 */
function ringLength(): number {
    return hexLength() * Math.sqrt(3);
}

export class GroundScorch {
    public readonly pos = new Float32Array(S.MAX * SCORCH_STRIDE);
    public count = 0;
    private readonly marks = new Map<string, Mark>();
    private frame = 0;

    public reset(): void {
        this.marks.clear();
        this.count = 0;
    }

    /**
     * @param hazards 這一幀模擬的危害場
     * @param dtS 遊戲時間經過的秒數（暫停為 0、倒退當 0）
     * @param groundOfHex 格心的地面位置
     */
    public update(hazards: readonly ScorchHazard[], dtS: number, groundOfHex: GroundOfHex): void {
        const frame = ++this.frame;
        for (const h of hazards) {
            if (h.type !== S.HAZARD_TYPE || h.cells.length === 0) continue;
            let mark = this.marks.get(h.id);
            if (!mark) {
                mark = this.footprint(h, groundOfHex);
                this.marks.set(h.id, mark);
            }
            mark.heat = 1;
            mark.seen = frame;
        }
        const fade = Math.max(0, dtS) / S.FADE_S;
        for (const [id, mark] of this.marks) {
            if (mark.seen === frame) continue;
            mark.heat -= fade;
            if (mark.heat <= 0) this.marks.delete(id);
        }
        this.pack();
    }

    /** 危害場的格心平均與最遠格心距離＋RADIUS_PAD_HEX（封頂 MAX_RINGS 圈） */
    private footprint(h: ScorchHazard, groundOfHex: GroundOfHex): Mark {
        let x = 0, z = 0;
        const pts = h.cells.map((c) => groundOfHex(c.q, c.r));
        for (const p of pts) { x += p.x; z += p.z; }
        x /= pts.length; z /= pts.length;
        let far = 0;
        for (const p of pts) far = Math.max(far, Math.hypot(p.x - x, p.z - z));
        const radius = Math.min(far + hexLength() * S.RADIUS_PAD_HEX, ringLength() * S.MAX_RINGS + hexLength() * S.RADIUS_PAD_HEX);
        return { x, z, radius, heat: 1, seen: 0 };
    }

    /** 寫進 uniform 陣列；超過 MAX 塊時留最熱的（還在燒的優先） */
    private pack(): void {
        let n = 0;
        const list = this.marks.size <= S.MAX ? this.marks.values() : [...this.marks.values()].sort((a, b) => b.heat - a.heat).values();
        for (const m of list) {
            if (n >= S.MAX) break;
            const o = n * SCORCH_STRIDE;
            this.pos[o] = m.x;
            this.pos[o + 1] = m.z;
            this.pos[o + 2] = m.radius;
            this.pos[o + 3] = m.heat;
            n++;
        }
        this.count = n;
    }
}
