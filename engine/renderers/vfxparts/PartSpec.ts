import { offsetMulberry32 } from '../../math/hash';
/**
 * PartSpec — 特效零件的參數型別、量化、快取鍵與外框尺寸（ART_SPEC §7）
 * -----------------------------------------------------------------------------
 *  - 純函式、無 DOM 依賴，可直接單元測試。
 *  - normalizePartSpec 把連續參數量化到有限級距，確保快取量有上限。
 *  - partLight 是「哪些零件是仿光效」唯一的定義（ADR 0031，RenderSpec §1 尾段）。
 */

import { VFX_PARTS } from '../../../data/vfx/parts/partConfig';
import { VFX_FILMS, type VFXFilmId } from '../../../data/vfx/parts/filmManifest';
import { VFX_RAMPS, VFX_SOLID_RAMPS, type VFXRampId, type VFXNeutralId } from '../../../data/vfx/parts/vfxPalette';
import { hexToRgbChannels } from '../../../data/ui/tokens';
import { ISO_SCALE_Y } from '../../../constants';
import type { HexLayout } from '../../../types';

export type SigilEmblem = 'sun' | 'lionShield' | 'hornSkull' | 'invTriangle';
/** chevron＝向下的雙 V 形箭頭（緩速，貼身下壓）；其餘為碎片 */
export type ShardShape = 'crystal' | 'hex' | 'rock' | 'bone' | 'chevron';
/** 光束磚的邊緣樣式：乾淨光管、兩側虛線（死光）、鋸齒（閃電）、珠鏈（血鏈）、光砲本體與繞著它的螺旋（lance／helix） */
export type BeamEdge = 'clean' | 'dashed' | 'zigzag' | 'beads' | 'lance' | 'helix';
/** 詠唱法陣：outer＝光暈圓盤＋雙環＋符文帶，inner＝星形＋內環；兩層分開烘焙以便反向旋轉 */
export type MagicCircleLayer = 'outer' | 'inner';
/** 法陣風格：LION＝六芒星＋圓潤符文（獅心），ASH＝倒三角＋斷弧＋折線符文（灰燼） */
export type MagicCircleStyle = 'LION' | 'ASH';
/** 六角稜柱的材質：glass＝六面半透明（護盾），solid＝只畫朝向鏡頭的面（冰晶塊） */
export type PrismStyle = 'glass' | 'solid';
/**
 * 奧義魔法構造體（ULT-V01）：有體積的半透明能量體（受光面較亮較實、背光面較暗較透、外暈＋亮邊＋內光），
 * 不是實心物件，也不是一團光。greatsword＝獅翼聖劍（劍尖朝下，錨點在劍尖，size＝全長）；
 * singularity＝多面奇點（深色多面能量核＋亮邊壓縮光環，錨點在中心，size＝直徑）；
 * warhead＝重型能量彈頭（彈尖朝下，錨點在彈尖，size＝彈身長，尾焰另往上延伸）；
 * eclipse＝多面蝕月（低多邊形月面＋偏移暗影＋月牙紅緣＋日冕，錨點在中心，size＝直徑）；
 * bladeWheel＝劍輪（數把能量劍繞中心排成風車，各帶一道旋轉殘影；貼地＋vRotation＝劍刃繞身旋轉，錨點在中心，size＝直徑）；
 * towerShield＝塔盾（獅心光盾，盾尖朝下，錨點在盾尖，size＝高）；crown＝冠冕（錨點在中心，size＝寬）；
 * fist＝巨拳（拳面朝下，錨點在拳面底部，size＝含前臂的全長）；
 * guillotine＝斷頭刃（厚重斜刃，錨點在刃底中央，size＝高）；ribSpike＝骨刺（彎曲的血骨尖肋，錨點在根部，size＝高）；
 * eye＝深淵之眼（杏仁形眼＋發光虹膜＋縱瞳，錨點在中心，size＝寬；貼地用）；
 * arrow＝神矢（寬矢頭＋細矢桿＋尾羽，矢尖朝下，錨點在矢尖，size＝全長）；
 * demonWings＝惡魔翼（左右翼膜＋翼骨＋中央角冠，錨點在背心，size＝翼展）。
 */
