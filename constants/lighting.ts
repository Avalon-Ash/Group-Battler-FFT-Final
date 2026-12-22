// ╔══════════════════════════════════════════════════════════╗
// ║  constants/lighting.ts — 局部光與特效色調的參數 SSOT       ║
// ║  讀取者：engine/render3d 的單位光池（UnitPools）、特效光池 ║
// ║  （FxPools）、事件光（EventLights）、色調映射              ║
// ║  （FxToneMapping），以及畫家橋的記錄畫布（MaskRecorder）。 ║
// ║  長度單位是「世界像素」（相機縮放前，與 HexUtils.toPx 同   ║
// ║  一把尺），換成場景單位只經 WorldSpace。顏色是線性 RGB。    ║
// ╚══════════════════════════════════════════════════════════╝

type RGB = readonly [number, number, number];

export const LIGHTING = {
    /** 單位腳前的暖色光 */
    UNIT_LIGHT: {
        /** 依陣營（Team 列舉值）的光色；沒列到的陣營用 FALLBACK */
        COLOR: { 0: [1.0, 0.64, 0.30], 1: [1.0, 0.42, 0.18] } as Readonly<Record<number, RGB>>,
        FALLBACK: [1.0, 0.60, 0.30] as RGB,
        INTENSITY: 4.4,
        /** 照得到的最遠距離（世界像素，地面平面上） */
        RANGE: 300,
        /** 光源離地高度 */
        HEIGHT: 95,
        /** 光源從腳底往鏡頭方向（地面 y）偏移，讓單位正面受光 */
        FRONT: 40,
        /** 衰減曲線的膝點：距離到 RANGE × sqrt(KNEE) 時亮度約減半；越小光越集中在腳邊 */
        KNEE: 0.10,
    },

    /**
     * 仿光效零件的光（ADR 0031）：柔邊加法的 glow 零件（PartSpec.partLight）除了照貼光暈圖，也照亮周圍的地面。
     * 位置、半徑取自畫家橋記到的那一筆貼圖；顏色＝零件色階的 main（sRGB 值直接當線性用，和 UNIT_LIGHT.COLOR 同一種寫法）。
     * 範圍、強度：草擬 2.5／3 在連續截圖上幾乎看不出受光（投射物光暈半徑 10～18），調一次到 6／12。
     */
    PART_LIGHT: {
        /** 光照得到的範圍＝零件畫出來的半徑（世界像素）× 這個倍率 */
        RANGE_PER_RADIUS: 6,
        /** 光的強度＝色階顏色 × 零件畫出來的不透明度 × 這個倍率 */
        INTENSITY: 12,
        /** 空中零件的光源名目離地高度（世界像素） */
        HEIGHT_AIR: 30,
        /** 貼地零件（DrawPartOptions.ground）的光源離地高度；畫點就是腳底 */
        HEIGHT_GROUND: 6,
        /** 衰減膝點（同 UNIT_LIGHT.KNEE） */
        KNEE: 0.15,
    },

    /**
     * 記錄畫布（MaskRecorder）的顏色：純色來源圖（全白不透明，填色、描邊貼它再乘不透明度）與每次記錄起點的
     * 填色、描邊（Canvas 2D 的預設黑，只有 alpha 有意義）。
     */
    MASK_SOLID: '#ffffff',
    MASK_DEFAULT_STYLE: '#000000',
    /** 特效像素的色調映射（ADR 0033）：映射後的最大通道（線性）落在 HUE_FROM～HUE_TO 時，逐步換成保色相的版本，不壓成奶白 */
    FX_TONE: { HUE_FROM: 0.45, HUE_TO: 0.85 },
} as const;
