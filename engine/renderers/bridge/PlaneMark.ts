// ╔══════════════════════════════════════════════════════════╗
// ║  PlaneMark — 「現在畫的這個零件在哪個平面」的標記          ║
// ║  職責：drawPart 在貼圖的那一刻把自己的 ground 標記寫在     ║
// ║        這裡，貼完清掉。記錄畫布（MaskRecorder）記每一筆    ║
// ║        貼圖時讀它；畫家橋照它決定貼地或直立（ADR 0039）。  ║
// ║  [ARCH] 唯一寫入者：VFXPartStore.drawPart。其他 painter    ║
// ║  直接貼圖時是 UNMARKED，由所屬的段給預設                   ║
// ║  （BridgeFrame 的 BRIDGE_SEGMENT_PLANE）。                 ║
// ║  [ARCH] 這個檔會進進入點（drawPart 在那裡），所以只放      ║
// ║  這幾行；紀錄格式在 BridgeFrame.ts（延後載入）。           ║
// ╚══════════════════════════════════════════════════════════╝

/** 平面的種類：直立（鉛直面）或貼地（水平面） */
export const BridgePlane = { UPRIGHT: 0, GROUND: 1 } as const;
export type BridgePlaneKind = typeof BridgePlane[keyof typeof BridgePlane];

/** 沒有經 drawPart：平面由所屬的段決定 */
export const UNMARKED_PLANE = -1;

/** current＝BridgePlane 的值或 UNMARKED_PLANE */
export const planeMark: { current: number } = { current: UNMARKED_PLANE };