type ConstructShape = 'greatsword' | 'singularity' | 'warhead' | 'eclipse' | 'bladeWheel' | 'towerShield' | 'crown' | 'fist' | 'guillotine' | 'ribSpike' | 'eye' | 'arrow' | 'demonWings';
/** 投射物本體外形（指向 +x，錨點在中心）；清單由 VFX_PARTS.MISSILE.HEIGHT 的鍵定義（data/vfx/parts/partConfig.ts） */
export type { MissileShape } from '../../../data/vfx/parts/partConfig';
import type { MissileShape } from '../../../data/vfx/parts/partConfig';
/** 實體投射物（一般混合）；其餘是能量（加法） */
const SOLID_MISSILES: ReadonlySet<MissileShape> = new Set<MissileShape>(['arrow', 'axe', 'bomb', 'hook']);

/**
 * 有上下方向的法陣圖騰（盾、顱骨、倒三角）。貼地零件在 POINTY 地圖會整張轉 π/6 讓六角外框對齊格子，
 * 這些圖騰若跟著轉會歪掉，所以烘焙時先反向轉回（見 VFXPartStore.get 的 groundRotation）。
 * 太陽紋（12 道放射＋同心六角）近似旋轉對稱，直接跟著轉，不另烘焙。
 */
const UPRIGHT_EMBLEMS: ReadonlySet<SigilEmblem> = new Set<SigilEmblem>(['lionShield', 'hornSkull', 'invTriangle']);

/** 貼地繪製時會再轉 groundRotation 的零件，烘焙時圖騰要反向轉多少（0 = 不需要另烘焙）。 */
export function emblemCounterRotation(n: PartSpec, groundRotation: number): number {
    if (groundRotation === 0 || n.kind !== 'sigil' || !UPRIGHT_EMBLEMS.has(n.emblem)) return 0;
    return -groundRotation;
}

export type PartSpec =
    | { kind: 'glow'; radius: number; ramp: VFXRampId; hard?: boolean }
    /** soft：只畫模糊光暈＋細芯、沒有實心主線（逐格大量鋪開時用，避免排成硬邊網格）；不套 roughness */
    | { kind: 'ring'; radius: number; thickness: number; ramp: VFXRampId; roughness?: number; seed?: number; soft?: boolean }
    /** 衝擊波：六角骨架的亮前緣＋往中心淡掉的尾流；會擴張的環用它，靜止的格框用 ring。roughness 為灰燼火舌 */
    | { kind: 'wave'; radius: number; ramp: VFXRampId; roughness?: number; seed?: number }
    /** 命中爆閃：熱芯＋薄亮殼＋飛針 */
    | { kind: 'burst'; radius: number; ramp: VFXRampId; seed?: number }
    /** 分岔地裂（貼地） */
    | { kind: 'crack'; radius: number; ramp: VFXRampId; seed?: number }
    | { kind: 'slashArc'; radius: number; arcDeg: number; thickness: number; ramp: VFXRampId }
    | { kind: 'rays'; radius: number; count: number; ramp: VFXRampId; lengthJitter?: number; seed?: number }
    /** 螺旋吸積帶：arms 條彎曲光帶從外緣 radius 繞 turns 圈收進中心，越往內越細越亮（向心壓縮）；貼地用 PART_GROUND */
    | { kind: 'spiral'; radius: number; arms: number; turns: number; thickness: number; ramp: VFXRampId }
    | { kind: 'bolt'; length: number; branches: number; ramp: VFXRampId; seed?: number }
    | { kind: 'flame'; height: number; ramp: VFXRampId; jagged?: boolean }
    | { kind: 'smoke'; radius: number; color: VFXNeutralId; roughness?: number; seed?: number }
    | { kind: 'shard'; size: number; shape: ShardShape; ramp: VFXRampId; seed?: number }
    | { kind: 'sigil'; radius: number; emblem: SigilEmblem; ramp: VFXRampId }
    | { kind: 'pillar'; width: number; height: number; ramp: VFXRampId }
    | { kind: 'spark'; length: number; ramp: VFXRampId }
    | { kind: 'droplet'; size: number; ramp: VFXRampId }
    | { kind: 'beam'; width: number; ramp: VFXRampId; edge: BeamEdge; seed?: number }
    | { kind: 'missile'; shape: MissileShape; length: number; ramp: VFXRampId }
    | { kind: 'magicCircle'; radius: number; ramp: VFXRampId; layer: MagicCircleLayer; style: MagicCircleStyle; seed?: number }
    /** 立體零件：等距投影與版面（FLAT／POINTY）烘焙在 sprite 裡，繪製時不可再旋轉或壓扁 */
    | { kind: 'prism'; radius: number; height: number; ramp: VFXRampId; layout?: HexLayout; style: PrismStyle }
    /** 六角結界罩：半球上鋪六角格的半透明殼；投影烘在 sprite 裡，同稜柱不可再旋轉或壓扁 */
    | { kind: 'dome'; radius: number; ramp: VFXRampId }
    /** 具象實體（ConstructShape）：size＝主軸長度（world px），錨點依造型（見 partBounds） */
    | { kind: 'construct'; shape: ConstructShape; size: number; ramp: VFXRampId }
    /** 連續圖：離線算好的整段特效（tools/assets/vfx-film），依粒子壽命從頭播到尾一次；投影與顏色都烘在圖裡，錨點是地面中心 */
    | { kind: 'film'; film: VFXFilmId };

