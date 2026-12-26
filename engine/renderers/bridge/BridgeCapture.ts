// ╔══════════════════════════════════════════════════════════╗
// ║  BridgeCapture — 畫家橋的記錄端（ADR 0038、0039）          ║
// ║  職責：照這一幀排好的順序，把每個 op 交給它的 painter，用   ║
// ║        同一支畫筆（MaskRecorder）寫入各份 BridgeFrame      ║
// ║        （2D 世界座標、平面標記、所屬的段）。               ║
// ║  上游：RenderPipeline.bridgeInputs（這一幀排好的 op、單位  ║
// ║        快照、狀態零件層、單位的繪製入口）。                ║
// ║  下游：engine/render3d/bridge（只吃紀錄）。                ║
// ║  [ARCH] 這個檔只由 Render3D（延後載入）與工具 import：     ║
// ║  進入點不 import 它。                                      ║
// ║  [ARCH] 不記的：地塊本體與地表細節、單位本體、屍體、影子、 ║
// ║  殘影與剪影（都是 3D 場景畫的）。詠唱環是懸空平面，經      ║
// ║  BridgeDrape 記成 GPU 鋪設或懸空平面，AURA op 只記直立部分。       ║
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
// ║  保留區間（op 迴圈裡）；層序＝RenderList 的序。  ║
// ║  setHazardMode 切換（OFF 照舊記錄；CHECK 兩條都跑比對）。  ║
// ║  [ARCH] 事件光只觀察同一批已記錄的 PartSpec 光源，沿用   ║
// ║  四邊形的平面與裁切；候選按原順序重播或即時收集。     ║
// ╚══════════════════════════════════════════════════════════╝

import type { HexLayout } from '../../../types';
import type { BridgeInputs } from '../RenderPipeline';
import {
    BridgeFrame, BridgeSegment,
} from './BridgeFrame';
import { BridgeDrape } from './BridgeDrape';
import { MaskRecorder, NO_FLOOR } from './MaskRecorder';
import { RenderDispatcher } from '../RenderDispatcher';
import { RenderOpType, type RenderOp } from '../RenderList';
import { HazardPainter } from '../grid/painters/HazardPainter';
import {
    HazardDirectMode, HazardEmitter, compareQuadRanges, createHazardCheckStats,
    type HazardCheckStats, type HazardDirectModeKind,
} from './HazardEmit';
import { GridOverlays } from '../grid/GridOverlays';
import type { Particle } from '../../presentation/vfx/state';
import type { EventLightCandidates } from './EventLightCandidates';
import { BridgeSequence } from './BridgeSequence';
import { isRetainedOp } from './BridgeReuse';
import { RetainedLights } from './RetainedLights';
import { vfxPartStore } from '../vfxparts/VFXPartStore';

export class BridgeCapture {
    public readonly retained = new BridgeFrame();
    public readonly sequence = new BridgeSequence();
    public readonly sources = new Set<CanvasImageSource>();
    public retainedChanged = true;
    private valid = false;
    private readonly ranges: number[] = [];
    private readonly lightRanges: number[] = [];
    private readonly retainedLights = new RetainedLights();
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
        if (this.hazardMode !== mode) this.invalidate();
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

    public get surface() { return this.drape.surface; }
    public get surfaceMembers() { return this.drape.members; }

    public invalidate(): void {
        this.valid = false;
        for (const image of this.sources) vfxPartStore.unretainSource(image);
        this.sources.clear();
    }

