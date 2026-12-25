// ╔══════════════════════════════════════════════════════════╗
// ║  BridgeCapture — 畫家橋的記錄端（ADR 0038、0039）          ║
// ║  職責：照這一幀排好的順序，把每個 op 交給它的 painter，用   ║
// ║        同一支畫筆（MaskRecorder）直接寫進 BridgeFrame      ║
// ║        （2D 世界座標、平面標記、所屬的段）。               ║
// ║  上游：RenderPipeline.bridgeInputs（這一幀排好的 op、單位  ║
// ║        快照、狀態零件層、單位的繪製入口）。                ║
// ║  下游：engine/render3d/bridge（只吃紀錄）。                ║
// ║  [ARCH] 這個檔只由 Render3D（延後載入）與工具 import：     ║
// ║  進入點不 import 它。                                      ║
// ║  [ARCH] 不記的：地塊本體與地表細節、單位本體、屍體、影子、 ║
// ║  殘影與剪影（都是 3D 場景畫的）。詠唱環是懸空平面，經      ║
// ║  BridgeDrape 記錄在 DRAPE 段，AURA op 只記直立部分。       ║
// ║  [ARCH] 貼地鋪設與懸空平面（DRAPE，BridgeDrape）：TERRAIN  ║
// ║  op 畫完格線標示之後依序接鋪設；施法者格不在本幀 TERRAIN   ║
// ║  op 時於 op 迴圈結束後補 emit 懸空平面。                   ║
// ║  [ARCH] 棋座（PEDESTAL）的水平面＝腳下高度，不推算。       ║
// ║  [ARCH] 單位身上的貼地零件可以浮在空中（護盾的環、頭頂的   ║
// ║  光圈）：給畫筆 floorDrawY，高度的推算在 MaskRecorder。    ║
// ║  [ARCH] 奧義命中光爆（ULT_IMPACT）最後逐顆記：加法直立面，  ║
// ║  planeY＝地面 Y＋這一顆的半徑（整顆在命中點前面，下半截     ║
// ║  不會被自己腳下的地面切掉；前方的高地塊仍會擋住它）。       ║
// ║  [ARCH] 不對齊裝置像素：記錄的座標是 op 的原始畫點。       ║
// ║  [ARCH] 危害區直出（HazardEmit，seams.md 包 1）：HAZARD op ║
// ║  不經畫筆，用 HazardPainter.layout 直接寫進同一個      ║
// ║  frame 的同一個位置（op 迴圈裡）；層序＝RenderList 的序。  ║
// ║  setHazardMode 切換（OFF 照舊記錄；CHECK 兩條都跑比對）。  ║
// ║  [ARCH] 事件光只觀察同一批已記錄的 PartSpec 光源，沿用   ║
// ║  四邊形的平面與裁切；候選緩衝每次 capture 清空重用。     ║
// ╚══════════════════════════════════════════════════════════╝

import type { HexLayout } from '../../../types';
import type { BridgeInputs } from '../RenderPipeline';
import {
    BridgeFrame, BridgeSegment,
} from './BridgeFrame';
import { BridgeDrape } from './BridgeDrape';
import { MaskRecorder, NO_FLOOR } from './MaskRecorder';
import { RenderDispatcher } from '../RenderDispatcher';
import { RenderOpType } from '../RenderList';
import { HazardPainter } from '../grid/painters/HazardPainter';
import {
    HazardDirectMode, HazardEmitter, compareQuadRanges, createHazardCheckStats,
    type HazardCheckStats, type HazardDirectModeKind,
} from './HazardEmit';
import { GridOverlays } from '../grid/GridOverlays';
import type { Particle } from '../../presentation/vfx/state';
import type { EventLightCandidates } from './EventLightCandidates';

export class BridgeCapture {
    private recorder: MaskRecorder | null = null;
    private readonly drape = new BridgeDrape();
    private readonly hazardEmitter = new HazardEmitter();
    private hazardMode: HazardDirectModeKind = HazardDirectMode.ON;
    private obstacleSkip: ((type: string) => boolean) | null = null;
    private particleSkip: ((p: Particle) => boolean) | null = null;
    /** CHECK 模式下直出那一份的暫存 frame（和畫筆那份比對，用完即丟） */
    private hazardScratch: BridgeFrame | null = null;