export type PartKind = PartSpec['kind'];

/** 世界單位的外框：sprite 寬高與錨點（相對左上角）。 */
export interface PartBounds {
    width: number;
    height: number;
    anchorX: number;
    anchorY: number;
}

export function quantizeSize(v: number, steps: readonly number[] = VFX_PARTS.SIZE_STEPS): number {
    for (let i = 0; i < steps.length; i++) {
        if (steps[i] >= v - VFX_PARTS.NORMALIZE.QUANTIZE_EPS) return steps[i];
    }
    return steps[steps.length - 1];
}

function quantizeUnit(v: number | undefined): number {
    const x = Math.max(0, Math.min(1, v ?? 0));
    return Math.round(x / VFX_PARTS.UNIT_STEP) * VFX_PARTS.UNIT_STEP;
}

function quantizeAngleDeg(deg: number): number {
    const step = VFX_PARTS.ANGLE_STEP_DEG;
    return Math.max(step, Math.min(360, Math.round(deg / step) * step));
}

export function quantizeSeed(seed: number | undefined): number {
    const n = Math.floor(Math.abs(seed ?? 0));
    return n % VFX_PARTS.SEED_VARIANTS;
}

const clampInt = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));

/** 把參數量化成有限級距；同一組量化結果共用同一張烘焙 sprite。 */
export function normalizePartSpec(spec: PartSpec): PartSpec {
    switch (spec.kind) {
        case 'glow':
            return { kind: 'glow', radius: quantizeSize(spec.radius), ramp: spec.ramp, hard: !!spec.hard };
        case 'ring': {
            const radius = quantizeSize(spec.radius);
            const roughness = quantizeUnit(spec.roughness);
            // 種子只影響粗糙外緣；乾淨環共用同一張
            return { kind: 'ring', radius, thickness: Math.min(radius, quantizeSize(spec.thickness)), ramp: spec.ramp, roughness, seed: roughness > 0 ? quantizeSeed(spec.seed) : 0, ...(spec.soft ? { soft: true } : {}) };
        }
        case 'burst':
        case 'crack':
            return { kind: spec.kind, radius: quantizeSize(spec.radius), ramp: spec.ramp, seed: quantizeSeed(spec.seed) };
        case 'wave': {
            const roughness = quantizeUnit(spec.roughness);
            return { kind: 'wave', radius: quantizeSize(spec.radius), ramp: spec.ramp, roughness, seed: quantizeSeed(spec.seed) };
        }
        case 'slashArc': {
            const radius = quantizeSize(spec.radius);
            return { kind: 'slashArc', radius, arcDeg: quantizeAngleDeg(spec.arcDeg), thickness: Math.min(radius, quantizeSize(spec.thickness)), ramp: spec.ramp };
        }
        case 'rays': {
            const lengthJitter = quantizeUnit(spec.lengthJitter);
            return { kind: 'rays', radius: quantizeSize(spec.radius), count: clampInt(spec.count, 3, VFX_PARTS.RAYS.MAX_COUNT), ramp: spec.ramp, lengthJitter, seed: lengthJitter > 0 ? quantizeSeed(spec.seed) : 0 };
        }
        case 'spiral': {
            const S = VFX_PARTS.SPIRAL;
            const turns = Math.max(S.TURN_STEP, Math.min(S.MAX_TURNS, Math.round(spec.turns / S.TURN_STEP) * S.TURN_STEP));
            const radius = quantizeSize(spec.radius);
            return { kind: 'spiral', radius, arms: clampInt(spec.arms, 2, S.MAX_ARMS), turns, thickness: Math.min(radius, quantizeSize(spec.thickness)), ramp: spec.ramp };
        }
        case 'bolt':
            return { kind: 'bolt', length: quantizeSize(spec.length), branches: clampInt(spec.branches, 0, VFX_PARTS.BOLT.MAX_BRANCHES), ramp: spec.ramp, seed: quantizeSeed(spec.seed) };
        case 'flame':
            return { kind: 'flame', height: quantizeSize(spec.height), ramp: spec.ramp, jagged: !!spec.jagged };
        case 'smoke':
            return { kind: 'smoke', radius: quantizeSize(spec.radius), color: spec.color, roughness: quantizeUnit(spec.roughness), seed: quantizeSeed(spec.seed) };
        case 'shard':
            return { kind: 'shard', size: quantizeSize(spec.size), shape: spec.shape, ramp: spec.ramp, seed: spec.shape === 'rock' ? quantizeSeed(spec.seed) : 0 };
        case 'sigil':
            return { kind: 'sigil', radius: quantizeSize(spec.radius), emblem: spec.emblem, ramp: spec.ramp };
        case 'pillar':
            return { kind: 'pillar', width: quantizeSize(spec.width), height: quantizeSize(spec.height), ramp: spec.ramp };
        case 'spark':
            return { kind: 'spark', length: quantizeSize(spec.length), ramp: spec.ramp };
        case 'droplet':
            return { kind: 'droplet', size: quantizeSize(spec.size), ramp: spec.ramp };
        case 'beam':
            // 種子只影響鋸齒折線；其他邊緣共用同一張
            return { kind: 'beam', width: quantizeSize(spec.width), ramp: spec.ramp, edge: spec.edge, seed: spec.edge === 'zigzag' ? quantizeSeed(spec.seed) : 0 };
        case 'missile':
            return { kind: 'missile', shape: spec.shape, length: quantizeSize(spec.length), ramp: spec.ramp };
        case 'magicCircle':
            return { kind: 'magicCircle', radius: quantizeSize(spec.radius), ramp: spec.ramp, layer: spec.layer, style: spec.style, seed: quantizeSeed(spec.seed) };
        case 'prism': {
            const step = VFX_PARTS.PRISM.STEP;
            const q = (v: number) => Math.max(step, Math.round(v / step) * step);
            return { kind: 'prism', radius: q(spec.radius), height: q(spec.height), ramp: spec.ramp, layout: spec.layout ?? 'FLAT', style: spec.style };
        }
        case 'dome':
            return { kind: 'dome', radius: quantizeSize(spec.radius), ramp: spec.ramp };
        case 'construct':
            return { kind: 'construct', shape: spec.shape, size: quantizeSize(spec.size), ramp: spec.ramp };
        case 'film':
            return { kind: 'film', film: spec.film };
    }
}

