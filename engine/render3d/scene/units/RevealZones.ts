// ╔══════════════════════════════════════════════════════════╗
// ║  RevealZones — 障礙物局部淡出的範圍（單位的頭與肩）        ║
// ║  職責：每幀收集最多 R3D_UNIT.REVEAL_MAX_ZONES 隻單位的      ║
// ║        頭肩橢圓（2D 世界座標）與腳下的地面線，交給橋的      ║
// ║        著色器：障礙物的片段落在橢圓內、而且地面線比單位    ║
// ║        更靠鏡頭（擋在單位前面）時淡出。                    ║
// ║  上游：UnitLayer.sync 逐隻 add（橢圓取自 UnitFrame 與頭頂   ║
// ║        高度 projectionHeadHeight）；下游：BridgeLayer 把    ║
// ║        兩個陣列直接當 uniform。                            ║
// ║  [ARCH] 「誰擋住誰」在這裡不判：只給單位的地面線（場景 Z，  ║
// ║  ＝腳點 Y ÷ ISO_SCALE_Y）；障礙物直立面的地面線就是它的    ║
// ║  場景 Z，兩條線的先後就是深度測試的先後（RenderSpec §15）。 ║
// ║  [ARCH] 超過上限時留離畫面中心近的；全部是預先配置的陣列，  ║
// ║  每幀不配置。                                              ║
// ╚══════════════════════════════════════════════════════════╝

import { Vector4 } from 'three';
import { R3D_BRIDGE, R3D_UNIT } from '../../../../constants/render3d';
import { WorldSpace } from '../../WorldSpace';

/** 淡出到最低時障礙物的不透明度倍數：低於 OBSTACLE_ALPHA_CUT（R3D_BRIDGE），所以中心整個丟掉、深度與模板讓出來。精靈（BridgeLayer）與真模型（ObstacleLayer）共用 */
export const REVEAL_MIN_OPACITY = R3D_BRIDGE.OBSTACLE_ALPHA_CUT * R3D_UNIT.REVEAL_MIN_OF_CUT;
/** 障礙物要比單位的地面線近多少才算擋在它前面（場景單位）：一個身體的厚度，同單位身上前層往前推的距離 */
export const REVEAL_FRONT_MARGIN = WorldSpace.groundLength(R3D_BRIDGE.UNIT_DEPTH_PX);

/** UnitLayer.sync 的淡出輸入：收集到的範圍，以及畫面中心（2D 世界座標，超過上限時取近的） */
export interface RevealInput {
    readonly zones: RevealZones;
    /** Render3D 每幀把鏡頭中心寫進來（同一個物件重用） */
    centerX: number;
    centerY: number;
}

export class RevealZones {
    /** 這一幀有幾個範圍 */
    public count = 0;
    /** 每個範圍：x、y＝橢圓中心（2D 世界座標），z、w＝半寬、半高（世界像素） */
    public readonly ellipses: Vector4[] = [];
    /** 每個範圍的單位腳下的地面線（場景 Z） */
    public readonly groundZ: number[] = [];
    private readonly distance: number[] = [];

    constructor() {
        for (let i = 0; i < R3D_UNIT.REVEAL_MAX_ZONES; i++) {
            this.ellipses.push(new Vector4());
            this.groundZ.push(0);
            this.distance.push(0);
        }
    }

    /** 新的一幀開始（清空） */
    public begin(): void {
        this.count = 0;
    }

    /** 加一個範圍；滿了就比距離，比最遠的那個近才換掉它 */
    public add(x: number, y: number, radiusX: number, radiusY: number, groundZ: number, centerX: number, centerY: number): void {
        const distance = Math.hypot(x - centerX, y - centerY);
        let slot = this.count;
        if (slot >= R3D_UNIT.REVEAL_MAX_ZONES) {
            slot = 0;
            for (let i = 1; i < this.count; i++) {
                if (this.distance[i] > this.distance[slot]) slot = i;
            }
            if (distance >= this.distance[slot]) return;
        } else {
            this.count++;
        }
        this.ellipses[slot].set(x, y, radiusX, radiusY);
        this.groundZ[slot] = groundZ;
        this.distance[slot] = distance;
    }
}
