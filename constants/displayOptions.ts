// ╔══════════════════════════════════════════════════════════╗
// ║  displayOptions — 畫面選項正本表（ADR 0049）               ║
// ║  職責：每個玩家可切換的畫面選項只在這裡定義一次：網址參    ║
// ║        數名與開關值、預設、切換要不要重載、設定面板的圖示  ║
// ║        與英文短標。3D 開不起來時的處理參數也在這裡。       ║
// ║  下游：engine/settings/DisplayOptions.ts（解析與保存，唯一  ║
// ║        碰 localStorage 處）；設定面板、Render3D 都讀解析   ║
// ║        結果，不自己讀網址。                                ║
// ║  [ARCH] 這幾個選項的網址參數名與開的值只定義在這裡（各功   ║
// ║         能的常數不再帶 QUERY_*）。不 import                 ║
// ║         constants/render3d.ts：本表在進入點，那份不是。     ║
// ║         除錯旗標（cover、sides、bell、obst3d…）不進這張    ║
// ║         表，留在網址。                                     ║
// ╚══════════════════════════════════════════════════════════╝

export interface DisplayOptionDef {
    /** 網址參數名 */
    readonly query: string;
    /** 網址值等於它＝開 */
    readonly on: string;
    /** 網址值等於其中之一＝關 */
    readonly off: readonly string[];
    /** 網址與已存設定都沒寫時的值 */
    readonly default: boolean;
    /** 切換後要重新載入頁面才生效 */
    readonly reload: boolean;
    /** 面板圖示（components/ui/icons 的 Icons 鍵）、英文短標、一行說明 */
    readonly icon: 'LowLight' | 'CloseCam' | 'TiltShift' | 'Particles' | 'Halftone' | 'HueCurve' | 'FxTone';
    /** 另一個選項開著時這個沒有作用（面板顯示停用、渲染器不套用）；值是 DISPLAY_OPTIONS 的鍵 */
    readonly overriddenBy?: string;
    readonly label: string;
    readonly hint: string;
}

/** 關的網址值（各選項共用） */
const OFF_VALUES = ['0', 'false'] as const;

export const DISPLAY_OPTIONS = {
    /** 低環境光（R3D_LIGHT_MOOD.LOW）：地面退暗、技能光與單位跳出來；3D 預設開（ADR 0049）。地被光池與焦痕在建構時決定，所以要重載 */
    lowLight: { query: 'light', on: 'low', off: OFF_VALUES, default: true, reload: true, icon: 'LowLight', label: 'LOW LIGHT', hint: '地面退暗，技能光與單位更突出' },
    /** 導播鏡頭拉近（DIRECTOR_CLOSE）。這一項到 halftone 是 last-mile 提案 P2、P5～P7，使用者 12-09 定為預設開（ADR 0050） */
    camClose: { query: 'cam', on: 'close', off: OFF_VALUES, default: true, reload: false, icon: 'CloseCam', label: 'CLOSE CAM', hint: '導播鏡頭拉近' },
    /** 移軸景深（R3D_POST_PROPOSALS.TILT） */
    tiltShift: { query: 'tilt', on: '1', off: OFF_VALUES, default: true, reload: false, icon: 'TiltShift', label: 'TILT SHIFT', hint: '島外模糊的移軸景深' },
    /** 飄落粒子（R3D_AMBIENT_FALL）；場景物件在建構時建立，所以要重載 */
    ambientFall: { query: 'fall', on: '1', off: OFF_VALUES, default: true, reload: true, icon: 'Particles', label: 'PARTICLES', hint: '戰場上空的飄落粒子' },
    /** 網點後製（R3D_POST_PROPOSALS.DOTS） */
    halftone: { query: 'dots', on: '1', off: OFF_VALUES, default: true, reload: false, icon: 'Halftone', label: 'HALFTONE', hint: '暗部網點後製' },
    /**
     * 整幀保色相的亮度曲線（last-mile 提案 P1；使用者 12-09 定為預設開）：每個像素都走 FxToneMapping 的保色相那條，
     * 取代 ACES＋特效權重。開著時 fxTone 沒有作用（橋也不必多畫權重那一次）
     */
    hueCurve: { query: 'tonecurve', on: 'hue', off: OFF_VALUES, default: true, reload: false, icon: 'HueCurve', label: 'HUE CURVE', hint: '整個畫面的亮部保留顏色' },
    /** 特效亮部保色相（LIGHTING.FX_TONE，ADR 0033；開案書 fx-tone）：加法特效疊亮處不洗成白、留住色相；使用者 12-09 定預設開。hueCurve 開著時沒有作用 */
    fxTone: { query: 'fxtone', on: '1', off: OFF_VALUES, default: true, reload: false, icon: 'FxTone', label: 'FX COLOR', hint: '特效亮部保留顏色，不洗成白', overriddenBy: 'hueCurve' },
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
 * 3D 開不起來時的處理（engine/render3d/Render3DGate）：建立失敗、context 遺失沒還原，先自動重載一次；冷卻時間內再失敗、
 * 或沒有 WebGL2，顯示失敗畫面（index.html 的 #r3d-failure）。
 */
export const R3D_FAILURE = {
    /** 這個分頁上次自動重載的時間（sessionStorage，epoch 毫秒） */
    SESSION_KEY: 'tactical.r3dRetried',
    /** 自動重載之後這麼久以內不再自動重載：打一陣子就遺失 context 的裝置會看到失敗畫面，不會一直重載 */
    RELOAD_COOLDOWN_MS: 10 * 60 * 1000,
    /** 失敗畫面上的錯誤訊息最多留幾個字：夠看出是哪一行丟的，又不會撐爆畫面 */
    DETAIL_MAX_CHARS: 300,
    /** context 遺失後等瀏覽器還原的時間；過了就當成失敗（手機切回 App 時通常 1 秒內還原） */
    RESTORE_WAIT_MS: 5000,
} as const;