/** 逐像素算的柔邊零件（FieldBakers）：1 倍烘焙就夠，邊長另有上限 */
const SOFT_BAKED: ReadonlySet<PartKind> = new Set<PartKind>(['smoke', 'wave', 'flame', 'pillar', 'spiral']);

/** 烘焙解析度倍率：柔邊零件（非硬光暈 glow、煙）用 SOFT_BAKE_SCALE，其餘 BAKE_SCALE；逐像素算的零件邊長不超過 FIELD.MAX_SIDE。 */
export function partBakeScale(n: PartSpec): number {
    if (n.kind === 'glow') return n.hard ? VFX_PARTS.BAKE_SCALE : VFX_PARTS.SOFT_BAKE_SCALE;
    if (n.kind === 'film') return VFX_FILMS[n.film].fw / VFX_FILMS[n.film].width; // 原圖多大就切多大
    const soft = SOFT_BAKED.has(n.kind);
    if (!soft && n.kind !== 'slashArc') return VFX_PARTS.BAKE_SCALE;
    const b = partBounds(n);
    return Math.min(soft ? VFX_PARTS.SOFT_BAKE_SCALE : VFX_PARTS.BAKE_SCALE, VFX_PARTS.FIELD.MAX_SIDE / Math.max(b.width, b.height));
}

