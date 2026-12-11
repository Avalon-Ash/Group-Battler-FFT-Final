/**
 * 新渲染器（?r3d=1，ADR 0037）的地形截圖：五個地形各一張、轉場中、崩塌中，外加兩個實跑檢查。
 *
 * 每個地形：固定種子重抽同尺寸的地圖、清空單位、鏡頭對到整個戰場，拍「合成畫面」與「只有 GL 畫布」各一張；
 * 在 GL 那張上取每格頂面中心的小塊量亮度（Rec.709，0～255；只取看得到整個頂面的格）。
 * 檢查（不過就退出碼 1）：
 *   0. 側面保底與熔岩裂芯（look.md A2）：背光面最暗取樣 ≥ SIDE_DARK_MIN；群系表有裂紋發光的地形，格內最亮 < 格線亮邊平均。
 *   0. 地塊外觀（只量 GL 那張，五個地形每個都判）：朝光側面 ÷ 背光側面的平均亮度 ≥ SIDE_LIT_RATIO_MIN；單格頂面內的亮度標準差
 *      ≥ TOP_STD_MIN；頂面中心平均亮度（沒被擋住、不在影子裡的格）在 TOP_LUMA_BUDGET 內；繪製呼叫數不比改前（TERRAIN_ONLY_CALLS）多。取樣位置見 planShading。
 *   0. 影子（look.md B 項，五個地形每個都判；受控場景，見 shadowScene）：
 *      高柱陣場景（稀疏的格點抬高 PILLAR_BLOCKS 層、其餘平地）：量「影子裡的頂面中心平均亮度 ÷ 同高度、沒在影子裡的頂面」
 *      落在 SHADOW_RATIO、影內頂面的亮度標準差 ≥ SHADOW_STD_MIN；鏡頭平移整數像素 PAN_PX 前後，影子區對齊後差異像素比例 < PAN_DIFF_MAX。
 *      單柱場景（一根 COLUMN_BLOCKS 層的高柱）：影子的兩條側邊與光的水平方向平行（直線），沿垂直方向取剖面（沿邊平均 EDGE_LINES 條），
 *      亮度由 10% 到 90% 的過渡寬度 ≥ EDGE_WIDTH_MIN_PX 個畫面像素、而且單調（影子穿透率＝有影子 ÷ 同一批像素沒影子，百分比；從暗端往亮端的最大回落 ≤ EDGE_MONO_TOL 個百分點）。
 *   1. 漂浮：戰鬥時間往前 FLOAT_STEP_S 秒再拍一張 GL，漂浮地形（VisualMath.isFloatingBiome）要有像素變動、其他地形要完全相同。
 *   2. 頁面沒有錯誤、新渲染器 active、穩態以畫布為來源的貼圖上傳 0 次。
 * 轉場與崩塌只拍圖給人看（最後一個地形上）：
 *   transition_in_<n>.png、transition_out_<n>.png：把 matchFlow.transition 暫時換成 IN／OUT，隔一段拍一張，當下的進度 T 記在 json。
 *   collapse.png：前排幾格放進 zones.collapsingTiles（不同的掉落深度）並從地圖移除。
 * 單位（最後做，在 UNIT_BIOME 上）：
 *   units_lineup.png、units_lineup_gl.png：兩個陣營各五個職業排兩排。檢查：十隻都畫了、每隻一個網格、
 *     戰鬥時間不動時連拍兩張完全相同、時間往前後畫面有變（動作由戰鬥時間導出）、穩態貼圖上傳 0（圖集在載入窗裡上傳）。
 *   units_battle.png：開打幾秒後的一張（只給人看）。
 *
 * 頂面色（palette.top，2.5D 對齊用）另跑一趟：只拿掉 cover=0（地被開著，出貨的樣子），每個地形用那一趟自己的取樣計畫；
 *   其餘檢查照舊在地被關著的地塊趟量。地塊趟的頂面色留成 palette.topBare 對照。
 *
 * 用法：node tools/ui-e2e/r3d-shots.mjs [--biome VOID ...] [--out r3d-shots] [--query '&k=v'] [--constrained] [--shadow-only]
 * 輸出：tools/ui-e2e/out/<out>/<BIOME>.png、<BIOME>_gl.png、transition_*.png、collapse.png、r3d-shots.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { launchBrowser, START_TEXT } from './lib/perf-common.mjs';
import { startServer } from './lib/coord-probes.mjs';
import { R3D_EXTRAS_OFF } from './lib/renderer-pin.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const argv = process.argv.slice(2);
const argList = (name) => argv.flatMap((a, i) => (a === name && argv[i + 1] ? [argv[i + 1]] : []));
const out = join(here, 'out', argList('--out')[0] ?? 'r3d-shots');
mkdirSync(out, { recursive: true });
const extraQuery = argList('--query')[0] ?? '';
/**
 * 這支只驗地形：障礙物真模型（預設開，2026-12-07）關著跑。開著時取樣點會落在模型、模型的影子、岩地格與發光底帶上，
 * 每個場景也多 8～14 次繪製（模型檔 × 本體與陰影），那是模型層的代價，不算在地形的繪製上限裡。
 * 地被層（last-mile 4a，2026-12-09）同理關著跑：草與花蓋住頂面取樣點、每種多一次繪製，門檻不動。
 * 光照釘一般光（light=0）：亮度與側面門檻是在一般光下定的；3D 預設改低環境光（ADR 0049）後沒有重定門檻。
 */
const TERRAIN_ONLY_QUERY = '&obst3d=0&cover=0&light=0';

/** 障礙物主色取樣（palette.obstacle）：模型載入的等待、框的高與寬、樣本數下限 */
const OBSTACLE_MODEL_WAIT_MS = 1500;
/** 框的上緣：離地幾格高（森林最高的樹冠約 2 格） */
const OBSTACLE_SAMPLE_LIFT_HEX = 2.4;
/** 框的半寬＝框高 × 這個比例（樹冠比高窄） */
const OBSTACLE_BOX_HALF_WIDTH = 0.45;
const OBSTACLE_MIN_PX = 200;
/** 有／無障礙物兩張圖的 RGB 差（三通道絕對值和）超過它才算障礙物像素：濾掉壓縮與抖動雜訊 */
const OBSTACLE_MASK_DIFF = 24;
/**
 * 頂面色取樣（palette.top）：地被開著時格心 7×7 會落在單一草葉、白花或空地斑塊上，所以每塊取整個 TOP_SAMPLE_RADIUS 橢圓的平均，
 * 再跨塊取各通道中位數（少數落在花叢或空地上的塊不拉偏）。地被實例少於 TOP_COVER_MIN_DRAWN 就判失敗（探針前提：地被真的畫了）。
 */
const TOP_COVER_MIN_DRAWN = 1;
const TOP_COVER_WAIT_MS = 1500;

const ALL_BIOMES = ['VOID', 'FOREST', 'ICE', 'MAGMA', 'DESERT'];
const biomes = argList('--biome').length ? argList('--biome') : ALL_BIOMES;
/** --constrained：受限裝置（觸控，iPhone 14 Pro 的版面與 CSS 像素比的一半，世界解析度上限 1.5）：陰影圖 1024²、SceneLighting 用 R3D_SHADOW.RADIUS；--shadow-only：只做影子檢查 */
const constrained = argv.includes('--constrained');
const shadowOnly = argv.includes('--shadow-only');
const CONSTRAINED_CONTEXT = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 1.5, hasTouch: true, isMobile: true };
const VIEWPORT = constrained ? CONSTRAINED_CONTEXT.viewport : { width: 1600, height: 900 };
const MAP = { w: 12, h: 8 };
const SEED = 42;
/** 鏡頭把戰場放進畫面時四周留的比例 */
const FIT_MARGIN = 0.88;
/** 頂面亮度取樣：格心周圍的半邊長（像素） */
const LUMA_PATCH = 3;
const FLOAT_STEP_S = 1.0;
/**
 * 地塊外觀的取樣與門檻（開案書 look.md §4 A 項）。
 * 側面：只取「這一面外面沒有鄰格、或鄰格比它低很多」的柱子，在頂面外緣往下 SIDE_SAMPLE_DEPTH 場景單位處取一小塊；
 *   朝光面＝前向（朝鏡頭）的面裡法線與主光水平分量內積最大的，背光面＝最小的。
 * 頂面：只取六個鄰格都不比它高的柱子（頂面不被擋、不被鄰格的影子切到），在格心周圍半徑 TOP_SAMPLE_RADIUS（佔六角外接圓半徑的比例）
 *   的橢圓內取每個像素的亮度求標準差，再對柱子平均。
 */
const SIDE_LIT_RATIO_MIN = 1.4;
const TOP_STD_MIN = 4;
const TOP_LUMA_BUDGET = { min: 45, max: 90 };
/**
 * 個別地形的亮度下限（覆蓋 TOP_LUMA_BUDGET.min）。熔岩：使用者 12-03 選樣張 A（實量 29.5～36，三趟），12-04 同意門檻跟著 A 改；
 * 下限留出趟與趟之間約 6 的跳動。
 */
const TOP_LUMA_MIN_BY_BIOME = { MAGMA: 25 };
const lumaMin = (biome) => TOP_LUMA_MIN_BY_BIOME[biome] ?? TOP_LUMA_BUDGET.min;
/**
 * 色調（開案書 docs/plans/render-arch/fft-anchor.md §4；門檻的依據是 FFT 截圖的取樣）。彩度與色相用 OKLab 的 C 與 h：
 * HSV 彩度在暗色會自己衝到 1，近中性色的色相沒有意義。
 * - 頂面中心（和亮度預算同一批取樣點）平均色的彩度 ≤ TOP_CHROMA_MAX：地面讓出彩度給單位與特效。
 * - 背景要和頂面分開：背景彩度 < BG_NEUTRAL_CHROMA（近中性），或兩者色相差 ≥ BG_HUE_SEP_MIN_DEG。
 * - 背景比頂面暗，而且亮度 ≤ BG_LUMA_MAX。
 * 背景取樣點（BG_SAMPLE_UV，畫面比例）在上方兩角與左右兩側中段，避開戰場；每點取邊長 2×BG_PATCH+1 像素的小塊。
 */
const TOP_CHROMA_MAX = 0.075;
const BG_NEUTRAL_CHROMA = 0.03;
const BG_HUE_SEP_MIN_DEG = 60;
const BG_LUMA_MAX = 60;
const BG_SAMPLE_UV = [[0.04, 0.06], [0.96, 0.06], [0.03, 0.5], [0.97, 0.5]];
const BG_PATCH = 6;
const SIDE_SAMPLE_DEPTH = 0.3;
const SIDE_PATCH = 3;
/** 背光側面的保底（look.md A2）：背光面取樣裡最暗的一個（淺處在 SIDE_SAMPLE_DEPTH、深處在 SIDE_DEEP_DEPTH，場景單位）亮度（0～255）不得低於它 */
const SIDE_DARK_MIN = 12;
const SIDE_DEEP_DEPTH = 1.2;
/**
 * 格線亮邊與格內亮度（熔岩的裂紋發光不得讀成格界）：亮邊取每個沒被擋住的格、朝鏡頭的各面在倒角中段（內縮 TOP_INSET 到外緣的中點，
 * 即六角外接半徑的 RIM_RING 倍）的單一像素亮度，全部平均；格內最亮取同一批格的頂面橢圓內最亮的像素。
 * 群系表 crackGlow 不是黑色的地形，格內最亮要低於亮邊平均。
 */