    constructor(private readonly lights: EventLightCandidates | null = null) {}
    /** CHECK 模式的累計比對結果 */
    public readonly hazardCheck: HazardCheckStats = createHazardCheckStats();

    /** 危害區怎麼記：ON＝直出、OFF＝經畫筆、CHECK＝兩條都跑比對（紀錄照畫筆那份） */
    public setHazardMode(mode: HazardDirectModeKind): void {
        this.hazardMode = mode;
    }

    /** 哪些障礙物種類不記錄（用模型畫的那幾種，ObstacleLayer.handles）；null＝全部記錄精靈 */
    public setObstacleSkip(skip: ((type: string) => boolean) | null): void {
        this.obstacleSkip = skip;
    }

    /** 哪些粒子不記錄（即時運算的奧義，LiveUlts.handles）；null＝全部記錄 */
    public setParticleSkip(skip: ((p: Particle) => boolean) | null): void {
        this.particleSkip = skip;
    }

    public getHazardMode(): HazardDirectModeKind {
        return this.hazardMode;
    }

    /**
     * 把這一幀橋要畫的東西記進 out（先 out.reset()），回 out。紀錄的順序＝繪製順序
     * （RenderList 的順序，最後是狀態零件層）。只讀 inputs，不畫到任何看得見的畫布、不改任何遊戲或表現層狀態。
     * @param inputs RenderPipeline.bridgeInputs()：要在同一幀的 prepareWorld 之後呼叫
     * @param layout 這一幀的版面（engine.mapConfig.layout）
     * @param t 這一幀的戰鬥時間
     */
    public capture(inputs: BridgeInputs, layout: HexLayout, t: number, out: BridgeFrame): BridgeFrame {
        out.reset();
        this.lights?.reset();
        const rec = this.recorder ??= new MaskRecorder();
        const lights = this.lights;

        const { ops, units, drape } = inputs;
        this.drape.prepare(drape, rec, layout, t, out);
        for (let i = 0; i < ops.count; i++) {
            const op = ops.ops[i];
            const type = op.type;
            if (type === RenderOpType.TERRAIN) {
                if (op.z < 0) continue;
                if (op.oStatus || op.oDanger || op.oHasUnit || (op.oLightCol && op.oLightInt > 0)) {
                    const ctx = rec.begin(out, BridgeSegment.TILE_OVERLAY, NO_FLOOR, op.y - (op.ty - op.th), op.y + op.sortBias, lights);
                    GridOverlays.drawOverlays(ctx, op.tx, op.ty, op.th, op.tsize, op.oStatus, op.oDanger, op.oLightCol, op.oLightInt,
                        false, '', false, false, false, op.oHasUnit, op.tq, op.tr, op.time, layout);
                }
                this.drape.onTile(drape, op, layout, out, this.lights);
            } else if (type === RenderOpType.OVERLAY) {
                const ctx = rec.begin(out, BridgeSegment.OVERLAY, NO_FLOOR, op.y - (op.ty - op.th), op.y + op.sortBias, lights);
                RenderDispatcher.dispatch(ctx, op, layout, t);
            } else if (type === RenderOpType.HAZARD) {
                if (!op.oHazard) continue;
                const groundY = op.y - op.ty;
                const uprightY = op.y + op.sortBias;
                if (this.hazardMode === HazardDirectMode.ON) {
                    // 直出：寫進這一幀同一個 frame 的這個位置（橋→火→橋的先後由此保留）
                    this.hazardEmitter.begin(out, groundY, uprightY, this.lights);
                    HazardPainter.layout(this.hazardEmitter, op.tx, op.ty, op.oHazard, op.tq, op.tr, op.time, layout);
                    continue;
                }
                const l0 = out.count;
                RenderDispatcher.dispatch(rec.begin(out, BridgeSegment.HAZARD, NO_FLOOR, groundY, uprightY, lights), op, layout, t);
                if (this.hazardMode === HazardDirectMode.CHECK) {
                    const scratch = this.hazardScratch ?? (this.hazardScratch = new BridgeFrame());
                    scratch.reset();
                    this.hazardEmitter.begin(scratch, groundY, uprightY);
                    HazardPainter.layout(this.hazardEmitter, op.tx, op.ty, op.oHazard, op.tq, op.tr, op.time, layout);
                    compareQuadRanges(this.hazardCheck, out, l0, out.count, scratch, 0, scratch.count, `HAZARD ${op.oHazard.type} (${op.tq},${op.tr})`);
                }
            } else if (type === RenderOpType.OBSTACLE) {
                if (this.obstacleSkip?.(op.ttype)) continue;
                RenderDispatcher.dispatch(rec.begin(out, BridgeSegment.OBSTACLE, NO_FLOOR, op.y - op.ty, op.y + op.sortBias, lights), op, layout, t);
            } else if (type === RenderOpType.UNIT) {
                const agent = op.agent;
                if (!agent) continue;
                const frame = op.unitFrame;
                const groundY = frame ? frame.sortY - frame.drawY : op.y - op.ty;
                const uprightY = frame ? frame.sortY + frame.sortBias : op.y + op.sortBias;
                const floorY = frame ? frame.drawY : op.ty;

                const part = (segment: BridgeSegment, floor: number, name: 'PEDESTAL' | 'CORE_BEHIND' | 'CORE_FRONT'): void =>
                    units.drawBridgePart(rec.begin(out, segment, floor, groundY, uprightY, lights), name, agent, op.tx, op.ty, op.time, layout);
                // 棋座貼在腳下那一格的地面：不套「懸空的貼地零件」的高度推算（它的圖畫在腳底上方幾 px，推算會把它抬到小腿）
                part(BridgeSegment.PEDESTAL, NO_FLOOR, 'PEDESTAL');
                part(BridgeSegment.CORE_BEHIND, floorY, 'CORE_BEHIND');
                part(BridgeSegment.CORE_FRONT, floorY, 'CORE_FRONT');
            } else if (type === RenderOpType.AURA) {
                if (!op.agent) continue;
                const frame = op.unitFrame;
                const groundY = frame ? frame.sortY - frame.drawY : op.y - op.ty;
                units.drawAura(rec.begin(out, BridgeSegment.AURA, frame ? frame.drawY : op.ty, groundY, op.y + op.sortBias, lights),
                    op.agent, op.tx, op.ty, op.time, layout);
            } else if (type === RenderOpType.VFX) {
                if (!op.particle || this.particleSkip?.(op.particle)) continue;
                RenderDispatcher.dispatch(rec.begin(out, BridgeSegment.VFX, NO_FLOOR, op.y - op.ty, op.y + op.sortBias, lights), op, layout, t);
            } else if (type === RenderOpType.PROJECTILE) {
                RenderDispatcher.dispatch(rec.begin(out, BridgeSegment.PROJECTILE, NO_FLOOR, op.y - op.pVisY, op.y + op.sortBias, lights), op, layout, t);
            }
        }
        this.drape.flushRemaining(out, this.lights);

        const { frames, status, isTileValid } = inputs;
        const tileValid = isTileValid ?? undefined;
        const list = frames.list;
        for (let i = 0; i < list.length; i++) {
            const frame = list[i];
            const groundY = frame.sortY - frame.drawY;
            const uprightY = frame.sortY + frame.sortBias;
            status.drawUnit(rec.begin(out, BridgeSegment.STATUS, frame.floorY, groundY, uprightY, lights), frame, t, layout, tileValid);
        }

        const { ultWorld } = inputs;
        const impacts = ultWorld.activeImpacts(t);
        for (let i = 0; i < impacts.length; i++) {
            const imp = impacts[i];
            ultWorld.drawImpact(rec.begin(out, BridgeSegment.ULT_IMPACT, NO_FLOOR, 0, imp.y + ultWorld.impactRadius(imp, t), lights), imp, t);
        }
        return out;
    }
}
