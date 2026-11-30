// ╔══════════════════════════════════════════════════════════╗
// ║  BridgeCapture — 畫家橋的記錄端（ADR 0038、0039）          ║
// ║  職責：讓現有的 painter 在記錄畫布上照原樣跑一次，把記到   ║
// ║        的每一筆貼圖與純色填色寫成 BridgeFrame 的紀錄       ║
// ║        （2D 世界座標、平面標記、所屬的段）。               ║
// ║  上游：RenderPipeline.bridgeInputs（這一幀排好的 op、單位  ║
// ║        快照、狀態零件層、單位的繪製入口）；記錄畫布是      ║
// ║        lighting/MaskRecorder（和舊打光通道的遮罩串流共用   ║
// ║        同一個改寫 context 的機制，不另寫一份）。           ║
// ║  下游：engine/render3d/bridge（只吃紀錄）。                ║
// ║  [ARCH] 這個檔只由新渲染器（延後載入）與工具 import：      ║
// ║  進入點不 import 它。                                      ║
// ║  [ARCH] 不畫的：地塊本體與地表細節、單位本體精靈與屍體     ║
// ║  精靈（3D 畫）、單位的影子貼圖（真的陰影取代）、殘影、     ║
// ║  剪影、貼地鋪設與懸空平面（DRAPE，第二階段）、AURA op 補   ║
// ║  畫的詠唱環前半（它屬於懸空平面）。                        ║
// ║  [ARCH] 不對齊裝置像素：記錄的座標是 op 的原始畫點         ║
// ║  （舊管線的 RenderDispatcher.snap 是為了 2D 的格線）。     ║
// ╚══════════════════════════════════════════════════════════╝

import type { HexLayout } from '../../../types';
import type { BridgeInputs } from '../RenderPipeline';
import type { BridgeFrame } from './BridgeFrame';

export class BridgeCapture {
    /**
     * 把這一幀橋要畫的東西記進 out（先 out.reset()），回 out。紀錄的順序＝舊管線的繪製順序
     * （RenderList 的順序，最後是狀態零件層）。只讀 inputs，不畫到任何看得見的畫布、不改任何遊戲或表現層狀態。
     * @param inputs RenderPipeline.bridgeInputs()：要在同一幀的 prepareWorld 之後呼叫
     * @param layout 這一幀的版面（engine.mapConfig.layout）
     * @param t 這一幀的戰鬥時間（和舊管線畫這一幀用的同一個值）
     */
    public capture(inputs: BridgeInputs, layout: HexLayout, t: number, out: BridgeFrame): BridgeFrame {
        void inputs;
        void layout;
        void t;
        void out;
        throw new Error('BridgeCapture: not implemented');
    }
}