const RIM_RING = 0.96;
const RIM_DROP_HALF = 0.025;
const SIDE_MIN_SAMPLES = 3;
const TOP_SAMPLE_RADIUS = 0.55;
const TOP_MIN_TILES = 5;
/** 改前（e8d21571）只有地塊時的繪製呼叫數（陰影、後製、三個地塊材質）：外觀改動不得讓它變多 */
const TERRAIN_ONLY_CALLS = 23;
/**
 * 這張圖的繪製上限＝TERRAIN_ONLY_CALLS ＋ 開著的選配層（背景 1、該地形有小物件 1）。
 * 顧問 12-04 定（使用者授權）：不是放寬，選配層全關時仍守 23，多畫一次照樣紅。開關讀網址與 TERRAIN_AMBIENCE，不另列地形。
 */
const callBudget = (biome) => page.evaluate(async ({ biome }) => {
    const q = new URLSearchParams(location.search);
    const { R3D_BACKDROP, R3D_GROUND_DECOR } = await import('/constants/render3d.ts');
    const { TERRAIN_AMBIENCE } = await import('/data/vfx/terrainAmbience.ts');
    const a = TERRAIN_AMBIENCE[biome];
    const decor = q.get(R3D_GROUND_DECOR.QUERY_KEY) !== '0' && (a.detail.kind === 'GRASS' || !!a.decor);
    return (q.get(R3D_BACKDROP.QUERY_KEY) !== '0' ? 1 : 0) + (decor ? 1 : 0);
}, { biome }).then((n) => TERRAIN_ONLY_CALLS + n);
/** 取平均前先丟掉偏離中位數太多的樣本（被別的東西擋住的）：只留 [中位數 ÷ 這個值, 中位數 × 這個值] */
const OUTLIER_FACTOR = 2;
/** 朝鏡頭的面：法線的朝前（+Z）分量大於這個值 */
const FRONT_MIN_NZ = 0.2;
/** 找這一面外面的鄰格：離這一格的距離不超過最近鄰距離的這個倍數、方向與法線的夾角餘弦大於這個值 */
const NEIGHBOR_DIST_MAX = 1.2;
const NEIGHBOR_COS_MIN = 0.8;
/** 拍參考圖前先等畫面穩：連拍兩張相同才算，最多重試這麼多次、每次隔這麼久（毫秒） */
const SETTLE_SHOTS_MAX = 8;
const SETTLE_GAP_MS = 150;
/** 等鏡頭停住：連續這麼久（毫秒）位置（世界像素）與縮放的變動都小於容許值，最多等這麼久 */
const CAMERA_STILL_MS = 700;
const CAMERA_MAX_MS = 8000;
const CAMERA_EPS_PX = 0.01;
const CAMERA_EPS_ZOOM = 0.00001;
/** 影子的方向範圍：施影柱子的方向與主光水平方向夾角的餘弦大於這個值才算（六角柱的寬度） */
const SHADOW_COS_MIN = 0.5;
/**
 * 影子檢查（look.md B 項）的受控場景與門檻。
 * 高柱陣：格座標 (q − PILLAR_MUL × r) mod PILLAR_MOD ＝ 0 的格（均勻的稀疏格點）抬高 PILLAR_BLOCKS 層（BLOCK_HEIGHT），其餘平地；
 *   平地格的 9 個點（格心加半徑 CLASS_RADIUS 的圓周 CLASS_POINTS 個，單位：六角外接圓半徑；ROW 是這個半徑也拿來當影子標準差的橢圓半徑）
 *   朝光源走（步長 RAY_STEP，最遠到高柱頂的光線高度），全部碰到高柱＝影子格、全部碰不到＝受光格；
 *   每個點朝鏡頭走（沿畫面往下的地面方向，仰角 asin(ISO_SCALE_Y)）碰到高柱的、也就是在畫面上被擋住的格不取。
 *   影子格的頂面中心（LUMA_PATCH）平均亮度 ÷ 受光格的 ＝ 影內比；影子格的橢圓取樣亮度標準差再平均。
 * 單柱：一根 COLUMN_BLOCKS 層的柱子；影子的側邊是六角頂點沿光的水平方向掃出來的直線，剖面取在這條線上離柱子 EDGE_TAU_MARGIN 以外、
 *   同一格頂面內（離格心 ≤ EDGE_INTERIOR，避開格線）EDGE_LINES 條相距 EDGE_LINE_GAP 的平行線，剖面橫跨邊 ±EDGE_HALF_SPAN（單位：六角外接圓半徑），
 *   取樣間隔 EDGE_STEP_PX 個畫面像素；兩端各 EDGE_PLATEAU_N 個樣本平均當暗、亮的平台，兩平台差不到 EDGE_MIN_DROP（相對亮平台）就不算有邊。
 * 平移：鏡頭往右 PAN_PX 個畫面像素（世界像素＝PAN_PX ÷ 縮放），把後一張左移對齊；影子區＝影子格心周圍 PAN_REGION_RADIUS 的橢圓聯集；
 *   任一色版差超過 PAN_CHANNEL_TOL 算差異像素。
 */
const SHADOW_PROBE = {
    PILLAR_MOD: 7, PILLAR_MUL: 2, PILLAR_BLOCKS: 4, COLUMN_BLOCKS: 8,
    CLASS_RADIUS: 0.45, CLASS_POINTS: 8, RAY_STEP: 0.05, CELL_RADIUS: 1.0,
    EDGE_LINES: 5, EDGE_LINE_GAP: 0.1, EDGE_TAU_MARGIN: 0.4, EDGE_INTERIOR: 0.75, EDGE_HALF_SPAN: 0.4, EDGE_STEP_PX: 0.5,
    EDGE_PLATEAU_N: 4, EDGE_MIN_DROP: 0.15,
    PAN_PX: 1, PAN_REGION_RADIUS: 1.0, PAN_CHANNEL_TOL: 8,
    SETTLE_FRAMES: 3,
};
const SHADOW_RATIO = { min: 0.35, max: 0.6 };
const SHADOW_STD_MIN = 3;
const EDGE_WIDTH_MIN_PX = 2;
const EDGE_MONO_TOL = 2;
const EDGE_MONO_MARGIN_PX = 1.5;
const PAN_DIFF_MAX = 0.02;
/**
 * 會蓋住取樣點的前方格：在這一格前方（離最近鄰距離 COVER_DY_MIN～COVER_DY_MAX 倍），往取樣的那一面的外側最多 COVER_DX_MAX 倍、
 * 往另一側最多 COVER_DX_MIN 倍，而且頂面不比取樣點低。
 */
const COVER_DY_MIN = 0.3;
const COVER_DY_MAX = 8;
const COVER_DX_MIN = 0.3;
const COVER_DX_MAX = 1.2;
/** 轉場拍幾張、隔多久（毫秒） */
const TRANSITION_SHOTS = 3;
const TRANSITION_GAP_MS = 180;
/** 崩塌示意：這幾格的掉落深度（op.z，世界像素；−800 淡到 0） */
const COLLAPSE_Z = [-30, -120, -240, -400, -560, -700];
/** 單位：在哪個地形拍、每個陣營排哪幾個職業、等模型載完最多多久、鏡頭縮放、動作檢查往前幾秒、開打後多久拍 */
const UNIT_BIOME = 'FOREST';
const UNIT_ROLES = ['TANK', 'WARRIOR', 'RANGER', 'MAGE', 'SUPPORT'];
const UNITS_READY_MS = 20000;
const LINEUP_ZOOM = 2.4;
/** 排排站的鏡頭中心比腳底的平均位置高多少（世界像素；把人放在畫面中間，不是腳） */
const LINEUP_LIFT_PX = 20;
const UNIT_ANIM_STEP_S = 0.37;
const UNIT_BATTLE_MS = 3500;

const failures = [];
const { server, port } = await startServer(3231);
const browser = await launchBrowser({ headed: false, unthrottled: false });
const ctx = await browser.newContext(constrained ? CONSTRAINED_CONTEXT : { viewport: VIEWPORT, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) pageErrors.push(m.text()); });
/** 載入失敗的資源只記進報告（網址），不當錯誤：和 runtime-smoke 一樣只看 pageerror 與 console.error */
const badResponses = [];
page.on('response', (r) => { if (r.status() >= 400) badResponses.push(`${r.status()} ${r.url()}`); });

/** 載入新渲染器、等資源、按開始（地塊趟、障礙物趟、頂面色趟共用；query 是 R3D_EXTRAS_OFF 之後的旗標） */
async function loadR3d(query) {
    await page.goto(`http://localhost:${port}/?r3d=1&${R3D_EXTRAS_OFF}&tonecurve=0&mute&quality=0${query}${extraQuery}`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => String(window.__R3D__?.state ?? '').startsWith('active'), null, { timeout: 20000 }).catch(() => {});
    await page.waitForFunction(() => window.__ASSETS_READY__ === true, null, { timeout: 20000 }).catch(() => {});
    await page.getByText(START_TEXT).click();
    await page.waitForTimeout(800);
}
await loadR3d(TERRAIN_ONLY_QUERY);
const state = await page.evaluate(() => String(window.__R3D__?.state ?? 'missing'));
if (!state.startsWith('active')) failures.push(`r3d not active: ${state}`);

