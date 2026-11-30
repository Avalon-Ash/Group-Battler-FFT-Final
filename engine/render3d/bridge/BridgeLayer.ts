// ╔══════════════════════════════════════════════════════════╗
// ║  BridgeLayer — 畫家橋在 3D 場景裡的那一層（ADR 0039）      ║
// ║  職責：每幀把 BridgeFrame 畫成有深度的四邊形：一個 Mesh、  ║
// ║        一份 BridgeGeometry；每一段（run）是幾何的一個      ║
// ║        group，配一個材質（那一段的貼圖、混合、裁切）。     ║
// ║  上游：Render3D 每幀呼叫 sync（紀錄來自 BridgeCapture）。  ║
// ║  [ARCH] 先後（K3）：所有段都是透明物、做深度測試、不寫     ║
// ║  深度；彼此的先後＝段的順序＝紀錄的順序（同一個 Mesh 的    ║
// ║  group 照加入的順序畫）。不透明的地塊與單位先畫。          ║
// ║  [ARCH] 混合（來源圖是預乘 alpha 的）：                    ║
// ║    OVER   來源 × 1 ＋ 目的 ×（1 − 來源 alpha）             ║
// ║    ADD    來源 × 1 ＋ 目的 × 1（顏色再乘 ADD_GAIN）        ║
// ║    SCREEN 來源 × 1 ＋ 目的 ×（1 − 來源色）                 ║
// ║  [ARCH] 裁切：那一段的半平面（2D 世界 px）當 uniform，     ║
// ║  片段著色器用頂點帶的 2D 世界座標算，邊上做一個像素寬的    ║
// ║  反鋸齒；沒有裁切的段不算。                                ║
// ║  [ARCH] 不受光、不吃霧、不做色調映射（後製那一級做）；     ║
// ║  輸出是線性色，進 HDR 場景緩衝。                           ║
// ║  [ARCH] 材質與 group 重用：每幀不建立新的材質或陣列，      ║
// ║  段數超過以前的最大值才多建。                              ║
// ╚══════════════════════════════════════════════════════════╝

import { Group, type Mesh } from 'three';
import type { BridgeFrame } from '../../renderers/bridge/BridgeFrame';
import type { BridgeTextures } from './BridgeTextures';

/** 探針（window.__R3D__.info().bridge）與測試讀的統計；每次 sync 重算 */
export interface BridgeLayerInfo {
    /** 這一幀畫了幾筆四邊形、幾段（＝幾次繪製） */
    quads: number;
    runs: number;
    /** 記不下來的（照抄 BridgeFrame.stats；不是 0 就是畫面上少了東西） */
    nonBlit: number;
    badClip: number;
    badBlend: number;
    badState: number;
}

export class BridgeLayer {
    /** 掛進場景的群組 */
    public readonly group = new Group();

    constructor(textures: BridgeTextures) {
        void textures;
        throw new Error('BridgeLayer: not implemented');
    }

    /** 那一個 Mesh（geometry 是 BridgeGeometry 的、material 是材質陣列；測試與探針讀） */
    public get mesh(): Mesh {
        throw new Error('BridgeLayer: not implemented');
    }

    /**
     * 照這一幀的紀錄更新場景：textures.beginFrame → 幾何 build → 每一段一個 group 與材質
     * （材質的貼圖＝textures.get(那一段的來源圖)）→ textures.endFrame。沒有紀錄時什麼都不畫（mesh.visible false）。
     */
    public sync(frame: BridgeFrame): void {
        void frame;
        throw new Error('BridgeLayer: not implemented');
    }

    public info(): BridgeLayerInfo {
        throw new Error('BridgeLayer: not implemented');
    }

    /** 釋放幾何與材質（貼圖屬於 BridgeTextures） */
    public dispose(): void {
        throw new Error('BridgeLayer: not implemented');
    }
}
