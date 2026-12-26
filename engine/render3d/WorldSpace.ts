// ╔══════════════════════════════════════════════════════════╗
// ║  WorldSpace — 渲染器唯一的座標轉接（契約 K1、K2）          ║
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
// ║  [ARCH] 地塊的位置讀 RenderPipeline 排好的 TERRAIN op（fromTileOp）、║
// ║    單位讀 UnitFrame（fromUnitFrame）：兩者都經 fromDrawn，  ║
// ║    把「畫在螢幕上的 Y」和地面點的差換成高度，所以轉場、    ║
// ║    漂浮、崩塌的螢幕位移只在這裡換算，單位跟著腳下的地塊動。║
// ║  [ARCH] 畫家橋的四邊形（ADR 0039）也在這裡換：貼地＝       ║
// ║    fromGroundPlane（水平面）、直立＝fromUprightPlane       ║
// ║    （站在一條地面線上的鉛直面）。兩者都只決定深度：        ║
// ║    投回螢幕一律是傳進來的那個 2D 點。                      ║
// ║  [ARCH] 只 import three 的數學型別，不碰後端、後製、DOM，  ║
// ║    node 測試才跑得起來。                                   ║
// ╚══════════════════════════════════════════════════════════╝

import { Vector3, type OrthographicCamera } from 'three';
import { ISO_SCALE_Y } from '../../constants';
import { R3D_SPACE } from '../../constants/render3d';
import type { UnitFrame } from '../renderers/frame/UnitFrame';
import { HexUtils, type MapConfig } from '../utils';

const UNIT = 1 / R3D_SPACE.PX_PER_UNIT;
const SIN_ELEVATION = Math.sin(R3D_SPACE.ELEVATION_RAD);
const COS_ELEVATION = Math.cos(R3D_SPACE.ELEVATION_RAD);

/** 著色器版的 fromProjected 與足跡差值去投影：p＝(px, py)，h＝高度（世界像素）→ 場景位置 */
export const PROJECTED_GLSL = /* glsl */ `
vec2 r3dUnprojectFootDelta(vec2 delta) {
    return delta / vec2(1.0, ${ISO_SCALE_Y.toExponential()});
}
vec3 r3dFromProjected(vec2 p, float h) {
    return vec3(p.x, h, p.y) * vec3(${UNIT.toExponential()}, ${(UNIT / COS_ELEVATION).toExponential()}, ${(UNIT / ISO_SCALE_Y).toExponential()});
}
`;

const focus = new Vector3();
const projected = new Vector3();