/** 快取鍵：量化後參數依固定欄位順序串接（不含時間）。 */
export function partKey(n: PartSpec, frameCount: number): string {
    const fields = Object.keys(n).sort().map((k) => `${k}=${String((n as Record<string, unknown>)[k])}`);
    return `${fields.join('|')}|f=${frameCount}`;
}

/** 動畫零件的基準影格數（品質階層 0）；靜態零件為 1。 */
export function baseFrameCount(kind: PartKind): number {
    if (kind === 'flame') return VFX_PARTS.FRAMES.flame;
    if (kind === 'bolt') return VFX_PARTS.FRAMES.bolt;
    if (kind === 'beam') return VFX_PARTS.FRAMES.beam;
    if (kind === 'film') return VFX_PARTS.FRAMES.film;
    return 1;
}

/** 依品質階層縮減影格數；主形狀不消失（至少 MIN_FRAMES）。 */
export function frameCountForTier(kind: PartKind, tier: number): number {
    const base = baseFrameCount(kind);
    if (base <= 1) return 1;
    const ratios = VFX_PARTS.TIER_FRAME_RATIO;
    const ratio = ratios[Math.max(0, Math.min(ratios.length - 1, tier))];
    return Math.max(VFX_PARTS.MIN_FRAMES, Math.round(base * ratio));
}

/** 預設混合模式：光類用加法（ART_SPEC §10-4）；煙、液滴、火焰本體、實體碎片、實體色階（血、瘴氣、深淵）用一般混合。 */
export function partBlend(n: PartSpec): GlobalCompositeOperation {
    // 光束一律是光（血鏈也是能量連線，不是實體血）
    if (n.kind === 'beam') return 'lighter';
    // 連續圖的透明度已含發光的部分，也有暗的部分（黑洞、眼瞳）
    if (n.kind === 'film') return 'source-over';
    // 火焰本體一般混合：加法疊在冷色或亮地表上，橘紅外焰會變粉紫或洗白（光暈另由 glow 零件加法提供）
    // 地裂要有焦黑的溝，加法畫不出暗色
    if (n.kind === 'smoke' || n.kind === 'droplet' || n.kind === 'flame' || n.kind === 'crack') return 'source-over';
    if (n.kind === 'missile' && SOLID_MISSILES.has(n.shape)) return 'source-over';
    if (n.kind === 'prism' && n.style === 'solid') return 'source-over';
    if (n.kind === 'construct') return 'source-over';
    if (VFX_SOLID_RAMPS.includes(n.ramp)) return 'source-over';
    if (n.kind === 'shard' && n.shape !== 'crystal' && n.shape !== 'hex') return 'source-over';
    return 'lighter';
}

/** 仿光效零件的光：radius＝零件半徑（世界像素，縮放前），color＝色階 main 的 0～1 三值 */
export interface PartLight {
    radius: number;
    color: readonly [number, number, number];
}

const CHANNEL_MAX = 255;

/**
 * 「哪些零件是仿光效」唯一的定義（ADR 0031）：柔邊、加法的 glow。打光開啟時 drawPart 把它們登記成光、不貼圖；
 * 其他零件回 null。顏色取色階 main（hexToRgbChannels 是全專案共用的 hex 解析），只在烘焙時算一次。
 */
export function partLight(n: PartSpec): PartLight | null {
    if (n.kind !== 'glow' || n.hard || partBlend(n) !== 'lighter') return null;
    const [r, g, b] = hexToRgbChannels(VFX_RAMPS[n.ramp].main).split(' ').map((c) => Number(c) / CHANNEL_MAX);
    return { radius: n.radius, color: [r, g, b] };
}