/** 換成指定地形的空戰場、鏡頭對到整個戰場；回傳每格頂面中心在畫面上的點 */
async function setBiome(biome) {
    return page.evaluate(async ({ biome, MAP, SEED, FIT_MARGIN, SHADING }) => {
        const e = window.__TACTICAL_ENGINE__;
        /** 地塊外觀的取樣計畫（在頁面裡，因為要讀六角外形、地圖格與主光方向；回傳畫面上的點，由工具端量亮度） */
        async function planShading(e, tiles) {
            const { HEX_SIZE, ISO_SCALE_Y } = await import('/constants/geometry.ts');
            const { R3D_LIGHT_DIR } = await import('/constants/render3d.ts');
            const { HexGeometry } = await import('/engine/graphics/utils/HexGeometry.ts');
            const { RenderOpType } = await import('/engine/renderers/RenderList.ts');
            const verts = HexGeometry.getVertices(HEX_SIZE, false, e.mapConfig.layout);
            const faces = verts.map((a, i) => {
                const b = verts[(i + 1) % verts.length];
                const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, len = Math.hypot(mx, my);
                const nx = mx / len, nz = my / len;
                return { mx, my, nx, nz, lit: nx * R3D_LIGHT_DIR.SUN[0] + nz * R3D_LIGHT_DIR.SUN[2], front: nz > SHADING.FRONT_MIN_NZ };
            });
            const front = faces.filter((f) => f.front).sort((p, q) => q.lit - p.lit);
            const litFace = front[0], darkFace = front[front.length - 1];
            const apothem = Math.hypot(litFace.mx, litFace.my);
            const cosEl = Math.sqrt(1 - ISO_SCALE_Y * ISO_SCALE_Y);
            // 主光的水平方向（朝光源）與仰角的正切
            const sunH = Math.hypot(R3D_LIGHT_DIR.SUN[0], R3D_LIGHT_DIR.SUN[2]);
            const sunX = R3D_LIGHT_DIR.SUN[0] / sunH, sunZ = R3D_LIGHT_DIR.SUN[2] / sunH, tanElevation = R3D_LIGHT_DIR.SUN[1] / sunH;
            const ops = e.renderer.pipeline.worldOps;
            const opOf = new Map();
            for (let i = 0; i < ops.count; i++) if (ops.ops[i].type === RenderOpType.TERRAIN) opOf.set(`${ops.ops[i].tq},${ops.ops[i].tr}`, ops.ops[i]);
            const project = window.__R3D__.project;
            const spacing = Math.min(...tiles.slice(1).map((o) => Math.hypot(o.px - tiles[0].px, (o.py - tiles[0].py) / ISO_SCALE_Y)));
            const scenePerPx = 1 / cosEl / HEX_SIZE;
            const neighborOf = (t, f) => tiles.find((o) => {
                if (o === t) return false;
                const dx = o.px - t.px, dy = (o.py - t.py) / ISO_SCALE_Y, d = Math.hypot(dx, dy);
                return d <= spacing * SHADING.NEIGHBOR_DIST_MAX && (dx * f.nx + dy * f.nz) / d > SHADING.NEIGHBOR_COS_MIN;
            });
            /** 這一格取樣點（高度 heightPx）會不會被別的柱子擋住（前方更高的柱子）或落在它們的影子裡（只有受光的面才算影子）；side＝面外側的左右方向 */
            const blocked = (t, heightPx, side, shadowCounts) => tiles.some((o) => {
                const oo = opOf.get(`${o.q},${o.r}`);
                if (o === t || !oo) return false;
                const dx = (o.px - t.px), dy = (o.py - t.py) / ISO_SCALE_Y, dist = Math.hypot(dx, dy);
                const above = (oo.th - heightPx) * scenePerPx;
                if (above <= 0) return false;
                const covers = dy > spacing * SHADING.COVER_DY_MIN && dy <= spacing * SHADING.COVER_DY_MAX
                    && dx * side >= -spacing * SHADING.COVER_DX_MIN && dx * side <= spacing * SHADING.COVER_DX_MAX;
                const shades = shadowCounts && (dx * sunX + dy * sunZ) / dist > SHADING.SHADOW_COS_MIN
                    && above > (Math.max(0, dist - apothem) / HEX_SIZE) * tanElevation;
                return covers || shades;
            });
            const view = { w: window.innerWidth, h: window.innerHeight };
            const inView = (x, y, pad) => x - pad > 0 && x + pad < view.w && y - pad > 0 && y + pad < view.h;
            const topPatches = [], lit = [], dark = [], darkDeep = [], rim = [];
            const deepDropPx = SHADING.DEEP_DEPTH / scenePerPx;
            const sampleDropPx = SHADING.SIDE_DEPTH / scenePerPx;
            for (const t of tiles) {
                const op = opOf.get(`${t.q},${t.r}`);
                if (!op) continue;
                const c = project(t.px, op.ty, op.th);
                const rx = Math.abs(project(t.px + SHADING.TOP_RADIUS * HEX_SIZE, op.ty, op.th).x - c.x);
                const ry = Math.abs(project(t.px, op.ty + SHADING.TOP_RADIUS * HEX_SIZE * ISO_SCALE_Y, op.th).y - c.y);
                if (inView(c.x, c.y, Math.max(rx, ry)) && !blocked(t, op.th, 0, true)) {
                    topPatches.push({ x: c.x, y: c.y, rx, ry });
                    for (const f of front) {
                        const p = project(t.px + f.mx * SHADING.RIM_RING, op.ty + f.my * SHADING.RIM_RING * ISO_SCALE_Y, op.th - SHADING.RIM_DROP_HALF / scenePerPx);
                        if (inView(p.x, p.y, 1)) rim.push({ x: p.x, y: p.y });
                    }
                }
                // 側面：外面沒有鄰格（一路露到虛空），取樣點不被擋、朝光的那面也不在影子裡
                for (const [face, list, shadowCounts] of [[litFace, lit, true], [darkFace, dark, false]]) {
                    if (neighborOf(t, face) || blocked(t, op.th - sampleDropPx, Math.sign(face.mx), shadowCounts)) continue;
                    const p = project(t.px + face.mx, op.ty + face.my * ISO_SCALE_Y, op.th - sampleDropPx);
                    if (inView(p.x, p.y, SHADING.PATCH)) list.push({ x: p.x, y: p.y });
                }
                if (!neighborOf(t, darkFace) && !blocked(t, op.th - deepDropPx, Math.sign(darkFace.mx), false)) {
                    const p = project(t.px + darkFace.mx, op.ty + darkFace.my * ISO_SCALE_Y, op.th - deepDropPx);
                    if (inView(p.x, p.y, SHADING.PATCH)) darkDeep.push({ x: p.x, y: p.y });
                }
            }
            return { topPatches, lit, dark, darkDeep, rim };
        }
        (await import('/engine/math/rng.ts')).seedSetupStream(SEED);
        e.bus.emit('UI_COMMAND', { type: 'STOP_GAME' });
        // 地圖生成走模擬亂數流（不是 setup 流）：也要固定，否則每趟地圖不同、影緣量測時紅時過
        e.seedSimulation(SEED);
        e.bus.emit('UI_COMMAND', { type: 'RANDOMIZE_MAP', w: MAP.w, h: MAP.h, layout: 'FLAT', sceneId: biome, randomizeScene: false });
        e.bus.emit('UI_COMMAND', { type: 'CLEAR_BOARD', keepScene: true });
        e.bus.emit('UI_COMMAND', { type: 'SET_DIRECTOR_ENABLED', enabled: false });
        e.battleTime = 0;
        const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
        await frame(); await frame();
        const cache = e.renderer.tactical.gridCache;
        cache.ensure(e);
        const tiles = cache.tileList;
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const t of tiles) {
            minX = Math.min(minX, t.px); maxX = Math.max(maxX, t.px);
            minY = Math.min(minY, t.py - t.h); maxY = Math.max(maxY, t.py);
        }
        const main = document.querySelector('canvas');
        const rect = main.getBoundingClientRect();
        const pad = 96;
        const zoom = Math.min(rect.width / (maxX - minX + pad * 2), rect.height / (maxY - minY + pad * 3)) * FIT_MARGIN;
        // 鏡頭：換地圖後 React 的 centerCamera 會晚一點把鏡頭置中到全圖（hooks/useGameCamera），所以先等它動完，
        // 再下我們的指令、再等一次；等的標準是「連續 CAMERA_STILL_MS 毫秒位置與縮放都沒變」，之後算的畫面座標才對得上截圖
        const cam = e.renderer.camera;
        const waitStill = async () => {
            const t0 = performance.now();
            let lastMove = t0, last = { x: NaN, y: NaN, zoom: NaN };
            while (performance.now() - lastMove < SHADING.CAMERA_STILL_MS && performance.now() - t0 < SHADING.CAMERA_MAX_MS) {
                await frame();
                if (Math.abs(cam.x - last.x) > SHADING.CAMERA_EPS_PX || Math.abs(cam.y - last.y) > SHADING.CAMERA_EPS_PX || Math.abs(cam.zoom - last.zoom) > SHADING.CAMERA_EPS_ZOOM) lastMove = performance.now();
                last = { x: cam.x, y: cam.y, zoom: cam.zoom };
            }
        };
        await waitStill();
        e.bus.emit('UI_COMMAND', { type: 'CAMERA_SNAP', x: (minX + maxX) / 2, y: (minY + maxY) / 2 + pad / 2, zoom });
        await waitStill();
        const tops = tiles.map((t) => ({
            q: t.q, r: t.r, h: t.h,
            x: rect.left + (t.px - cam.x) * cam.zoom + rect.width / 2,
            y: rect.top + (t.py - t.h - cam.y) * cam.zoom + rect.height / 2,
        }));
        // 這個地形會不會漂浮問 SSOT，不在工具裡另列一份
        const floating = (await import('/engine/math/VisualMath.ts')).VisualMath.isFloatingBiome(e.currentScene.textureType);
        const plan = await planShading(e, tiles);
        const crackGlowOn = (await import('/constants/render3d.ts')).R3D_BIOMES[e.currentScene.textureType].crackGlow !== 0;
        return { crackGlowOn, scene: e.currentScene.id, texture: e.currentScene.textureType, tiles: tiles.length, zoom: cam.zoom, cam: { x: cam.x, y: cam.y, zoom: cam.zoom }, tops, floating, plan };
    }, { biome, MAP, SEED, FIT_MARGIN, SHADING: { TOP_RADIUS: TOP_SAMPLE_RADIUS, SIDE_DEPTH: SIDE_SAMPLE_DEPTH, DEEP_DEPTH: SIDE_DEEP_DEPTH, RIM_RING, RIM_DROP_HALF, PATCH: SIDE_PATCH, FRONT_MIN_NZ, NEIGHBOR_DIST_MAX, NEIGHBOR_COS_MIN, COVER_DY_MIN, COVER_DY_MAX, COVER_DX_MIN, COVER_DX_MAX, SHADOW_COS_MIN, CAMERA_STILL_MS, CAMERA_MAX_MS, CAMERA_EPS_PX, CAMERA_EPS_ZOOM } });
}

/** 只留 GL 畫布再截圖（2D 疊層與工具列都藏起來） */
async function shotGl(path) {
    await page.evaluate(() => {
        const main = document.querySelector('canvas');
        main.parentElement.querySelectorAll('canvas')[1].setAttribute('data-r3d-probe', '');
        const hide = document.createElement('style');
        hide.id = 'r3d-probe-hide';
        hide.textContent = 'body * { visibility: hidden !important; } canvas[data-r3d-probe] { visibility: visible !important; }';
        document.head.appendChild(hide);
    });
    await page.waitForTimeout(60);
    const buf = await page.screenshot(path ? { path } : {});
    await page.evaluate(() => document.getElementById('r3d-probe-hide')?.remove());
    return buf;
}

const raw = (buf) => sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true });

/** 每格頂面中心的小塊平均亮度；只算整塊都在畫面裡的 */
async function topLuma(buf, tops) {
    const { data, info } = await raw(buf);
    const values = [];
    for (const t of tops) {
        const cx = Math.round(t.x), cy = Math.round(t.y);
        if (cx - LUMA_PATCH < 0 || cy - LUMA_PATCH < 0 || cx + LUMA_PATCH >= info.width || cy + LUMA_PATCH >= info.height) continue;
        let sum = 0, n = 0;
        for (let y = cy - LUMA_PATCH; y <= cy + LUMA_PATCH; y++) for (let x = cx - LUMA_PATCH; x <= cx + LUMA_PATCH; x++) {
            const i = (y * info.width + x) * 3;
            sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
            n++;
        }
        values.push(sum / n);
    }
    values.sort((a, b) => a - b);
    const mean = values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);
    const round = (v) => Math.round(v * 10) / 10;
    return { tiles: values.length, mean: round(mean), min: round(values[0] ?? 0), max: round(values[values.length - 1] ?? 0) };
}

const lumaAt = (data, width, x, y) => { const i = (y * width + x) * 3; return 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]; };
const round1 = (v) => Math.round(v * 10) / 10;
const round3 = (v) => Math.round(v * 1000) / 1000;
const rgbAt = (data, width, x, y) => { const i = (y * width + x) * 3; return [data[i], data[i + 1], data[i + 2]]; };

/** sRGB（0～255）→ OKLab 的彩度 C、色相 h（度）與 Rec.709 亮度 y（0～255） */
function chromaOf([r8, g8, b8]) {
    const lin = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const r = lin(r8), g = lin(g8), b = lin(b8);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
    const B = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
    return { c: Math.hypot(A, B), h: (Math.atan2(B, A) * 180 / Math.PI + 360) % 360, y: 0.2126 * r8 + 0.7152 * g8 + 0.0722 * b8 };
}
const hueGap = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

/** 偏離中位數太多的樣本丟掉再平均 */
function trimmedMean(values) {
    if (!values.length) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    const kept = values.filter((v) => v >= median / OUTLIER_FACTOR && v <= median * OUTLIER_FACTOR);
    return kept.reduce((a, b) => a + b, 0) / Math.max(1, kept.length);
}

