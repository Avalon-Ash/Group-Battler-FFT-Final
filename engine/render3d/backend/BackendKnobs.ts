// ╔══════════════════════════════════════════════════════════╗
// ║  BackendKnobs — 量測用的後端旋鈕（建立時讀）              ║
// ║  職責：自動量測（?bench=knobs）要比的設定裡，只能在建立    ║
// ║        渲染器時決定的那幾個（多重取樣、場景緩衝格式）。    ║
// ║  上游：engine/bench/AutoBench 把這一組要的值存進           ║
// ║        sessionStorage 後重新載入頁面；Render3D 在建構時讀。║
// ║  [ARCH] 預設不作用：網址沒有 bench 參數、或沒存值，       ║
// ║  回空物件，行為和沒有這個檔案時一樣。                      ║
// ╚══════════════════════════════════════════════════════════╝

import { BENCH_PARAM } from '../../../data/bench/benchPlans';

export interface BackendKnobs {
    /** 多重取樣樣本數（0＝關） */
    msaa?: number;
    /** false＝場景緩衝用 8 位元；沒寫＝裝置支援就用半浮點 */
    hdr?: boolean;
    /** false＝不加泛光（色調映射照做）；沒寫＝開 */
    bloom?: boolean;
    /** false＝不畫也不取樣陰影；沒寫＝開 */
    shadows?: boolean;
    /** false＝後製不加大氣（遮蔽、高度霧）；沒寫＝開 */
    atmosphere?: boolean;
}

export function readBackendKnobs(): BackendKnobs {
    try {
        if (!new URLSearchParams(window.location.search).has(BENCH_PARAM.QUERY_PLAN)) return {};
        const raw = window.sessionStorage.getItem(BENCH_PARAM.KNOBS_STORAGE_KEY);
        return raw ? (JSON.parse(raw) as BackendKnobs) : {};
    } catch {
        return {};
    }
}
