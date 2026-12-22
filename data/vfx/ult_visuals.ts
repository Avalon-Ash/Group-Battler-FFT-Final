import type { BeamStyleId } from "./beam_styles";
import { COMBAT_PARAM, ULT_FALL } from "../../constants";
import { DEFAULT_SKILL_DB } from "../../skillDatabase";
import { hitOffset } from "../../engine/math/HitCadence";
import { ultImpactDelay } from "../../engine/math/UltFall";

export { ultImpactDelay };

/**
 * 奧義序列的時序與打擊感參數（data/vfx/SkillSequences.ts）。
 * HIT_LEAD：零件版奧義資產（ult_parts_*）的命中時間——起手紋章在 0 s、主爆發約在 0.3 s（ART_SPEC §6）。
 * 序列 scale 上限：資產本身已是奧義尺寸，原始表的 2.5 倍會讓加法零件飽和成白帶。
 */
export const ULT_SEQUENCE = {
    HIT_LEAD: 0.3,
    MAX_FX_SCALE: 1.4,
    MAX_PULSE_SCALE: 2.5,
    /** 命中時的鏡頭震動下限與倍率（原本 SANCTUARY 0.2、STORM 0.15，太弱） */
    MIN_SHAKE: 0.55,
    /** 共用命中包（FX_ULT_IMPACT_<陣營>）的序列 scale＝奧義 scale × IMPACT_SCALE */
    IMPACT_SCALE: 0.6,
    /**
     * 充能式奧義（UltVisualDef.charged）的命中時刻＝奧義詠唱下限：資產時間軸從詠唱開始（0 s）排到命中（此值），
     * 整段詠唱都有起手→成形→峰值（ULT-V01）。詠唱比下限長的招式（rb_u3 2.0）序列延後 cast − 此值才開始，命中仍落在結算那一刻。
     */
    CHARGED_HIT_AT: COMBAT_PARAM.ULT_MIN_CAST_SEC,
} as const;


// =========================================================================================
// 奧義視覺表（SSOT）：每個奧義用哪個原型（archetype）、起手／命中特效鍵、光束樣式。
// SequenceSystem 依原型排出動作序列（data/vfx/SkillSequences.ts）；特效鍵指向 VFX_REGISTRY 的零件版資產
// （ult_parts_blue／red／storm），光束樣式指向 beam_styles.ts。tests/ReferenceIntegrity.test.ts 檢查全部引用。
// =========================================================================================

/** 技能的光與火花用什麼顏色：奧義讀視覺表，太暗的（黑洞、死亡宣告）改用副色 */
export function impactColor(skill: { id?: string; color?: string }): string {
    const look = skill.id ? ULT_VISUALS[skill.id] : undefined;
    if (!look) return skill.color ?? '#ffffff';
    const n = parseInt(look.primaryColor.slice(1).replace(/^(.)(.)(.)$/, '$1$1$2$2$3$3'), 16);
    return Math.max(n >> 16, (n >> 8) & 255, n & 255) < 128 ? look.secondaryColor : look.primaryColor;
}

type UltArchetype = 
    | 'HEAVEN_FALL'   // Object falls from sky -> Impact (Meteor, Nuke)
    | 'SANCTUARY'     // Ring of pillars/beams around center
    | 'DOMAIN'        // Giant sphere/zone covering area
    | 'BEAM_SNIPE'    // Line from source to target (Railgun)
    | 'STORM'         // Random particles in area (Starfall, Rain)
    | 'INSTANT_IMPACT'; // Immediate massive hit

export interface UltVisualDef {
    archetype: UltArchetype;
    /** 直傷命中時的身體反應，未指定時依單發威力與段數分級。 */
    contact?: 'cleave' | 'crush';
    primaryColor: string;   // Main theme color
    secondaryColor: string; // Highlights/Core
    scale: number;          // Size multiplier (default 1.0)
    