/** 地塊外觀的數字（取樣計畫在 planShading）：朝光側面 ÷ 背光側面、單格頂面內亮度標準差 */
async function measureShading(buf, plan) {
    const { data, info } = await raw(buf);
    const patchMean = (p, half = SIDE_PATCH) => {
        let sum = 0, n = 0;
        for (let y = Math.round(p.y) - half; y <= Math.round(p.y) + half; y++) for (let x = Math.round(p.x) - half; x <= Math.round(p.x) + half; x++) { sum += lumaAt(data, info.width, x, y); n++; }
        return sum / n;
    };
    const darkMin = Math.min(...plan.dark.map((p) => patchMean(p)), ...plan.darkDeep.map((p) => patchMean(p)));
    const darkDeepMin = Math.min(...plan.darkDeep.map((p) => patchMean(p)));
    const rimMean = plan.rim.length ? plan.rim.reduce((sum, p) => sum + patchMean(p, 0), 0) / plan.rim.length : 0;
    let coreMax = 0;
    for (const p of plan.topPatches) {
        for (let y = Math.ceil(p.y - p.ry); y <= Math.floor(p.y + p.ry); y++) for (let x = Math.ceil(p.x - p.rx); x <= Math.floor(p.x + p.rx); x++) {
            const u = (x - p.x) / p.rx, v = (y - p.y) / p.ry;
            if (u * u + v * v <= 1) coreMax = Math.max(coreMax, lumaAt(data, info.width, x, y));
        }
    }
    const lit = trimmedMean(plan.lit.map(patchMean));
    const dark = trimmedMean(plan.dark.map(patchMean));
    const stds = plan.topPatches.map((p) => {
        let sum = 0, sum2 = 0, n = 0;
        for (let y = Math.ceil(p.y - p.ry); y <= Math.floor(p.y + p.ry); y++) for (let x = Math.ceil(p.x - p.rx); x <= Math.floor(p.x + p.rx); x++) {
            const u = (x - p.x) / p.rx, v = (y - p.y) / p.ry;
            if (u * u + v * v > 1) continue;
            const l = lumaAt(data, info.width, x, y);
            sum += l; sum2 += l * l; n++;
        }
        return Math.sqrt(Math.max(0, sum2 / n - (sum / n) ** 2));
    });
    // 頂面中心亮度（預算 TOP_LUMA_BUDGET）：只算沒被前方柱子擋住、也不在影子裡的格（被擋與在影子裡的亮度不是這個地形的底色）
    const topMean = plan.topPatches.length ? plan.topPatches.reduce((sum, p) => sum + patchMean(p, LUMA_PATCH), 0) / plan.topPatches.length : 0;
    // 色調：頂面中心與背景的平均色（門檻在檔頭 TOP_CHROMA_MAX 那一組）
    const meanRgb = (points, half) => {
        const sum = [0, 0, 0]; let n = 0;
        for (const p of points) for (let y = Math.round(p.y) - half; y <= Math.round(p.y) + half; y++) for (let x = Math.round(p.x) - half; x <= Math.round(p.x) + half; x++) {
            const c = rgbAt(data, info.width, x, y); sum[0] += c[0]; sum[1] += c[1]; sum[2] += c[2]; n++;
        }
        return sum.map((v) => v / Math.max(1, n));
    };
    const top = chromaOf(meanRgb(plan.topPatches, LUMA_PATCH));
    const bg = chromaOf(meanRgb(BG_SAMPLE_UV.map(([u, v]) => ({ x: u * info.width, y: v * info.height })), BG_PATCH));
    return {
        topChroma: round3(top.c), topHue: Math.round(top.h), bgChroma: round3(bg.c), bgHue: Math.round(bg.h), bgLuma: round1(bg.y), bgHueGap: Math.round(hueGap(top.h, bg.h)),
        darkMin: round1(darkMin), darkDeepMin: round1(darkDeepMin), darkDeepSamples: plan.darkDeep.length, rimMean: round1(rimMean), rimSamples: plan.rim.length, coreMax: round1(coreMax),
        topMean: round1(topMean), litSamples: plan.lit.length, darkSamples: plan.dark.length, litLuma: round1(lit), darkLuma: round1(dark),
        sideRatio: dark > 0 ? Math.round((lit / dark) * 100) / 100 : Infinity,
        topStdTiles: stds.length, topStd: round1(stds.reduce((a, b) => a + b, 0) / Math.max(1, stds.length)),
        // 畫面色（2.5D 對齊用；tools/render3d/gen-biome-palette.mjs 讀它寫 data/terrain/biomePalette.generated.ts）
        palette: {
            top: meanRgb(plan.topPatches, LUMA_PATCH).map(Math.round),
            sideLit: meanRgb(plan.lit, SIDE_PATCH).map(Math.round),
            sideDark: meanRgb(plan.dark, SIDE_PATCH).map(Math.round),
            rim: meanRgb(plan.rim, 0).map(Math.round),
            skyTop: meanRgb(BG_SAMPLE_UV.slice(0, 2).map(([u, v]) => ({ x: u * info.width, y: v * info.height })), BG_PATCH).map(Math.round),
            skyMid: meanRgb(BG_SAMPLE_UV.slice(2).map(([u, v]) => ({ x: u * info.width, y: v * info.height })), BG_PATCH).map(Math.round),
        },
    };
}

async function changedPixels(a, b) {
    const [ra, rb] = await Promise.all([raw(a), raw(b)]);
    let n = 0;
    for (let i = 0; i < ra.data.length; i += 3) {
        if (ra.data[i] !== rb.data[i] || ra.data[i + 1] !== rb.data[i + 1] || ra.data[i + 2] !== rb.data[i + 2]) n++;
    }
    return n;
}

/**
 * 受控的影子場景（看檔頭「影子」）：把目前這張地圖的地形高度改成高台或單柱、等畫面穩，回傳取樣計畫（畫面座標）。
 * @param mode 'pillars'（影內比、影內標準差、平移用）、'column'（影子邊緣剖面用）或 'flat'（全平地，邊緣剖面的對照：沒有影子的同一批像素）
 */
async function shadowScene(mode) {
    return page.evaluate(async ({ mode, P, DPR }) => {
        const e = window.__TACTICAL_ENGINE__;
        const { HEX_SIZE: HEX, ISO_SCALE_Y: ISO, BLOCK_HEIGHT } = await import('/constants/geometry.ts');
        const { R3D_LIGHT_DIR: LD } = await import('/constants/render3d.ts');
        const { HexGeometry } = await import('/engine/graphics/utils/HexGeometry.ts');
        const { RenderOpType } = await import('/engine/renderers/RenderList.ts');
        const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
        const cache = e.renderer.tactical.gridCache;
        cache.ensure(e);
        const sunH = Math.hypot(LD.SUN[0], LD.SUN[2]);
        const sx = LD.SUN[0] / sunH, sz = LD.SUN[2] / sunH, tanEl = LD.SUN[1] / sunH;
        const cosEl = Math.sqrt(1 - ISO * ISO);
        const heightScene = (blocks) => (blocks * BLOCK_HEIGHT) / cosEl / HEX;
        const plan = cache.tileList.map((t) => ({ key: t.key, q: t.q, r: t.r, px: t.px, py: t.py, x: t.px / HEX, z: t.py / ISO / HEX }));
        const tall = new Set();
        let blocks;
        if (mode === 'pillars') {
            blocks = P.PILLAR_BLOCKS;
            for (const p of plan) if ((((p.q - P.PILLAR_MUL * p.r) % P.PILLAR_MOD) + P.PILLAR_MOD) % P.PILLAR_MOD === 0) tall.add(p.key);
        } else if (mode === 'flat') {
            blocks = 0;
        } else {
            blocks = P.COLUMN_BLOCKS;
            const mx = plan.reduce((s, p) => s + p.x, 0) / plan.length, mz = plan.reduce((s, p) => s + p.z, 0) / plan.length;
            tall.add(plan.reduce((best, p) => (Math.hypot(p.x - mx, p.z - mz) < Math.hypot(best.x - mx, best.z - mz) ? p : best)).key);
        }
        for (const p of plan) e.map.setHeight(p.key, tall.has(p.key) ? blocks * BLOCK_HEIGHT : 0);
        e.mapVersion++;
        for (let i = 0; i < P.SETTLE_FRAMES; i++) await frame();
        cache.ensure(e);
        for (let i = 0; i < P.SETTLE_FRAMES; i++) await frame();
        const cam = e.renderer.camera;
        const zoom = cam.zoom;
        const ops = e.renderer.pipeline.worldOps;
        const opOf = new Map();
        for (let i = 0; i < ops.count; i++) if (ops.ops[i].type === RenderOpType.TERRAIN) opOf.set(`${ops.ops[i].tq},${ops.ops[i].tr}`, ops.ops[i]);
        const project = window.__R3D__.project;
        const heightsOk = plan.every((p) => { const op = opOf.get(`${p.q},${p.r}`); return op && Math.abs(op.th - (tall.has(p.key) ? blocks * BLOCK_HEIGHT : 0)) < 1e-6; });
        const cellAt = (x, z) => {
            let best = null, bd = Infinity;
            for (const p of plan) { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p; } }
            return bd <= P.CELL_RADIUS ? best : null;
        };
        const opFor = (p) => opOf.get(`${p.q},${p.r}`);
        /** 這個地面點在畫面上看不看得到：朝鏡頭走（plan 的 +z，每走 1 單位升 tan(仰角)），碰到比光線高的高柱就看不到 */
        const camTan = ISO / cosEl;
        const visibleAt = (x, z) => {
            for (let s = P.RAY_STEP; s * camTan <= heightScene(blocks); s += P.RAY_STEP) { const c = cellAt(x, z + s); if (c && tall.has(c.key)) return false; }
            return true;
        };
        const view = { w: window.innerWidth, h: window.innerHeight };
        const base = { mode, camera: { x: cam.x, y: cam.y, zoom }, heightsOk, tall: tall.size, tiles: plan.length };
        if (mode === 'flat') {
            // 陰影圖的解析度（報告用）：戰場範圍同 TerrainMesh.measure（格心包圍盒中心、最遠格心加 1），陰影相機半邊長再加 FRUSTUM_MARGIN；光空間的包圍範圍用格心加 1
            const { R3D_SHADOW: SH } = await import('/constants/render3d.ts');
            const mapSize = window.matchMedia('(pointer: coarse)').matches ? SH.MAP_SIZE : SH.MAP_SIZE_DESKTOP;
            const xs = plan.map((p) => p.x), zs = plan.map((p) => p.z);
            const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
            const radius = Math.max(...plan.map((p) => Math.hypot(p.x - cx, p.z - cz))) + 1;
            const half = radius + SH.FRUSTUM_MARGIN;
            const L = { x: LD.SUN[0], y: LD.SUN[1], z: LD.SUN[2] };
            const len = Math.hypot(L.x, L.y, L.z);
            const f = { x: -L.x / len, y: -L.y / len, z: -L.z / len };
            const rl = Math.hypot(f.z, f.x), right = { x: -f.z / rl, y: 0, z: f.x / rl };
            const upL = { x: right.y * f.z - right.z * f.y, y: right.z * f.x - right.x * f.z, z: right.x * f.y - right.y * f.x };
            const lx = plan.map((p) => (p.x - cx) * right.x + (p.z - cz) * right.z), ly = plan.map((p) => (p.x - cx) * upL.x + (p.z - cz) * upL.z);
            const tightX = Math.max(...lx.map(Math.abs)) + 1, tightY = Math.max(...ly.map(Math.abs)) + 1;
            const worldScale = window.__R3D__.info().worldScale;
            const unitsPerTexel = (2 * half) / mapSize;
            return { ...base, shadowMap: { mapSize, radius, half, unitsPerTexel, tightHalfX: tightX, tightHalfY: tightY, areaUsed: (4 * tightX * tightY) / (4 * half * half), bufferPxPerUnit: HEX * zoom * DPR * worldScale, bufferPxPerTexel: unitsPerTexel * HEX * zoom * DPR * worldScale, worldScale } };
        }
        if (mode === 'pillars') {
            const lmax = heightScene(blocks) / tanEl;
            const rayHits = (x, z) => {
                for (let s = P.RAY_STEP; s <= lmax; s += P.RAY_STEP) { const c = cellAt(x + s * sx, z + s * sz); if (c && tall.has(c.key)) return true; }
                return false;
            };
            const shadow = [], lit = [], region = [];
            const dropped = { shadowKind: 0, litKind: 0, mixed: 0, offView: 0, covered: 0 };
            for (const tp of plan) {
                const op = opFor(tp);
                if (tall.has(tp.key) || !op) continue;
                const pts = [[0, 0]];
                for (let k = 0; k < P.CLASS_POINTS; k++) pts.push([Math.cos((2 * Math.PI * k) / P.CLASS_POINTS) * P.CLASS_RADIUS, Math.sin((2 * Math.PI * k) / P.CLASS_POINTS) * P.CLASS_RADIUS]);
                if (!pts.every(([dx, dz]) => visibleAt(tp.x + dx, tp.z + dz))) { dropped.covered++; continue; }
                const hits = pts.filter(([dx, dz]) => rayHits(tp.x + dx, tp.z + dz)).length;
                const kind = hits === pts.length ? 'shadow' : hits === 0 ? 'lit' : null;
                if (!kind) { dropped.mixed++; continue; }
                dropped[`${kind}Kind`]++;
                const c = project(tp.px, op.ty, op.th);
                const radii = (r) => ({ rx: Math.abs(project(tp.px + r * HEX, op.ty, op.th).x - c.x), ry: Math.abs(project(tp.px, op.ty + r * HEX * ISO, op.th).y - c.y) });
                const { rx, ry } = radii(P.CLASS_RADIUS);
                if (!(c.x - rx > 0 && c.x + rx < view.w && c.y - ry > 0 && c.y + ry < view.h)) { dropped.offView++; continue; }
                (kind === 'shadow' ? shadow : lit).push({ x: c.x, y: c.y, rx, ry });
                if (kind === 'shadow') region.push({ x: c.x, y: c.y, ...radii(P.PAN_REGION_RADIUS) });
            }
            return { ...base, shadow, lit, region, dropped };
        }
        const col = plan.find((p) => tall.has(p.key));
        const verts = HexGeometry.getVertices(HEX, false, e.mapConfig.layout).map((v) => ({ x: v.x / HEX, z: v.y / HEX }));
        const a = { x: -sx, z: -sz };
        const n = { x: -a.z, z: a.x };
        const length = heightScene(blocks) / tanEl;
        const sides = [];
        for (const sign of [1, -1]) {
            const proj = verts.map((v) => sign * (v.x * n.x + v.z * n.z));
            const best = Math.max(...proj);
            const w = sign * best;
            const tauV = Math.max(...verts.filter((v, i) => proj[i] >= best - 1e-6).map((v) => v.x * a.x + v.z * a.z));
            const du = P.EDGE_STEP_PX / (HEX * zoom * DPR * Math.hypot(n.x, n.z * ISO));
            const steps = Math.round((2 * P.EDGE_HALF_SPAN) / du);
            let found = null;
            for (let tau0 = tauV + P.EDGE_TAU_MARGIN; !found && tau0 + (P.EDGE_LINES - 1) * P.EDGE_LINE_GAP <= tauV + length - P.EDGE_TAU_MARGIN; tau0 += P.RAY_STEP) {
                const lines = [];
                let cellKey = null, ok = true;
                for (let k = 0; k < P.EDGE_LINES && ok; k++) {
                    const tau = tau0 + k * P.EDGE_LINE_GAP;
                    const pts = [];
                    for (let j = 0; j <= steps; j++) {
                        const u = -P.EDGE_HALF_SPAN + j * du;
                        const x = col.x + (w + u) * n.x + tau * a.x, z = col.z + (w + u) * n.z + tau * a.z;
                        const c = cellAt(x, z);
                        if (!c || tall.has(c.key) || Math.hypot(x - c.x, z - c.z) > P.EDGE_INTERIOR || (cellKey !== null && cellKey !== c.key)) { ok = false; break; }
                        cellKey = c.key;
                        const op = opFor(c);
                        const sp = project(x * HEX, op.ty + (z - c.z) * HEX * ISO, op.th);
                        if (!visibleAt(x, z)) { ok = false; break; }
                        pts.push([sp.x, sp.y]);
                    }
                    lines.push(pts);
                }
                if (ok) found = lines;
            }
            sides.push({ sign, lines: found });
        }
        return { ...base, sides };
    }, { mode, P: SHADOW_PROBE, DPR });
}

