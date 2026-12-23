// ╔══════════════════════════════════════════════════════════╗
// ║  constants/terrain.ts — 地格疊層、液面與障礙物常數 SSOT      ║
// ║  職責：定義戰術疊層色、地格覆蓋、液面烘焙與障礙物            ║
// ╚══════════════════════════════════════════════════════════╝

// SSOT: Tactical and Debug Overlay Colors
export const TACTICAL_COLORS = {
    TRAJECTORY: '#ffffff',
    TARGET_ENEMY: '#ef4444',
    TARGET_ALLY: '#4ade80',
    TARGET_FADE: 'rgba(0, 0, 0, 0)',
    DIRECTOR_FRAME: 'rgba(6, 182, 212, 0.4)',
    /** 玩家操控的單位：輪廓光、腳下地塊光與頭上箭頭（契約 G3，UNIT_OUTLINE）。金色，和藍紅陣營色、白色路徑都分得開 */
    PLAYER_MARK: '#facc15',
    PLAYER_MARK_OUTLINE: 'rgba(0, 0, 0, 0.75)',
    DIRECTOR_REC: '#ef4444',
    DIRECTOR_TEXT: 'rgba(255, 255, 255, 0.8)',
    DEBUG_FPS: 'rgba(255, 255, 255, 0.5)',
    SUDDEN_DEATH_ALERT: 'rgba(239, 68, 68, 0.8)',
    SUDDEN_DEATH_SUB: 'rgba(255, 255, 255, 0.6)'
};

/**
 * 地格疊層（GridOverlays，逐格向量六角）：RADIUS 是 HEX_SIZE 的倍率，LIFT 是在 OVERLAY 層偏移之上再往上的 px，
 * FREQ 是 rad/s，脈動值 pulse ∈ [0, 1]，ALPHA＝BASE＋pulse×PULSE。
 */
export const GRID_OVERLAY = {
    /** Ground fill priority (RenderSpec section 12); same-rank zone wins over light. */
    PRIORITY: { CAST_DIM: 0.35, HAZARD_DIM: 0.5, STATUS_DIM: 0.25, WARNING_FILL_MAX: 0.55 },
    LAST_STAND: { LIFT: 2, FREQ: 15, RADIUS: 0.98, FILL: '#c084fc', FILL_ALPHA: 0.2, FILL_PULSE: 0.3, STROKE: '#f0abfc', LINE_W: 1.5, LINE_PULSE: 1.5, STROKE_ALPHA: 0.4, STROKE_PULSE: 0.4 },
    /** 地格狀態底色（STATUS_VISUALS.floorColor）缺不透明度時的預設 */
    STATUS_FLOOR_ALPHA: 0.4,
    ZONE_LIFT: 1,
    /** 地格光源（lightColor）：screen 疊加，不透明度＝min(MAX_ALPHA, intensity × GAIN) */
    LIGHT: { MAX_ALPHA: 0.5, GAIN: 0.4 },
    /** 預警／射程／滑過的疊層再往上 LIFT px */
    MARK_LIFT: 2,
    /**
     * 預警／射程／滑過（2026-10-19 改成預烘焙的柔光格：半透明底＋模糊內緣光＋淡細芯線）。
     * 舊版逐格描 1.5～2 px 實線，AOE 範圍內相鄰格的雙邊排成密集網格，是畫面「毛刺、髒」的主因。
     * FILL_ALPHA＝底色、EDGE_ALPHA＝內緣光、CORE_ALPHA＝細芯線；預警整格不透明度在 ALPHA_MIN～＋ALPHA_PULSE 間以 FREQ 律動。
     *
     * 預警格（下一次縮圈那一圈）：暗紅薄底＋亮的內緣光，格子一眼看得出，彩度讓給單位（last-mile 包 1）；盲評兩次說難讀後薄底加厚、
     * 脈動下限拉高，再加一圈深色外框（OUTLINE，畫在底色外緣 TILE.FILL_RADIUS；寬 OUTLINE_W px）把紅格從暖土崖上切出來。
     * 紅格對受光崖面的亮度差下限 15（npm run r3d:floor-readability；使用者 12-10 定）：底色 #ff6a58 連跑兩次量到 22.0、23.0
     * （#ff5a48 是 16.6～19.8，餘裕不夠）。底色透明度被 PRIORITY.WARNING_FILL_MAX 封住，所以動顏色的明度，不動透明度。
     */
    WARNING: { FREQ: 5, ALPHA_MIN: 0.7, ALPHA_PULSE: 0.3, FILL: '#ff6a58', EDGE: '#ffb0a6', FILL_ALPHA: 0.8, EDGE_ALPHA: 1, CORE_ALPHA: 0.6, OUTLINE: '#1a0806', OUTLINE_W: 4 },
    /** 射程（只描格邊）與施法範圍（詠唱預警、PLAY 範圍預覽：底色＋格邊，施法者陣營色）。CAST_BLEND＝施法範圍的混合方式：
     *  screen 在亮色地面（冰原、沙漠）上同色系會被洗掉看不見（2026-11-24 PLAY 截圖），所以施法範圍用一般疊加，射程維持 screen */
    RANGE: { FILL_ALPHA: 0.35, EDGE_ALPHA: 0.55, CORE_ALPHA: 0.3, CAST_BLEND: 'source-over' as GlobalCompositeOperation },
    HOVER: { STROKE: '#ffffff', FILL_ALPHA: 0, EDGE_ALPHA: 0.6, CORE_ALPHA: 0.55 },
    /** 柔光格烘焙：倍率、底色與內緣半徑（格半徑比例）、內緣光線寬與模糊（px）、芯線寬、畫布邊距（px） */
    TILE: { BAKE_SCALE: 2, FILL_RADIUS: 0.95, EDGE_RADIUS: 0.86, EDGE_W: 3, EDGE_BLUR: 2.5, CORE_W: 0.8, PAD: 6 },
} as const;

