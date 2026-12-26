// ╔══════════════════════════════════════════════════════════╗
// ║  cameraUser — 使用者鏡頭參數的讀、寫、存                   ║
// ║  定義在 constants/camera.ts 的 CAMERA_USER；值在           ║
// ║  DirectorSystem.user。UICommandSystem 收 SET_CAMERA_USER   ║
// ║  時呼叫 applyCameraUser；localStorage 只在這裡碰。         ║
// ╚══════════════════════════════════════════════════════════╝

import { CAMERA_USER, CAMERA_USER_DEFAULTS, CAMERA_USER_STORAGE_KEY, type CameraUserValues } from '../../constants';

/** 只改有給、而且有效的欄位；數字夾在 CAMERA_USER 的範圍內 */
function merge(user: CameraUserValues, patch: Partial<Record<keyof CameraUserValues, unknown>>): void {
    if (typeof patch.auto === 'boolean') user.auto = patch.auto;
    for (const key of ['closeness', 'follow', 'shake'] as const) {
        const value = patch[key];
        if (typeof value !== 'number' || !Number.isFinite(value)) continue;
        user[key] = Math.max(CAMERA_USER[key].min, Math.min(CAMERA_USER[key].max, value));
    }
}

/** 存過的值；沒存過、存壞了或沒有瀏覽器時是預設 */
export function readCameraUser(): CameraUserValues {
    const user = { ...CAMERA_USER_DEFAULTS };
    if (typeof window === 'undefined') return user;
    try {
        const saved: unknown = JSON.parse(window.localStorage?.getItem(CAMERA_USER_STORAGE_KEY) ?? 'null');
        if (typeof saved === 'object' && saved !== null) merge(user, saved);
    } catch { /* 存壞了就用預設 */ }
    return user;
}

export function applyCameraUser(user: CameraUserValues, patch: Partial<CameraUserValues>): void {
    merge(user, patch);
    if (typeof window === 'undefined') return;
    try {
        window.localStorage?.setItem(CAMERA_USER_STORAGE_KEY, JSON.stringify(user));
    } catch { /* 存不了就只在這次有效 */ }
}