    // Optional params specific to archetypes
    count?: number;         // SANCTUARY：光柱數。有 skill.hits 的奧義不得填（落點數讀技能資料）
    vfxOverride?: string;   // 命中／落點特效（VFX_REGISTRY 的鍵）
    beamStyle?: BeamStyleId; // BEAM_SNIPE：光束樣式（BEAM_STYLES 的鍵）
    windupFx?: string;      // STORM：施放時只播一次的起手效果（陣營紋章），落點效果才重播 count 次
    /** DOMAIN 且技能有 hits：每一段命中那一刻播一次的內爆脈衝特效（VFX_REGISTRY 的鍵）；主資產 vfxOverride 要涵蓋全部段數 */
    hitFx?: string;
    /** 充能式（ULT-V01）：資產時間軸從詠唱開始排到 ULT_SEQUENCE.CHARGED_HIT_AT 命中，不再只播最後 HIT_LEAD 秒 */
    charged?: boolean;
    /** HEAVEN_FALL：落下物由資產自己畫（零件＋rise 高度關鍵影格，在命中那一刻落地），序列不另生共用隕石 */
    ownFallObject?: boolean;
}

/** 天降類不在這裡宣告：落下是模擬行為（結算延遲），只列在 constants 的 ULT_FALL，下面據此標成 HEAVEN_FALL。 */
type UltVisualEntry = Omit<UltVisualDef, 'archetype'> & { archetype?: Exclude<UltArchetype, 'HEAVEN_FALL'> };