/**
 * 鏡頭移動並等鏡頭停住（影子的平移與拉近用）。spec：{ dx }＝往右 dx 個世界像素；{ atScreen: {x, y}, zoom }＝把畫面（CSS 像素）上的這一點移到畫面中心並設縮放。
 * 回傳停住後的鏡頭（世界座標與縮放）。
 */
async function snapCamera(spec) {
    return page.evaluate(async ({ spec, STILL_MS, MAX_MS, EPS_PX, EPS_ZOOM }) => {
        const e = window.__TACTICAL_ENGINE__;
        const cam = e.renderer.camera;
        const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
        let x = cam.x, y = cam.y, zoom = cam.zoom;
        if (spec.dx !== undefined) x += spec.dx;
        if (spec.atScreen) {
            const rect = document.querySelector('canvas').getBoundingClientRect();
            x = cam.x + (spec.atScreen.x - rect.width / 2) / cam.zoom;
            y = cam.y + (spec.atScreen.y - rect.height / 2) / cam.zoom;
            zoom = spec.zoom;
        }
        e.bus.emit('UI_COMMAND', { type: 'CAMERA_SNAP', x, y, zoom });
        const t0 = performance.now();
        let lastMove = t0, last = { x: NaN, y: NaN, zoom: NaN };
        while (performance.now() - lastMove < STILL_MS && performance.now() - t0 < MAX_MS) {
            await frame();
            if (Math.abs(cam.x - last.x) > EPS_PX || Math.abs(cam.y - last.y) > EPS_PX || Math.abs(cam.zoom - last.zoom) > EPS_ZOOM) lastMove = performance.now();
            last = { x: cam.x, y: cam.y, zoom: cam.zoom };
        }
        return { x: cam.x, y: cam.y, zoom: cam.zoom };
    }, { spec, STILL_MS: CAMERA_STILL_MS, MAX_MS: CAMERA_MAX_MS, EPS_PX: CAMERA_EPS_PX, EPS_ZOOM: CAMERA_EPS_ZOOM });
}

/** 橢圓內的亮度標準差（單格頂面的圖樣還看不看得出來） */
function ellipseStd(data, width, p) {
    let sum = 0, sum2 = 0, n = 0;
    for (let y = Math.ceil(p.y - p.ry); y <= Math.floor(p.y + p.ry); y++) for (let x = Math.ceil(p.x - p.rx); x <= Math.floor(p.x + p.rx); x++) {
        const u = (x - p.x) / p.rx, v = (y - p.y) / p.ry;
        if (u * u + v * v > 1) continue;
        const l = lumaAt(data, width, x, y);
        sum += l; sum2 += l * l; n++;
    }
    return n ? Math.sqrt(Math.max(0, sum2 / n - (sum / n) ** 2)) : 0;
}

const lumaBilinear = (data, width, height, x, y) => {
    const x0 = Math.max(0, Math.min(width - 2, Math.floor(x))), y0 = Math.max(0, Math.min(height - 2, Math.floor(y)));
    const fx = Math.max(0, Math.min(1, x - x0)), fy = Math.max(0, Math.min(1, y - y0));
    return lumaAt(data, width, x0, y0) * (1 - fx) * (1 - fy) + lumaAt(data, width, x0 + 1, y0) * fx * (1 - fy)
        + lumaAt(data, width, x0, y0 + 1) * (1 - fx) * fy + lumaAt(data, width, x0 + 1, y0 + 1) * fx * fy;
};

/** 影子邊緣的剖面（暗到亮或亮到暗都行）：10%～90% 的過渡寬度（畫面像素）與從暗端往亮端的最大回落（亮度） */
function analyseEdge(profile) {
    const n = profile.length, k = SHADOW_PROBE.EDGE_PLATEAU_N;
    const mean = (xs) => xs.reduce((s, v) => s + v, 0) / xs.length;
    const a = mean(profile.slice(0, k)), b = mean(profile.slice(n - k));
    const dark = Math.min(a, b), bright = Math.max(a, b);
    if (!(bright > 0) || bright - dark < SHADOW_PROBE.EDGE_MIN_DROP * bright) return { valid: false, dark: round1(dark), bright: round1(bright) };
    const v = a <= b ? profile : [...profile].reverse();
    const cross = (level, from) => {
        for (let j = Math.max(1, from); j < n; j++) if (v[j] >= level && v[j - 1] < level) return j - 1 + (level - v[j - 1]) / (v[j] - v[j - 1]);
        return NaN;
    };
    const i10 = cross(dark + 0.1 * (bright - dark), 1);
    const i90 = cross(dark + 0.9 * (bright - dark), Number.isNaN(i10) ? 1 : Math.floor(i10));
    // 單調只看邊緣本身（10% 點往暗端、90% 點往亮端各 EDGE_MONO_MARGIN_PX 內）：平台上的緩慢起伏（泛光、格線的光暈）不是邊緣的階梯
    const marginN = Math.ceil(EDGE_MONO_MARGIN_PX / SHADOW_PROBE.EDGE_STEP_PX);
    let runMax = -Infinity, drawdown = 0;
    for (let j = Math.max(0, Math.floor(i10) - marginN); j <= Math.min(n - 1, Math.ceil(i90) + marginN); j++) { runMax = Math.max(runMax, v[j]); drawdown = Math.max(drawdown, runMax - v[j]); }
    return { valid: true, dark: round1(dark), bright: round1(bright), widthPx: Math.round((i90 - i10) * SHADOW_PROBE.EDGE_STEP_PX * 100) / 100, drawdown: round1(drawdown) };
}

