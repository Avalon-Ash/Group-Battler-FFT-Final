// ╔══════════════════════════════════════════════════════════╗
// ║  displayOptions — 畫面選項正本表（ADR 0049）               ║
// ║  職責：每個玩家可切換的畫面選項只在這裡定義一次：網址參    ║
// ║        數名與開關值、預設、是否只對 3D 有效、切換要不要重  ║
// ║        載、設定面板的圖示與英文短標。                      ║
// ║  下游：engine/settings/DisplayOptions.ts（解析與保存，唯一  ║
// ║        碰 localStorage 處）；設定面板、Render3DGate、      ║
// ║        Render3D、AutoBench 都讀解析結果，不自己讀網址。    ║
// ║  [ARCH] 這幾個選項的網址參數名與開的值只定義在這裡（各功   ║
// ║         能的常數不再帶 QUERY_*）；渲染器沿用               ║
// ║         RENDER_QUALITY.R3D_QUERY_KEY。不 import             ║
// ║         constants/render3d.ts：本表在進入點，那份不是。     ║
// ║         除錯旗標（cover、sides、bell、obst3d…）不進這張    ║
// ║         表，留在網址。                                     ║
// ╚══════════════════════════════════════════════════════════╝

import { RENDER_QUALITY } from './render';

export interface DisplayOptionDef {
    /** 網址參數名 */
    readonly query: string;
    /** 網址值等於它＝開（渲染器例外：除了關的值以外都算開，沿用 ?r3d=1 的舊寫法） */
    readonly on: string;
    /** 網址值等於其中之一＝關 */
    readonly off: readonly string[];
    /** 網址與已存設定都沒寫時的值 */
    readonly default: boolean;
    /** 只對哪條管線有效（另一條時面板顯示停用）；null＝兩條都有效 */
    readonly only: '3d' | '2d' | null;
    /** 切換後要重新載入頁面才生效 */
    readonly reload: boolean;
    /** 面板圖示（components/ui/icons 的 Icons 鍵）、英文短標、一行說明 */
    readonly icon: 'World3d' | 'LowLight' | 'CloseCam' | 'TiltShift' | 'Particles' | 'Halftone' | 'HueCurve' | 'FxTone' | 'Align25';
    /** 另一個選項開著時這個沒有作用（面板顯示停用、渲染器不套用）；值是 DISPLAY_OPTIONS 的鍵 */
    readonly overriddenBy?: string;
    readonly label: string;
    readonly hint: string;
}

/** 關的網址值（各選項共用） */
const OFF_VALUES = ['0', 'false'] as const;