const ULT_VISUAL_ENTRIES: Record<string, UltVisualEntry> = {
    // ================= IMPERIAL (BLUE - Order/Tech/Holy) =================
    
    // --- TANK (Paladin/Mech) ---
    // tb_u1: 聖光結界 -> 巨大的六邊形光牆聖域
    'tb_u1': { charged: true, archetype: 'SANCTUARY', primaryColor: '#fbbf24', secondaryColor: '#fff', scale: 1.5, count: 6, vfxOverride: 'FX_ULT_BLUE_SANCTUARY_IMPACT' },
    // tb_u2: 王者之風 -> 全場六邊形脈衝
    'tb_u2': { charged: true, archetype: 'DOMAIN', primaryColor: '#fcd34d', secondaryColor: '#fffbeb', scale: 2.5, vfxOverride: 'FX_ULT_BLUE_KINGS_BLESSING' },
    // tb_u3: 絕對防禦 -> 天降巨大六邊形光盾 (Monolith)
    'tb_u3': { charged: true, ownFallObject: true, primaryColor: '#60a5fa', secondaryColor: '#3b82f6', scale: 1.8, vfxOverride: 'FX_ULT_BLUE_AEGIS_IMPACT' },
    // tb_u4: 泰坦降臨 -> 六邊形地裂
    'tb_u4': { charged: true, archetype: 'INSTANT_IMPACT', primaryColor: '#d97706', secondaryColor: '#fcd34d', scale: 1.6, vfxOverride: 'FX_ULT_BLUE_TITAN_SMASH' },
    // tb_u5: 鋼鐵長城 -> 巨型全息網格
    'tb_u5': { charged: true, archetype: 'DOMAIN', primaryColor: '#3b82f6', secondaryColor: '#93c5fd', scale: 1.5, vfxOverride: 'FX_ULT_BLUE_FINAL_DEFENSE' },

    // --- WARRIOR (Thunder/Blade) ---
    // wb_u1: 雷霆之怒 -> 天降雷霆六邊柱
    'wb_u1': { charged: true, ownFallObject: true, primaryColor: '#3b82f6', secondaryColor: '#22d3ee', scale: 1.4, vfxOverride: 'FX_ULT_BLUE_THUNDER_SLAM' },
    // wb_u2: 破曉聖擊 -> 擴散的六邊形光爆
    'wb_u2': { charged: true, archetype: 'INSTANT_IMPACT', primaryColor: '#fef3c7', secondaryColor: '#f59e0b', scale: 1.8, vfxOverride: 'FX_ULT_BLUE_DAYBREAK' },
    // wb_u3: 誓約勝利 -> 光片聚成獅翼聖劍、在目標上空抬起，再重刃砸落插地（充能式，ULT-V01 代表作）
    'wb_u3': { archetype: 'INSTANT_IMPACT', primaryColor: '#facc15', secondaryColor: '#eab308', scale: 2.2, vfxOverride: 'FX_ULT_BLUE_EXCALIBUR', charged: true },
    // wb_u4: 劍刃風暴 -> 六邊形刀光風暴
    'wb_u4': { contact: 'cleave', charged: true, archetype: 'STORM', primaryColor: '#60a5fa', secondaryColor: '#bae6fd', scale: 1.2, vfxOverride: 'FX_ULT_BLUE_BLADESTORM', windupFx: 'FX_ULT_BLUE_BLADESTORM_WINDUP' },
    // wb_u5: 光速斬擊 -> 瞬移軌跡連線 (Beam)
    'wb_u5': { charged: true, archetype: 'BEAM_SNIPE', primaryColor: '#e0f2fe', secondaryColor: '#fff', scale: 2.5, beamStyle: 'FLASH_CUT', vfxOverride: 'FX_ULT_BLUE_LIGHTSPEED' },

    // --- RANGER (Ice/Sniper) ---
    // rb_u1: 極地冰河 -> 天降巨大冰晶六邊體
    'rb_u1': { charged: true, ownFallObject: true, primaryColor: '#bae6fd', secondaryColor: '#fff', scale: 1.6, vfxOverride: 'FX_ULT_BLUE_GLACIAL_BURST' },
    // rb_u2: 星辰墜落 -> 六邊形流星雨
    'rb_u2': { charged: true, archetype: 'STORM', primaryColor: '#fcd34d', secondaryColor: '#fff', scale: 1.0, vfxOverride: 'FX_ULT_BLUE_STARFALL', windupFx: 'FX_ULT_BLUE_STARFALL_WINDUP' },
    // rb_u3: 穿日神矢 -> 衛星離子砲 (垂直巨型六邊柱)
    'rb_u3': { charged: true, ownFallObject: true, primaryColor: '#06b6d4', secondaryColor: '#22d3ee', scale: 1.8, vfxOverride: 'FX_ULT_BLUE_ORBITAL_BEAM' },
    // rb_u4: 絕對封鎖 -> 六邊形牢籠
    'rb_u4': { charged: true, archetype: 'DOMAIN', primaryColor: '#7c3aed', secondaryColor: '#8b5cf6', scale: 1.4, vfxOverride: 'FX_ULT_BLUE_LOCKDOWN' },
    // rb_u5: 疾風百矢 -> 自身周圍的高頻六邊形火花
    'rb_u5': { charged: true, archetype: 'STORM', primaryColor: '#fff', secondaryColor: '#38bdf8', scale: 0.7, vfxOverride: 'FX_ULT_BLUE_OVERLOAD', windupFx: 'FX_ULT_BLUE_VOLLEY_WINDUP' },

    // --- MAGE (Arcane/Gravity) ---
    // mb_u1: 奧術漩渦 -> 多面奇點＋螺旋吸積帶（充能式）
    'mb_u1': { archetype: 'DOMAIN', primaryColor: '#000', secondaryColor: '#8b5cf6', scale: 2.0, vfxOverride: 'FX_ULT_BLUE_BLACKHOLE', hitFx: 'FX_ULT_BLUE_BLACKHOLE_PULSE', charged: true },
    // mb_u2: 絕對零度 -> 擴散的凍結領域
    'mb_u2': { charged: true, archetype: 'DOMAIN', primaryColor: '#bfdbfe', secondaryColor: '#3b82f6', scale: 1.8, vfxOverride: 'FX_ULT_BLUE_ABSOLUTE_ZERO' },
    // mb_u3: 時間停止 -> 巨大的黃金時鐘 (魔法陣)
    'mb_u3': { charged: true, archetype: 'DOMAIN', primaryColor: '#fef08a', secondaryColor: '#fcd34d', scale: 2.5, vfxOverride: 'FX_ULT_BLUE_TIMESTOP' },
    // mb_u4: 奧術洪流 -> 導彈群
    'mb_u4': { charged: true, archetype: 'STORM', primaryColor: '#a855f7', secondaryColor: '#d8b4fe', scale: 1.0, vfxOverride: 'FX_ULT_BLUE_TORRENT', windupFx: 'FX_ULT_BLUE_TORRENT_WINDUP' },
    // mb_u5: 聚輝光柱 -> 粗大的六邊形雷射
    'mb_u5': { charged: true, archetype: 'BEAM_SNIPE', primaryColor: '#60a5fa', secondaryColor: '#3b82f6', scale: 3.5, beamStyle: 'LANCE', vfxOverride: 'FX_ULT_BLUE_FOCUS_BEAM' },

    // --- SUPPORT (Heal/Buff) ---
    // sb_u1: 神聖干涉 -> 無敵六邊形結界
    'sb_u1': { charged: true, archetype: 'SANCTUARY', primaryColor: '#fef3c7', secondaryColor: '#fbbf24', scale: 1.6, count: 4, vfxOverride: 'FX_ULT_BLUE_INTERVENTION' },
    // sb_u2: 復活之光 -> 天降重生光柱
    'sb_u2': { charged: true, ownFallObject: true, primaryColor: '#86efac', secondaryColor: '#fff', scale: 1.4, vfxOverride: 'FX_ULT_BLUE_RESURRECTION' },
    // sb_u3: 英勇讚美 -> 上升的音波紋
    'sb_u3': { charged: true, archetype: 'STORM', primaryColor: '#3b82f6', secondaryColor: '#fff', scale: 1.0, vfxOverride: 'FX_ULT_BLUE_HYMN', windupFx: 'FX_ULT_BLUE_HYMN_WINDUP' },
    // sb_u4: 神之怒火 -> 天譴
    'sb_u4': { charged: true, archetype: 'INSTANT_IMPACT', primaryColor: '#fcd34d', secondaryColor: '#f59e0b', scale: 1.5, vfxOverride: 'FX_ULT_BLUE_WRATH' },
    // sb_u5: 寧靜之雨 -> 六邊形光雨
    'sb_u5': { charged: true, archetype: 'STORM', primaryColor: '#86efac', secondaryColor: '#dcfce7', scale: 1.0, vfxOverride: 'FX_ULT_BLUE_RAIN', windupFx: 'FX_ULT_BLUE_RAIN_WINDUP' },

    // ================= COVENANT (RED - Chaos/Blood/Fire) =================

    // --- TANK (Blood/Undead) ---
    // tr_u1: 處決斷頭台 -> 巨大的紅色斷頭台刃 (Vertical Slash)
    'tr_u1': { charged: true, ownFallObject: true, primaryColor: '#7f1d1d', secondaryColor: '#000', scale: 1.5, vfxOverride: 'FX_ULT_RED_GUILLOTINE_IMPACT' },
    // tr_u2: 亡靈瘟疫 -> 擴散的綠色毒霧領域
    'tr_u2': { charged: true, archetype: 'DOMAIN', primaryColor: '#3f6212', secondaryColor: '#a3e635', scale: 1.8, vfxOverride: 'FX_ULT_RED_PLAGUE' },
    // tr_u3: 不朽屍王 -> 血色晶體護甲
    'tr_u3': { charged: true, archetype: 'INSTANT_IMPACT', primaryColor: '#be123c', secondaryColor: '#000', scale: 1.6, vfxOverride: 'FX_ULT_RED_UNDYING' },
    // tr_u4: 永恆夢魘 -> 黑色六邊形夢魘領域
    'tr_u4': { charged: true, archetype: 'INSTANT_IMPACT', primaryColor: '#581c87', secondaryColor: '#000', scale: 2.2, vfxOverride: 'FX_ULT_RED_NIGHTMARE' },
    // tr_u5: 鮮血之牆 -> 從地面升起的六邊形血柱
    'tr_u5': { charged: true, archetype: 'SANCTUARY', primaryColor: '#991b1b', secondaryColor: '#ef4444', scale: 1.4, count: 6, vfxOverride: 'FX_ULT_RED_BLOOD_WALL' },

    // --- WARRIOR (Rage/Fire) ---
    // wr_u1: 諸神黃昏 -> 地面爆發
    'wr_u1': { charged: true, archetype: 'INSTANT_IMPACT', primaryColor: '#ea580c', secondaryColor: '#7f1d1d', scale: 2.8, vfxOverride: 'FX_ULT_RED_RAGNAROK_ERUPTION' },
    // wr_u2: 血腥旋風 -> 旋轉的血刃
    'wr_u2': { charged: true, archetype: 'STORM', primaryColor: '#dc2626', secondaryColor: '#991b1b', scale: 1.0, vfxOverride: 'FX_ULT_RED_BLOODSTORM', windupFx: 'FX_ULT_RED_BLOODSTORM_WINDUP' },
    // wr_u3: 惡魔降臨 -> 變身爆發
    'wr_u3': { charged: true, archetype: 'INSTANT_IMPACT', primaryColor: '#000', secondaryColor: '#7f1d1d', scale: 1.6, vfxOverride: 'FX_ULT_RED_DEMON_FORM' },
    // wr_u4: 無限劍制 -> 劍塚 (大量 PILLAR)
    'wr_u4': { charged: true, archetype: 'STORM', primaryColor: '#ef4444', secondaryColor: '#fca5a5', scale: 1.0, vfxOverride: 'FX_ULT_RED_UNLIMITED_BLADE', windupFx: 'FX_ULT_RED_UNLIMITED_BLADE_WINDUP' },
    // wr_u5: 毀滅重擊 -> 擊碎地面的六邊形裂痕
    'wr_u5': { charged: true, archetype: 'INSTANT_IMPACT', primaryColor: '#450a0a', secondaryColor: '#000', scale: 2.0, vfxOverride: 'FX_ULT_RED_DEVASTATE' },

    // --- RANGER (Explosive/Dark) ---
    // rr_u1: 灰燼穿心 -> 黑色電磁砲
    'rr_u1': { charged: true, archetype: 'BEAM_SNIPE', primaryColor: '#ea580c', secondaryColor: '#ef4444', scale: 3.5, beamStyle: 'PIERCE', vfxOverride: 'FX_ULT_RED_RAILGUN' },
    // rr_u2: 焦土衝擊 -> 核彈 (完美的 Heaven Fall)
    'rr_u2': { primaryColor: '#ef4444', secondaryColor: '#f97316', scale: 2.0, vfxOverride: 'FX_ULT_RED_NUKE_FLASH', charged: true, ownFallObject: true },
    // rr_u3: 煉獄火雨 -> 燃燒彈幕
    'rr_u3': { charged: true, archetype: 'STORM', primaryColor: '#f87171', secondaryColor: '#ea580c', scale: 1.0, vfxOverride: 'FX_ULT_RED_INFERNO', windupFx: 'FX_ULT_RED_INFERNO_WINDUP' },
    // rr_u4: 血腥獵殺 -> 鎖定標記 (Beam Snap)
    'rr_u4': {
        charged: true,
        archetype: 'BEAM_SNIPE', 
        primaryColor: '#ea580c', 
        secondaryColor: '#dc2626', 
        scale: 2.0, 
        beamStyle: 'BLOOD_SHOT', vfxOverride: 'FX_ULT_RED_HEADHUNTER' 
    },
    // rr_u5: 末日審判 -> 末日降臨 (STORM)
    'rr_u5': { charged: true, archetype: 'STORM', primaryColor: '#7f1d1d', secondaryColor: '#581c87', scale: 1.0, vfxOverride: 'FX_ULT_RED_DOOM', windupFx: 'FX_ULT_RED_DOOM_WINDUP' },

    // --- MAGE (Fel/Void) ---
    // mr_u1: 毀滅隕石 -> 召喚巨大隕石 (Heaven Fall)
    'mr_u1': { contact: 'crush', charged: true, ownFallObject: true, primaryColor: '#f97316', secondaryColor: '#7c2d12', scale: 2.0, vfxOverride: 'FX_ULT_RED_METEOR_IMPACT' },
    // mr_u2: 死亡一指 -> 紅色死光
    'mr_u2': { charged: true, archetype: 'BEAM_SNIPE', primaryColor: '#dc2626', secondaryColor: '#7f1d1d', scale: 2.0, beamStyle: 'BLOOD_LINK', vfxOverride: 'FX_ULT_RED_DEATH_FINGER' },
    // mr_u3: 虛空降臨 -> 虛空傳送門 (Domain)
    'mr_u3': { charged: true, archetype: 'DOMAIN', primaryColor: '#a855f7', secondaryColor: '#7e22ce', scale: 1.0, vfxOverride: 'FX_ULT_RED_VOID_PORTAL' },
    // mr_u4: 末世毒雨 -> 腐蝕酸雨
    'mr_u4': { charged: true, archetype: 'DOMAIN', primaryColor: '#a3e635', secondaryColor: '#15803d', scale: 1.8, vfxOverride: 'FX_ULT_RED_POISON_RAIN' },
    // mr_u5: 靈魂爆燃 -> 連鎖爆炸
    'mr_u5': { charged: true, archetype: 'STORM', primaryColor: '#dc2626', secondaryColor: '#fca5a5', scale: 1.0, vfxOverride: 'FX_ULT_RED_SOUL_BURN', windupFx: 'FX_ULT_RED_SOUL_BURN_WINDUP' },

    // --- SUPPORT (Blood/Curse) ---
    // sr_u1: 靈魂連結 -> 靈魂鎖鏈陣
    'sr_u1': { charged: true, archetype: 'SANCTUARY', primaryColor: '#581c87', secondaryColor: '#a855f7', scale: 1.4, count: 5, vfxOverride: 'FX_ULT_RED_SOUL_WEB' },
    // sr_u2: 鮮血契約 -> 鮮血魔法陣
    'sr_u2': { charged: true, archetype: 'DOMAIN', primaryColor: '#ef4444', secondaryColor: '#fca5a5', scale: 1.4, vfxOverride: 'FX_ULT_RED_BLOOD_PACT' },
    // sr_u3: 群體恐慌 -> 混亂迷霧
    'sr_u3': { charged: true, archetype: 'DOMAIN', primaryColor: '#4c1d95', secondaryColor: '#a78bfa', scale: 1.0, vfxOverride: 'FX_ULT_RED_VOODOO' },
    // sr_u4: 猩紅血月 -> 升起的紅月 (使用 Giant Hex 模擬月亮)
    'sr_u4': { primaryColor: '#be123c', secondaryColor: '#991b1b', scale: 2.0, vfxOverride: 'FX_ULT_RED_BLOOD_MOON', charged: true, ownFallObject: true },
    // sr_u5: 惡靈附身 -> 附身儀式
    'sr_u5': { charged: true, archetype: 'DOMAIN', primaryColor: '#7f1d1d', secondaryColor: '#000', scale: 1.2, vfxOverride: 'FX_ULT_RED_POSSESSION' },
};

