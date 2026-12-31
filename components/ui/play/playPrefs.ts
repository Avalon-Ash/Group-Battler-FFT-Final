import { PLAY_PARAM } from '../../../constants';

/**
 * PLAY 模式本機偏好（ADR 0026 K3）：只被延遲載入的 PlaySetup／PlayHUD 引用，不進進入點。
 * 鍵名常數集中於此唯一擁有者。
 */
const PLAY_PREFS_STORAGE_KEY = 'tactical_play_prefs';
/** Quick Cast 預設開（ADR 0056，MOBA 式：技能鍵＋滑鼠指向直接放）；只作用於鍵盤快捷鍵 */
const DEFAULT_QUICK_CAST = true;
/** 安全框預設不畫（12-15 要求畫出，12-16 試玩後改口：不該顯示）；選主角畫面可開。鏡頭照樣夾在框內 */
const DEFAULT_SHOW_SAFE_FRAME = false;

/** 觸控裝置（粗指標）：瞄準提示不提鍵盤、選主角不顯示鍵盤用的 Quick Cast 開關。 */
export const isCoarsePointer = (): boolean =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;

function reportStorageError(op: string, err: unknown): void {
    if (typeof console !== 'undefined' && typeof console.warn === 'function') {
        console.warn(`[playPrefs] ${op} failed:`, err);
    }
}

function readPrefs(): Record<string, unknown> {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    try {
        const raw = window.localStorage.getItem(PLAY_PREFS_STORAGE_KEY);
        const parsed: unknown = raw ? JSON.parse(raw) : null;
        return typeof parsed === 'object' && parsed !== null ? { ...parsed } : {};
    } catch (err: unknown) {
        reportStorageError('load', err);
        return {};
    }
}

/** 只改一個鍵，其他偏好保留 */
function writePref(key: string, value: boolean | number): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
        window.localStorage.setItem(PLAY_PREFS_STORAGE_KEY, JSON.stringify({ ...readPrefs(), [key]: value }));
    } catch (err: unknown) {
        reportStorageError('save', err);
    }
}

const readBool = (key: string, fallback: boolean): boolean => {
    const v = readPrefs()[key];
    return typeof v === 'boolean' ? v : fallback;
};

export const readQuickCast = (): boolean => readBool('quickCast', DEFAULT_QUICK_CAST);
export const writeQuickCast = (quickCast: boolean): void => writePref('quickCast', quickCast);
/** 選主角畫面挑的走路速度倍率；沒挑過、或存的值已經不在選項裡就用預設 */
export const readPace = (): number => {
    const v = readPrefs().pace;
    return PLAY_PARAM.PACES.find((p) => p === v) ?? PLAY_PARAM.DEFAULT_PACE;
};
export const writePace = (pace: number): void => writePref('pace', pace);
export const readShowSafeFrame = (): boolean => readBool('showSafeFrame', DEFAULT_SHOW_SAFE_FRAME);
export const writeShowSafeFrame = (show: boolean): void => writePref('showSafeFrame', show);
/** PLAY 記住的鏡頭縮放（使用者 2026-12-15：「記住我調的距離」）；沒調過是 null。範圍由 CameraSystem 夾 */
export const readPlayZoom = (): number | null => {
    const v = readPrefs().zoom;
    return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null;
};
export const writePlayZoom = (zoom: number): void => writePref('zoom', zoom);
