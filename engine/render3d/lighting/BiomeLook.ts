// ╔══════════════════════════════════════════════════════════╗
// ║  BiomeLook — 群系表唯一的套用點（開案書 §4.4）             ║
// ║  職責：照目前的地形（SceneTheme.textureType）把群系表的    ║
// ║        一列套到背景、霧、三盞光、曝光、地塊配色（含頂面圖樣、    ║
// ║        側面地層色、側面與頂面的保底光色）、障礙物的受光色  ║
// ║        （BridgeLayer）；換地形時                            ║
// ║        整組一起內插（R3D_BIOME_PARAM.BLEND_S）；第一次、   ║
// ║        以及轉場中換的（黑幕蓋著，看不到舊的樣子）直接套用。║
// ║  上游：constants/render3d.ts 的 R3D_BIOMES（唯一來源）。   ║
// ║  [ARCH] 外觀的數值只從這裡流出去：SceneLighting、          ║
// ║  TerrainMesh、Backend、場景的背景與霧都不自己讀群系表。    ║
// ║  之後的單位最低受光、點光池、特效增益也接在這裡（第 6 步）。║
// ║  [ARCH] 霧是線性的、沿視線算（three 的 Fog）：起點與範圍   ║
// ║  以相機到畫面中心地面點的距離為基準（WorldSpace.focusDepth）。║
// ║  [ARCH] 背景讀內插中的頂面亮度，色彩使用同一進度公式。    ║
// ╚══════════════════════════════════════════════════════════╝

import { Color, Fog, type Scene } from 'three';
import { R3D_BIOMES, R3D_BIOME_PARAM, R3D_FOG, type R3dBiome } from '../../../constants/render3d';
import type { SceneTheme } from '../../../types';
import { WorldSpace } from '../WorldSpace';

type BiomeKey = SceneTheme['textureType'];

/** 群系表的欄位分兩類（顏色、數值）；加欄位要加進其中一張，tests/Render3DBiome 會檢查沒有漏 */
const COLOR_KEYS = ['background', 'hemiSky', 'hemiGround', 'sunColor', 'fillColor', 'fogColor', 'tileTop', 'roadTop', 'tileSide', 'tileSideMid', 'tileSideLow', 'tilePattern', 'tileRim', 'sideFloor', 'shadowFloor', 'frostColor', 'crackGlow', 'obstacleTint', 'top2'] as const;
const NUMBER_KEYS = ['hemiIntensity', 'sunIntensity', 'fillIntensity', 'fogFar', 'exposure', 'topJitter', 'rimGlow', 'patScale', 'patAmp', 'patCells', 'patGrain', 'frostSide', 'frostPatch', 'frostLip', 'cliffLip', 'cliffAo', 'top2Cover', 'top2Scale', 'strataLines'] as const;
type ColorKey = typeof COLOR_KEYS[number];
type NumberKey = typeof NUMBER_KEYS[number];

/** 內插中的外觀：顏色已經轉成線性的 Color，可以直接交給 three */
export type LookState = Record<ColorKey, Color> & Record<NumberKey, number>;

export function advanceBiomeBlend(blend: number, dtS: number): number {
    return Math.min(1, blend + Math.max(0, dtS) / R3D_BIOME_PARAM.BLEND_S);
}

export function easeBiomeBlend(blend: number): number {
    return blend * blend * (3 - 2 * blend);
}

/** 外觀的接收端：各自只收這一幀算好的值，不知道群系表 */
export interface LookTargets {
    scene: Scene;
    lighting: { setLook(look: LookState): void };
    terrain: { setLook(look: LookState): void };
    obstacles: { setLook(look: LookState): void };
    backend: { setExposure(exposure: number): void };
    backdrop?: { setTerrainLook(look: LookState): void } | null;
}

function blank(): LookState {
    const state = {} as LookState;
    for (const k of COLOR_KEYS) state[k] = new Color();
    for (const k of NUMBER_KEYS) state[k] = 0;
    return state;
}

function load(state: LookState, biome: R3dBiome): void {
    for (const k of COLOR_KEYS) state[k].setHex(biome[k]);
    for (const k of NUMBER_KEYS) state[k] = biome[k];
}

export class BiomeLook {
    private readonly from = blank();
    private readonly to = blank();
    private readonly current = blank();
    private readonly fog = new Fog(0);
    private readonly background = new Color();
    private key: BiomeKey | null = null;
    /** 內插進度 0～1；1＝已經是目標 */
    private blend = 1;
    private backgroundOverride: number | null = null;

    constructor(private readonly targets: LookTargets) {
        targets.scene.fog = this.fog;
        targets.scene.background = this.background;
    }

    /** 背景改用固定色（提案 P5 的近黑中性背景；sRGB 十六進位），null＝照群系表 */
    public setBackgroundOverride(hex: number | null): void {
        this.backgroundOverride = hex;
    }

    /** 目前的地形與內插進度（探針用） */
    public describe(): { biome: string; blend: number } {
        return { biome: this.key ?? '', blend: this.blend };
    }

    /**
     * 每幀呼叫：地形換了就開始往新的那一列內插；沒在內插時什麼都不做。
     * @param dtS 離上一幀幾秒（真實時間）
     * @param snap 這一幀換地形的話直接套用、不內插：轉場中（黑幕蓋著）換場時傳 true，
     *             否則新地圖升上來的頭幾幀會帶著上一個地形的顏色
     */
    public update(key: BiomeKey, dtS: number, snap: boolean): void {
        if (this.key === key && this.blend >= 1) return;
        if (this.key === null || (snap && this.key !== key)) {
            load(this.to, R3D_BIOMES[key]);
            this.blend = 1;
        } else if (this.key !== key) {
            for (const k of COLOR_KEYS) this.from[k].copy(this.current[k]);
            for (const k of NUMBER_KEYS) this.from[k] = this.current[k];
            load(this.to, R3D_BIOMES[key]);
            this.blend = 0;
        } else {
            this.blend = advanceBiomeBlend(this.blend, dtS);
        }
        this.key = key;
        // 緩進緩出
        const t = easeBiomeBlend(this.blend);
        for (const k of COLOR_KEYS) this.current[k].lerpColors(this.from[k], this.to[k], t);
        for (const k of NUMBER_KEYS) this.current[k] = this.from[k] + (this.to[k] - this.from[k]) * t;
        this.apply(this.current);
    }

    private apply(look: LookState): void {
        if (this.backgroundOverride === null) this.background.copy(look.background);
        else this.background.setHex(this.backgroundOverride);
        this.fog.color.copy(look.fogColor);
        this.fog.near = WorldSpace.focusDepth() + R3D_FOG.START;
        // 濃度 0＝沒有霧：整個拿掉，不把遠端設成無限遠（著色器裡會除出非數值）
        const foggy = look.fogFar > 0;
        if (foggy) this.fog.far = this.fog.near + R3D_FOG.RANGE / look.fogFar;
        this.targets.scene.fog = foggy ? this.fog : null;
        this.targets.lighting.setLook(look);
        this.targets.terrain.setLook(look);
        this.targets.obstacles.setLook(look);
        this.targets.backdrop?.setTerrainLook(look);
        this.targets.backend.setExposure(look.exposure);
    }
}