export const ULT_VISUALS: Record<string, UltVisualDef> = Object.fromEntries(
    Object.entries(ULT_VISUAL_ENTRIES).map(([id, entry]) => [id, { ...entry, archetype: ULT_FALL[id] ? 'HEAVEN_FALL' : entry.archetype! }]),
);

/**
 * 傷害在詠唱結束後再等 ultImpactDelay（engine/math/UltFall.ts）才結算；CombatSystem、VisualSystem、SkillSequences
 * 讀同一個函式，特效命中因此落在真正傷害那一刻（ULT-V01，使用者決定保留天降延遲、玩法不變）。
 */
/** 充能式奧義的命中時刻（從資產開始＝詠唱開始起算）：CHARGED_HIT_AT＋ultImpactDelay（天降類的落下時間，其他 0）。配方用它排落地／生效。 */
export function chargedImpactAt(skillId: string): number { return ULT_SEQUENCE.CHARGED_HIT_AT + ultImpactDelay(skillId); }
/** 多段奧義第 0 段到最後一段的秒數（讀 skill.hits）；單發＝0。配方用它排「涵蓋全部段數」的持續段。 */
export function ultHitSpan(skillId: string): number {
    const hits = DEFAULT_SKILL_DB.find((s) => s.id === skillId)?.hits;
    return hits ? hitOffset(hits, hits.count - 1) : 0;
}
