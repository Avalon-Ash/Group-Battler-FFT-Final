// ╔══════════════════════════════════════════════════════════╗
// ║  status_parts — 狀態／控制效果的六角零件版視覺表（SSOT）   ║
// ║  職責：每個 STATUS_VISUALS 鍵用哪些零件、掛在哪個錨點、怎麼動，║
// ║        以及狀態圖示列（HUD）用的小圖示零件與分類            ║
// ║  [ARCH] 錨點定義見 engine/renderers/RenderSpec.ts §4：       ║
// ║  GROUND＝腳下（UnitFrame.floorY − physics.z）、              ║
// ║  BODY＝投影中心、HEAD＝頭頂 + HEAD_MARGIN。座標一律讀       ║
// ║  UnitFrame，這裡只有相對偏移（px，canvas 單位）。            ║
// ║  疊加規則（StatusPartPainter 實作）：頭頂標記（HEAD 層）與   ║
// ║  腳下圈（flat 的 GROUND 層）每個單位各只畫優先序最高的那一個  ║
// ║  狀態；其餘狀態只留身上（BODY／立體 GROUND）的小零件；全部    ║
// ║  狀態另由圖示列列出。配色依控制種類（MMO／FFT 慣例），用       ║
// ║  vfxPalette 的 STATUS_* 色帶，不借陣營色帶（LION_／ASH_）。   ║
// ║  身上的特效多是循環連續圖（film 'st_*'，錨點 GROUND＝腳底；    ║
// ║  配方在 tools/assets/vfx-film/recipes.mjs）。                 ║
// ╚══════════════════════════════════════════════════════════╝

import type { PartLayer } from './parts/partLayer';
import type { PartSpec } from '../../engine/renderers/vfxparts/PartSpec';

export type StatusAnchor = 'GROUND' | 'BODY' | 'HEAD';

/** 狀態零件層＝共用零件層（data/vfx/parts/partLayer.ts）＋掛在單位的哪個錨點 */
export interface StatusPartLayer extends PartLayer {
    anchor: StatusAnchor;
}

/** 圖示列的小圖示：一到兩個零件疊在圓底上（rotation 弧度、scale 相對零件原尺寸的倍率） */
interface StatusIconPart {
    spec: PartSpec;
    rotation?: number;
    scale?: number;
}

/**
 * 狀態分類：HARD_CC＝硬控（吃遞減、要一眼認出）、DEBUFF＝其他減益（致盲、緩速、易傷、燃燒、中毒）、BUFF＝增益、
 * STATE＝施法／AI 提示（不進圖示列）、EVENT＝一次性事件或退路（沒有常駐狀態）。
 */
type StatusCategory = 'HARD_CC' | 'DEBUFF' | 'BUFF' | 'STATE' | 'EVENT';

export interface StatusPartSet {
    /** 數字越大越優先：同一單位的頭頂標記與腳下圈由優先序最高者獨占，同時畫的狀態組數也以此截斷 */
    priority: number;
    category: StatusCategory;
    /** 圖示列的圖示（有 icon 的狀態都會列在圖示列：減益在左、增益在右） */
    icon?: readonly StatusIconPart[];
    layers: readonly StatusPartLayer[];
    /** 沒有自己的零件層時，說明由誰負責（護盾幾何貼合、一次性事件、文字） */
    handledBy?: string;
    /** 沿用另一個狀態的層（該狀態本身成立時不重複畫） */
    alias?: StatusPartKey;
    note?: string;
}

export const STATUS_PART_KEYS = [
    'STUN', 'SILENCE', 'BANISH', 'ROOT', 'FEAR', 'TAUNT', 'BLIND', 'SHIELD', 'POISON', 'BURN', 'IMMUNE',
    'KNOCKBACK', 'PULL', 'REGEN', 'POLYMORPH', 'FROZEN', 'STASIS', 'VULNERABLE', 'HASTE', 'REFLECT', 'LIFESTEAL', 'SLOW',
    'CAST_ULT', 'CAST_ACTIVE', 'CC_INTERRUPT', 'EVADING', 'INVINCIBLE', 'DEFAULT',
] as const;
export type StatusPartKey = typeof STATUS_PART_KEYS[number];