/** 世界單位外框（未含 PAD）。錨點：圓形零件在中心；柱狀、火焰、雷在底部中央；火花在頭端。 */
export function partBounds(n: PartSpec): PartBounds {
    const pad = VFX_PARTS.PAD;
    switch (n.kind) {
        case 'sigil': {
            const S = VFX_PARTS.SIGIL;
            const haloHalf = Math.max(1, n.radius * S.LINE_RATIO) * S.GLOW_WIDTH_MUL / 2;
            const d = (n.radius * S.OUTER_RING + haloHalf + S.BLUR * 2) * 2 + pad * 2;
            return { width: d, height: d, anchorX: d / 2, anchorY: d / 2 };
        }
        case 'magicCircle': {
            // 光暈模糊會往外擴 BLUR×2，外環光暈再寬 HALO_WIDTH_MUL 倍線寬
            const M = VFX_PARTS.MAGIC;
            const d = (n.radius + M.BLUR * 2 + M.RING_A.W * M.HALO_WIDTH_MUL) * 2 + pad * 2;
            return { width: d, height: d, anchorX: d / 2, anchorY: d / 2 };
        }
        case 'spiral': {
            // 外緣光帶最粗：光暈半寬＋烘焙模糊
            const S = VFX_PARTS.SPIRAL;
            const d = (n.radius + n.thickness * S.HALO_W / 2 + n.thickness * S.HALO_BLUR * 2) * 2 + pad * 2;
            return { width: d, height: d, anchorX: d / 2, anchorY: d / 2 };
        }
        case 'glow':
        case 'burst':
        case 'crack':
        case 'rays': {
            const d = n.radius * 2 + pad * 2;
            return { width: d, height: d, anchorX: d / 2, anchorY: d / 2 };
        }
        case 'ring': {
            // 六角頂點（內角 120°）的斜接會讓光暈描邊外凸 halfWidth / sin(60°)
            const halfHalo = n.thickness * VFX_PARTS.RING.HALO_WIDTH / 2;
            const d = (n.radius + halfHalo / Math.sin(Math.PI / 3) + VFX_PARTS.RING.HALO_BLUR * 2) * 2 + pad * 2;
            return { width: d, height: d, anchorX: d / 2, anchorY: d / 2 };
        }
        case 'slashArc': {
            const d = (n.radius + n.thickness) * 2 + pad * 2;
            return { width: d, height: d, anchorX: d / 2, anchorY: d / 2 };
        }
        case 'wave': {
            const d = n.radius * 2 * (1 + VFX_PARTS.FIELD.WAVE.OUTER * 3) + pad * 2;
            return { width: d, height: d, anchorX: d / 2, anchorY: d / 2 };
        }
        case 'smoke': {
            const d = n.radius * 2 * VFX_PARTS.SMOKE.EXTENT + pad * 2;
            return { width: d, height: d, anchorX: d / 2, anchorY: d / 2 };
        }
        case 'bolt': {
            // 中點位移累積上限約 2×DISPLACE×L，分叉再外伸 BRANCH_LEN×L（可低於命中點）；光暈半寬另計
            const B = VFX_PARTS.BOLT;
            const halo = B.HALO_W / 2;
            const reach = n.branches > 0 ? n.length * B.BRANCH_LEN : 0;
            const half = n.length * 2 * B.DISPLACE + reach + halo;
            const w = half * 2 + pad * 2;
            const h = halo + n.length + reach + halo + pad * 2;
            return { width: w, height: h, anchorX: w / 2, anchorY: pad + halo + n.length };
        }
        case 'flame': {
            const w = n.height * VFX_PARTS.FLAME.WIDTH_RATIO * VFX_PARTS.FLAME.EXTENT + pad * 2;
            const h = n.height + pad * 2;
            return { width: w, height: h, anchorX: w / 2, anchorY: h - pad };
        }
        case 'prism': {
            // 底面中心為錨點；上下各多出一個壓扁六角的半高
            const ry = n.radius * ISO_SCALE_Y;
            const w = n.radius * 2 + pad * 2;
            const h = n.height + ry * 2 + pad * 2;
            return { width: w, height: h, anchorX: w / 2, anchorY: pad + ry + n.height };
        }
        case 'dome': {
            // 底面中心為錨點；球的剪影半徑就是 radius，底緣往下多一個壓扁的半徑
            const m = pad + n.radius * VFX_PARTS.DOME.GLOW_W / 2 + VFX_PARTS.DOME.BLUR * 2;
            const w = (n.radius + m) * 2;
            return { width: w, height: n.radius * (1 + ISO_SCALE_Y) + m * 2, anchorX: w / 2, anchorY: m + n.radius };
        }
        case 'pillar': {
            const w = n.width + pad * 2;
            const h = n.height + n.width * VFX_PARTS.PILLAR.BASE_ELLIPSE + pad * 2;
            return { width: w, height: h, anchorX: w / 2, anchorY: h - pad - n.width * VFX_PARTS.PILLAR.BASE_ELLIPSE / 2 };
        }
        case 'spark': {
            const t = Math.max(2, n.length * VFX_PARTS.SPARK.HEAD_GLOW_RATIO);
            const w = n.length + t + pad * 2;
            const h = t * 2 + pad * 2;
            return { width: w, height: h, anchorX: w - t - pad, anchorY: h / 2 };
        }
        case 'beam': {
            // 左右不加 PAD：磚要首尾無縫平鋪。錨點在左端中線（光束起點）。
            const B = n.edge === 'lance' || n.edge === 'helix' ? VFX_PARTS.LANCE : VFX_PARTS.BEAM;
            const h = n.width * B.HALO_RATIO + pad * 2;
            return { width: B.TILE_LEN, height: h, anchorX: 0, anchorY: h / 2 };
        }
        case 'shard':
        case 'droplet': {
            const d = n.size * 2 + pad * 2;
            return { width: d, height: d, anchorX: d / 2, anchorY: d / 2 };
        }
        case 'missile': {
            // 長度方向 = length；高度依外形（VFX_PARTS.MISSILE.HEIGHT）；錨點在中心（投射物位置）
            const w = n.length + pad * 2;
            const h = n.length * VFX_PARTS.MISSILE.HEIGHT[n.shape] + pad * 2;
            return { width: w, height: h, anchorX: w / 2, anchorY: h / 2 };
        }
        case 'film': {
            const f = VFX_FILMS[n.film];
            return { width: f.width, height: f.height, anchorX: f.width / 2, anchorY: f.anchorY };
        }
        case 'construct': {
            const m = pad + n.size * VFX_PARTS.CONSTRUCT.AURA_BLUR * 2;
            if (n.shape === 'singularity' || n.shape === 'eclipse' || n.shape === 'bladeWheel') {
                // 錨點在中心；外框含壓縮光環／日冕／劍尖
                const C = VFX_PARTS.CONSTRUCT;
                const haloR = n.shape === 'eclipse' ? C.ECLIPSE.HALO_R : n.shape === 'bladeWheel' ? C.BLADE_WHEEL.HALO_R : C.SINGULARITY.HALO_R;
                const d = n.size * haloR * 2 + m * 2;
                return { width: d, height: d, anchorX: d / 2, anchorY: d / 2 };
            }
            if (n.shape === 'towerShield' || n.shape === 'fist' || n.shape === 'guillotine' || n.shape === 'ribSpike' || n.shape === 'arrow') {
                // 錨點在底部（盾尖／拳面／刃底／骨刺根部）；寬度依造型
                const C = VFX_PARTS.CONSTRUCT;
                const wr = n.shape === 'towerShield' ? C.TOWER_SHIELD.WIDTH : n.shape === 'fist' ? C.FIST.HAND_W
                    : n.shape === 'guillotine' ? C.GUILLOTINE.WIDTH * C.GUILLOTINE.WEIGHT_W
                    : n.shape === 'arrow' ? C.ARROW.SPAN : C.RIB_SPIKE.SPAN;
                const w = n.size * wr + m * 2;
                const h = n.size + m * 2;
                return { width: w, height: h, anchorX: w / 2, anchorY: h - m };
            }
            if (n.shape === 'demonWings') {
                // 錨點在背心；上下各留翼尖與翼膜下緣
                const D = VFX_PARTS.CONSTRUCT.DEMON_WINGS;
                const w = n.size + m * 2;
                const h = n.size * (D.TOP + D.BOTTOM) + m * 2;
                return { width: w, height: h, anchorX: w / 2, anchorY: m + n.size * D.TOP };
            }
            if (n.shape === 'eye') {
                // 錨點在中心
                const w = n.size + m * 2;
                const h = n.size * VFX_PARTS.CONSTRUCT.EYE.HEIGHT + m * 2;
                return { width: w, height: h, anchorX: w / 2, anchorY: h / 2 };
            }
            if (n.shape === 'crown') {
                // 錨點在中心；高度＝冠高
                const w = n.size + m * 2;
                const h = n.size * VFX_PARTS.CONSTRUCT.CROWN.HEIGHT + m * 2;
                return { width: w, height: h, anchorX: w / 2, anchorY: h / 2 };
            }
            if (n.shape === 'warhead') {
                // 彈尖朝下，錨點在彈尖；寬度＝尾翼展開，高度＝彈身＋上方尾焰
                const W = VFX_PARTS.CONSTRUCT.WARHEAD;
                const w = n.size * W.FIN_SPAN + m * 2;
                const h = n.size * (1 + W.TRAIL_LEN) + m * 2;
                return { width: w, height: h, anchorX: w / 2, anchorY: h - m };
            }
            // greatsword：劍尖朝下，錨點在劍尖（插地／砸落的接觸點）；寬度＝獅翼護手展開；四周多留外暈的模糊半徑
            const w = n.size * VFX_PARTS.CONSTRUCT.GREATSWORD.WING_SPAN + m * 2;
            const h = n.size + m * 2;
            return { width: w, height: h, anchorX: w / 2, anchorY: h - m };
        }
    }
}

