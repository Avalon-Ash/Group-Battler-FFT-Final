// ╔══════════════════════════════════════════════════════════╗
// ║  StatusOrchestrator — 單位狀態特效渲染分發                  ║
// ║  職責：分發六角零件版狀態層（StatusPartPainter，表在        ║
// ║        data/vfx/status_parts.ts）與護盾球（ShieldPainter），  ║
// ║  上游：RenderPipeline（UnitFrameStore）、                    ║
// ║        bridge/BridgeCapture（逐單位呼叫 drawUnit，ADR 0039）。║
// ║  [ARCH] 座標一律讀 UnitFrame（RenderSpec §3、§4），本檔不取  ║
// ║  地形高度。                                                  ║
// ╚══════════════════════════════════════════════════════════╝

import { ShieldPainter } from "./painters/ShieldPainter";
import { StatusPartPainter } from "./painters/StatusPartPainter";
import { UnitFrameStore, type UnitFrame } from "../frame/UnitFrame";
import { HexLayout } from "../../../types";
import { unitFallProgress } from "../../../data/units/appearance/fallMotion";

export class StatusOrchestrator {
    public draw(
        ctx: CanvasRenderingContext2D,
        frames: UnitFrameStore,
        globalTime: number,
        layout: HexLayout = 'FLAT',
        isTileValid?: (q: number, r: number) => boolean
    ) {
        const list = frames.list;
        for (let i = 0; i < list.length; i++) {
            this.drawUnit(ctx, list[i], globalTime, layout, isTileValid);
        }
    }

    /** 畫單一單位的狀態零件層與護盾（draw 與畫家橋共用） */
    public drawUnit(
        ctx: CanvasRenderingContext2D,
        frame: UnitFrame,
        globalTime: number,
        layout: HexLayout = 'FLAT',
        isTileValid?: (q: number, r: number) => boolean
    ): void {
        const agent = frame.agent;
        // 跳過已徹底消失、已死亡或出界的單位
        if (agent.hp <= 0 || agent.fullyDead || agent.outOfBounds) return;
        // 墜落中（縮圈塌陷）不畫狀態與護盾：本體翻滾淡出時它們不該留在原處
        if (unitFallProgress(agent.physics.z) > 0) return;

        // 已被放逐且地塊已消失的單位不繪製狀態
        if (agent.banished && isTileValid && !isTileValid(agent.q, agent.r)) return;

        // 1. 零件版狀態層（腳下 → 投影中心 → 頭頂；放逐中只留放逐／凝滯與腳下層）
        StatusPartPainter.draw(ctx, frame, globalTime, layout);

        // 2. 護盾：貼合頭頂高度的能量球，跟隨 bodyCenterY；放逐中不畫
        if (!agent.banished) {
            ShieldPainter.draw(ctx, agent, frame.footX, frame.bodyCenterY, globalTime);
        }
    }
}