/** 一個地形的影子檢查：高台場景（影內比、影內標準差、平移）加單柱場景（邊緣）。回傳量到的數字，不過的寫進 failures */
async function checkShadow(biome) {
    const result = {};
    const pillars = await shadowScene('pillars');
    for (const p of [...pillars.shadow, ...pillars.lit, ...pillars.region]) { p.x *= DPR; p.y *= DPR; p.rx *= DPR; p.ry *= DPR; }
    result.heightsOk = pillars.heightsOk;
    if (!pillars.heightsOk) failures.push(`${biome}: shadow scene heights not applied`);
    for (let i = 0; i < SETTLE_SHOTS_MAX && (await changedPixels(await shotGl(), await shotGl())) !== 0; i++) await page.waitForTimeout(SETTLE_GAP_MS);
    const glA = await shotGl(join(out, `${biome}_shadow_gl.png`));
    const shot = await raw(glA);
    const patch = (p) => { let sum = 0, n = 0; for (let y = Math.round(p.y) - LUMA_PATCH; y <= Math.round(p.y) + LUMA_PATCH; y++) for (let x = Math.round(p.x) - LUMA_PATCH; x <= Math.round(p.x) + LUMA_PATCH; x++) { sum += lumaAt(shot.data, shot.info.width, x, y); n++; } return sum / n; };
    const avg = (xs) => xs.reduce((s, v) => s + v, 0) / Math.max(1, xs.length);
    const shadowMean = avg(pillars.shadow.map(patch)), litMean = avg(pillars.lit.map(patch));
    const shadowStd = avg(pillars.shadow.map((p) => ellipseStd(shot.data, shot.info.width, p)));
    result.dropped = pillars.dropped;
    result.shadowTiles = pillars.shadow.length;
    result.litTiles = pillars.lit.length;
    result.shadowLuma = round1(shadowMean);
    result.litLuma = round1(litMean);
    result.ratio = litMean > 0 ? Math.round((shadowMean / litMean) * 1000) / 1000 : Infinity;
    result.shadowStd = round1(shadowStd);
    if (pillars.shadow.length < TOP_MIN_TILES || pillars.lit.length < TOP_MIN_TILES) failures.push(`${biome}: shadow samples shadow ${pillars.shadow.length} lit ${pillars.lit.length} (< ${TOP_MIN_TILES})`);
    else {
        if (!(result.ratio >= SHADOW_RATIO.min && result.ratio <= SHADOW_RATIO.max)) failures.push(`${biome}: shadow/lit top luma ${result.shadowLuma}/${result.litLuma} = ${result.ratio} outside ${SHADOW_RATIO.min}..${SHADOW_RATIO.max}`);
        if (!(result.shadowStd >= SHADOW_STD_MIN)) failures.push(`${biome}: top luma std inside shadow ${result.shadowStd} < ${SHADOW_STD_MIN}`);
    }
    if (!(litMean >= lumaMin(biome) && litMean <= TOP_LUMA_BUDGET.max)) failures.push(`${biome}: lit flat top luma ${result.litLuma} outside ${lumaMin(biome)}..${TOP_LUMA_BUDGET.max}`);
    result.calls = (await page.evaluate(() => window.__R3D__.info())).calls;
    const shadowBudget = await callBudget(biome);
    if (result.calls > shadowBudget) failures.push(`${biome}: shadow scene ${result.calls} draw calls > ${shadowBudget}`);
    // 平移：鏡頭往右整數個畫面像素，後一張左移同樣的像素再比。
    // 量的是影子穩不穩，所以判紅那次先藏小物件（小圖的描邊與混色會一起被算進去）；開著時的數字另外印，只記錄不判紅（顧問與 Codex 12-04）
    const zoom = pillars.camera.zoom;
    const settle = async () => { for (let i = 0; i < SETTLE_SHOTS_MAX && (await changedPixels(await shotGl(), await shotGl())) !== 0; i++) await page.waitForTimeout(SETTLE_GAP_MS); };
    const panRatio = async (base, savePath) => {
        const camAfter = await snapCamera({ dx: SHADOW_PROBE.PAN_PX / (DPR * zoom) });
        await settle();
        const moved = await raw(await shotGl(savePath));
        const w = base.info.width, h = base.info.height;
        let region = 0, differing = 0;
        for (let y = 0; y < h; y++) for (let x = 0; x < w - SHADOW_PROBE.PAN_PX; x++) {
            if (!pillars.region.some((p) => ((x - p.x) / p.rx) ** 2 + ((y - p.y) / p.ry) ** 2 <= 1)) continue;
            region++;
            const ia = (y * w + x + SHADOW_PROBE.PAN_PX) * 3, ib = (y * w + x) * 3;
            if (Math.abs(base.data[ia] - moved.data[ib]) > SHADOW_PROBE.PAN_CHANNEL_TOL || Math.abs(base.data[ia + 1] - moved.data[ib + 1]) > SHADOW_PROBE.PAN_CHANNEL_TOL || Math.abs(base.data[ia + 2] - moved.data[ib + 2]) > SHADOW_PROBE.PAN_CHANNEL_TOL) differing++;
        }
        return { camAfter, region, ratio: region ? Math.round((differing / region) * 10000) / 10000 : NaN };
    };
    result.panDiffWithDecor = (await panRatio(shot, join(out, `${biome}_shadow_pan_decor_gl.png`))).ratio;
    await snapCamera({ dx: -SHADOW_PROBE.PAN_PX / (DPR * zoom) });
    await page.evaluate(() => window.__R3D__.setDecorVisible(false));
    await settle();
    const bare = await raw(await shotGl(join(out, `${biome}_shadow_nodecor_gl.png`)));
    const pan = await panRatio(bare, join(out, `${biome}_shadow_pan_gl.png`));
    await page.evaluate(() => window.__R3D__.setDecorVisible(true));
    const camHome = pan.camAfter;
    result.panRegionPx = pan.region;
    result.panDiffRatio = pan.ratio;
    if (!(pan.region > 0)) failures.push(`${biome}: pan region is empty`);
    else if (!(result.panDiffRatio < PAN_DIFF_MAX)) failures.push(`${biome}: pan by ${SHADOW_PROBE.PAN_PX}px changed ${(result.panDiffRatio * 100).toFixed(2)}% of the shadow region (>= ${PAN_DIFF_MAX * 100}%)`);
    // 拉近一張給人看（影子邊緣的階梯在拉近時才看得出來；不量）：對準第一個影子格，再把鏡頭放回原位（剖面的畫面座標是在原位算的）
    const home = { x: camHome.x - SHADOW_PROBE.PAN_PX / (DPR * zoom), y: camHome.y, zoom: camHome.zoom };
    if (pillars.shadow.length) {
        await snapCamera({ atScreen: { x: pillars.shadow[0].x / DPR, y: pillars.shadow[0].y / DPR }, zoom: LINEUP_ZOOM });
        for (let i = 0; i < SETTLE_SHOTS_MAX && (await changedPixels(await shotGl(), await shotGl())) !== 0; i++) await page.waitForTimeout(SETTLE_GAP_MS);
        await shotGl(join(out, `${biome}_shadow_zoom_gl.png`));
    }
    await page.evaluate(({ x, y, zoom }) => window.__TACTICAL_ENGINE__.bus.emit('UI_COMMAND', { type: 'CAMERA_SNAP', x, y, zoom }), home);
    await snapCamera({ dx: 0 });
    const column = await shadowScene('column');
    // 同一根柱、同一張地形與鏡頭，只切換主光投影。裂紋自發光與地面小物會污染剖面。
    const setShadowEdgeProbe = (mode) => page.evaluate((value) => window.__R3D__.setShadowEdgeProbe(value), mode);
    const captureEdge = async () => {
        await setShadowEdgeProbe('shadow');
        try {
            await settle();
            const edgeShot = await raw(await shotGl(join(out, `${biome}_shadow_edge_gl.png`)));
            await setShadowEdgeProbe('reference');
            await settle();
            const refShot = await raw(await shotGl(join(out, `${biome}_shadow_edge_ref_gl.png`)));
            return { edgeShot, refShot };
        } finally {
            await setShadowEdgeProbe('off');
        }
    };
    const { edgeShot, refShot } = await captureEdge();
    result.shadowMap = (await shadowScene('flat')).shadowMap;
    result.edges = [];
    for (const side of column.sides) {
        if (side.lines) side.lines = side.lines.map((pts) => pts.map(([x, y]) => [x * DPR, y * DPR]));
        if (!side.lines) { result.edges.push({ sign: side.sign, found: false }); continue; }
        const m = side.lines[0].length;
        const at = (shotData, j) => avg(side.lines.map((pts) => lumaBilinear(shotData.data, shotData.info.width, shotData.info.height, pts[j][0], pts[j][1])));
        // 影子的穿透率（有影子 ÷ 同一批像素沒影子，百分比）：圖樣的亮度起伏在兩邊相同，除掉之後只剩影子
        const profile = Array.from({ length: m }, (_, j) => (100 * at(edgeShot, j)) / Math.max(1, at(refShot, j)));
        // 沿邊平均掉的雜訊要看得到：只用第一條線（不平均）再算一次
        const single = Array.from({ length: m }, (_, j) => (100 * lumaBilinear(edgeShot.data, edgeShot.info.width, edgeShot.info.height, side.lines[0][j][0], side.lines[0][j][1])) / Math.max(1, lumaBilinear(refShot.data, refShot.info.width, refShot.info.height, side.lines[0][j][0], side.lines[0][j][1])));
        const { widthPx: singleWidthPx, drawdown: singleDrawdown } = analyseEdge(single);
        result.edges.push({ sign: side.sign, found: true, ...analyseEdge(profile), singleWidthPx, singleDrawdown, profile: profile.map((v) => Math.round(v * 10) / 10) });
    }
    const usable = result.edges.filter((x) => x.found && x.valid);
    if (!usable.length) failures.push(`${biome}: no measurable shadow edge (${JSON.stringify(result.edges)})`);
    for (const x of usable) {
        if (!(x.widthPx >= EDGE_WIDTH_MIN_PX)) failures.push(`${biome}: shadow edge (side ${x.sign}) 10-90% width ${x.widthPx} px < ${EDGE_WIDTH_MIN_PX}`);
        if (!(x.drawdown <= EDGE_MONO_TOL)) failures.push(`${biome}: shadow edge (side ${x.sign}) not monotone, drawdown ${x.drawdown} > ${EDGE_MONO_TOL}`);
    }
    return result;
}

