// ╔══════════════════════════════════════════════════════════╗
// ║  SetDress — S4 島緣佈景（主地標與落瀑）的場景位置         ║
// ║  職責：把 setDressPlan 算的擺位換成場景位置、朝向、大小， ║
// ║        交給 ObstacleLayer 當額外的 instance 畫。           ║
// ║  上游：setDressPlan（擺位）、R3D_SETDRESS（拼法與開關）。  ║
// ║  [ARCH] 座標協議 RenderSpec §15「島緣佈景」：位置只經      ║
// ║  WorldSpace.fromUnprojected；不讀任何 op、不跟地塊升降。   ║
// ║  [ARCH] 地圖重建（map.generation）或換地形才重算；縮圈時   ║
// ║  回同一份陣列，佈景不動。?setdress=0 回空陣列。            ║
// ║  [ARCH] 畫面直立或橫向（placement）變了也重算（ADR 0047）。║
// ║  [ARCH] 落瀑的沙條是同一份陣列尾端的幾個 instance：每幀    ║
// ║  只改它們的位置與大小（setDressPlan.fallStreak，吃畫面時   ║
// ║  間，暫停時照流），不換陣列、不留跨幀狀態。                ║
// ║  [ARCH] 換場長出（GROW_S）：重算後每幀把靜態那幾塊的高度與 ║
// ║  半寬從原大小乘緩出係數，長完就不再改；同一份陣列。        ║
// ║  長之前等這張圖每一塊的模型都載好或失敗（ready，由組裝層   ║
// ║  傳 ObstacleLayer.isSettled）：等的時候全部高度 0，不會先到 ║
// ║  的長完、晚到的（換地形才載的 TreeGen 樹）突然冒出來。     ║
// ║  [ARCH] 本檔不持有模型、材質或網格：畫在 ObstacleLayer     ║
// ║  （同一批模型檔、同一支著色器，不加繪製次數）。            ║
// ╚══════════════════════════════════════════════════════════╝

import { Color, Quaternion, Vector3 } from 'three';
import { R3D_SETDRESS } from '../../../../constants/render3d';
import type { TerrainAmbienceBiome } from '../../../../types';
import type { MapSystem } from '../../../systems/map';
import type { MapConfig } from '../../../utils';
import { WorldSpace } from '../../WorldSpace';
import type { R3dObstacleShape } from '../../../../constants/render3d';
import type { ObstacleExtra } from '../obstacles/ObstacleLayer';
import { captureSetDressSite, fallStreak, planSetDress, type FallStreak, type SetDressFall, type SetDressMap, type SetDressPlacement } from './setDressPlan';

type SetDressSource = SetDressMap & Pick<MapSystem, 'generation'>;
/** 每幀會改位置與大小的 instance（落瀑的沙條） */
type MovingExtra = ObstacleExtra & { half: [number, number] };
/** 換場時長出來的 instance：原大小記在 rest */
type GrowingExtra = ObstacleExtra & { half: [number, number] | null; rest: { height: number; half: [number, number] | null } };

const NONE: readonly ObstacleExtra[] = [];
const UP = new Vector3(0, 1, 0);
const ALONG = new Vector3(1, 0, 0);
const UPRIGHT = new Quaternion();
const UPSIDE_DOWN = new Quaternion().setFromAxisAngle(ALONG, Math.PI);
const ALWAYS_READY = (): boolean => true;

export class SetDress {
    private readonly enabled: boolean;
    private extras: readonly ObstacleExtra[] = NONE;
    private map: SetDressSource | null = null;
    private generation = -1;
    private biome: TerrainAmbienceBiome | null = null;
    private placement: SetDressPlacement | null = null;
    private fall: SetDressFall | null = null;
    private streaks: MovingExtra[] = [];
    private growing: GrowingExtra[] = [];
    /** 開始長的畫面時間；null＝重算後還沒過第一幀，NaN＝長完了 */
    private growFrom: number | null = null;
    /** 開始等模型的畫面時間（重算後第一幀記下；null＝還沒開始等） */
    private waitFrom: number | null = null;
    private readonly streak: FallStreak = { aside: 0, top: 0, bottom: 0, width: 1 };
    private readonly tone = new Color();

    constructor(search: string) {
        this.enabled = new URLSearchParams(search).get(R3D_SETDRESS.QUERY_KEY) !== '0';
    }

    /**
     * 這張圖的佈景（地圖重建、換地形、畫面直立橫向互換才重算；其餘回同一份，只更新落瀑的沙條）。
     * @param ready 這個造形的模型載完了沒（成功或失敗都算；沒載的順手要來）：全部 true 才開始長出
     */
    public sync(biome: TerrainAmbienceBiome, map: SetDressSource, mapConfig: MapConfig, placement: SetDressPlacement = 'BACK_SIDE', timeSec = 0, ready: (shape: R3dObstacleShape) => boolean = ALWAYS_READY): readonly ObstacleExtra[] {
        if (!this.enabled) return NONE;
        if (this.map !== map || this.generation !== map.generation || this.biome !== biome || this.placement !== placement) {
            this.map = map;
            this.generation = map.generation;
            this.biome = biome;
            this.placement = placement;
            this.rebuild(biome, map, mapConfig, placement);
        }
        this.flow(timeSec);
        this.grow(timeSec, ready);
        return this.extras;
    }

    private toned(color: number): number {
        return this.tone.setHex(color).multiplyScalar(R3D_SETDRESS.TONE).getHex();
    }