/**
 * 地格區域效果（ZoneRenderer，GridOverlays 呼叫）：波紋從中心擴張到 zoneRadius＋WAVE_OVERSHOOT 格，
 * 寬 WAVE_WIDTH 格；兩方均依詠唱進度擴張並使用施法者陣營色。2026-10-19 波紋與邊界改成柔光格（SoftTile，GRID_OVERLAY.TILE），
 * 不再逐格描實線雙環與虛線：波紋＝內緣光 WAVE_EDGE_ALPHA＋芯線 WAVE_CORE_ALPHA，整格不透明度＝波紋強度、放大 1＋強度×WAVE_SCALE_GROW。
 */
export const ZONE_RENDER = {
    WAVE_OVERSHOOT: 0.5,
    WAVE_WIDTH: 1.5,
    MIN_WAVE: 0.05,
    INSIDE_ALPHA: 0.12,
    FILL_RADIUS: 0.95,
    WAVE_EDGE_ALPHA: 0.6,
    WAVE_CORE_ALPHA: 0.25,
    WAVE_SCALE_GROW: 0.08,
    /** 距邊界不到 BORDER_BAND 格算邊界格；兩方共用邊界格的內緣光與芯線 */
    BORDER_BAND: 0.5,
    BORDER_EDGE_ALPHA: 0.35,
    BORDER_CORE_ALPHA: 0.2,
} as const;

export const ENV_SPRITE = {
  CANVAS_W: 128,          // 障礙物 Sprite canvas 寬度（px）
  CANVAS_H: 160,          // 障礙物 Sprite canvas 高度（px）
  ANCHOR_X: 64,           // 繪圖錨點 X（= CANVAS_W / 2）
  ANCHOR_Y: 140,          // 繪圖錨點 Y（視覺對齊手調值，不等於 CANVAS_H / 2）
  WALL_HEIGHT_MULT: 3.0,  // 牆（WALL）的 BLOCK_HEIGHT 乘數
  PILLAR_HEIGHT_MULT: 4.5,// 柱（OBSIDIAN_PILLAR）的 BLOCK_HEIGHT 乘數
  CRYSTAL_HEIGHT_MULT: 2.5,// 晶體（ICE_CRYSTAL）的 BLOCK_HEIGHT 乘数
  TREE_LAYER_HEIGHT_MULT: 2.0, // 樹葉層高度乘數
  HEX_RADIUS_FULL: 0.9,   // 一般物件使用的 HEX_SIZE 比例
  HEX_RADIUS_PILLAR: 0.7, // 柱體使用的 HEX_SIZE 比例（更細）
  TREE_BASE_RATIO: 0.6,   // 樹冠底部寬度佔 baseWidth 比例
  TREE_RATIO_RANGE: 0.4,  // 樹冠寬度動態範圍
  TREE_LAYER_OVERLAP: 0.7, // 樹葉層縱向疊壓比例
} as const;