    public capture(inputs: BridgeInputs, layout: HexLayout, t: number, out: BridgeFrame, reuse = false): BridgeFrame {
        out.reset();
        this.sequence.reset();
        this.lights?.reset();
        const rec = this.recorder ??= new MaskRecorder();
        const lights = this.lights;
        const rebuild = !reuse || !this.valid || this.hazardMode === HazardDirectMode.CHECK;
        this.retainedChanged = rebuild;
        if (rebuild) {
            this.retained.reset();
            this.retainedLights.reset();
            this.ranges.length = this.lightRanges.length = 1;
            this.ranges[0] = this.lightRanges[0] = 0;
        }

        const { ops, units, drape } = inputs;
        const seq = this.sequence;
        this.drape.prepare(drape, rec, layout, t, out, ops, lights);
        let retainedIndex = 0;
        let start = out.count;
        for (let i = 0; i < ops.count; i++) {
            const op = ops.ops[i], type = op.type;
            if (isRetainedOp(op)) {
                if (rebuild) {
                    this.captureRetained(rec, op, layout, t, this.retained, lights ? this.retainedLights : null);
                    this.ranges[retainedIndex + 1] = this.retained.count;
                    this.lightRanges[retainedIndex + 1] = this.retainedLights.count;
                }
                const from = this.ranges[retainedIndex], end = this.ranges[retainedIndex + 1];
                if (from !== end) {
                    seq.add(out, start, out.count);
                    start = out.count;
                    seq.add(this.retained, from, end);
                }
                if (lights) this.retainedLights.replay(lights, this.lightRanges[retainedIndex], this.lightRanges[retainedIndex + 1]);
                retainedIndex++;
            }
            if (type === RenderOpType.TERRAIN) {
                seq.add(out, start, out.count);
                start = out.count;
                this.drape.onTile(op, i, out, seq, lights);
                continue;
            }
            if (type === RenderOpType.OBSTACLE) {
                if (this.obstacleSkip?.(op.ttype)) continue;
                RenderDispatcher.dispatch(rec.begin(out, BridgeSegment.OBSTACLE, NO_FLOOR, op.y - op.ty, op.y + op.sortBias, lights), op, layout, t);
            } else if (type === RenderOpType.UNIT) {
                const agent = op.agent;
                if (!agent) continue;
                const frame = op.unitFrame;
                const groundY = frame ? frame.sortY - frame.drawY : op.y - op.ty;
                const uprightY = frame ? frame.sortY + frame.sortBias : op.y + op.sortBias;
                const floorY = frame ? frame.drawY : op.ty;

                // 棋座貼在腳下那一格，不套懸空零件的高度推算。
                units.drawBridgePart(rec.begin(out, BridgeSegment.PEDESTAL, NO_FLOOR, groundY, uprightY, lights),
                    'PEDESTAL', agent, op.tx, op.ty, op.time, layout);
                units.drawBridgePart(rec.begin(out, BridgeSegment.CORE_BEHIND, floorY, groundY, uprightY, lights),
                    'CORE_BEHIND', agent, op.tx, op.ty, op.time, layout);
                units.drawBridgePart(rec.begin(out, BridgeSegment.CORE_FRONT, floorY, groundY, uprightY, lights),
                    'CORE_FRONT', agent, op.tx, op.ty, op.time, layout);
            } else if (type === RenderOpType.AURA) {
                if (!op.agent) continue;
                const frame = op.unitFrame;
                const groundY = frame ? frame.sortY - frame.drawY : op.y - op.ty;
                units.drawAura(rec.begin(out, BridgeSegment.AURA, frame ? frame.drawY : op.ty, groundY, op.y + op.sortBias, lights),
                    op.agent, op.tx, op.ty, op.time, layout);
            } else if (type === RenderOpType.VFX) {
                if (!op.particle || this.particleSkip?.(op.particle)) continue;
                RenderDispatcher.dispatch(rec.begin(out, BridgeSegment.VFX, NO_FLOOR, op.y - op.ty, op.y + op.sortBias, lights), op, layout, t);
            }
        }
        this.drape.flushRemaining(out, lights);
        if (rebuild) {
            this.invalidate();
            for (let i = 0; i < this.retained.count; i++) {
                const image = this.retained.at(i).image;
                if (this.sources.has(image)) continue;
                this.sources.add(image);
                vfxPartStore.retainSource(image);
            }
            this.valid = true;
        }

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
        seq.add(out, start, out.count);
        return out;
    }

    private captureRetained(rec: MaskRecorder, op: Readonly<RenderOp>, layout: HexLayout, t: number,
        out: BridgeFrame, lights: EventLightCandidates | null): void {
        const type = op.type;
        if (type === RenderOpType.TERRAIN) {
            const ctx = rec.begin(out, BridgeSegment.TILE_OVERLAY, NO_FLOOR, op.y - (op.ty - op.th), op.y + op.sortBias, lights);
            GridOverlays.drawOverlays(ctx, op.tx, op.ty, op.th, op.tsize, op.oStatus, op.oDanger, op.oLightCol, op.oLightInt,
                false, '', false, false, false, op.oHasUnit, op.tq, op.tr, op.time, layout);
        } else if (type === RenderOpType.OVERLAY) {
            const ctx = rec.begin(out, BridgeSegment.OVERLAY, NO_FLOOR, op.y - (op.ty - op.th), op.y + op.sortBias, lights);
            RenderDispatcher.dispatch(ctx, op, layout, t);
        } else if (type === RenderOpType.HAZARD) {
            if (!op.oHazard) return;
            const groundY = op.y - op.ty;
            const uprightY = op.y + op.sortBias;
            if (this.hazardMode === HazardDirectMode.ON) {
                // 直出：依此 op 位置寫到可沿用的紀錄（BridgeSequence 保留跨段先後）
                this.hazardEmitter.begin(out, groundY, uprightY, lights);
                HazardPainter.layout(this.hazardEmitter, op.tx, op.ty, op.oHazard, op.tq, op.tr, op.time, layout);
                return;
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
        } else if (type === RenderOpType.PROJECTILE) {
            RenderDispatcher.dispatch(rec.begin(out, BridgeSegment.PROJECTILE, NO_FLOOR, op.y - op.pVisY, op.y + op.sortBias, lights), op, layout, t);
        }
    }
}