    private rebuild(biome: TerrainAmbienceBiome, map: SetDressSource, mapConfig: MapConfig, placement: SetDressPlacement): void {
        this.fall = null;
        this.streaks = [];
        this.growing = [];
        this.growFrom = null;
        this.waitFrom = null;
        const site = captureSetDressSite(map, mapConfig);
        if (!site) {
            this.extras = NONE;
            return;
        }
        const plan = planSetDress(biome, site, placement);
        const yaw = new Quaternion();
        const turn = new Quaternion();
        const extras: ObstacleExtra[] = plan.placed.map(({ piece, x, y, heightPx }): GrowingExtra => {
            // 模型的 x 軸＝畫面的左右，再繞直立軸轉 piece.turn；歪與顛倒都繞左右那個軸
            yaw.setFromAxisAngle(UP, piece.turn ?? 0);
            turn.setFromAxisAngle(ALONG, (piece.flip ? Math.PI : 0) + (piece.lean ?? 0));
            const height = WorldSpace.heightLength(piece.h);
            const half: [number, number] | null = piece.half ? [WorldSpace.groundLength(piece.half[0]), WorldSpace.groundLength(piece.half[1])] : null;
            const growing: GrowingExtra = {
                shape: { file: piece.file, heightPx: piece.h, color: this.toned(piece.color), ...(piece.paint ? { paint: true as const } : {}), ...(piece.baked ? { baked: true as const } : {}) },
                position: WorldSpace.fromUnprojected(x, y, heightPx, new Vector3()),
                rotation: yaw.clone().multiply(turn),
                height,
                half: half ? [half[0], half[1]] : null,
                rest: { height, half },
            };
            this.growing.push(growing);
            return growing;
        });
        const fall = plan.fall;
        if (fall) {
            const { spec } = fall;
            // 源頭的沙堆、往下收尖的芯（倒過來的尖岩，頂在源頭）
            extras.push({
                shape: { file: spec.mound.file, heightPx: spec.mound.h, color: this.toned(spec.mound.color) },
                position: WorldSpace.fromUnprojected(fall.x, fall.y, fall.heightPx, new Vector3()),
                rotation: UPRIGHT,
                height: WorldSpace.heightLength(spec.mound.h),
                half: [WorldSpace.groundLength(spec.mound.half[0]), WorldSpace.groundLength(spec.mound.half[1])],
            }, {
                shape: { file: spec.core.file, heightPx: spec.LENGTH_PX, color: this.toned(spec.core.color) },
                position: WorldSpace.fromUnprojected(fall.x, fall.y, fall.heightPx, new Vector3()),
                rotation: UPSIDE_DOWN,
                height: WorldSpace.heightLength(spec.LENGTH_PX),
                half: [WorldSpace.groundLength(spec.core.half[0]), WorldSpace.groundLength(spec.core.half[1])],
            });
            const shape = { file: spec.streak.file, heightPx: spec.STREAK_PX[1], color: this.toned(spec.streak.color) };
            for (let i = 0; i < spec.STREAKS; i++) {
                const moving: MovingExtra = { shape, position: new Vector3(), rotation: UPRIGHT, height: 0, half: [0, 0] };
                this.streaks.push(moving);
                extras.push(moving);
            }
            this.fall = fall;
        }
        this.extras = extras;
    }

    /** 換場長出：靜態那幾塊乘緩出係數（落瀑的沙條由 flow 管，不在這裡）；模型沒到齊以前停在 0 */
    private grow(timeSec: number, ready: (shape: R3dObstacleShape) => boolean): void {
        if (Number.isNaN(this.growFrom)) return;
        // 每塊都要問一次（不短路）：沒載的模型在這一幀就一起要來
        let waiting = false;
        if (this.growFrom === null) {
            for (const g of this.growing) if (!ready(g.shape)) waiting = true;
            if (this.waitFrom === null) this.waitFrom = timeSec;
            if (timeSec - this.waitFrom > R3D_SETDRESS.GROW_WAIT_MAX_S) waiting = false;
        }
        if (this.growFrom === null && !waiting) this.growFrom = timeSec;
        const k = this.growFrom === null ? 0 : Math.min(1, Math.max(0, (timeSec - this.growFrom) / R3D_SETDRESS.GROW_S));
        const e = 1 - (1 - k) ** 3;
        for (const g of this.growing) {
            g.height = g.rest.height * e;
            if (g.half && g.rest.half) {
                g.half[0] = g.rest.half[0] * e;
                g.half[1] = g.rest.half[1] * e;
            }
        }
        if (k >= 1) this.growFrom = NaN;
    }

    /** 落瀑的沙條這一刻在哪（只改既有 instance 的位置與大小） */
    private flow(timeSec: number): void {
        const fall = this.fall;
        if (!fall) return;
        const { spec } = fall;
        for (let i = 0; i < this.streaks.length; i++) {
            const moving = this.streaks[i];
            const s = fallStreak(spec, i, timeSec, this.streak);
            // 沙條在芯的前面一點（靠鏡頭），不和芯搶同一個深度
            WorldSpace.fromUnprojected(fall.x + s.aside, fall.y + spec.core.half[1] + spec.STREAK_HALF_PX[1], fall.heightPx + s.bottom, moving.position);
            moving.height = WorldSpace.heightLength(s.top - s.bottom);
            moving.half[0] = WorldSpace.groundLength(spec.STREAK_HALF_PX[0] * s.width);
            moving.half[1] = WorldSpace.groundLength(spec.STREAK_HALF_PX[1]);
        }
    }
}
