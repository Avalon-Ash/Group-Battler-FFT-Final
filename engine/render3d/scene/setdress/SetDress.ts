// ╔══════════════════════════════════════════════════════════╗
// ║  SetDress — S4 島緣佈景（主地標）的場景位置               ║
// ║  職責：把 setDressPlan 算的擺位換成場景位置、朝向、大小， ║
// ║        交給 ObstacleLayer 當額外的 instance 畫。           ║
// ║  上游：setDressPlan（擺位）、R3D_SETDRESS（拼法與開關）。  ║
// ║  [ARCH] 座標協議 RenderSpec §15「島緣佈景」：位置只經      ║
// ║  WorldSpace.fromUnprojected；不讀任何 op、不跟地塊升降。   ║
// ║  [ARCH] 地圖重建（map.generation）或換地形才重算；縮圈時   ║
// ║  回同一份陣列，佈景不動。?setdress=0 回空陣列。            ║
// ║  [ARCH] 本檔不持有模型、材質或網格：畫在 ObstacleLayer     ║
// ║  （同一批模型檔、同一支著色器，不加繪製次數）。            ║
// ╚══════════════════════════════════════════════════════════╝

import { Color, Quaternion, Vector3 } from 'three';
import { R3D_SETDRESS } from '../../../../constants/render3d';
import type { TerrainAmbienceBiome } from '../../../../types';
import type { MapSystem } from '../../../systems/map';
import type { MapConfig } from '../../../utils';
import { WorldSpace } from '../../WorldSpace';
import type { ObstacleExtra } from '../obstacles/ObstacleLayer';
import { captureSetDressSite, planSetDress, type SetDressMap } from './setDressPlan';

type SetDressSource = SetDressMap & Pick<MapSystem, 'generation'>;

const NONE: readonly ObstacleExtra[] = [];
const UP = new Vector3(0, 1, 0);
const ALONG = new Vector3(1, 0, 0);

export class SetDress {
    private readonly enabled: boolean;
    private extras: readonly ObstacleExtra[] = NONE;
    private map: SetDressSource | null = null;
    private generation = -1;
    private biome: TerrainAmbienceBiome | null = null;

    constructor(search: string) {
        this.enabled = new URLSearchParams(search).get(R3D_SETDRESS.QUERY_KEY) !== '0';
    }

    /** 這張圖的佈景（地圖重建或換地形才重算；其餘回同一份） */
    public sync(biome: TerrainAmbienceBiome, map: SetDressSource, mapConfig: MapConfig): readonly ObstacleExtra[] {
        if (!this.enabled) return NONE;
        if (this.map === map && this.generation === map.generation && this.biome === biome) return this.extras;
        this.map = map;
        this.generation = map.generation;
        this.biome = biome;
        const site = captureSetDressSite(map, mapConfig);
        if (!site) {
            this.extras = NONE;
            return NONE;
        }
        const yaw = new Quaternion();
        const tone = new Color();
        const turn = new Quaternion();
        this.extras = planSetDress(biome, site).placed.map(({ piece, x, y, heightPx }): ObstacleExtra => {
            // 模型的 x 軸＝畫面的左右，再繞直立軸轉 piece.turn；歪與顛倒都繞左右那個軸
            yaw.setFromAxisAngle(UP, piece.turn ?? 0);
            turn.setFromAxisAngle(ALONG, (piece.flip ? Math.PI : 0) + (piece.lean ?? 0));
            return {
                shape: { file: piece.file, heightPx: piece.h, color: tone.setHex(piece.color).multiplyScalar(R3D_SETDRESS.TONE).getHex() },
                position: WorldSpace.fromUnprojected(x, y, heightPx, new Vector3()),
                rotation: yaw.clone().multiply(turn),
                height: WorldSpace.heightLength(piece.h),
                half: piece.half ? [WorldSpace.groundLength(piece.half[0]), WorldSpace.groundLength(piece.half[1])] : null,
            };
        });
        return this.extras;
    }
}