// paletteSourceHash：拍這一趟時群系表的雜湊（data/terrain/biomePalette.ts；產生器寫進生成檔，測試比對）
const paletteSourceHash = await page.evaluate(async () => (await import('/data/terrain/biomePaletteHash.ts')).biomePaletteSourceHash());
const report = { state, viewport: VIEWPORT, constrained, paletteSourceHash, biomes: {}, transition: {} };
const DPR = await page.evaluate(() => window.devicePixelRatio);
const coarse = await page.evaluate(() => window.matchMedia('(pointer: coarse)').matches);
if (coarse !== constrained) failures.push(`pointer: coarse is ${coarse} but --constrained is ${constrained} (shadow map size and radius would be the wrong set)`);
report.dpr = DPR;
// 地形的檢查只看地塊：畫家橋那一層（障礙物、格線標示，有些會隨時間動）先關掉，拍單位前再打開
await page.evaluate(() => window.__R3D__.setBridgeVisible(false));
for (const biome of shadowOnly ? [] : biomes) {
    const info = await setBiome(biome);
    if (info.texture !== biome) failures.push(`${biome}: scene is ${info.texture}`);
    // 等外觀內插走完（BiomeLook），拍到的才是這個地形的樣子
    await page.waitForFunction((b) => { const i = window.__R3D__.info(); return i.biome === b && i.lookBlend === 1; }, biome, { timeout: 5000 })
        .catch(() => failures.push(`${biome}: look did not settle`));
    await page.waitForTimeout(100);
    await page.screenshot({ path: join(out, `${biome}.png`) });
    // 影子等延遲更新的東西要先走完：連拍兩張相同才算穩（時間沒動時畫面該完全不動），拍不穩就讓後面的漂浮檢查去報
    for (let i = 0; i < SETTLE_SHOTS_MAX && (await changedPixels(await shotGl(), await shotGl())) !== 0; i++) await page.waitForTimeout(SETTLE_GAP_MS);
    const gl = await shotGl(join(out, `${biome}_gl.png`));
    // 取樣計畫是在鏡頭停住時算的：拍照時鏡頭、戰鬥時間都不能動，否則量到的是別的位置
    const camNow = await page.evaluate(() => { const c = window.__TACTICAL_ENGINE__.renderer.camera; return { x: c.x, y: c.y, zoom: c.zoom }; });
    if (Math.abs(camNow.x - info.cam.x) > CAMERA_EPS_PX || Math.abs(camNow.y - info.cam.y) > CAMERA_EPS_PX || Math.abs(camNow.zoom - info.cam.zoom) > CAMERA_EPS_ZOOM) failures.push(`${biome}: camera moved between the sample plan and the shot (${JSON.stringify(info.cam)} -> ${JSON.stringify(camNow)})`);
    const luma = await topLuma(gl, info.tops);
    writeFileSync(join(out, `${biome}_top_patches.json`), JSON.stringify(info.plan.topPatches));
    const shading = await measureShading(gl, info.plan);
    if (shading.litSamples < SIDE_MIN_SAMPLES || shading.darkSamples < SIDE_MIN_SAMPLES) failures.push(`${biome}: side samples lit ${shading.litSamples} dark ${shading.darkSamples} (< ${SIDE_MIN_SAMPLES})`);
    else if (!(shading.sideRatio >= SIDE_LIT_RATIO_MIN)) failures.push(`${biome}: lit/dark side luma ${shading.litLuma}/${shading.darkLuma} = ${shading.sideRatio} < ${SIDE_LIT_RATIO_MIN}`);
    if (shading.darkDeepSamples >= SIDE_MIN_SAMPLES && !(shading.darkMin >= SIDE_DARK_MIN)) failures.push(`${biome}: darkest back-facing side sample ${shading.darkMin} < ${SIDE_DARK_MIN}`);
    if (info.crackGlowOn && !(shading.coreMax < shading.rimMean)) failures.push(`${biome}: in-tile max luma ${shading.coreMax} >= rim mean ${shading.rimMean} (crack glow reads as a tile border)`);
    if (shading.topStdTiles < TOP_MIN_TILES) failures.push(`${biome}: only ${shading.topStdTiles} tiles for the top std (< ${TOP_MIN_TILES})`);
    else if (!(shading.topStd >= TOP_STD_MIN)) failures.push(`${biome}: top luma std ${shading.topStd} < ${TOP_STD_MIN}`);
    if (!(shading.topMean >= lumaMin(biome) && shading.topMean <= TOP_LUMA_BUDGET.max)) failures.push(`${biome}: top luma mean ${shading.topMean} outside ${lumaMin(biome)}..${TOP_LUMA_BUDGET.max}`);
    if (!(shading.topChroma <= TOP_CHROMA_MAX)) failures.push(`${biome}: top chroma ${shading.topChroma} > ${TOP_CHROMA_MAX}`);
    if (!(shading.bgChroma < BG_NEUTRAL_CHROMA || shading.bgHueGap >= BG_HUE_SEP_MIN_DEG)) failures.push(`${biome}: backdrop hue ${shading.bgHue} is ${shading.bgHueGap} deg from the top (${shading.topHue}) with chroma ${shading.bgChroma} (need < ${BG_NEUTRAL_CHROMA} or >= ${BG_HUE_SEP_MIN_DEG} deg)`);
    if (!(shading.bgLuma < shading.topMean && shading.bgLuma <= BG_LUMA_MAX)) failures.push(`${biome}: backdrop luma ${shading.bgLuma} not below the top (${shading.topMean}) and ${BG_LUMA_MAX}`);
    // 漂浮：只把戰鬥時間往前推（編輯模式下它不會自己走），其他都不動
    await page.evaluate((dt) => { window.__TACTICAL_ENGINE__.battleTime += dt; }, FLOAT_STEP_S);
    await page.waitForTimeout(120);
    const later = await shotGl(null);
    const moved = await changedPixels(gl, later);
    if (info.floating && moved === 0) failures.push(`${biome}: floating biome did not move in ${FLOAT_STEP_S}s`);
    if (!info.floating && moved !== 0) failures.push(`${biome}: static biome changed ${moved} px with nothing moving`);
    const r3d = await page.evaluate(() => window.__R3D__.info());
    if (r3d.tiles !== info.tiles) failures.push(`${biome}: drew ${r3d.tiles} tile columns, map has ${info.tiles}`);
    const budget = await callBudget(biome);
    if (r3d.calls > budget) failures.push(`${biome}: ${r3d.calls} draw calls > ${budget} (terrain-only ${TERRAIN_ONLY_CALLS} + optional layers)`);
    report.biomes[biome] = { tiles: info.tiles, zoom: Math.round(info.zoom * 1000) / 1000, topLuma: luma, shading, floatChangedPx: moved, calls: r3d.calls, triangles: r3d.triangles };
    console.log(`[r3d-shots] ${biome}: tiles ${info.tiles} zoom ${info.zoom.toFixed(3)} top luma mean ${luma.mean} (all tiles; unblocked ${shading.topMean}) (min ${luma.min} max ${luma.max}, ${luma.tiles} tiles) float moved ${moved} px, calls ${r3d.calls}`);
    console.log(`[r3d-shots] ${biome}: side lit ${shading.litLuma} (${shading.litSamples}) dark ${shading.darkLuma} (${shading.darkSamples}) ratio ${shading.sideRatio} (darkest ${shading.darkMin}, deep ${shading.darkDeepMin} of ${shading.darkDeepSamples}); rim mean ${shading.rimMean} (${shading.rimSamples}) in-tile max ${shading.coreMax}; top std ${shading.topStd} (${shading.topStdTiles} tiles)`);
    console.log(`[r3d-shots] ${biome}: tone top chroma ${shading.topChroma} hue ${shading.topHue}; backdrop chroma ${shading.bgChroma} hue ${shading.bgHue} (gap ${shading.bgHueGap}) luma ${shading.bgLuma}`);
}

// 影子（受控場景，每個地形各重抽一張地圖再改高度）；做完把最後一個地形的原圖換回來，轉場與崩塌的圖才和以前一樣
for (const biome of biomes) {
    await setBiome(biome);
    await page.waitForFunction((b) => { const i = window.__R3D__.info(); return i.biome === b && i.lookBlend === 1; }, biome, { timeout: 5000 })
        .catch(() => failures.push(`${biome}: look did not settle (shadow scene)`));
    const shadow = await checkShadow(biome);
    (report.biomes[biome] ??= {}).shadow = shadow;
    const edges = shadow.edges.map((x) => (x.found && x.valid ? `${x.widthPx}px/dd${x.drawdown}` : x.found ? 'no-edge' : 'none')).join(',');
    console.log(`[r3d-shots] ${biome}: shadow ${shadow.shadowLuma} (${shadow.shadowTiles}) / lit ${shadow.litLuma} (${shadow.litTiles}) = ${shadow.ratio}, shadow std ${shadow.shadowStd}, edge width ${edges}, pan diff ${shadow.panDiffRatio} of ${shadow.panRegionPx} px (with decor ${shadow.panDiffWithDecor}, not judged), calls ${shadow.calls}`);
}
if (shadowOnly) {
    report.failures = failures;
    writeFileSync(join(out, 'r3d-shots.json'), JSON.stringify(report, null, 2));
    await browser.close();
    await server.close();
    console.log(failures.length ? `FAIL: ${failures.join('; ')}` : `PASS: r3d shadow only -> ${out}`);
    process.exit(failures.length ? 1 : 0);
}
await setBiome(biomes[biomes.length - 1]);
await page.waitForTimeout(800);

// 轉場：暫時蓋掉 matchFlow.transition（渲染器每幀讀它），拍完還原
for (const phase of ['OUT', 'IN']) {
    await page.evaluate((phase) => {
        Object.defineProperty(window.__TACTICAL_ENGINE__.matchFlow, 'transition', { configurable: true, get: () => phase });
    }, phase);
    for (let i = 0; i < TRANSITION_SHOTS; i++) {
        await page.waitForTimeout(TRANSITION_GAP_MS);
        const t = await page.evaluate(() => window.__TACTICAL_ENGINE__.renderer.pipeline.transitionT);
        const name = `transition_${phase.toLowerCase()}_${i}.png`;
        await page.screenshot({ path: join(out, name) });
        report.transition[name] = Math.round(t * 100) / 100;
    }
}
await page.evaluate(() => { delete window.__TACTICAL_ENGINE__.matchFlow.transition; });
await page.waitForTimeout(1800);

// 崩塌：畫面最前排（py 最大）的幾格，各給一個掉落深度
const collapsed = await page.evaluate((zs) => {
    const e = window.__TACTICAL_ENGINE__;
    const tiles = [...e.renderer.tactical.gridCache.tileList].sort((a, b) => b.py - a.py || a.px - b.px).slice(0, zs.length);
    tiles.forEach((t, i) => {
        e.zones.collapsingTiles.set(t.key, { z: zs[i], speed: 0, q: t.q, r: t.r, h: t.h });
        e.map.removeTile(t.q, t.r);
    });
    e.mapVersion++;
    return tiles.length;
}, COLLAPSE_Z);
await page.waitForTimeout(200);
await page.screenshot({ path: join(out, 'collapse.png') });
report.collapse = { tiles: collapsed, z: COLLAPSE_Z };

await page.evaluate(() => window.__R3D__.setBridgeVisible(true));
// 單位（開案書 §5.1 第 3 步）：兩個陣營各五個職業排兩排拍一張；再開打幾秒拍一張
await page.evaluate(() => window.__TACTICAL_ENGINE__.zones.collapsingTiles.clear());
await setBiome(UNIT_BIOME);
const lineup = await page.evaluate(async ({ ROLES, UNITS_READY_MS, LINEUP_LIFT_PX }) => {
    const e = window.__TACTICAL_ENGINE__;
    const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
    const tiles = e.renderer.tactical.gridCache.tileList;
    const cx = tiles.reduce((s, t) => s + t.px, 0) / tiles.length;
    const cy = tiles.reduce((s, t) => s + t.py, 0) / tiles.length;
    // 離戰場中心最近、放得了單位的十格（有障礙物的格 PLACE_AGENT 會略過）：畫面上方的五格藍、下方的五格紅，各由左到右排職業
    const near = tiles.filter((t) => !e.hasObstacle(t.q, t.r))
        .sort((p, q) => Math.hypot(p.px - cx, (p.py - cy) * 2) - Math.hypot(q.px - cx, (q.py - cy) * 2))
        .slice(0, ROLES.length * 2)
        .sort((p, q) => p.py - q.py);
    const placed = [];
    [near.slice(0, ROLES.length), near.slice(ROLES.length)].forEach((cells, team) => {
        cells.sort((p, q) => p.px - q.px).forEach((t, i) => {
            e.bus.emit('UI_COMMAND', { type: 'PLACE_AGENT', team, q: t.q, r: t.r, role: ROLES[i], bodyType: 'MALE' });
            placed.push({ px: t.px, py: t.py - t.h });
        });
    });
    const t0 = performance.now();
    for (;;) {
        await frame();
        const u = window.__R3D__.info().units;
        if (u && u.pending === 0 && u.drawn === placed.length) break;
        if (performance.now() - t0 > UNITS_READY_MS) break;
    }
    const mx = placed.reduce((s, p) => s + p.px, 0) / placed.length;
    const my = placed.reduce((s, p) => s + p.py, 0) / placed.length;
    return { placed: placed.length, agents: e.agents.length, focus: { x: mx, y: my - LINEUP_LIFT_PX }, units: window.__R3D__.info().units ?? null, calls: window.__R3D__.info().calls };
}, { ROLES: UNIT_ROLES, UNITS_READY_MS, LINEUP_LIFT_PX });
// 換地形的外觀內插走完才拍（不然「時間不動畫面就不動」那一項量到的是外觀在變）
await page.waitForFunction((b) => { const i = window.__R3D__.info(); return i.biome === b && i.lookBlend === 1; }, UNIT_BIOME, { timeout: 5000 })
    .catch(() => failures.push('units: biome look did not settle'));