export const DISPLAY_OPTIONS = {
    /** 渲染器：開＝3D（three.js），關＝2.5D（Canvas 2D＋打光）。ADR 0048 雙管線並存；預設 3D（使用者 12-09） */
    renderer3d: { query: RENDER_QUALITY.R3D_QUERY_KEY, on: '1', off: OFF_VALUES, default: true, only: null, reload: true, icon: 'World3d', label: '3D WORLD', hint: '關掉改用 2.5D（重新載入）' },
    /** 低環境光（R3D_LIGHT_MOOD.LOW）：地面退暗、技能光與單位跳出來；3D 預設開（ADR 0049）。地被光池與焦痕在建構時決定，所以要重載 */
    lowLight: { query: 'light', on: 'low', off: OFF_VALUES, default: true, only: '3d', reload: true, icon: 'LowLight', label: 'LOW LIGHT', hint: '地面退暗，技能光與單位更突出' },
    /** 導播鏡頭拉近（DIRECTOR_CLOSE）。這一項到 halftone 是 last-mile 提案 P2、P5～P7，使用者 12-09 定為預設開（ADR 0050） */
    camClose: { query: 'cam', on: 'close', off: OFF_VALUES, default: true, only: '3d', reload: false, icon: 'CloseCam', label: 'CLOSE CAM', hint: '導播鏡頭拉近' },
    /** 移軸景深（R3D_POST_PROPOSALS.TILT） */
    tiltShift: { query: 'tilt', on: '1', off: OFF_VALUES, default: true, only: '3d', reload: false, icon: 'TiltShift', label: 'TILT SHIFT', hint: '島外模糊的移軸景深' },
    /** 飄落粒子（R3D_AMBIENT_FALL）；場景物件在建構時建立，所以要重載 */
    ambientFall: { query: 'fall', on: '1', off: OFF_VALUES, default: true, only: '3d', reload: true, icon: 'Particles', label: 'PARTICLES', hint: '戰場上空的飄落粒子' },
    /** 網點後製（R3D_POST_PROPOSALS.DOTS） */
    halftone: { query: 'dots', on: '1', off: OFF_VALUES, default: true, only: '3d', reload: false, icon: 'Halftone', label: 'HALFTONE', hint: '暗部網點後製' },
    /**
     * 2.5D 對齊 3D 的外觀（階段 4，docs/plans/stage4-25d-align.md；參數 data/terrain/align25.ts）：色表底色、夜空與小浮島、
     * 紅格、側面與頂緣、障礙物與地被換色。使用者 12-09 定為預設開（2.5D 保真基準照這版重錄）；地塊與圖集在載入時決定，所以要重載
     */
    align25: { query: 'align25', on: '1', off: OFF_VALUES, default: true, only: '2d', reload: true, icon: 'Align25', label: '3D LOOK', hint: '2.5D 改成 3D 的色調、夜空與小浮島（重新載入）' },
    /**
     * 整幀保色相的亮度曲線（last-mile 提案 P1；使用者 12-09 定為預設開）：每個像素都走 FxToneMapping 的保色相那條，
     * 取代 ACES＋特效權重。開著時 fxTone 沒有作用（橋也不必多畫權重那一次）
     */
    hueCurve: { query: 'tonecurve', on: 'hue', off: OFF_VALUES, default: true, only: '3d', reload: false, icon: 'HueCurve', label: 'HUE CURVE', hint: '整個畫面的亮部保留顏色' },
    /** 特效亮部保色相（R3D_FX_TONE）：加法特效疊亮處不洗成白、留住色相；使用者 12-09 定預設開。hueCurve 開著時沒有作用 */
    fxTone: { query: 'fxtone', on: '1', off: OFF_VALUES, default: true, only: '3d', reload: false, icon: 'FxTone', label: 'FX COLOR', hint: '特效亮部保留顏色，不洗成白', overriddenBy: 'hueCurve' },
} as const satisfies Record<string, DisplayOptionDef>;

export type DisplayOptionKey = keyof typeof DISPLAY_OPTIONS;
export type DisplayOptionValues = Record<DisplayOptionKey, boolean>;

/** 被哪個開著的選項蓋過（DisplayOptionDef.overriddenBy）；沒有＝null。面板與渲染器都用這一個判斷 */
export function overridingOption(key: DisplayOptionKey, values: Readonly<DisplayOptionValues>): DisplayOptionKey | null {
    const by = (DISPLAY_OPTIONS[key] as DisplayOptionDef).overriddenBy as DisplayOptionKey | undefined;
    return by !== undefined && values[by] ? by : null;
}

/** 面板與解析器的順序 */
export const DISPLAY_OPTION_KEYS = Object.keys(DISPLAY_OPTIONS) as DisplayOptionKey[];

/** 已存設定的 localStorage 鍵（只有 engine/settings/DisplayOptions.ts 碰它） */
export const DISPLAY_OPTIONS_STORAGE_KEY = 'tactical.displayOptions.v1';

/**
 * 3D 自動退回 2.5D（ADR 0049）：WebGL2 不可用、建立失敗、context 遺失後 RESTORE_WAIT_MS 內沒還原。
 * 退回只記在這個分頁（sessionStorage），不改已存設定：一次暫時失敗不會永久降級，關掉分頁重開會再試 3D。
 */
export const R3D_FALLBACK = {
    SESSION_KEY: 'tactical.r3dFallback',
    /** 建立失敗時的錯誤訊息（重載後面板顯示，實機沒有開發者工具也看得到原因） */
    DETAIL_KEY: 'tactical.r3dFallbackDetail',
    /** 錯誤訊息最多留幾個字：夠看出是哪一行丟的，又不會撐爆面板 */
    DETAIL_MAX_CHARS: 300,
    /** context 遺失後等瀏覽器還原的時間；過了就退回並重載（手機切回 App 時通常 1 秒內還原） */
    RESTORE_WAIT_MS: 5000,
} as const;