export const WorldSpace = {
    /** 投影平面的足跡 Y 差值換成未投影的世界像素。 */
    unprojectFootDeltaY(py: number): number { return py / ISO_SCALE_Y; },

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

    /**
     * 格心的地面點，未投影的世界座標（x、y＝py ÷ ISO_SCALE_Y；fromUnprojected 吃的那一種）。
     * 給不讀 op 的島外佈景算擺位（RenderSpec §15「島緣佈景」）。
     */
    groundOfHex(q: number, r: number, mapConfig: MapConfig): { x: number; y: number } {
        const p = HexUtils.toPx(q, r, mapConfig);
        return { x: p.x, y: p.y / ISO_SCALE_Y };
    },

    /** 未投影的地面點在高度 heightPx 時，螢幕上的 Y（未乘鏡頭縮放；＝py − 高度，和 Canvas 2D 同式）。給佈景估預設取景（RenderSpec §15「島緣佈景」） */
    screenYOfUnprojected(unprojectedY: number, heightPx: number): number {
        return unprojectedY * ISO_SCALE_Y - heightPx;
    },

    /** 格心在高度 heightPx 的場景位置 */
    fromHex(q: number, r: number, mapConfig: MapConfig, heightPx: number, out: Vector3): Vector3 {
        const p = HexUtils.toPx(q, r, mapConfig);
        return WorldSpace.fromProjected(p.x, p.y, heightPx, out);
    },

    /**
     * 一格地塊頂面中心的場景位置，由 RenderPipeline 排好的 TERRAIN op 換算（RenderSpec §15「地塊」）。
     * op 的繪製 Y 裡除了格心 py 以外的螢幕位移（轉場落下、漂浮、崩塌掉落）全部換成高度：
     * 地塊只上下動，地面位置（X、Z）不動。投回螢幕＝(格心 px, drawY − heightPx)，和 Canvas 2D 畫的頂面同一點。
     * @param q、r op.tq、op.tr
     * @param drawY op.ty：格心 py 加這一幀的螢幕位移（往下為正）
     * @param heightPx op.th：這格的地形高度（世界像素）
     */
    fromTileOp(q: number, r: number, mapConfig: MapConfig, drawY: number, heightPx: number, out: Vector3): Vector3 {
        const p = HexUtils.toPx(q, r, mapConfig);
        return WorldSpace.fromDrawn(p.x, p.y, drawY - heightPx, out);
    },

    /**
     * 單位腳底的場景位置，由這一幀的 UnitFrame 換算（RenderSpec §15「單位」）。
     * 地面點＝腳點 (footX, footY)；Canvas 2D 把腳底畫在 (footX, drawY − airPx)。drawY 已含腳下高度（含漂浮）
     * 與轉場位移，和腳下那格的 TERRAIN op 是同一把尺，所以單位跟著地塊一起升降。
     * @param airPx 腳底離腳下地面多高（physics.z、屍體彈跳減下沉；世界像素，往上為正）
     */
    fromUnitFrame(frame: Pick<UnitFrame, 'footX' | 'footY' | 'drawY'>, airPx: number, out: Vector3): Vector3 {
        return WorldSpace.fromDrawn(frame.footX, frame.footY, frame.drawY - airPx, out);
    },

    /**
     * 地面點 (px, py) 上方、Canvas 2D 畫在螢幕 Y＝drawnY 的那一點 → 場景位置。
     * 「畫的 Y」和地面點 py 的差全部算成高度：東西只上下動，地面位置（X、Z）不動。
     * 投回螢幕＝(px, drawnY)。fromTileOp、fromUnitFrame 都經這裡，換算只有這一份。
     * @param py 地面點的世界 Y（投影後，已乘 ISO_SCALE_Y）
     * @param drawnY 這一點在 Canvas 2D 世界座標裡的繪製 Y（往下為正）
     */
    fromDrawn(px: number, py: number, drawnY: number, out: Vector3): Vector3 {
        return WorldSpace.fromProjected(px, py, py - drawnY, out);
    },

    /**
     * 畫家橋的貼地四邊形的一個角（RenderSpec §15「畫家橋」）：2D 世界座標的點 (px, drawnY) 在高度 heightPx 的水平面上。
     * 地面點的 py＝drawnY＋heightPx，所以投回螢幕＝(px, drawnY)，和高度無關；高度只決定它被誰擋住。
     * @param drawnY 這個角在 Canvas 2D 世界座標裡的繪製 Y
     * @param heightPx 水平面離零平面的高度（世界像素）
     */
    fromGroundPlane(px: number, drawnY: number, heightPx: number, out: Vector3): Vector3 {
        return WorldSpace.fromProjected(px, drawnY + heightPx, heightPx, out);
    },

    /**
     * 畫家橋的直立四邊形的一個角：2D 世界座標的點 (px, drawnY) 在一個鉛直面上，鉛直面站在地面線 py＝linePy 上，
     * 再沿地面往鏡頭（正）或往後（負）推 nudgeGroundPx。投回螢幕＝(px, drawnY)，和地面線在哪無關；
     * 地面線只決定深度：同一個高度上，地面線越靠鏡頭的越近。
     * @param linePy 地面線的世界 Y（投影後；紀錄的 planeY＝所屬 op 的排序鍵）
     * @param nudgeGroundPx 沿地面推多少（未投影的世界像素，往鏡頭為正）
     */
    fromUprightPlane(px: number, drawnY: number, linePy: number, nudgeGroundPx: number, out: Vector3): Vector3 {
        return WorldSpace.fromDrawn(px, WorldSpace.uprightLine(linePy, nudgeGroundPx), drawnY, out);
    },

    /** 直立面推移後的地面線（世界 Y，投影後）；畫家橋的著色器拿它當 fromProjected 的 py，高度＝它減繪製 Y */
    uprightLine(linePy: number, nudgeGroundPx: number): number {
        return linePy + nudgeGroundPx * ISO_SCALE_Y;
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

    /** 相機到畫面中心對到的地面點，沿視線的距離（場景單位）；線性霧的起點以它為基準 */
    /**
     * 場景位置 → 畫在螢幕上的 2D 世界座標（fromProjected 的反向）的係數：
     * 2D x ＝ 場景 x × perUnit；2D y（畫出來的 Y）＝ 場景 z × yPerZ − 場景 y × yPerY。
     * 給要在著色器裡把片段換回 2D 世界座標的層用（障礙物模型的局部淡出）。
     */
    drawnFromScene(): { perUnit: number; yPerZ: number; yPerY: number } {
        return { perUnit: 1 / UNIT, yPerZ: ISO_SCALE_Y / UNIT, yPerY: COS_ELEVATION / UNIT };
    },

    focusDepth(): number {
        return R3D_SPACE.CAMERA_DISTANCE;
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
