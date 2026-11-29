// ╔══════════════════════════════════════════════════════════╗
// ║  UnitLayer — 新渲染器的單位場景層（開案書 §5.1 第 3 步）   ║
// ║  職責：每個看得到的 UNIT／CORPSE op 一隻模型：照           ║
// ║        computeUnitPose 擺位置、面向、動作、不透明度與      ║
// ║        受擊閃白；單位不在這一幀的 op 裡就從場景拿掉。      ║
// ║  上游：RenderPipeline.worldOps（和舊管線同一批 op，        ║
// ║        op.unitFrame 是這一幀的 UnitFrame、op.time 是戰鬥   ║
// ║        時間）；模型來源是 UnitModelSource。                ║
// ║  [ARCH] 位置只經 WorldSpace.fromUnitFrame（RenderSpec §15  ║
// ║  「單位」），本檔不換算座標、不查地形高度。                ║
// ║  [ARCH] 動作由狀態導出：每幀把 clip 的時間直接設成         ║
// ║  pose 給的值再求值，不用 mixer 累加 dt、不做交叉淡入       ║
// ║  （暫停、倍速、seek、回放才對得上）。                      ║
// ║  [ARCH] 只讀不寫 Agent 與 UnitFrame。                      ║
// ╚══════════════════════════════════════════════════════════╝

import { Group, type Object3D } from 'three';
import type { Agent } from '../../../game';
import type { RenderOpsView } from '../../../renderers/RenderList';
import type { UnitModelSource } from './UnitModelSource';

/** 探針（window.__R3D__.info().units）與測試讀的統計；每次 sync 重算 */
export interface UnitLayerInfo {
    /** 這一幀的 UNIT＋CORPSE op 數 */
    ops: number;
    /** 場景裡畫了幾隻 */
    drawn: number;
    /** 模型還沒載好、這一幀沒畫的隻數 */
    pending: number;
    /** pose.visible 是 false、不畫的隻數（放逐中、屍體淡完） */
    hidden: number;
    /** 要的體型沒有匯出檔、退回別的體型的隻數（畫了的才算） */
    bodyFallback: number;
    /** 陣營外觀要換色相但模型沒換的隻數（畫了的才算） */
    hueIgnored: number;
    /** 每隻的網格數（畫了的平均；合併成功是 1；沒有單位時是 0） */
    meshesPerUnit: number;
    /** 合併時沒併成功的零件總數（畫了的加總；0 才是每隻一個 draw call） */
    keptParts: number;
}

export class UnitLayer {
    /** 掛進場景的群組；底下每隻單位一個根（rootOf 回傳的那個） */
    public readonly group = new Group();

    constructor(source: UnitModelSource) {
        void source;
        throw new Error('UnitLayer: not implemented');
    }

    /** 這一幀畫了幾隻（＝info().drawn） */
    public get drawn(): number {
        throw new Error('UnitLayer: not implemented');
    }

    /** 照這一幀的 op 更新場景：逐一讀 UNIT／CORPSE op（op.unitFrame、op.time），其餘型別跳過 */
    public sync(frame: RenderOpsView): void {
        void frame;
        throw new Error('UnitLayer: not implemented');
    }

    public info(): UnitLayerInfo {
        throw new Error('UnitLayer: not implemented');
    }

    /** 這隻單位在場景裡的根（position＝腳底、rotation.y＝面向、scale＝等比縮放）；這一幀沒畫就是 null */
    public rootOf(agent: Agent): Object3D | null {
        void agent;
        throw new Error('UnitLayer: not implemented');
    }

    /** 逐一走過這一幀畫了的單位（探針把每隻的腳底投到畫布上用） */
    public forEach(visit: (agent: Agent, root: Object3D) => void): void {
        void visit;
        throw new Error('UnitLayer: not implemented');
    }

    /** 拿掉所有單位、釋放每隻自己的材質（原型的幾何與貼圖屬於來源，不在這裡釋放） */
    public dispose(): void {
        throw new Error('UnitLayer: not implemented');
    }
}
