// 量測與 e2e 工具開頁時釘住渲染器（ADR 0049）：預設改成 3D 之後，2.5D 的保真基準、perf、e2e 不能跟著翻。
// 網址已經寫了 r3d（例如 --query=r3d=1 或 r3d-* 工具）就照它，沒寫才補 r3d=0。
// 參數名的正本是 constants/displayOptions.ts 的 DISPLAY_OPTIONS.renderer3d（RENDER_QUALITY.R3D_QUERY_KEY）；
// 這裡是 node 腳本、讀不到 TS 常數，tests/DisplayOptions.test.ts 檢查兩者一致。
export const RENDERER_QUERY_KEY = 'r3d';
export const RENDERER_2D_VALUE = '0';

/** 沒寫渲染器就補 r3d=0（2.5D）；保留原本的字串寫法（?mute 不會變成 ?mute=） */
export function pinRenderer(url) {
    const s = String(url);
    if (new RegExp(`[?&]${RENDERER_QUERY_KEY}(=|&|#|$)`).test(s)) return s;
    const hash = s.indexOf('#');
    const head = hash < 0 ? s : s.slice(0, hash);
    const tail = hash < 0 ? '' : s.slice(hash);
    const sep = head.includes('?') ? (head.endsWith('?') || head.endsWith('&') ? '' : '&') : '?';
    return `${head}${sep}${RENDERER_QUERY_KEY}=${RENDERER_2D_VALUE}${tail}`;
}
