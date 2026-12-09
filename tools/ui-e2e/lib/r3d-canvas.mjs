/**
 * 新渲染器（?r3d=1）的 GL 畫布截圖：把 2D 疊層、HUD、工具列都藏起來，只留 GL 畫布再截。
 * 用途：凍結檢查（連拍兩張要逐像素相同）只看世界本身，不被 HUD 上每秒更新的字樣（FPS）干擾。
 * 主畫布（2D）是同一個容器裡的第一張 canvas，GL 畫布是第二張（components/GameCanvas）。
 * 註：r3d-shots.mjs、r3d-xray-check.mjs 各有一份同樣的內嵌寫法（之前就有，沒有改）。
 */
const HIDE_STYLE_ID = 'r3d-probe-hide';
/** 加上隱藏樣式後等這麼久再截圖（讓瀏覽器重新合成一次） */
const HIDE_SETTLE_MS = 60;

export async function shotGlOnly(page) {
    await page.evaluate((id) => {
        const main = document.querySelector('canvas');
        main.parentElement.querySelectorAll('canvas')[1].setAttribute('data-r3d-probe', '');
        const hide = document.createElement('style');
        hide.id = id;
        hide.textContent = 'body * { visibility: hidden !important; } canvas[data-r3d-probe] { visibility: visible !important; }';
        document.head.appendChild(hide);
    }, HIDE_STYLE_ID);
    await page.waitForTimeout(HIDE_SETTLE_MS);
    const buf = await page.screenshot();
    await page.evaluate((id) => document.getElementById(id)?.remove(), HIDE_STYLE_ID);
    await page.waitForTimeout(HIDE_SETTLE_MS);
    return buf;
}
