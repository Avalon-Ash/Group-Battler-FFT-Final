// 命中時場景的反應（只有 3D）：火花、碎石、塵浪、衝擊波、閃光。長度是世界像素（HEX_SIZE 48），時間是戰鬥秒。
export const IMPACT_FX = {
    STORE_MAX: 96,
    /** 傷害值換成 0～1 的力道；暴擊再乘 */
    DAMAGE_FULL: 650, FORCE_MIN: 0.14, CRIT: 1.5,
    /** 小招範圍命中、奧義重音的力道 */
    ACTIVE_FORCE: 0.45, ULT_FORCE: 1, ULT_SINGLE_REACH: 90, ULT_REACH_MAX: 330,
    /** 打在身上的高度 */
    BODY_Z: 34,

    /** 粒子顏色的亮度下限（除數）與沒有地形色時的塵色 */
    PEAK_MIN: 0.05, DUST_COLOR: '#8a7a62', FALLBACK_COLOR: '#ffffff',
    /** 粒子自己的亂數（和模擬無關） */
    SEED: 2043453, LAYER: 0.4,

    /** 粒子總數（一次繪製）；觸控裝置減量 */
    CAPACITY: 3072, CAPACITY_CONSTRAINED: 1024,
    /** 命中單位：火花數＝COUNT＋力道 × COUNT_FORCE；順著攻擊方向噴，SPREAD 是半張角（× π）；GAIN：力道 0／1 時的倍率 */
    HIT: { COUNT: 7, COUNT_FORCE: 11, SPEED: [160, 560], UP: [-52, 312], SPREAD: 0.5, OUT: 6, GAIN: [0.65, 1.25] },
    /** 範圍重擊：每一種的顆數、水平速度、往上速度、起點離地與散開（世界像素）、放大 */
    BURST: {
        SPARK: { COUNT: 54, SPEED: [120, 760], UP: [155, 775], AT_Z: 14, OUT: 20, LIFE_GAIN: 1.35, SIZE_GAIN: 1.3 },
        ROCK: { COUNT: 26, SPEED: [150, 460], UP: [196, 644], AT_Z: 6, OUT: 26, LIFE_GAIN: 1, SIZE_GAIN: 1 },
        DUST: { COUNT: 34, SPEED: [270, 530], UP: [20, 60], AT_Z: 12, OUT: 30, LIFE_GAIN: 1, SIZE_GAIN: 1 },
        EMBER: { COUNT: 40, SPEED: [40, 160], UP: [60, 220], AT_Z: 10, OUT: 90, LIFE_GAIN: 1, SIZE_GAIN: 1 },
        /** 範圍是這麼大時速度照表；更大就照開根號放大 */
        REACH_UNIT: 120,
        /** 範圍到這麼大，碎石、塵、餘燼才滿量：單體重擊不揚一大片塵把人蓋住 */
        REACH_FULL: 220,
    },
    SPARK: { LIFE: [0.16, 0.62], SIZE: [0.9, 2.2], STRETCH: 0.026, GRAVITY: 1500, DRAG: 3.2, HEAT: 2.4 },
    ROCK: { LIFE: [0.7, 1.15], SIZE: [4, 11], GRAVITY: 1700, DRAG: 0.5 },
    EMBER: { LIFE: [0.7, 1.7], SIZE: [2, 4], RISE: 90, DRAG: 2.6, HEAT: 3 },
    DUST: { LIFE: [0.6, 1.25], SIZE: [26, 58], GROW: 1.5, DRAG: 3.4, ALPHA: 0.62, LIGHTEN: 2.2 },

    /** 奧義詠唱聚氣：光點從 RADIUS 外螺旋收進施法者，越接近放招越密 */
    CHARGE: { COUNT: 90, RADIUS: [90, 210], TRAVEL_S: [0.35, 0.6], SIZE: [1.6, 3.2], SWIRL: 0.55, LIFT: [10, 110], AT_Z: 40 },

    /** 空氣衝擊波：力道夠大才有；半徑從 0 長到 reach × REACH */
    WAVE: { MIN_FORCE: 0.4, MAX: 4, LIFE: 0.42, REACH: 1.35, MIN_RADIUS: 150, FROM: 0.12, EASE: 2.4, FADE: 1.5, RISE: 8, THICKEN: 0.6, WIDTH: 34, BEND: 13, SPLIT: 0.14, GLOW: 0.2 },
    /** 命中閃光：照亮地面、單位、岩壁 */
    FLASH: { LIFE: 0.3, FALL: 0.085, RADIUS_HIT: 12, RADIUS_BURST: 34, MIN_FORCE: 0.2 },
} as const;
