// ╔══════════════════════════════════════════════════════════╗
// ║  WorldSpace — 新渲染器唯一的座標轉接（契約 K1、K2）        ║
// ║  職責：把遊戲的世界座標（HexUtils.toPx 的 px、py，加高度） ║
// ║        換成 3D 場景位置；擺正交相機；把場景位置換回主畫布  ║
// ║        上的點。engine/render3d/ 其他檔案不得自己換算       ║
// ║        （tests/Render3DContract.test.ts）。                ║
// ║  上游：constants/render3d.ts 的 R3D_SPACE；鏡頭中心來自    ║
// ║        CameraSystem.getViewCenter（含震動）。              ║
// ║  [ARCH] 座標協議見 engine/renderers/RenderSpec.ts §15：    ║
// ║    場景 X＝px、Z＝py ÷ ISO_SCALE_Y（未投影的地面前後）、   ║
// ║    Y＝高度 ÷ cos(仰角)；全部再除以 PX_PER_UNIT。           ║
// ║    仰角 θ 滿足 sin θ＝ISO_SCALE_Y，所以相機看到的螢幕點    ║
// ║    ＝(px, py − 高度)，和 Canvas 2D 的公式相同              ║
// ║    （tests/WorldSpace.test.ts 驗 < K2_TOLERANCE_PX）。     ║
// ║  [ARCH] 兩種 Y 不能混：函式名寫明吃的是投影後的 py         ║
// ║    （fromProjected）還是未投影的 Y（fromUnprojected）。    ║
// ║  [ARCH] 只 import three 的數學型別，不碰後端、後製、DOM，  ║
// ║    node 測試才跑得起來。                                   ║
// ╚══════════════════════════════════════════════════════════╝

import { Vector3, type OrthographicCamera } from 'three';
import { ISO_SCALE_Y } from '../../constants';
import { R3D_SPACE } from '../../constants/render3d';
import { HexUtils, type MapConfig } from '../utils';

const UNIT = 1 / R3D_SPACE.PX_PER_UNIT;
const SIN_ELEVATION = Math.sin(R3D_SPACE.ELEVATION_RAD);
const COS_ELEVATION = Math.cos(R3D_SPACE.ELEVATION_RAD);

const focus = new Vector3();
const projected = new Vector3();

export const WorldSpace = {
    /** 地面上的長度（世界像素，X 方向或未投影的前後方向）→ 場景單位 */
    groundLength(px: number): number {
        return px * UNIT;
    },

    /** 高度（世界像素；螢幕上往上 1 像素）→ 場景的 Y */
    heightLength(heightPx: number): number {
        return (heightPx / COS_ELEVATION) * UNIT;
    },

    /**
     * 投影後的世界座標 → 場景位置。
     * @param px 世界 X（HexUtils.toPx 的 x）
     * @param py 世界 Y，**已經乘過 ISO_SCALE_Y**（HexUtils.toPx 的 y、UnitFrame 的腳點）
     * @param heightPx 離地面基準的高度（地形高度加空中高度，世界像素）
     */
    fromProjected(px: number, py: number, heightPx: number, out: Vector3): Vector3 {
        return out.set(px * UNIT, (heightPx / COS_ELEVATION) * UNIT, (py / ISO_SCALE_Y) * UNIT);
    },

    /**
     * 未投影 Y 的世界座標 → 場景位置。特效粒子存的是這一種（y＝py ÷ ISO_SCALE_Y，RenderSpec §3）。
     */
    fromUnprojected(px: number, unprojectedY: number, heightPx: number, out: Vector3): Vector3 {
        return out.set(px * UNIT, (heightPx / COS_ELEVATION) * UNIT, unprojectedY * UNIT);
    },

    /** 格心在高度 heightPx 的場景位置 */
    fromHex(q: number, r: number, mapConfig: MapConfig, heightPx: number, out: Vector3): Vector3 {
        const p = HexUtils.toPx(q, r, mapConfig);
        return WorldSpace.fromProjected(p.x, p.y, heightPx, out);
    },

    /**
     * 擺相機：畫面中心對到世界點 (centerX, centerY)（投影後的世界座標，CameraSystem.getViewCenter 的輸出），
     * 一個邏輯像素＝1 ÷ zoom 個世界像素。結果和 CameraSystem.applyTransform 在同尺寸畫布上的變換等價。
     * @param lW 畫布的邏輯寬（CSS 像素）
     * @param lH 畫布的邏輯高
     */
    placeCamera(camera: OrthographicCamera, centerX: number, centerY: number, zoom: number, lW: number, lH: number): void {
        WorldSpace.fromProjected(centerX, centerY, 0, focus);
        camera.position.set(
            focus.x,
            focus.y + SIN_ELEVATION * R3D_SPACE.CAMERA_DISTANCE,
            focus.z + COS_ELEVATION * R3D_SPACE.CAMERA_DISTANCE,
        );
        camera.up.set(0, 1, 0);
        camera.lookAt(focus);
        const halfW = (lW / 2 / zoom) * UNIT;
        const halfH = (lH / 2 / zoom) * UNIT;
        camera.left = -halfW;
        camera.right = halfW;
        camera.top = halfH;
        camera.bottom = -halfH;
        camera.near = R3D_SPACE.CAMERA_NEAR;
        camera.far = R3D_SPACE.CAMERA_FAR;
        camera.zoom = 1;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld(true);
    },

    /**
     * 場景位置 → 主畫布上的點（邏輯像素，原點在左上）。相機要先由 placeCamera 擺好。
     * 回傳的 depth 是正規化深度（−1 最近、1 最遠），給深度順序的測試與探針用。
     */
    toCanvas(scene: Vector3, camera: OrthographicCamera, lW: number, lH: number, out: { x: number; y: number; depth: number }): { x: number; y: number; depth: number } {
        projected.copy(scene).project(camera);
        out.x = (projected.x + 1) * 0.5 * lW;
        out.y = (1 - projected.y) * 0.5 * lH;
        out.depth = projected.z;
        return out;
    },
};