/** 烘焙用的確定性亂數（mulberry32）；只用於視覺外形，不影響戰鬥。 */
export function createPartRng(seed: number): () => number {
    return offsetMulberry32(seed);
}

/** 半球上的一點：x、y 為螢幕座標（半徑 1、往上為負），facing＝朝向鏡頭的程度（-1～1） */
export interface DomePoint { x: number; y: number; facing: number }

/** 六角結界罩的格子（半徑 1 的半球，純幾何，可測試）：平面六角格以等面積投影鋪上半球，各格面積相同，底緣外的頂點收到底緣。 */
export function domeCells(rings: number): DomePoint[][] {
    const edge = Math.SQRT2; // 等面積投影：平面半徑 √2 ＝ 半球底緣
    const step = edge / (rings + 0.5);
    const cosEl = Math.sqrt(1 - ISO_SCALE_Y * ISO_SCALE_Y);
    const lift = (px: number, pz: number): DomePoint => {
        const rho = Math.hypot(px, pz), k = rho > edge ? edge / rho : 1;
        const h = 1 - (rho * k) ** 2 / 2, s = rho === 0 ? 0 : Math.sqrt(Math.max(0, 1 - h * h)) / rho;
        return { x: px * s, y: pz * s * ISO_SCALE_Y - h * cosEl, facing: pz * s * cosEl + h * ISO_SCALE_Y };
    };
    const cells: DomePoint[][] = [];
    for (let q = -rings; q <= rings; q++) {
        for (let r = Math.max(-rings, -q - rings); r <= Math.min(rings, -q + rings); r++) {
            const cx = step * (q + r / 2), cz = step * r * Math.sqrt(3) / 2;
            if (Math.hypot(cx, cz) >= edge) continue;
            cells.push(Array.from({ length: VFX_PARTS.HEX.SIDES }, (_, i) => {
                const a = (i + 0.5) * Math.PI / 3;
                return lift(cx + Math.cos(a) * step / Math.sqrt(3), cz + Math.sin(a) * step / Math.sqrt(3));
            }));
        }
    }
    return cells;
}

/** 中點位移分叉雷的折線（純幾何，可測試）。起點 (0,0) 在上，終點 (0,length) 在下。 */
export function boltPolyline(length: number, seed: number, depth: number = VFX_PARTS.BOLT.DEPTH, displace: number = VFX_PARTS.BOLT.DISPLACE): Array<[number, number]> {
    const rng = createPartRng(seed);
    let pts: Array<[number, number]> = [[0, 0], [0, length]];
    let amp = length * displace;
    for (let d = 0; d < depth; d++) {
        const next: Array<[number, number]> = [pts[0]];
        for (let i = 1; i < pts.length; i++) {
            const [x0, y0] = pts[i - 1];
            const [x1, y1] = pts[i];
            next.push([(x0 + x1) / 2 + (rng() * 2 - 1) * amp, (y0 + y1) / 2], [x1, y1]);
        }
        pts = next;
        amp *= VFX_PARTS.BOLT.FALLOFF;
    }
    // 終點固定在命中點
    pts[pts.length - 1] = [0, length];
    return pts;
}