/** 繪製參數（不是零件外形）。 */
export const STATUS_PART_RENDER = {
    /** 頭頂標記中心離頭頂的間距（px）。血條在頭頂之上 HUD_ANCHOR.barHeadMargin，標記要擠在頭與血條之間（暈眩星繞頭，FFT 式），所以間距很小 */
    HEAD_MARGIN: 4,
    /** 腳下層相對腳底繪製 Y 的偏移（px，正為往下） */
    GROUND_BIAS: 0,
    /** 貼地零件的半徑上限（px）：狀態在總覽層（單位之後）繪製，不做鋪設，所以必須待在腳下那格內 */
    GROUND_MAX_RADIUS: 32,
    /** 同一單位同時繪製的狀態組數上限，依品質階層 [0..3]。連續圖會包住全身，疊三組就看不出單位；其餘狀態看圖示列 */
    MAX_SETS_BY_TIER: [2, 2, 2, 1] as const,
    /** 品質階層 ≥ 此值時略過 decor 層 */
    DECOR_CUT_TIER: 2,
} as const;

export const STATUS_PARTS: Record<StatusPartKey, StatusPartSet> = {
    // ── 硬控：各有獨立剪影與色相（MMO／FFT 慣例）──────────────────────────
    /** 暈眩（金黃）：身上竄電光，頭上三顆六角星繞行（經典「轉圈圈」） */
    STUN: {
        priority: 90, category: 'HARD_CC',
        icon: [{ spec: { kind: 'ring', radius: 8, thickness: 2, ramp: 'STATUS_GOLD' } }, { spec: { kind: 'shard', size: 6, shape: 'hex', ramp: 'STATUS_GOLD' }, scale: 0.8 }],
        layers: [
            { spec: { kind: 'film', film: 'st_stun' }, anchor: 'GROUND' },
            { spec: { kind: 'shard', size: 8, shape: 'hex', ramp: 'STATUS_GOLD' }, anchor: 'HEAD', count: 3, orbitRadius: 16, orbitSpeed: 4.5, lift: -6, alpha: 1, blend: 'source-over' },
        ],
    },
    /** 沉默（藍紫）：身後一面封咒的符文盤 */
    SILENCE: {
        priority: 70, category: 'HARD_CC',
        icon: [{ spec: { kind: 'ring', radius: 8, thickness: 2, ramp: 'STATUS_VIOLET' } }, { spec: { kind: 'shard', size: 8, shape: 'bone', ramp: 'STATUS_VIOLET' }, rotation: Math.PI / 4 }],
        layers: [
            { spec: { kind: 'film', film: 'st_silence' }, anchor: 'GROUND' },
        ],
    },
    /** 放逐（蒼白青灰）：幽魂光環交錯繞身（最高優先序） */
    BANISH: {
        priority: 100, category: 'HARD_CC',
        icon: [{ spec: { kind: 'pillar', width: 8, height: 12, ramp: 'STATUS_GHOST' } }],
        layers: [
            { spec: { kind: 'film', film: 'st_banish' }, anchor: 'GROUND' },
        ],
    },
    /** 禁錮（綠棕）：藤蔓從腳下纏上來 */
    ROOT: {
        priority: 60, category: 'HARD_CC',
        icon: [{ spec: { kind: 'ring', radius: 8, thickness: 2, ramp: 'STATUS_VINE', roughness: 0.6 } }, { spec: { kind: 'shard', size: 6, shape: 'crystal', ramp: 'STATUS_VINE' }, scale: 0.9 }],
        layers: [
            { spec: { kind: 'film', film: 'st_root' }, anchor: 'GROUND' },
        ],
    },
    /** 恐懼（暗紫）：骷髏符文罩在身上 */
    FEAR: {
        priority: 75, category: 'HARD_CC',
        icon: [{ spec: { kind: 'sigil', radius: 6, emblem: 'hornSkull', ramp: 'STATUS_DREAD' } }],
        layers: [
            { spec: { kind: 'film', film: 'st_fear' }, anchor: 'GROUND', lift: 6, alpha: 0.85 },
        ],
    },
    /** 嘲諷（紅）：腳下竄起一圈赤焰 */
    TAUNT: {
        priority: 65, category: 'HARD_CC',
        icon: [{ spec: { kind: 'sigil', radius: 6, emblem: 'invTriangle', ramp: 'STATUS_RED' } }],
        layers: [
            { spec: { kind: 'film', film: 'st_taunt' }, anchor: 'GROUND' },
        ],
    },
    /** 變羊（粉）：模型換成羊（PolymorphPainter），粉色魔法環繞著牠 */
    POLYMORPH: {
        priority: 85, category: 'HARD_CC',
        icon: [{ spec: { kind: 'ring', radius: 8, thickness: 2, ramp: 'STATUS_PINK' } }, { spec: { kind: 'glow', radius: 6, ramp: 'STATUS_PINK', hard: true } }],
        layers: [
            { spec: { kind: 'film', film: 'st_polymorph' }, anchor: 'GROUND' },
        ],
    },
    /** 凍結（冰青）：冰晶從腳下長起來，把單位夾住 */
    FROZEN: {
        priority: 88, category: 'HARD_CC',
        icon: [{ spec: { kind: 'shard', size: 8, shape: 'crystal', ramp: 'STATUS_ICE' } }],
        layers: [
            { spec: { kind: 'film', film: 'st_frozen' }, anchor: 'GROUND' },
        ],
    },
    /** 凝滯（琥珀金）：封在琥珀色的時間球裡 */
    STASIS: {
        priority: 95, category: 'HARD_CC',
        icon: [{ spec: { kind: 'ring', radius: 8, thickness: 2, ramp: 'STATUS_AMBER' } }, { spec: { kind: 'ring', radius: 4, thickness: 2, ramp: 'STATUS_AMBER' } }],
        layers: [
            { spec: { kind: 'film', film: 'st_stasis' }, anchor: 'GROUND', alpha: 0.9 },
        ],
    },

    // ── 弱減益：低調，不搶硬控的剪影 ───────────────────────────────────
    /** 致盲（灰黑）：黑煙罩住頭 */
    BLIND: {
        priority: 55, category: 'DEBUFF',
        icon: [{ spec: { kind: 'smoke', radius: 8, color: 'DUST', roughness: 1, seed: 1 }, scale: 1.2 }],
        layers: [
            { spec: { kind: 'film', film: 'st_blind' }, anchor: 'GROUND', lift: 26, alpha: 0.9 },
        ],
    },
    /** 緩速（霜藍）：寒流拖著腳步繞身 */
    SLOW: {
        priority: 20, category: 'DEBUFF',
        icon: [{ spec: { kind: 'shard', size: 8, shape: 'chevron', ramp: 'STATUS_FROST' } }],
        layers: [
            { spec: { kind: 'film', film: 'st_slow' }, anchor: 'GROUND' },
        ],
    },
    /** 易傷（橘紅）：橘紅裂痕般的弧光 */
    VULNERABLE: {
        priority: 22, category: 'DEBUFF',
        icon: [{ spec: { kind: 'bolt', length: 12, branches: 1, ramp: 'STATUS_CRACK', seed: 2 } }],
        layers: [
            { spec: { kind: 'film', film: 'st_vulnerable' }, anchor: 'GROUND' },
        ],
    },
    /** 燃燒（橘）：身上著火 */
    BURN: {
        priority: 30, category: 'DEBUFF',
        icon: [{ spec: { kind: 'flame', height: 12, ramp: 'STATUS_BURN' } }],
        layers: [
            { spec: { kind: 'film', film: 'st_burn' }, anchor: 'GROUND', alpha: 0.85 },
        ],
    },
    /** 中毒（綠）：毒霧與毒孢子 */
    POISON: {
        priority: 25, category: 'DEBUFF',
        icon: [{ spec: { kind: 'droplet', size: 6, ramp: 'STATUS_POISON' }, scale: 1.2 }],
        layers: [
            { spec: { kind: 'film', film: 'st_poison' }, anchor: 'GROUND' },
        ],
    },

    // ── 增益 ───────────────────────────────────────────────────────────
    /** 再生（草綠）：生命環繞身上升 */
    REGEN: {
        priority: 15, category: 'BUFF',
        icon: [{ spec: { kind: 'ring', radius: 8, thickness: 2, ramp: 'STATUS_GREEN' } }, { spec: { kind: 'glow', radius: 6, ramp: 'STATUS_GREEN', hard: true } }],
        layers: [
            { spec: { kind: 'film', film: 'st_regen' }, anchor: 'GROUND' },
        ],
    },
    /** 加速（青白）：疾風繞身 */
    HASTE: {
        priority: 18, category: 'BUFF',
        icon: [{ spec: { kind: 'spark', length: 12, ramp: 'STATUS_WIND' }, rotation: -Math.PI / 4 }],
        layers: [
            { spec: { kind: 'film', film: 'st_haste' }, anchor: 'GROUND', alpha: 0.8 },
        ],
    },
    /** 反傷（銀白）：三面鏡盾環繞 */
    REFLECT: {
        priority: 24, category: 'BUFF',
        icon: [{ spec: { kind: 'shard', size: 8, shape: 'hex', ramp: 'STATUS_SILVER' } }],
        layers: [
            { spec: { kind: 'film', film: 'st_reflect' }, anchor: 'GROUND' },
        ],
    },
    /** 吸血（深紅）：血環繞身 */
    LIFESTEAL: {
        priority: 26, category: 'BUFF',
        icon: [{ spec: { kind: 'droplet', size: 6, ramp: 'STATUS_CRIMSON' }, scale: 1.2 }],
        layers: [
            { spec: { kind: 'film', film: 'st_lifesteal' }, anchor: 'GROUND' },
        ],
    },
    /** 無敵（金白）：聖光球 */
    INVINCIBLE: {
        priority: 58, category: 'BUFF',
        icon: [{ spec: { kind: 'rays', radius: 8, count: 8, ramp: 'STATUS_RADIANT' } }, { spec: { kind: 'glow', radius: 6, ramp: 'STATUS_RADIANT', hard: true } }],
        layers: [
            { spec: { kind: 'film', film: 'st_invincible' }, anchor: 'GROUND', alpha: 0.85 },
        ],
    },
    /** 護盾（藍）：ShieldPainter 的稜柱（computeShieldGeometry 貼合頭頂高度） */
    SHIELD: {
        priority: 50, category: 'BUFF', layers: [],
        icon: [{ spec: { kind: 'sigil', radius: 6, emblem: 'lionShield', ramp: 'STATUS_SKY' } }],
        handledBy: 'ShieldPainter（連續圖 st_shield）',
    },

    // ── 施法／AI 狀態（極低調的地面提示） ─────────────────────────────────
    CAST_ULT: {
        priority: 10, category: 'STATE',
        layers: [
            { spec: { kind: 'ring', radius: 28, thickness: 4, ramp: 'STATUS_RADIANT' }, anchor: 'GROUND', flat: true, spin: 0.6, alpha: 0.6, pulse: { amp: 0.1, hz: 3 } },
            { spec: { kind: 'glow', radius: 4, ramp: 'STATUS_RADIANT', hard: true }, anchor: 'BODY', count: 3, orbitRadius: 14, lift: -20, rise: { height: 56, period: 1.2 }, alpha: 0.9, decor: true },
        ],
    },
    CAST_ACTIVE: {
        priority: 9, category: 'STATE',
        layers: [
            { spec: { kind: 'ring', radius: 24, thickness: 3, ramp: 'STATUS_SKY' }, anchor: 'GROUND', flat: true, spin: 0.8, alpha: 0.5 },
        ],
    },
    CC_INTERRUPT: {
        priority: 89, category: 'STATE', layers: [], alias: 'STUN',
        note: '被打斷但暈眩計時器已歸零的瞬間沿用暈眩標記；暈眩成立時由 STUN 本身繪製。',
    },
    EVADING: {
        priority: 5, category: 'STATE',
        layers: [
            { spec: { kind: 'smoke', radius: 8, color: 'DUST', roughness: 1, seed: 3 }, anchor: 'GROUND', flat: true, count: 2, orbitRadius: 8, alpha: 0.4 },
        ],
    },

    // ── 沒有常駐零件層的條目 ─────────────────────────────────────────────
    IMMUNE: { priority: 0, category: 'EVENT', layers: [], handledBy: '一次性事件：CC_APPLIED 浮動文字（CCManager），沒有常駐狀態' },
    KNOCKBACK: { priority: 0, category: 'EVENT', layers: [], handledBy: '一次性事件：ForcedMove 位移＋撞擊特效，沒有常駐狀態' },
    PULL: { priority: 0, category: 'EVENT', layers: [], handledBy: '一次性事件：ForcedMove 位移，沒有常駐狀態' },
    DEFAULT: { priority: 0, category: 'EVENT', layers: [], handledBy: '查表失敗時的退路（顏色／文字）' },
};

