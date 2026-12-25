// ╔══════════════════════════════════════════════════════════╗
// ║  benchPlans — 自動量測（?bench=<plan>）的劇本與參數        ║
// ║  職責：每個量測點跑哪幾組、每組播哪一份固定回放、暖機與    ║
// ║        量測各多久。純資料；engine/bench/ 讀它。            ║
// ║  上游：docs/plans/render-arch/MEASUREMENT.md §2.1。回放檔  ║
// ║        由 npm run bench:record 產生（tools/replay/         ║
// ║        record-bench.mjs），放在 public/replays/。          ║
// ║  [ARCH] 回放檔記的是開戰快照＋種子＋指令：模擬規則改了     ║
// ║  就要重錄（重錄前後的量測不能直接比）。                    ║
// ╚══════════════════════════════════════════════════════════╝

import type { QualityTier } from '../../engine/renderers/RenderQuality';

export interface BenchGroup {
    /** 回報裡的代號 */
    id: string;
    /** 給人看的名字 */
    label: string;
    /** public/replays/ 底下的檔名 */
    replay: string;
    /** 這份回放的單位數（回報與驗收用） */
    units: number;
    /** 畫家橋（記錄端 capture、橋的 sync 與提交）這一組開不開，即時奧義、命中特效與它們的光也跟著停；沒寫＝開。關的時候單位、陰影、打光、後製、模擬、HUD 疊層照跑 */
    bridge?: boolean;
    /** 這一組把畫質階層釘在哪一階（RenderQuality 的 0～3）；沒寫＝不動（網址的 ?quality 或自適應） */
    pinTier?: QualityTier;
    /** 這一組 3D 場景緩衝寬高的量測倍率（只降解析度，繪製次數與四邊形數不變）；沒寫＝1 */
    bufferScale?: number;
    /**
     * 建立渲染器時才能定的旋鈕（Backend）：這一組的多重取樣樣本數；沒寫＝預設（R3D_POST.MSAA_SAMPLES）。
     * 和 sceneHdr 一樣，值不同於目前頁面時 AutoBench 會先存起來、重新載入頁面再開始這一組（引擎只在建立時讀）。
     */
    msaa?: number;
    /** 建立時的旋鈕：false＝場景緩衝用 8 位元（RGBA8，不用半浮點 HDR）；沒寫＝預設（裝置支援就用半浮點） */
    sceneHdr?: boolean;
    /** 建立時的旋鈕：false＝後製不加泛光（色調映射照做）；沒寫＝開 */
    bloom?: boolean;
    /** 這一組的量測秒數是網址（或預設）秒數的幾倍；沒寫＝1。長跑劇本用（網址的 benchSec 縮短測試時一起縮） */
    measureScale?: number;
    /** 受限裝置的世界 DPR 上限（覆寫 R3D_RESOLUTION.WORLD_MAX_DPR_CONSTRAINED；sourceScale 跟著變）；沒寫＝預設。非受限裝置無作用 */
    worldDpr?: number;
    /** 建立時的旋鈕：false＝不畫也不取樣陰影；沒寫＝開 */
    shadows?: boolean;
    /** 建立時的旋鈕：false＝後製不加大氣（遮蔽取樣與高度霧）；沒寫＝開 */
    atmosphere?: boolean;
    /** 這一組不畫哪幾樣特效（只停顯示卡那一側，其餘照跑；Render3D.setLayerVisible） */
    hide?: readonly ('bridge' | 'ults' | 'impact')[];
    /** 介面的毛玻璃（backdrop-filter）；false＝這一組整頁拿掉；沒寫＝照舊 */
    uiBlur?: boolean;
    /** 這一組要的網址旗標（鍵＝值；AutoBench 改網址再載入）；同一份劇本別組用到、這一組沒寫的旗標會拿掉 */
    query?: Readonly<Record<string, string>>;
    /** 這一組開不開聲音：true＝靜音、false＝有聲（AutoBench 改網址的 mute 參數再載入）；沒寫＝照網址 */
    mute?: boolean;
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

/**
 * 旋鈕劇本（?bench=knobs）：最重回放、橋開、畫質釘 tier 0；以現行預設（世界 DPR 上限 0.9、MSAA 4、半浮點）為基準，
 * 每段只動一個設定，最後再跑一次基準看手機狀態有沒有漂。
 */
/** 世界 DPR 上限在 2026-12-01 改成 0.9 之前的值：「解析度 0.8 倍」是相對它的倍率 */
const KNOBS_RES_BASE_DPR = 1.5;
const KNOBS_RES_ALT_SCALE = 0.8;
/** 解析度那一段的世界 DPR 上限：1.5 × 0.8 ＝ 1.2（比現行預設 0.9 清楚，像素數是預設的 (1.2÷0.9)² ≈ 1.78 倍） */
const KNOBS_RES_ALT_DPR = Number((KNOBS_RES_BASE_DPR * KNOBS_RES_ALT_SCALE).toFixed(2));
const KNOBS_COMMON = { replay: 'bench-40-ult.json', units: 40, bridge: true, pinTier: BRIDGE_AB_PIN_TIER } as const;
const KNOBS_AB: readonly BenchGroup[] = [
    { ...KNOBS_COMMON, id: 'knobs-base-1', label: 'baseline (world DPR cap 0.9, MSAA 4, half-float HDR) 1st' },
    { ...KNOBS_COMMON, id: 'knobs-msaa-off', label: 'MSAA off (0 samples)', msaa: 0 },
    { ...KNOBS_COMMON, id: 'knobs-rgba8', label: 'scene buffer RGBA8 (no half-float HDR; bloom effectively off)', sceneHdr: false },
    { ...KNOBS_COMMON, id: 'knobs-res-0.8', label: `resolution x${KNOBS_RES_ALT_SCALE} of the old 1.5 (world DPR cap ${KNOBS_RES_ALT_DPR})`, worldDpr: KNOBS_RES_ALT_DPR },
    { ...KNOBS_COMMON, id: 'knobs-base-2', label: 'baseline again (2nd, drift check)' },
];

/**
 * 後製與反鋸齒劇本（?bench=post，2026-12-02）：受限裝置預設已是 MSAA 關、世界 DPR 上限 0.9；
 * 量泛光那幾趟的成本，以及兩個把邊緣變清楚的候選（MSAA 2、世界 DPR 上限 1.0），頭尾各一次基準看漂移。
 */
const POST_MSAA_ALT = 2;
const POST_RES_ALT_DPR = 1.0;
const POST_AB: readonly BenchGroup[] = [
    { ...KNOBS_COMMON, id: 'post-base-1', label: 'baseline (phone defaults: world DPR cap 0.9, MSAA off, bloom on) 1st' },
    { ...KNOBS_COMMON, id: 'post-bloom-off', label: 'bloom off (tone mapping kept)', bloom: false },
    { ...KNOBS_COMMON, id: 'post-msaa-2', label: `MSAA ${POST_MSAA_ALT} samples`, msaa: POST_MSAA_ALT },
    { ...KNOBS_COMMON, id: 'post-res-1.0', label: `world DPR cap ${POST_RES_ALT_DPR}`, worldDpr: POST_RES_ALT_DPR },
    { ...KNOBS_COMMON, id: 'post-base-2', label: 'baseline again (2nd, drift check)' },
];

/**
 * 當掉分辨（2026-12-02，diag/post-iphone.md）：iPhone 上的分頁在 post 劇本第 3、4 段各當過一次（第二次沒確認）。
 * soak：同一個分頁不重載，手機預設連跑 SOAK_SCALE 倍的量測秒數（預設 120 × 5 ＝ 10 分鐘）；
 * reload：同一個設定、每段 RELOAD_SCALE 倍秒數，重載 RELOAD_GROUPS 次。
 * soak 會當、reload 不會＝玩久了會當；reload 會當、soak 不會＝重載累積（量測工具的問題）。
 */
const SOAK_SCALE = 5;
// 18 輪、每輪暖機 10 秒加量 12 秒：已知的閃退都在開打 5 秒內，零件約 20 秒長滿；輪數多才分得出「修好」和碰巧
const RELOAD_SCALE = 0.1;
const RELOAD_GROUPS = 18;
const SOAK_AB: readonly BenchGroup[] = [
    { ...KNOBS_COMMON, id: 'soak', label: `phone defaults, one tab, no reload (${SOAK_SCALE}x measure time)`, measureScale: SOAK_SCALE },
];
const RELOAD_AB: readonly BenchGroup[] = Array.from({ length: RELOAD_GROUPS }, (_, i) => (
    { ...KNOBS_COMMON, id: `reload-${i + 1}`, label: `phone defaults, reload ${i + 1} of ${RELOAD_GROUPS} (${RELOAD_SCALE}x measure time)`, measureScale: RELOAD_SCALE }
));

/**
 * 長跑對照（?bench=soak-ab，2026-12-03）：同一段長跑，預設、靜音、關畫家橋各一組，手機放著跑就好。
 * 後兩組受前一組發熱影響，只能當線索。
 */
const SOAK_VARIANTS: readonly BenchGroup[] = [
    { ...KNOBS_COMMON, id: 'soak-default', label: 'phone defaults', measureScale: SOAK_SCALE, mute: false },
    { ...KNOBS_COMMON, id: 'soak-mute', label: 'muted (no audio decoded)', measureScale: SOAK_SCALE, mute: true },
    { ...KNOBS_COMMON, id: 'soak-bridge-off', label: 'painter bridge OFF', measureScale: SOAK_SCALE, mute: false, bridge: false },
];

/**
 * 減面版單位之後的手機劇本（?bench=phone，2026-12-25，docs/plans/phone-perf.md）：先看減面救回多少（20、40 隻，和同一天的 ?bench=auto 比），
 * 再看世界解析度與反鋸齒能拉到哪裡（20 隻是平常的場面）。頭尾各一次基準看漂移。
 */
const PHONE_COMMON = { replay: 'bench-20.json', units: 20, bridge: true, pinTier: BRIDGE_AB_PIN_TIER } as const;
const PHONE_AB: readonly BenchGroup[] = [
    { ...PHONE_COMMON, id: 'phone-base-1', label: '20 units, lite models, phone defaults (world DPR cap 0.9, MSAA off) 1st' },
    { ...PHONE_COMMON, id: 'phone-40', label: '40 units, lite models, phone defaults', replay: 'bench-40.json', units: 40 },
    { ...PHONE_COMMON, id: 'phone-res-1.5', label: '20 units, world DPR cap 1.5', worldDpr: 1.5 },
    { ...PHONE_COMMON, id: 'phone-res-1.5-msaa-2', label: '20 units, world DPR cap 1.5, MSAA 2 samples', worldDpr: 1.5, msaa: 2 },
    { ...PHONE_COMMON, id: 'phone-res-2', label: '20 units, world DPR cap 2', worldDpr: 2 },
    { ...PHONE_COMMON, id: 'phone-base-2', label: 'baseline again (2nd, drift check)' },
];

/**
 * 逐項關掉（?bench=parts，2026-12-25，docs/plans/phone-perf.md）：減面砍掉六成三角形只快一到兩成，主因不是三角形。
 * 同一段 40 隻的回放，每組只拿掉一樣，看每一樣各佔多少；all-off 把能關的都關，剩下的是地形、單位與瀏覽器合成的底。
 * 畫質釘在同一階（tier-3 那組除外：看疊層畫布的解析度與特效數量佔多少）。
 */
const PARTS_COMMON = { replay: 'bench-40.json', units: 40, bridge: true, pinTier: BRIDGE_AB_PIN_TIER } as const;
const PARTS_NO_EXTRAS = { tilt: '0', dots: '0', fall: '0' } as const;
const PARTS_NO_LIGHTS = { evlights: '0' } as const;
const PARTS_PLAIN_GROUND = { floor: '0', sides: '0', cover: '0', decor: '0', scorch: '0' } as const;
const PARTS_NO_SCENERY = { backdrop: '0', setdress: '0' } as const;
const PARTS_AB: readonly BenchGroup[] = [
    { ...PARTS_COMMON, id: 'parts-base-1', label: 'baseline (phone defaults) 1st' },
    { ...PARTS_COMMON, id: 'parts-tier-3', label: 'quality tier 3 (overlay canvas DPR 1, fewer effects)', pinTier: 3 },
    { ...PARTS_COMMON, id: 'parts-pixels-half', label: 'scene buffer x0.5 (a quarter of the pixels)', bufferScale: 0.5 },
    { ...PARTS_COMMON, id: 'parts-bridge-off', label: 'painter bridge OFF (effects, rings, hazards)', bridge: false },
    { ...PARTS_COMMON, id: 'parts-ui-blur-off', label: 'UI backdrop blur OFF', uiBlur: false },
    { ...PARTS_COMMON, id: 'parts-shadow-off', label: 'shadows OFF (map pass and sampling)', shadows: false },
    { ...PARTS_COMMON, id: 'parts-atmosphere-off', label: 'AO and height mist OFF', atmosphere: false },
    { ...PARTS_COMMON, id: 'parts-bloom-off', label: 'bloom OFF', bloom: false },
    { ...PARTS_COMMON, id: 'parts-extras-off', label: 'tilt shift, halftone, falling particles OFF', query: PARTS_NO_EXTRAS },
    { ...PARTS_COMMON, id: 'parts-lights-off', label: 'event lights and effect pools OFF', query: PARTS_NO_LIGHTS },
    { ...PARTS_COMMON, id: 'parts-ground-plain', label: 'painted floor, cliff bricks, ground cover OFF', query: PARTS_PLAIN_GROUND },
    { ...PARTS_COMMON, id: 'parts-scenery-off', label: 'sky and island-edge scenery OFF', query: PARTS_NO_SCENERY },
    {
        ...PARTS_COMMON, id: 'parts-all-off', label: 'everything above OFF at once', pinTier: 3, bufferScale: 0.5, bridge: false, uiBlur: false, shadows: false, atmosphere: false, bloom: false,
        query: { ...PARTS_NO_EXTRAS, ...PARTS_NO_LIGHTS, ...PARTS_PLAIN_GROUND, ...PARTS_NO_SCENERY },
    },
    { ...PARTS_COMMON, id: 'parts-base-2', label: 'baseline again (2nd, drift check)' },
];

/**
 * 特效逐樣藏（?bench=fx，2026-12-25，docs/plans/phone-perf.md §9）：bridge: false 其實連即時奧義、命中火花、衝擊波、事件光一起停，
 * 之前把省下的全算在畫家橋頭上。這裡每樣只停顯示卡那一側，模擬、記錄與發的光照跑；最後一組是原本的整個關。
 * 基準放頭、中、尾；回報的逐秒毫秒可以同一秒對照。
 */
const FX_AB: readonly BenchGroup[] = [
    { ...PARTS_COMMON, id: 'fx-base-1', label: 'baseline (phone defaults) 1st' },
    { ...PARTS_COMMON, id: 'fx-no-ults', label: 'live 3D ultimates and skill effects hidden', hide: ['ults'] },
    { ...PARTS_COMMON, id: 'fx-no-bridge', label: 'painter bridge hidden (still recorded)', hide: ['bridge'] },
    { ...PARTS_COMMON, id: 'fx-no-impact', label: 'hit sparks, debris and shockwaves hidden', hide: ['impact'] },
    { ...PARTS_COMMON, id: 'fx-base-2', label: 'baseline again (2nd)' },
    { ...PARTS_COMMON, id: 'fx-none-drawn', label: 'all three hidden, still simulated and recorded', hide: ['ults', 'bridge', 'impact'] },
    { ...PARTS_COMMON, id: 'fx-all-off', label: 'all three off entirely (old bridge OFF switch)', bridge: false },
    { ...PARTS_COMMON, id: 'fx-base-3', label: 'baseline again (3rd, drift check)' },
];

/** 網址 ?bench=<鍵>。量測點 B 的長跑與換場那一組之後再加 */
export const BENCH_PLANS: Readonly<Record<string, readonly BenchGroup[]>> = {
    auto: POINT_A,
    bridge: BRIDGE_AB,
    pixels: PIXELS_AB,
    split: SPLIT_AB,
    knobs: KNOBS_AB,
    post: POST_AB,
    phone: PHONE_AB,
    parts: PARTS_AB,
    fx: FX_AB,
    soak: SOAK_AB,
    'soak-ab': SOAK_VARIANTS,
    reload: RELOAD_AB,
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
    /** 建立渲染器時才能定的旋鈕（msaa、sceneHdr）存在 sessionStorage 的鍵；engine/render3d/backend/BackendKnobs 在建立時讀（只在有 bench 網址參數時） */
    KNOBS_STORAGE_KEY: 'tactical.bench.knobs',
    /** 網址參數：選劇本；測試用的覆寫（暖機秒數、量測秒數） */
    QUERY_PLAN: 'bench',
    QUERY_WARM_S: 'benchWarm',
    QUERY_MEASURE_S: 'benchSec',
    /** 量測中每隔這麼久把「跑到哪一組、哪一段、第幾秒」存進進度（死在中途時回報寫得出死在第幾秒） */
    PROGRESS_SAVE_MS: 5000,
    /** 閃退線索：除了第一筆，再留最後幾筆 */
    TRAIL_RECENT: 3,
    /** 回報裡位元組換成 MB（1 MB ＝ 1024 × 1024 位元組，和 ios-sim 的記帳同一個單位） */
    BYTES_PER_MB: 1024 * 1024,
} as const;
