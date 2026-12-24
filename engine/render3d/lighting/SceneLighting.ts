// ╔══════════════════════════════════════════════════════════╗
// ║  SceneLighting — 環境光、投影主光、補光                    ║
// ║  職責：照開案書 §4.4 的結構擺燈；主光的陰影相機貼合戰場    ║
// ║        （fitTo）。光色與強度由 BiomeLook 給（setLook），    ║
// ║        這裡不讀群系表。                                    ║
// ║  [ARCH] 光的氣氛檔位（LightMood，?light=low）的倍率乘在    ║
// ║        輸出上，不改 BiomeLook 內插中的值（否則換地形時疊乘）。║
// ║  單位、特效的光池在 UnitPools、FxPools，不在這裡。         ║
// ║  [ARCH] 陰影圖：受限裝置 MAP_SIZE、桌機 MAP_SIZE_DESKTOP；  ║
// ║  PCF 取樣圓盤半徑各自 RADIUS、RADIUS_DESKTOP（取樣數固定 5 ║
// ║  點，three 的 shadowmap_pars_fragment；半徑不增加成本）。   ║
// ║  [ARCH] 陰影什麼時候更新由 Render3D 決定                   ║
// ║        （Backend.requestShadowUpdate），這裡不自動更新。   ║
// ║  [ARCH] 光的方向讀 LightDesign（?lightv 的那一步；主光只   ║
// ║        轉方位、仰角不變）；陰影相機是包住戰場的方形，      ║
// ║        換方向不用改範圍。                                  ║
// ╚══════════════════════════════════════════════════════════╝

import { DirectionalLight, Group, HemisphereLight, Vector3 } from 'three';
import { R3D_LIGHT_LEVEL, R3D_LIGHT_MOOD, R3D_SHADOW, type R3dLightMood } from '../../../constants/render3d';
import { isMemoryConstrainedDevice } from '../../renderers/RenderQuality';
import type { LookState } from './BiomeLook';
import { lightDesign } from './LightDesign';

/** 主光、補光的方向：打光設計這一步的值（第 0 步＝R3D_LIGHT_DIR） */
const SUN_DIR = new Vector3(...lightDesign.SUN_DIR).normalize();
const FILL_DIR = new Vector3(...lightDesign.FILL_DIR).normalize();

export class SceneLighting {
    public readonly group = new Group();
    public readonly sun: DirectionalLight;
    private readonly hemi = new HemisphereLight();
    private readonly fill = new DirectionalLight();
    private mood: R3dLightMood = R3D_LIGHT_MOOD.NORMAL;

    constructor() {
        const sun = new DirectionalLight();
        sun.castShadow = true;
        const mapSize = isMemoryConstrainedDevice() ? R3D_SHADOW.MAP_SIZE : R3D_SHADOW.MAP_SIZE_DESKTOP;
        sun.shadow.mapSize.set(mapSize, mapSize);
        sun.shadow.camera.near = R3D_SHADOW.NEAR;
        sun.shadow.camera.far = R3D_SHADOW.FAR;
        sun.shadow.radius = isMemoryConstrainedDevice() ? R3D_SHADOW.RADIUS : R3D_SHADOW.RADIUS_DESKTOP;
        sun.shadow.bias = R3D_SHADOW.BIAS;
        sun.shadow.normalBias = R3D_SHADOW.NORMAL_BIAS;
        sun.shadow.autoUpdate = false;
        this.sun = sun;

        this.group.add(this.hemi, sun, sun.target, this.fill, this.fill.target);
    }

    /** 光的氣氛檔位（建構後設一次；下一次 setLook 起生效） */
    public setMood(mood: R3dLightMood): void {
        this.mood = mood;
    }

    /** 這一幀的光色與強度（BiomeLook 內插好的值；強度再乘整體光量 R3D_LIGHT_LEVEL） */
    public setLook(look: LookState): void {
        this.hemi.color.copy(look.hemiSky);
        this.hemi.groundColor.copy(look.hemiGround);
        this.hemi.intensity = look.hemiIntensity * R3D_LIGHT_LEVEL * this.mood.HEMI;
        this.sun.color.copy(look.sunColor);
        this.sun.intensity = look.sunIntensity * R3D_LIGHT_LEVEL * this.mood.SUN;
        this.fill.color.copy(look.fillColor);
        this.fill.intensity = look.fillIntensity * R3D_LIGHT_LEVEL * this.mood.FILL;
    }

    /**
     * 主光與補光對準戰場：陰影相機是以 center 為中心、半邊長 radius ＋ 邊界的方形。
     * @param center 戰場中心（場景座標）
     * @param radius 戰場半徑（場景單位）
     */
    public fitTo(center: Vector3, radius: number): void {
        const half = radius + R3D_SHADOW.FRUSTUM_MARGIN;
        const cam = this.sun.shadow.camera;
        if (cam.right !== half) {
            cam.left = cam.bottom = -half;
            cam.right = cam.top = half;
            cam.updateProjectionMatrix();
        }
        this.sun.target.position.copy(center);
        this.sun.position.copy(SUN_DIR).multiplyScalar(R3D_SHADOW.SUN_DISTANCE).add(center);
        this.fill.target.position.copy(center);
        this.fill.position.copy(FILL_DIR).multiplyScalar(R3D_SHADOW.SUN_DISTANCE).add(center);
    }
}