/**
 * 障礙物預渲染精靈（VISUAL_ROADMAP O1／O2）：tools/assets/blender/render_obstacle.py → pack_obstacles.py。
 * 錨點與尺寸讀 manifest；圖集未載入時退回 EnvironmentFactory 程序化外觀（ENV_SPRITE）。
 */
export const OBSTACLE_SPRITE = {
  dir: 'assets/obstacles',
  manifestPath: 'assets/obstacles/manifest.json',
  /** 合成畫布像素密度（每 canvas 單位幾 px）；與圖集 pxPerHex／HEX_SIZE 相同，不重取樣 */
  BAKE_SCALE: 2,
  /** 足跡陰影外擴（canvas 單位，含 blur 半徑） */
  SHADOW_PAD: 6,
  /** 循環影格排成一張圖的最大寬度（px） */
  SHEET_MAX_W: 2048,
  /**
   * 障礙物動態（VISUAL_ROADMAP O3）：烘成循環影格表，執行期仍只有一次 drawImage；每格相位依 q,r 雜湊錯開。
   *  - sway：以底部為軸斜切，頂端位移 amp（canvas 單位）
   *  - glint：一顆星芒沿最高晶柱往上滑，週期前 visible 比例可見（靜態本體＋星芒疊層，執行期只改位置與 alpha）
   *  - glow：從精靈取出發光部位（GLOW_KEYS[key]：熔岩橘／虛空紫），加法疊上並帶模糊光暈，亮度 0..amp 脈動（靜態本體＋發光疊層）
   *  只有 sway 烘成整張影格表；glint／glow 若也烘成影格表，熔岩圖 p99 實測多 3～5 ms（每根柱子各取一張大圖）。
   */
  ANIM: {
    TREE: { kind: 'sway', frames: 12, period: 4.5, amp: 3 },
    ICE_CRYSTAL: { kind: 'glint', frames: 16, period: 4, amp: 0.9, visible: 0.4, radius: 6 },
    OBSIDIAN_PILLAR: { kind: 'glow', frames: 12, period: 3, amp: 0.75, blurPx: 3, key: 'EMBER' },
    WALL: { kind: 'glow', frames: 12, period: 4, amp: 0.7, blurPx: 3, key: 'VIOLET' },
  } as Readonly<Record<string, ObstacleAnimConfig>>,
  /**
   * glow 取色：主通道（r 或 b）≥ min、主通道 ≥ g × ratio、另一個通道（b 或 r）≤ maxOther 的像素算發光部位。
   * EMBER＝黑曜柱岩漿裂縫（render_obstacle.py OBSIDIAN_GLOW），VIOLET＝虛空石碑脈絡與符文環（VOID_GLOW）。
   */
  GLOW_KEYS: {
    EMBER: { main: 'r', min: 170, ratio: 1.25, maxOther: 120 },
    VIOLET: { main: 'b', min: 200, ratio: 1.3, maxOther: 255 },
  } as Readonly<Record<'EMBER' | 'VIOLET', { main: 'r' | 'b'; min: number; ratio: number; maxOther: number }>>,
} as const;

export type ObstacleAnimConfig =
  | { kind: 'sway'; frames: number; period: number; amp: number }
  | { kind: 'glint'; frames: number; period: number; amp: number; visible: number; radius: number }
  | { kind: 'glow'; frames: number; period: number; amp: number; blurPx: number; key: 'EMBER' | 'VIOLET' };

export interface ObstacleStyle { main: string; light: string; dark: string; detail: string; highlight: string; sideLight?: string; sideDark?: string }

export const OBSTACLE_STYLES: Record<string, ObstacleStyle> = {
    'WALL': { main: '#475569', light: '#64748b', dark: '#334155', detail: '#94a3b8', highlight: '#cbd5e1' },
    'TREE': { main: '#3f6212', light: '#4d7c0f', dark: '#1a2e05', detail: '#84cc16', highlight: '#bef264' },
    'ICE_CRYSTAL': { main: '#7dd3fc', light: '#bae6fd', dark: '#0ea5e9', detail: '#e0f2fe', highlight: '#ffffff' },
    'OBSIDIAN_PILLAR': { main: '#18181b', light: '#27272a', dark: '#09090b', detail: '#ef4444', highlight: '#fca5a5' },
    'SANDSTONE': { main: '#b45309', light: '#d97706', dark: '#92400e', detail: '#f59e0b', highlight: '#fde047' }
};

