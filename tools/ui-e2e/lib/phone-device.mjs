// ╔══════════════════════════════════════════════════════════════════╗
// ║  phone-device — 手機條件與 iOS 能力裁剪的共用設定（SSOT）          ║
// ║  職責：集中定義 iPhone 14 Pro 視窗／DPR／觸控設定、GPU 旗標、     ║
// ║        ios-constraints-shim 與 ios-profile.json 載入。           ║
// ║  上游：tools/ui-e2e/r3d-area-multi.mjs、                         ║
// ║        tools/ui-e2e/r3d-phone-board.mjs。                        ║
// ╚══════════════════════════════════════════════════════════════════╝

import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const LIB_DIR = dirname(fileURLToPath(import.meta.url));
const UI_E2E_DIR = resolve(LIB_DIR, '..');

/** iPhone 14 Pro Safari 視窗（CSS 像素）與裝置像素比 */
export const PHONE_DEVICE = { width: 393, height: 695, scale: 3 };

/** Playwright BrowserContext 的手機條件（isMobile＋hasTouch 讓 pointer: coarse 成立） */
export const PHONE_CONTEXT_OPTIONS = {
    viewport: { width: PHONE_DEVICE.width, height: PHONE_DEVICE.height },
    deviceScaleFactor: PHONE_DEVICE.scale,
    hasTouch: true,
    isMobile: true,
};

/** 無頭 Chromium 共用 GPU 與字體對比旗標 */
export const PHONE_GPU_FLAGS = [
    '--enable-gpu-rasterization',
    '--ignore-gpu-blocklist',
    '--disable-features=UseGammaContrastRegistrySettings',
];

/** 依 gpu 模式（'high' | 'low'）組成瀏覽器啟動旗標 */
export function phoneGpuLaunchArgs(gpu = 'high') {
    return [
        ...PHONE_GPU_FLAGS,
        gpu === 'high' ? '--force_high_performance_gpu' : '--force_low_power_gpu',
    ];
}

/** 讀取 ios-constraints-shim.js 與 ios-profile.json（若存在且有 webgl2 欄位） */
export function loadIosSimEnv() {
    const shim = readFileSync(resolve(LIB_DIR, 'ios-constraints-shim.js'), 'utf8');
    const profilePath = resolve(UI_E2E_DIR, 'ios-profile.json');
    let profile = null;
    if (existsSync(profilePath)) {
        const parsed = JSON.parse(readFileSync(profilePath, 'utf8'));
        if (parsed && parsed.webgl2) profile = parsed;
    }
    return { shim, profile };
}

/** 頁面載入前注入 iOS 裝置能力裁剪與記帳腳本 */
export async function attachIosSim(page, { shim, profile }) {
    await page.addInitScript((cfg) => { window.__IOS_SIM_CONFIG__ = cfg; }, { profile });
    await page.addInitScript(shim);
}