const snapToLineup = () => page.evaluate(({ focus, zoom }) => {
    window.__TACTICAL_ENGINE__.bus.emit('UI_COMMAND', { type: 'CAMERA_SNAP', x: focus.x, y: focus.y, zoom });
}, { focus: lineup.focus, zoom: LINEUP_ZOOM });
await page.waitForTimeout(600);
await snapToLineup();
await page.waitForTimeout(200);
await page.screenshot({ path: join(out, 'units_lineup.png') });
const stillA = await shotGl(join(out, 'units_lineup_gl.png'));
const stillB = await shotGl();
// 動作由戰鬥時間導出：時間不動畫面就不動，時間往前模型就換姿勢
const frozen = await changedPixels(stillA, stillB);
await page.evaluate((dt) => { window.__TACTICAL_ENGINE__.battleTime += dt; }, UNIT_ANIM_STEP_S);
await page.waitForTimeout(120);
const stepped = await changedPixels(stillA, await shotGl());
report.units = { lineup, frozenChangedPx: frozen, steppedChangedPx: stepped };
console.log(`[r3d-shots] units lineup: placed ${lineup.placed}, ${JSON.stringify(lineup.units)}, calls ${lineup.calls}, paused changed ${frozen} px, +${UNIT_ANIM_STEP_S}s changed ${stepped} px`);
const lu = lineup.units;
if (!lu) failures.push('units: probe has no units block');
else {
    if (lu.drawn !== lineup.placed || lu.pending !== 0 || lu.failed !== 0) failures.push(`units lineup: drawn ${lu.drawn}/${lineup.placed}, pending ${lu.pending}, failed ${lu.failed}`);
    if (lu.meshesPerUnit !== 1 || lu.keptParts !== 0) failures.push(`units lineup: meshesPerUnit ${lu.meshesPerUnit}, keptParts ${lu.keptParts}`);
}
if (frozen !== 0) failures.push(`units: ${frozen} px changed while battle time stood still (animation is not derived from battle time)`);
if (!(stepped > 0)) failures.push('units: nothing changed after battle time advanced (models are not animating)');

// 開打幾秒：走路、攻擊、受擊、倒下混在一起的一張
await page.evaluate(() => window.__TACTICAL_ENGINE__.play());
await page.waitForTimeout(UNIT_BATTLE_MS);
await snapToLineup();
await page.waitForTimeout(120);
await page.screenshot({ path: join(out, 'units_battle.png') });
report.units.battle = await page.evaluate(() => ({ units: window.__R3D__.info().units ?? null, battleTime: window.__TACTICAL_ENGINE__.battleTime }));
await page.evaluate(() => window.__TACTICAL_ENGINE__.bus.emit('UI_COMMAND', { type: 'STOP_GAME' }));

const end = await page.evaluate(() => window.__R3D__.info());
report.uploads = end.uploads;
if (end.uploads.steady !== 0) failures.push(`steady uploads ${end.uploads.steady} (unit atlases must upload inside a load window)`);
if (end.uploads.steadyCanvas !== 0) failures.push(`steady canvas uploads ${end.uploads.steadyCanvas}`);
// 障礙物主色（2.5D 對齊染障礙物精靈用；寫進 palette.obstacle）：開障礙物模型重載一次，只留障礙物層與全藏各拍一張，
// 相減挑出障礙物像素，取亮度上半部的中位數。（開模型後地圖與只有地塊那趟不同，不能逐像素比）
if (!shadowOnly) {
    await loadR3d('&cover=0&light=0');
    await page.evaluate(() => window.__R3D__.setBridgeVisible(false));
    for (const biome of biomes) {
        await setBiome(biome);
        await page.waitForFunction((b) => { const i = window.__R3D__.info(); return i.biome === b && i.lookBlend === 1; }, biome, { timeout: 5000 }).catch(() => {});
        await page.waitForTimeout(OBSTACLE_MODEL_WAIT_MS);
        const points = await page.evaluate(async (lift) => {
            const { HEX_SIZE } = await import('/constants/geometry.ts');
            const { RenderOpType } = await import('/engine/renderers/RenderList.ts');
            const e = window.__TACTICAL_ENGINE__;
            const tiles = new Map(e.renderer.tactical.gridCache.tileList.map((t) => [`${t.q},${t.r}`, t]));
            const ops = e.renderer.pipeline.worldOps;
            const out = [];
            for (let i = 0; i < ops.count; i++) {
                const op = ops.ops[i];
                if (op.type !== RenderOpType.OBSTACLE) continue;
                const t = tiles.get(`${op.tq},${op.tr}`);
                if (!t) continue;
                // 障礙物 op 的 ty 已含地面高度（RenderSpec §15：底座在 fromTileOp(q, r, mapConfig, op.ty, 0)），只往上加 lift
                const base = window.__R3D__.project(t.px, op.ty, 0);
                const top = window.__R3D__.project(t.px, op.ty, HEX_SIZE * lift);
                out.push({ x: base.x, base: base.y, top: top.y });
            }
            return out;
        }, OBSTACLE_SAMPLE_LIFT_HEX);
        // 只留障礙物層拍一張、再連障礙物都藏拍一張，兩張相減挑出障礙物像素（地塊、單位、橋都藏起來，不會被樹幹後的地面或影子混進來）。
        // 舊做法是在障礙物格上方固定高度取一小塊：樹有高有矮，點常落在樹幹或地面上，森林取成褐色（DECISIONS 12-09）。
        await page.evaluate(() => { for (const l of ['terrain', 'units']) window.__R3D__.setLayerVisible(l, false); });
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        const withObst = await raw(await shotGl(join(out, `${biome}_obst_gl.png`)));
        await page.evaluate(() => window.__R3D__.setLayerVisible('obstacles', false));
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        const bare = await raw(await shotGl(join(out, `${biome}_obst_bare_gl.png`)));
        await page.evaluate(() => { for (const l of ['terrain', 'units', 'obstacles']) window.__R3D__.setLayerVisible(l, true); });
        const { data, info } = withObst;
        const picked = [[], [], []];
        // 只收島上障礙物格上方的框（背景小浮島的岩座與樹也在障礙物層，不算）；同一像素只收一次
        const inBox = new Uint8Array(info.width * info.height);
        for (const p of points) {
            const h = p.base - p.top, w = h * OBSTACLE_BOX_HALF_WIDTH;
            for (let y = Math.max(0, Math.round(p.top)); y <= Math.min(info.height - 1, Math.round(p.base)); y++)
                for (let x = Math.max(0, Math.round(p.x - w)); x <= Math.min(info.width - 1, Math.round(p.x + w)); x++) inBox[y * info.width + x] = 1;
        }
        for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
            if (!inBox[y * info.width + x]) continue;
            const c = rgbAt(data, info.width, x, y), b = rgbAt(bare.data, info.width, x, y);
            if (Math.abs(c[0] - b[0]) + Math.abs(c[1] - b[1]) + Math.abs(c[2] - b[2]) <= OBSTACLE_MASK_DIFF) continue;
            for (let k = 0; k < 3; k++) picked[k].push(c[k]);
        }
        if (picked[0].length < OBSTACLE_MIN_PX) {
            failures.push(`${biome}: obstacle sample ${picked[0].length} px from ${points.length} obstacles (< ${OBSTACLE_MIN_PX})`);
            continue;
        }
        // 只取亮度上半部（受光的本體；下半部是樹幹、背光面與影子），再取各通道中位數
        const luma = picked[0].map((r, i) => 0.2126 * r + 0.7152 * picked[1][i] + 0.0722 * picked[2][i]);
        const cut = [...luma].sort((x, y) => x - y)[Math.floor(luma.length / 2)];
        const lit = picked.map((ch) => ch.filter((_, i) => luma[i] >= cut));
        const median = lit.map((ch) => ch.sort((x, y) => x - y)[Math.floor(ch.length / 2)]);
        const pal = report.biomes[biome]?.shading?.palette;
        if (pal) pal.obstacle = median;
        console.log(`[r3d-shots] ${biome}: obstacle ${points.length} ops ${picked[0].length} px median ${median.join(',')}`);
    }
}

// 頂面色（palette.top）：地被開著（出貨的樣子）再載一次，每個地形用這一趟自己的取樣計畫（換參數重載後地圖會變，不能沿用地塊趟的點）。
// 地塊趟關了地被，森林頂面大半是空地泥色斑塊、取成橘褐（開案書 floor-material §15）。
if (!shadowOnly) {
    await loadR3d(TERRAIN_ONLY_QUERY.replace('&cover=0', ''));
    await page.evaluate(() => window.__R3D__.setBridgeVisible(false));
    for (const biome of biomes) {
        const info = await setBiome(biome);
        await page.waitForFunction((b) => { const i = window.__R3D__.info(); return i.biome === b && i.lookBlend === 1; }, biome, { timeout: 5000 }).catch(() => {});
        await page.waitForTimeout(TOP_COVER_WAIT_MS);
        const drawn = await page.evaluate(() => window.__R3D__.info().cover?.drawn ?? 0);
        if (!(drawn >= TOP_COVER_MIN_DRAWN)) { failures.push(`${biome}: top colour pass has no ground cover drawn (${drawn})`); continue; }
        const { data, info: img } = await raw(await shotGl(join(out, `${biome}_cover_gl.png`)));
        writeFileSync(join(out, `${biome}_cover_top_patches.json`), JSON.stringify(info.plan.topPatches));
        const means = info.plan.topPatches.map((p) => {
            const sum = [0, 0, 0]; let n = 0;
            for (let y = Math.ceil(p.y - p.ry); y <= Math.floor(p.y + p.ry); y++) for (let x = Math.ceil(p.x - p.rx); x <= Math.floor(p.x + p.rx); x++) {
                if (((x - p.x) / p.rx) ** 2 + ((y - p.y) / p.ry) ** 2 > 1 || x < 0 || y < 0 || x >= img.width || y >= img.height) continue;
                const c = rgbAt(data, img.width, x, y); sum[0] += c[0]; sum[1] += c[1]; sum[2] += c[2]; n++;
            }
            return n ? sum.map((v) => v / n) : null;
        }).filter(Boolean);
        if (means.length < TOP_MIN_TILES) { failures.push(`${biome}: top colour pass has ${means.length} patches (< ${TOP_MIN_TILES})`); continue; }
        const top = [0, 1, 2].map((k) => Math.round(means.map((m) => m[k]).sort((a, b) => a - b)[Math.floor(means.length / 2)]));
        const pal = report.biomes[biome]?.shading?.palette;
        if (pal) { pal.topBare = pal.top; pal.top = top; }
        console.log(`[r3d-shots] ${biome}: top with cover ${top.join(',')} (bare ${pal?.topBare?.join(',')}) from ${means.length} patches, cover drawn ${drawn}`);
    }
}

if (pageErrors.length) failures.push(`page errors: ${pageErrors.slice(0, 3).join(' | ')}`);
report.badResponses = badResponses;
report.failures = failures;
writeFileSync(join(out, 'r3d-shots.json'), JSON.stringify(report, null, 2));
await browser.close();
await server.close();
console.log(failures.length ? `FAIL: ${failures.join('; ')}` : `PASS: r3d shots -> ${out}`);
process.exit(failures.length ? 1 : 0);
