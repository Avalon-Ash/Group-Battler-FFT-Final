// ╔══════════════════════════════════════════════════════════╗
// ║ BridgeReuse — 危害、格子標示與投射物的跨幀簽章            ║
// ║ 上游 RenderPipeline / RenderList；下游 BridgeCapture。   ║
// ║ [ARCH] 比較 painter 讀到的值，包含逐格共享的填色優先序。  ║
// ╚══════════════════════════════════════════════════════════╝

import type { Hex } from '../../../types';
import type { Agent, GameEngine } from '../../game';
import { isDragPreview } from '../frame/UnitFrame';
import { getQualityTier } from '../RenderQuality';
import { groundPriority } from '../grid/GroundPriority';
import { RenderOpType, type RenderOp, type RenderOpsView } from '../RenderList';
import { vfxPartStore } from '../vfxparts/VFXPartStore';

export function isRetainedOp(op: Readonly<RenderOp>): boolean {
    switch (op.type) {
        case RenderOpType.TERRAIN:
            return op.z >= 0 && !!(op.oStatus || op.oDanger || op.oHasUnit || (op.oLightCol && op.oLightInt > 0));
        case RenderOpType.HAZARD:
            return !!op.oHazard;
        case RenderOpType.OVERLAY:
        case RenderOpType.PROJECTILE:
            return true;
        default:
            return false;
    }
}

export class BridgeReuse {
    private readonly values: unknown[] = [];
    private length = 0;
    private changed = true;

    public invalidate(): void {
        this.values.length = 0;
    }

    private read(value: unknown): void {
        const i = this.length++;
        if (!Object.is(this.values[i], value)) {
            this.values[i] = value;
            this.changed = true;
        }
    }

    /** true 表示可直接沿用。編輯、佈陣、暫停、轉場走保守的重建路徑。 */
    public update(engine: GameEngine, ops: RenderOpsView, time: number, hover: Hex | null,
        highlight: Agent | null, transitioning: boolean, zoom: number, crop: number | null, sourceScale: number): boolean {
        const previousLength = this.values.length;
        this.changed = false;
        this.length = 0;
        this.read(engine);
        this.read(engine.state.time.tick); this.read(time);
        this.read(engine.mapConfig); this.read(engine.mapConfig.layout);
        this.read(engine.mapVersion); this.read(engine.map); this.read(engine.map?.generation);
        this.read(engine.currentScene.textureType);
        this.read(engine.matchFlow?.phase);
        this.read(engine.matchFlow?.playHeroId);
        this.read(hover?.q); this.read(hover?.r); this.read(highlight?.id);
        this.read(engine.state.aim?.agentId); this.read(engine.state.aim?.slot);
        this.read(zoom); this.read(crop); this.read(sourceScale);
        this.read(getQualityTier()); this.read(vfxPartStore.sourceRevision());

        this.read(engine.agents.length);
        let dragging = false;
        for (const agent of engine.agents) {
            this.read(agent.id); this.read(agent.q); this.read(agent.r);
            this.read(agent.controller); this.read(agent.order);
            if (isDragPreview(agent)) dragging = true;
        }

        for (let i = 0; i < ops.count; i++) {
            const op = ops.ops[i];
            if (!isRetainedOp(op)) continue;
            this.read(op.type); this.read(op.time);
            this.read(op.y); this.read(op.z); this.read(op.tx); this.read(op.ty); this.read(op.th);
            this.read(op.sortBias);
            if (op.type === RenderOpType.PROJECTILE) {
                this.read(op.pVisX); this.read(op.pVisY); this.read(op.pLookKey); this.read(op.pTeam);
                this.read(op.pIsUlt); this.read(op.pAngle); this.read(op.pSpin); this.read(op.pSpeed);
                this.read(op.pTrail.length);
                for (const point of op.pTrail) { this.read(point.x); this.read(point.y); }
                continue;
            }
            this.read(op.tq); this.read(op.tr); this.read(op.tsize);
            this.read(groundPriority.flagsAt(op.tq, op.tr));
            this.read(groundPriority.castColorAt(op.tq, op.tr));
            if (op.type === RenderOpType.HAZARD) {
                const hazard = op.oHazard;
                this.read(hazard?.type); this.read(hazard?.duration);
                this.read(hazard?.centerQ); this.read(hazard?.centerR);
            } else if (op.type === RenderOpType.OVERLAY) {
                this.read(op.oRange); this.read(op.oRangeCol); this.read(op.oHover);
                this.read(op.oWarning); this.read(op.oLastStand);
            } else {
                this.read(op.oStatus); this.read(op.oHasUnit); this.read(op.oLightCol); this.read(op.oLightInt);
                const zone = op.oDanger;
                this.read(zone?.q); this.read(zone?.r); this.read(zone?.progress);
                this.read(zone?.radius); this.read(zone?.team);
            }
        }
        const sameLength = this.length === previousLength;
        this.values.length = this.length;
        return sameLength && !this.changed && engine.isRunning && engine.timeScale > 0 && !transitioning && !dragging;
    }
}
