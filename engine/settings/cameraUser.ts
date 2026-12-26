// ╔══════════════════════════════════════════════════════════╗
// ║  cameraUser — 使用者鏡頭參數的預設與唯一寫入口             ║
// ║  定義在 constants/camera.ts 的 CAMERA_USER；值存在         ║
// ║  DirectorSystem.user；UICommandSystem 收 SET_CAMERA_USER   ║
// ║  時呼叫 applyCameraUser。                                  ║
// ╚══════════════════════════════════════════════════════════╝

import { CAMERA_USER, type CameraUserValues } from '../../constants';

export function cameraUserDefaults(): CameraUserValues {
    return {
        auto: CAMERA_USER.auto.default,
        closeness: CAMERA_USER.closeness.default,
        follow: CAMERA_USER.follow.default,
        shake: CAMERA_USER.shake.default,
    };
}

/** 只改有給、而且有效的欄位；數字夾在 CAMERA_USER 的範圍內 */
export function applyCameraUser(user: CameraUserValues, patch: Partial<CameraUserValues>): void {
    if (typeof patch.auto === 'boolean') user.auto = patch.auto;
    for (const key of ['closeness', 'follow', 'shake'] as const) {
        const value = patch[key];
        if (typeof value !== 'number' || !Number.isFinite(value)) continue;
        user[key] = Math.max(CAMERA_USER[key].min, Math.min(CAMERA_USER[key].max, value));
    }
}