/** 程序繪製參數：保留原始數值與運算次序。 */
export const TERRAIN_LOOP_DRAW = {
    /** 無效液面色的紅通道（0～255） */
    FALLBACK_RED: 239,
    /** 無效液面色的綠通道（0～255） */
    FALLBACK_GREEN: 68,
    /** 無效液面色的藍通道（0～255） */
    FALLBACK_BLUE: 68,
    /** 硬殼顆粒亂數流種子倍率（倍） */
    CRUST_GRAIN_SEED_MULT: 31,
    /** 硬殼裂縫淡化終點相對寬度（倍） */
    CRACK_FADE_END: 1.5,
    /** 硬殼板塊中心明度（倍） */
    PLATE_BRIGHTNESS: 1.12,
    /** 硬殼板塊向外減光（倍） */
    PLATE_DARKEN: 0.3,
    /** 硬殼高溫色混合強度（比例） */
    HEAT_MIX: 0.85,
    /** 硬殼漂移垂直變體偏移（倍） */
    DRIFT_Y_VARIANT: 0.61,
    /** 泡泡變體相位（週期比例） */
    BUBBLE_PHASE_VARIANT: 0.17,
    /** 泡泡可見週期（比例） */
    BUBBLE_VISIBLE: 0.7,
    /** 泡泡變體角偏移（rad） */
    BUBBLE_ANGLE_VARIANT: 1.3,
    /** 泡泡最小繪製半徑（px） */
    BUBBLE_MIN_RADIUS: 0.1,
} as const;

/** 程序繪製參數：保留原始數值與運算次序。 */
export const OBSTACLE_DRAW = {
    /** 動畫相位取樣縱座標倍率（倍） */
    PHASE_R_MULT: 7,
    /** 動畫相位取樣橫座標倍率（倍） */
    PHASE_Q_MULT: 13,
    /** 動畫相位取樣橫座標偏移（整數） */
    PHASE_Q_OFFSET: 5,
    /** 動畫相位取樣桶數（個） */
    PHASE_BUCKETS: 997,
    /** 星芒起始高度相對精靈高度（倍） */
    GLINT_HEIGHT_START: 0.3,
    /** 星芒移動高度相對精靈高度（倍） */
    GLINT_HEIGHT_TRAVEL: 0.55,
    /** 星芒畫布尺寸相對半徑（倍） */
    GLINT_CANVAS_DIAMETER: 3.4,
    /** 星芒主色漸層位置（比例） */
    GLINT_MAIN_STOP: 0.35,
    /** 星芒十字線寬（px） */
    GLINT_LINE_WIDTH: 0.8,
    /** 星芒十字半徑（倍） */
    GLINT_CROSS_RADIUS: 1.6,
} as const;

