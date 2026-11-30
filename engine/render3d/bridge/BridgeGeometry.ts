// ╔══════════════════════════════════════════════════════════╗
// ║  BridgeGeometry — 畫家橋：一幀的紀錄 → 頂點（ADR 0039）    ║
// ║  職責：把 BridgeFrame 的每一筆四邊形寫進一個動態的         ║
// ║        BufferGeometry（每筆 4 個頂點、6 個索引），並把     ║
// ║        連續而且來源圖、混合、裁切都相同的切成一段（run）： ║
// ║        一段一次繪製，段的順序＝紀錄的順序。                ║
// ║  上游：engine/renderers/bridge/BridgeFrame（純資料）。     ║
// ║  [ARCH] 座標只經 WorldSpace：貼地的角＝fromGroundPlane     ║
// ║  （高度＝planeY＋R3D_BRIDGE.GROUND_LIFT_PX）；直立的角＝   ║
// ║  fromUprightPlane（地面線＝planeY，推移照段：見            ║
// ║  uprightNudgePx）。本檔不自己換算。                        ║
// ║  [ARCH] 不碰 2D context、不 import painter；不建立也不上傳 ║
// ║  貼圖（那是 BridgeTextures）。node 測試直接跑。            ║
// ╚══════════════════════════════════════════════════════════╝

import { BufferGeometry } from 'three';
import type { BridgeBlendKind, BridgeFrame, BridgeSegmentKind } from '../../renderers/bridge/BridgeFrame';

/** 一段：quads[start .. start＋count) 用同一張來源圖、同一種混合、同一個裁切狀態 */
export interface BridgeRun {
    start: number;
    count: number;
    image: CanvasImageSource;
    blend: BridgeBlendKind;
    /** BridgeFrame 的裁切狀態序號；NO_BRIDGE_CLIP＝沒有 */
    clip: number;
}

/**
 * 直立的四邊形照所屬的段沿地面推多少（未投影的世界像素，往鏡頭為正）：
 * 單位身上的前層（UNIT_ATTACH、CORE_FRONT、STATUS、AURA）與特效（VFX）＝＋R3D_BRIDGE.UNIT_DEPTH_PX；
 * CORE_BEHIND＝−R3D_BRIDGE.UNIT_DEPTH_PX；其餘（OBSTACLE、PROJECTILE、HAZARD…）＝0。
 */
export function uprightNudgePx(segment: BridgeSegmentKind): number {
    void segment;
    throw new Error('uprightNudgePx: not implemented');
}

export class BridgeGeometry {
    /**
     * 頂點屬性（每個頂點）：position（3，場景座標）、uv（2）、color（4：r、g、b、不透明度）、world（2：2D 世界座標，
     * 著色器用它算裁切）。索引：每筆 0-1-2、0-2-3；頂點順序：(u,v)＝(0,0)、(1,0)、(1,1)、(0,1)。
     * uv：來源圖左上角是 (0,0)（貼圖不翻轉）：(sx ÷ 圖寬, sy ÷ 圖高) 起、(sw ÷ 圖寬, sh ÷ 圖高) 寬高。
     * 圖的寬高：圖片用 naturalWidth／naturalHeight，其餘用 width／height。
     */
    public readonly geometry = new BufferGeometry();

    /** 這一幀寫了幾筆四邊形 */
    public get quadCount(): number {
        throw new Error('BridgeGeometry: not implemented');
    }

    /** 這一幀有幾段（runAt(0..runCount−1)） */
    public get runCount(): number {
        throw new Error('BridgeGeometry: not implemented');
    }

    public runAt(i: number): BridgeRun {
        void i;
        throw new Error('BridgeGeometry: not implemented');
    }

    /**
     * 把這一幀的紀錄寫進頂點緩衝並切段。容量不夠時以 R3D_BRIDGE.CAPACITY_STEP 為單位長大（換新的屬性陣列）；
     * 夠的時候原地覆寫、只標 needsUpdate，不配置。寫完 geometry 的 drawRange＝這一幀的索引數。
     */
    public build(frame: BridgeFrame): void {
        void frame;
        throw new Error('BridgeGeometry: not implemented');
    }

    public dispose(): void {
        this.geometry.dispose();
    }
}
