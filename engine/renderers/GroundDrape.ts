// ╔══════════════════════════════════════════════════════════╗
// ║  GroundDrape — 貼地鋪設的登記表（FFT 風格：法陣鋪在每格頂面）║
// ║  職責：本幀的大型平貼特效（法陣、震波、施法預警、詠唱環）  ║
// ║        不進 RenderList 排序，登記在這裡；BridgeDrape 讀它，║
// ║        把每個成員記成貼合各格頂面的四邊形。這裡不畫也不    ║
// ║        裁切。                                              ║
// ║  上游：VFXRenderer（粒子）、UnitRenderSystem（施法 AOE     ║
// ║        預警、詠唱環）每幀登記；RenderPipeline 每幀 begin。 ║
// ║  [ARCH] 規則見 engine/renderers/RenderSpec.ts §2、§9：鋪設 ║
// ║  特效不是排序 op，所以沒有「單位站在法陣上」的排序環。     ║
// ║  除了粒子，也接受「繪製函式＋單位」；函式是靜態參考，      ║
// ║  不每幀配置閉包。登記項池化重用。                          ║
// ║  懸空平面（planeZ，詠唱環）：不貼頂面，是固定高度的水平面。║
// ╚══════════════════════════════════════════════════════════╝

import type { Particle } from "../presentation/vfx/state";
import type { HexLayout } from "../../types";
import { ParticleRenderer } from "../presentation/vfx/renderers/ParticleRenderer";
import { GROUND_DRAPE, ISO_SCALE_Y } from "../../constants";
import type { RenderOp } from "./RenderList";
import type { Agent } from "../core/Agent";

/** 以單位為參數、畫在原點（特效中心＝地平面）的貼地繪製函式。必須是靜態函式參考（不每幀建立閉包）。 */
export type DrapePainter = (ctx: CanvasRenderingContext2D, agent: Agent, battleTime: number, layout: HexLayout) => void;

/** 單一成員的唯讀資料（由 readMember 填進呼叫端暫存，每幀零配置） */
export interface DrapeMemberInfo {
    /** 特效中心的世界 X（螢幕 X） */
    x: number;
    /** 特效中心的足跡 Y（含轉場位移，不含高度與漂浮） */
    footY: number;
    /** NaN＝貼頂面；有限數＝懸空平面的繪製用高度 */
    planeZ: number;
    /** 懸空平面：施法者腳下格 */
    ownQ: number;
    ownR: number;
    blend: GlobalCompositeOperation;
}

interface DrapeEntry extends DrapeMemberInfo {
    p: Particle | null;
    /** 非粒子的鋪設來源（與 p 擇一） */
    painter: DrapePainter | null;
    painterAgent: Agent | null;
    /** 未投影的涵蓋半徑（已乘 REACH_MARGIN）：判斷哪些格被蓋到；懸空平面不逐格判斷，是 0 */
    reach: number;
    progress: number;
}

function createEntry(): DrapeEntry {
    return {
        p: null, painter: null, painterAgent: null, x: 0, footY: 0, planeZ: NaN, ownQ: 0, ownR: 0,
        blend: GROUND_DRAPE.PAINTER_BLEND, reach: 0, progress: 0,
    };
}

export class GroundDrapeLayer {
    private readonly entries: DrapeEntry[] = [];
    private count = 0;

    /** 每幀提交之前呼叫一次 */
    public begin(): void {
        this.count = 0;
    }

    public get size(): number { return this.count; }

    /** 讀第 index 個成員的資料（填進呼叫端暫存 out，不配置）；超出範圍回傳 false */
    public readMember(index: number, out: DrapeMemberInfo): boolean {
        if (index < 0 || index >= this.count) return false;
        const e = this.entries[index];
        out.x = e.x;
        out.footY = e.footY;
        out.planeZ = e.planeZ;
        out.ownQ = e.ownQ;
        out.ownR = e.ownR;
        out.blend = e.blend;
        return true;
    }

    /** 第 index 個成員是否蓋到這一格 */
    public coversTile(index: number, op: RenderOp): boolean {
        if (index < 0 || index >= this.count) return false;
        const e = this.entries[index];
        const dx = op.tx - e.x;
        const dy = (op.y - e.footY) / ISO_SCALE_Y;
        const reach = e.reach + op.tsize;
        return dx * dx + dy * dy <= reach * reach;
    }

    /** 把第 index 個成員畫在給定的 ctx 原點（原點＝成員中心） */
    public paintEntry(index: number, ctx: CanvasRenderingContext2D, layout: HexLayout, battleTime: number): void {
        if (index < 0 || index >= this.count) return;
        const e = this.entries[index];
        if (e.p) ParticleRenderer.drawSingleParticle(ctx, e.p, 0, 0, e.progress, layout, battleTime);
        else if (e.painter && e.painterAgent) e.painter(ctx, e.painterAgent, battleTime, layout);
    }

    /** 貼頂面的粒子 */
    public add(p: Particle, x: number, footY: number, halfW: number, progress: number): void {
        const e = this.next(x, footY);
        e.p = p;
        e.blend = p.blendMode || GROUND_DRAPE.PAINTER_BLEND;
        e.reach = halfW * GROUND_DRAPE.REACH_MARGIN;
        e.progress = progress;
    }

    /** 非粒子的貼地繪製（例：施法 AOE 預警）。painter 在原點畫出整個圖形。 */
    public addPainted(painter: DrapePainter, agent: Agent, x: number, footY: number, halfW: number): void {
        const e = this.next(x, footY);
        e.painter = painter;
        e.painterAgent = agent;
        e.reach = halfW * GROUND_DRAPE.REACH_MARGIN;
    }

    /**
     * 懸空平面（例：腰部高度的詠唱環）。planeZ＝平面的繪製用高度（已含施法者那格的漂浮位移）；
     * ownQ／ownR＝施法者腳下格：整個平面在那一格的 TERRAIN op 記一次。
     */
    public addPlane(painter: DrapePainter, agent: Agent, x: number, footY: number, planeZ: number, ownQ: number, ownR: number): void {
        const e = this.next(x, footY);
        e.painter = painter;
        e.painterAgent = agent;
        e.blend = GROUND_DRAPE.PLANE_BLEND;
        e.planeZ = planeZ;
        e.ownQ = ownQ;
        e.ownR = ownR;
    }

    /** 取下一個登記項並重設成預設值（貼頂面、沒有來源） */
    private next(x: number, footY: number): DrapeEntry {
        const e = this.entries[this.count] ??= createEntry();
        this.count++;
        e.p = null;
        e.painter = null;
        e.painterAgent = null;
        e.x = x;
        e.footY = footY;
        e.planeZ = NaN;
        e.ownQ = 0;
        e.ownR = 0;
        e.blend = GROUND_DRAPE.PAINTER_BLEND;
        e.reach = 0;
        e.progress = 0;
        return e;
    }
}