/** 程序繪製參數：保留原始數值與運算次序。 */
export const ENV_DRAW = {
    /** 牆頂面不透明度（比例） */
    WALL_CAP_ALPHA: 0.9,
    /** 牆頂細節半徑（倍） */
    WALL_DETAIL_RADIUS: 0.4,
    /** 岩塊輪廓節點數（個） */
    ROCK_SEGMENTS: 7,
    /** 岩塊基礎半徑（倍） */
    ROCK_RADIUS_BASE: 0.8,
    /** 岩塊半徑波動幅度（倍） */
    ROCK_RADIUS_WAVE: 0.2,
    /** 岩塊裂紋垂直終點（半徑倍數） */
    ROCK_CRACK_Y: 0.2,
    /** 大岩塊水平位置（px） */
    BIG_ROCK_X: 5,
    /** 大岩塊垂直位置（px） */
    BIG_ROCK_Y: 5,
    /** 大岩塊半徑（px） */
    BIG_ROCK_RADIUS: 22,
    /** 大岩塊高度（px） */
    BIG_ROCK_HEIGHT: 25,
    /** 中岩塊向左位移（px） */
    MID_ROCK_LEFT: 15,
    /** 中岩塊高度（px） */
    MID_ROCK_HEIGHT: 18,
    /** 中岩塊輪廓相位（rad） */
    MID_ROCK_SEED: 2.1,
    /** 小岩塊垂直位置（px） */
    SMALL_ROCK_Y: 15,
    /** 小岩塊半徑（px） */
    SMALL_ROCK_RADIUS: 12,
    /** 小岩塊高度（px） */
    SMALL_ROCK_HEIGHT: 12,
    /** 小岩塊輪廓相位（rad） */
    SMALL_ROCK_SEED: 4.3,
    /** 石柱符文光暈模糊（px） */
    PILLAR_RUNE_BLUR: 5,
    /** 平頂石柱符文半高（px） */
    FLAT_RUNE_HALF_HEIGHT: 15,
    /** 平頂石柱符文半寬（px） */
    FLAT_RUNE_HALF_WIDTH: 5,
    /** 尖頂石柱符文半高（px） */
    POINTY_RUNE_HALF_HEIGHT: 20,
    /** 尖頂符文分枝起點向上距離（px） */
    POINTY_RUNE_BRANCH_TOP: 10,
    /** 尖頂符文分枝橫向比例（倍） */
    POINTY_RUNE_BRANCH_X: 0.3,
    /** 尖頂符文分枝終點向上距離（px） */
    POINTY_RUNE_BRANCH_END: 5,
    /** 樹幹寬度（px） */
    TRUNK_WIDTH: 14,
    /** 樹幹底端延伸（px） */
    TRUNK_BASE_EXTENSION: 5,
    /** 尖頂版面樹冠寬度（倍） */
    POINTY_TREE_WIDTH: 0.9,
    /** 樹冠起始位置向下偏移（px） */
    CROWN_BASE_OFFSET: 5,
    /** 平頂樹冠下緣曲線深度（px） */
    FLAT_CROWN_CURVE: 8,
    /** 尖頂樹冠下緣凹點深度（px） */
    POINTY_CROWN_DIP: 5,
    /** 晶簇左肩高度（倍） */
    SHARD_LEFT_SHOULDER: 0.2,
    /** 晶簇右肩高度（倍） */
    SHARD_RIGHT_SHOULDER: 0.3,
    /** 晶簇亮面不透明度（倍） */
    SHARD_LIGHT_ALPHA: 0.6,
    /** 平頂左晶向左位移（px） */
    FLAT_LEFT_SHARD_X: 10,
    /** 平頂左晶垂直位置（px） */
    FLAT_LEFT_SHARD_Y: 5,
    /** 平頂左晶高度（倍） */
    FLAT_LEFT_SHARD_HEIGHT: 0.8,
    /** 平頂左晶向左傾角（rad） */
    FLAT_LEFT_SHARD_TILT: 0.2,
    /** 平頂右晶半寬（px） */
    FLAT_RIGHT_SHARD_WIDTH: 12,
    /** 平頂右晶高度（倍） */
    FLAT_RIGHT_SHARD_HEIGHT: 0.6,
    /** 平頂右晶傾角（rad） */
    FLAT_RIGHT_SHARD_TILT: 0.2,
    /** 平頂主晶垂直位置（px） */
    FLAT_MAIN_SHARD_Y: 8,
    /** 平頂主晶半寬（px） */
    FLAT_MAIN_SHARD_WIDTH: 18,
    /** 平頂主晶高度（倍） */
    FLAT_MAIN_SHARD_HEIGHT: 1.1,
    /** 尖頂主晶垂直位置（px） */
    POINTY_MAIN_SHARD_Y: 5,
    /** 尖頂主晶半寬（px） */
    POINTY_MAIN_SHARD_WIDTH: 15,
    /** 尖頂左晶向左位移（px） */
    POINTY_LEFT_SHARD_X: 8,
    /** 尖頂左晶半寬（px） */
    POINTY_LEFT_SHARD_WIDTH: 8,
    /** 尖頂左晶高度（倍） */
    POINTY_LEFT_SHARD_HEIGHT: 0.6,
    /** 尖頂左晶向左傾角（rad） */
    POINTY_LEFT_SHARD_TILT: 0.15,
    /** 尖頂右晶水平位置（px） */
    POINTY_RIGHT_SHARD_X: 8,
    /** 尖頂右晶半寬（px） */
    POINTY_RIGHT_SHARD_WIDTH: 8,
    /** 尖頂右晶高度（倍） */
    POINTY_RIGHT_SHARD_HEIGHT: 0.6,
    /** 尖頂右晶傾角（rad） */
    POINTY_RIGHT_SHARD_TILT: 0.15,
} as const;

/** 具名參數：保持原值與運算次序。 */
export const ENV_COLORS = {
    /** 六角陰影填色（顏色） */
    HEX_SHADOW_FILL: 'rgba(0,0,0,0.3)',
    /** 接縫描邊顏色（顏色） */
    SEAM_STROKE: 'rgba(0,0,0,0.2)',
    /** 頂蓋填色（顏色） */
    CAP_FILL: '#000',
    /** 樹幹填色（顏色） */
    TRUNK_FILL: '#3f2e1e',
    /** 邊緣描邊顏色（顏色） */
    EDGE_STROKE: 'rgba(255,255,255,0.1)',
} as const;
