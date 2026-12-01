// ╔══════════════════════════════════════════════════════════╗
// ║  benchPlans — 自動量測（?bench=<plan>）的劇本與參數        ║
// ║  職責：每個量測點跑哪幾組、每組播哪一份固定回放、暖機與    ║
// ║        量測各多久。純資料；engine/bench/ 讀它。            ║
// ║  上游：docs/plans/render-arch/MEASUREMENT.md §2.1。回放檔  ║
// ║        由 npm run bench:record 產生（tools/replay/         ║
// ║        record-bench.mjs），放在 public/replays/。          ║
// ║  [ARCH] 回放檔記的是開戰快照＋種子＋指令：模擬規則改了     ║
// ║  就要重錄（那時新舊量測不能直接比）。                      ║
// ╚══════════════════════════════════════════════════════════╝

export interface BenchGroup {
    /** 回報裡的代號 */
    id: string;
    /** 給人看的名字 */
    label: string;
    /** public/replays/ 底下的檔名 */
    replay: string;
    /** 這份回放的單位數（回報與驗收用） */
    units: number;
    /** 畫家橋（記錄端 capture、橋的 sync 與提交）這一組開不開；沒寫＝開。關的時候單位、陰影、打光、後製、模擬、HUD 疊層照跑 */
    bridge?: boolean;
    /** 這一組把畫質階層釘在哪一階（RenderQuality 的 0～3）；沒寫＝不動（網址的 ?quality 或自適應） */
    pinTier?: number;
    /** 這一組 3D 場景緩衝寬高的量測倍率（只降解析度，繪製次數與四邊形數不變）；沒寫＝1 */
    bufferScale?: number;
}

/** 量測點 A（畫家橋接上特效之後）：三組 */
const POINT_A: readonly BenchGroup[] = [
    { id: 'u20', label: '20 units', replay: 'bench-20.json', units: 20 },
    { id: 'u40', label: '40 units', replay: 'bench-40.json', units: 40 },
    { id: 'u40ult', label: '40 units, ultimates', replay: 'bench-40-ult.json', units: 40 },
];

/** 關橋對照（?bench=bridge）釘住的畫質階層：三組同一個解析度，自適應畫質不在量測中改它 */
const BRIDGE_AB_PIN_TIER = 0;
/** 關橋對照：最重的回放，橋開、橋關、橋開各一組（第二組開橋用來看手機發熱的漂移） */
const BRIDGE_AB: readonly BenchGroup[] = [
    { id: 'bridge-on-1', label: '40 units, ultimates, bridge ON (1st)', replay: 'bench-40-ult.json', units: 40, bridge: true, pinTier: BRIDGE_AB_PIN_TIER },
    { id: 'bridge-off', label: '40 units, ultimates, bridge OFF', replay: 'bench-40-ult.json', units: 40, bridge: false, pinTier: BRIDGE_AB_PIN_TIER },
    { id: 'bridge-on-2', label: '40 units, ultimates, bridge ON (2nd)', replay: 'bench-40-ult.json', units: 40, bridge: true, pinTier: BRIDGE_AB_PIN_TIER },
];

/**
 * 像素量對照（?bench=pixels）降解析度那一組的緩衝倍率（寬高各乘）：0.6 → 像素數約 0.36 倍（< 一半），
 * 又不到小得讓單位與四邊形看不清。畫質階層同 BRIDGE_AB_PIN_TIER，兩組之間只有這個倍率不同。
 */
const PIXELS_PROBE_BUFFER_SCALE = 0.6;
/** 像素量對照：最重回放、橋都開，原解析度 → 只降解析度 → 原解析度（第三組看手機發熱的漂移） */
const PIXELS_AB: readonly BenchGroup[] = [
    { id: 'pixels-full-1', label: '40 units, ultimates, full buffer (1st)', replay: 'bench-40-ult.json', units: 40, bridge: true, pinTier: BRIDGE_AB_PIN_TIER },
    { id: 'pixels-low', label: `40 units, ultimates, buffer x${PIXELS_PROBE_BUFFER_SCALE}`, replay: 'bench-40-ult.json', units: 40, bridge: true, pinTier: BRIDGE_AB_PIN_TIER, bufferScale: PIXELS_PROBE_BUFFER_SCALE },
    { id: 'pixels-full-2', label: '40 units, ultimates, full buffer (2nd)', replay: 'bench-40-ult.json', units: 40, bridge: true, pinTier: BRIDGE_AB_PIN_TIER },
];

/** 像素量分離（?bench=split）：橋開、橋關、橋開。前兩組同緩衝倍率、只差橋；第三組回原解析度，對照上一趟的橋開數字，看手機狀態有沒有漂 */
const SPLIT_AB: readonly BenchGroup[] = [
    { id: 'split-on-low', label: `40 units, ultimates, bridge ON, buffer x${PIXELS_PROBE_BUFFER_SCALE}`, replay: 'bench-40-ult.json', units: 40, bridge: true, pinTier: BRIDGE_AB_PIN_TIER, bufferScale: PIXELS_PROBE_BUFFER_SCALE },
    { id: 'split-off-low', label: `40 units, ultimates, bridge OFF, buffer x${PIXELS_PROBE_BUFFER_SCALE}`, replay: 'bench-40-ult.json', units: 40, bridge: false, pinTier: BRIDGE_AB_PIN_TIER, bufferScale: PIXELS_PROBE_BUFFER_SCALE },
    { id: 'split-on-full', label: '40 units, ultimates, bridge ON, full buffer', replay: 'bench-40-ult.json', units: 40, bridge: true, pinTier: BRIDGE_AB_PIN_TIER },
];

/** 舊管線對照（?lit=0&bench=split-old，不帶 r3d）：同一份回放、同一個畫質階層釘法，一組。舊管線沒有橋與 GL 緩衝，所以不寫 bridge、bufferScale */
const SPLIT_OLD: readonly BenchGroup[] = [
    { id: 'split-old', label: '40 units, ultimates, old Canvas 2D pipeline', replay: 'bench-40-ult.json', units: 40, pinTier: BRIDGE_AB_PIN_TIER },
];

/** 網址 ?bench=<鍵>。量測點 B 的長跑與換場那一組之後再加 */
export const BENCH_PLANS: Readonly<Record<string, readonly BenchGroup[]>> = {
    auto: POINT_A,
    bridge: BRIDGE_AB,
    pixels: PIXELS_AB,
    split: SPLIT_AB,
    'split-old': SPLIT_OLD,
};

export const BENCH_PARAM = {
    /** 每組先暖機幾秒（不計入統計） */
    WARM_S: 10,
    /** 每組量幾秒（MEASUREMENT.md §2.1：各 2 分鐘） */
    MEASURE_S: 120,
    /** 曲線每幾秒一筆 */
    CURVE_BUCKET_S: 30,
    /** 兩幀之間超過這麼久（毫秒）就當成分頁被切走過：這一段重跑 */
    HIDDEN_GAP_MS: 1000,
    /** 進度存在 sessionStorage 的鍵（每組跑完重新載入，從這裡接著跑） */
    STORAGE_KEY: 'tactical.bench',
    /** 網址參數：選劇本；測試用的覆寫（暖機秒數、量測秒數） */
    QUERY_PLAN: 'bench',
    QUERY_WARM_S: 'benchWarm',
    QUERY_MEASURE_S: 'benchSec',
} as const;