/** 有零件層（或別名）的鍵，依優先序由高到低（StatusPartPainter 的繪製順序與截斷順序）。 */
export const STATUS_PART_ORDER: readonly StatusPartKey[] = STATUS_PART_KEYS
    .filter((k) => STATUS_PARTS[k].layers.length > 0 || STATUS_PARTS[k].alias)
    .slice()
    .sort((a, b) => STATUS_PARTS[b].priority - STATUS_PARTS[a].priority);

/**
 * 狀態圖示列的順序（HUD StatusStripPainter）：有 icon 的狀態，減益（硬控＋其他減益）在左、增益在右，
 * 各自依優先序由高到低（品質階層截斷時先保留優先序高者）。
 */
const byPriority = (a: StatusPartKey, b: StatusPartKey) => STATUS_PARTS[b].priority - STATUS_PARTS[a].priority;
const withIcon = STATUS_PART_KEYS.filter((k) => STATUS_PARTS[k].icon);
export const STATUS_STRIP_ORDER = {
    debuffs: withIcon.filter((k) => STATUS_PARTS[k].category === 'HARD_CC' || STATUS_PARTS[k].category === 'DEBUFF').sort(byPriority) as readonly StatusPartKey[],
    buffs: withIcon.filter((k) => STATUS_PARTS[k].category === 'BUFF').sort(byPriority) as readonly StatusPartKey[],
} as const;
