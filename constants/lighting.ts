// ╔══════════════════════════════════════════════════════════╗
// ║  constants/lighting.ts — 局部光與特效色調的參數 SSOT       ║
// ║  讀取者：engine/render3d 的特效光池（FxPools）、色調映射   ║
// ║  （FxToneMapping），以及畫家橋的記錄畫筆（MaskRecorder）。 ║
// ║  長度單位是「世界像素」（相機縮放前，與 HexUtils.toPx 同   ║
// ║  一把尺），換成場景單位只經 WorldSpace。顏色是線性 RGB。    ║
// ╚══════════════════════════════════════════════════════════╝

export const LIGHTING = {
    /**
     * 仿光效零件的光（ADR 0031）：柔邊加法的 glow 零件（PartSpec.partLight）除了照貼光暈圖，也照亮周圍的地面。
     * 位置、半徑取自畫家橋記到的那一筆貼圖；顏色＝零件色階的 main（sRGB 值直接當線性用）。
     * 範圍和離地高度一起改：衰減只看高度 ÷ 範圍，等比例縮時池心亮度不變、只是照得近（ADR 0072 縮成六成，光只染技能旁邊）。
     */
    PART_LIGHT: {
        /** 光照得到的範圍＝零件畫出來的半徑（世界像素）× 這個倍率 */
        RANGE_PER_RADIUS: 3.6,
        /** 光的強度＝色階顏色 × 零件畫出來的不透明度 × 這個倍率 */
        INTENSITY: 12,
        /** 空中零件的光源名目離地高度（世界像素） */
        HEIGHT_AIR: 18,
        /** 貼地零件（DrawPartOptions.ground）的光源離地高度；畫點就是腳底 */
        HEIGHT_GROUND: 3.6,
        /** 衰減曲線的膝點：距離到 範圍 × sqrt(KNEE) 時亮度約減半；越小光越集中在中心 */
        KNEE: 0.15,
    },

    /**
     * 記錄畫筆（MaskRecorder）的顏色：純色來源圖（全白不透明，填色、描邊貼它再乘不透明度）與每次記錄起點的
     * 填色、描邊（Canvas 2D 的預設黑，只有 alpha 有意義）。
     */
    MASK_SOLID: '#ffffff',
    MASK_DEFAULT_STYLE: '#000000',
    /** 特效像素的色調映射（ADR 0033）：映射後的最大通道（線性）落在 HUE_FROM～HUE_TO 時，逐步換成保色相的版本，不壓成奶白 */
    FX_TONE: { HUE_FROM: 0.45, HUE_TO: 0.85 },
} as const;
