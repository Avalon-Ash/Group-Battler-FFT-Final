import { VFXAsset } from "../../../types/VFXSchema";
import { part, film } from "./ult_parts";
import { ULT_SEQUENCE, chargedImpactAt } from "../ult_visuals";

/** rr_u2 的命中時刻（充能式天降：詠唱結束＋落下時間，從資產開始起算） */
const RR_U2_IMPACT = chargedImpactAt('rr_u2');
/** sr_u4 的生效時刻（充能式天降：詠唱結束＋落下時間；這招沒有落下物，月亮是升起的） */
const SR_U4_IMPACT = chargedImpactAt('sr_u4');
/** sr_u4 月心離地高度（月閃與月華的起點） */
const SR_U4_MOON_Z = 150;
/** 充能式命中時刻（從詠唱開始起算） */
const HIT = ULT_SEQUENCE.CHARGED_HIT_AT;
/** tr_u1 斬落＝傷害時刻 */
const TR_U1_IMPACT = chargedImpactAt('tr_u1');
/** mr_u1 隕石相撞＝傷害時刻 */
const MR_U1_IMPACT = chargedImpactAt('mr_u1');

// ==========================================
// 奧義特效（零件版）— 灰燼（RED）
// 依 ult_parts.ts 的兩個樣板：起手（紋章法陣）→ 命中（主爆發＋衝擊環）→ 餘韻，總長 ≤ 2 s。
// 灰燼：深紅／火／骨／深淵；角骷髏／倒三角紋章；衝擊環斷裂（roughness）。
// HEAVEN_FALL 類（SkillSequences 先畫落體，命中時才播本特效）：落體本身就是起手，
// 所以這類的爆發在 delay 0，紋章改為命中後烙下的餘韻。
// ==========================================

export const ULT_PART_VFX_RED: Record<string, VFXAsset> = {
    // tr_u1 處決斷頭台（單體斬殺，充能式天降：傷害＝TR_U1_IMPACT＝詠唱結束＋落下時間）：
    // 詠唱中厚重斜刃懸在目標上方慢慢升起 → 詠唱結束後垂直急墜 → 直劈血痕＋血環＋血滴 → 倒三角烙印淡出
    'FX_ULT_RED_GUILLOTINE_IMPACT': {
        id: 'FX_ULT_RED_GUILLOTINE_IMPACT',
        emitters: [
            // 倒三角烙印（36 * 1.0 * 1.4 = 50.4px）
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 36, emblem: 'invTriangle', ramp: 'ASH_BLOOD' }, count: 1, lifetime: TR_U1_IMPACT + 0.6, delay: 0, size: 36,
                partAnim: { scaleFrom: 1.2, scaleTo: 1, ease: 'linear', fadeIn: 0.1, fadeOut: 0.3 } }),
            film('tr_u1', TR_U1_IMPACT),
            // 命中主爆發：單體血環（32 * 1.55 * 1.4 = 69.4px <= 72px）
            part({ particleType: 'PART_GROUND', part: { kind: 'wave', radius: 32, ramp: 'ASH_BLOOD', roughness: 1, seed: 23 }, count: 1, lifetime: 0.45, delay: TR_U1_IMPACT, size: 32,
                partAnim: { scaleFrom: 0.4, scaleTo: 1.55, fadeOut: 0.5 } }),
            part({ particleType: 'PART_DEBRIS', part: { kind: 'droplet', size: 5, ramp: 'ASH_BLOOD' }, count: [6, 8], lifetime: 0.8, delay: TR_U1_IMPACT, size: 5,
                shape: 'BURST_DIR', speed: [120, 250], vz: [120, 250], gravity: 2200, partAnim: { fadeOut: 0.3 } }),
        ],
    },

    // tr_u4 永恆夢魘（自身範圍 8 全場恐懼，無傷害，充能式，生效 1.5 s）：地面暗影擴大、裂出多隻深淵之眼並睜開 →
    // 生效：眼中暗光一閃＋三道影爪掃過 → 黑煙從眼中上竄（控制：主爆發是空中暗光，不是擴張衝擊環）
    'FX_ULT_RED_NIGHTMARE': {
        id: 'FX_ULT_RED_NIGHTMARE',
        emitters: [
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 128, emblem: 'hornSkull', ramp: 'ASH_VOID' }, count: 1, lifetime: HIT + 0.5, delay: 0, size: 128,
                partAnim: { scaleFrom: 1.2, scaleTo: 1, fadeIn: 0.1, fadeOut: 0.3 } }),
            film('tr_u4', HIT),
            // 黑煙從眼中上竄（vz > 0）
            part({ particleType: 'PART', part: { kind: 'smoke', radius: 24, color: 'CHAR', roughness: 1, seed: 17 }, count: 6, lifetime: [0.7, 0.9], delay: [HIT + 0.05, HIT + 0.3], size: 24,
                shape: 'CIRCLE', shapeRadius: 140, vz: [60, 120], drag: 0.03, partAnim: { scaleFrom: 0.5, scaleTo: 1.3, fadeIn: 0.15, fadeOut: 0.5, alpha: 0.7 } }),
            // 生效主爆發：暗光（柔光）
            part({ particleType: 'PART', part: { kind: 'glow', radius: 72, ramp: 'ASH_VOID' }, count: 1, lifetime: 0.45, delay: HIT, size: 72,
                partAnim: { scaleFrom: 0.5, scaleTo: 1.3, fadeOut: 0.7, alpha: 0.75 } }),
        ],
    },

    // wr_u3 惡魔降臨（自身攻速＋吸血強化，無傷害，充能式，生效 1.5 s）：背後惡魔翼與角冠展開 →
    // 生效：血火沿身體升騰＋暗紅光＋火星上浮（增益：主爆發是柔光，不是擴張衝擊環）
    'FX_ULT_RED_DEMON_FORM': {
        id: 'FX_ULT_RED_DEMON_FORM',
        emitters: [
            // 倒三角印記（36 * 1.2 * 1.4 = 60.5px）
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 36, emblem: 'invTriangle', ramp: 'ASH_BLOOD' }, count: 1, lifetime: HIT + 0.4, delay: 0, size: 36,
                partAnim: { scaleFrom: 1.2, scaleTo: 1, fadeIn: 0.08, fadeOut: 0.3 } }),
            film('wr_u3', HIT, { scaleFrom: 0.4, scaleTo: 1, rise: [{ at: 0, z: 20 }] }),
            // 生效主爆發：暗紅光
            part({ particleType: 'PART', part: { kind: 'glow', radius: 40, ramp: 'ASH_BLOOD' }, count: 1, lifetime: 0.4, delay: HIT, size: 40,
                partAnim: { scaleFrom: 0.5, scaleTo: 1.2, fadeOut: 0.7 } }),
            // 火星上浮（vz > 0）
            part({ particleType: 'PART', part: { kind: 'spark', length: 10, ramp: 'ASH_FIRE' }, count: 8, lifetime: [0.6, 0.9], delay: [HIT, HIT + 0.3], size: 10,
                shape: 'CIRCLE', shapeRadius: 20, speed: [-15, 15], vz: [70, 130], drag: 0.02, partAnim: { fadeIn: 0.1, fadeOut: 0.5 } }),
        ],
    },

    // wr_u5 毀滅重擊（自身範圍 4 擊退，充能式，命中 1.5 s）：詠唱中地面震動揚塵 →
    // 命中：一次重砸＝地裂放射＋厚重斷裂環＋地塊翻飛＋塵牆往外推
    'FX_ULT_RED_DEVASTATE': {
        id: 'FX_ULT_RED_DEVASTATE',
        emitters: [
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 96, emblem: 'hornSkull', ramp: 'ASH_PHYSICAL' }, count: 1, lifetime: HIT + 0.4, delay: 0, size: 96,
                partAnim: { scaleFrom: 1.2, scaleTo: 1, fadeIn: 0.1, fadeOut: 0.3 } }),
            film('wr_u5', HIT),
            // 地裂放射（112 * 1.0 * 1.4 = 156.8px）
            part({ particleType: 'PART_GROUND', part: { kind: 'rays', radius: 112, count: 9, ramp: 'ASH_PHYSICAL', lengthJitter: 0.6, seed: 12 }, count: 1, lifetime: 0.9, delay: HIT, size: 112,
                partAnim: { scaleFrom: 0.5, scaleTo: 1, fadeOut: 0.6 } }),
            // 命中主爆發：厚重斷裂環（範圍 4；128 * 1.6 * 1.4 = 286.7px）
            part({ particleType: 'PART_GROUND', part: { kind: 'wave', radius: 128, ramp: 'ASH_FIRE', roughness: 1, seed: 13 }, count: 1, lifetime: 0.6, delay: HIT, size: 128,
                partAnim: { scaleFrom: 0.3, scaleTo: 1.6, fadeOut: 0.6 } }),
            // 地塊翻飛
            part({ particleType: 'PART_DEBRIS', part: { kind: 'shard', size: 16, shape: 'rock', ramp: 'ASH_PHYSICAL', seed: 8 }, count: 8, lifetime: [0.7, 0.9], delay: HIT, size: 16,
                shape: 'BURST_DIR', speed: [200, 380], vz: [250, 450], gravity: 2200, vRotation: [-6, 6], partAnim: { fadeOut: 0.3 } }),
        ],
    },

    // mr_u1 毀滅隕石（範圍 2 暈眩，充能式天降：傷害＝MR_U1_IMPACT＝詠唱結束＋落下時間）：
    // 詠唱中落點角骷髏印記 → 熔岩岩塊拖著火尾從高空砸下（資產自己畫，ownFallObject）→
    // 落地：碎裂環擴張＋熔岩碎石＋坑沿火舌（隕石是自然物，用岩塊與火，不放大白光球）
    'FX_ULT_RED_METEOR_IMPACT': {
        id: 'FX_ULT_RED_METEOR_IMPACT',
        emitters: [
            // 落點印記（48 * 1.0 * 1.4 = 67.2px）
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 48, emblem: 'hornSkull', ramp: 'ASH_FIRE' }, count: 1, lifetime: MR_U1_IMPACT + 0.3, delay: 0, size: 48,
                partAnim: { scaleFrom: 0.8, scaleTo: 1, ease: 'linear', fadeIn: 0.1, fadeOut: 0.3 } }),
            film('mr_u1', MR_U1_IMPACT),
            // 命中主爆發：碎裂環（範圍 2；56 * 1.5 * 1.4 = 117.6px）
            part({ particleType: 'PART_GROUND', part: { kind: 'wave', radius: 56, ramp: 'ASH_FIRE', roughness: 1, seed: 7 }, count: 1, lifetime: 0.5, delay: MR_U1_IMPACT, size: 56,
                partAnim: { scaleFrom: 0.3, scaleTo: 1.5, fadeOut: 0.5 } }),
            // 熔岩碎石
            part({ particleType: 'PART_DEBRIS', part: { kind: 'shard', size: 8, shape: 'rock', ramp: 'ASH_FIRE', seed: 5 }, count: [6, 8], lifetime: [0.5, 0.7], delay: MR_U1_IMPACT, size: 8,
                shape: 'BURST_DIR', speed: [250, 450], vz: [150, 300], gravity: 2200, vRotation: [-8, 8], partAnim: { fadeOut: 0.3 } }),
        ],
    },

    // rr_u2 焦土衝擊（範圍 3 擊退，充能式天降，命中＝RR_U2_IMPACT＝詠唱結束＋落下時間，傷害同一刻）：
    // 詠唱中能量彈頭在高空顯形緩降（落點預警由遊戲的落點格顯示）→ 詠唱結束後加速落地 →
    // 命中：衝擊裙（擴張環）＋碎石 → 煙團粒子堆出蕈狀雲：慢的灰煙留成雲幹、快的焦黑煙團衝上去往外翻成蕈傘，蕈傘裡有火光。
    // 2026-10-26 使用者：構造體蕈狀雲太卡通，蕈狀雲用粒子與煙霧做（舊版做法）。不放大白光球（避免洗白）。
    // 蕈狀雲只是命中的視覺，不代表新增持續傷害；擊退範圍 3 格（C6）。
    // 煙的上升高度＝vz ÷ (60 × −ln(1 − drag))（VFXPhysics 的阻力每 1/60 秒乘一次）：雲幹約 20～95px、蕈傘約 120～145px（太高會衝出鏡頭上緣）。
    'FX_ULT_RED_NUKE_FLASH': {
        id: 'FX_ULT_RED_NUKE_FLASH',
        emitters: [
            // 命中主爆發：衝擊裙（範圍 3 擴張環；160 * 1.4 * 1.4 = 313.6px，上限 324.2px）
            part({ particleType: 'PART_GROUND', part: { kind: 'wave', radius: 160, ramp: 'ASH_FIRE', roughness: 1, seed: 8 }, count: 1, lifetime: 0.7, delay: RR_U2_IMPACT, size: 160,
                partAnim: { scaleFrom: 0.2, scaleTo: 1.4, fadeOut: 0.55 } }),
            film('rr_u2', RR_U2_IMPACT),
            // 高飛碎石
            part({ particleType: 'PART_DEBRIS', part: { kind: 'shard', size: 10, shape: 'rock', ramp: 'ASH_PHYSICAL', seed: 6 }, count: [10, 12], lifetime: [0.7, 1.0], delay: RR_U2_IMPACT, size: 10,
                shape: 'BURST_DIR', speed: [350, 700], vz: [400, 800], gravity: 2600, vRotation: [-10, 10], partAnim: { fadeOut: 0.3 } }),
        ],
    },

    // sr_u4 猩紅血月（全隊吸血＋持續回血，充能式天降時序：生效＝SR_U4_IMPACT＝詠唱結束＋落下時間，玩法不變）：
    // 詠唱中角骷髏法陣展開、多面蝕月從施法者頭頂升起（暗芯、左上月牙紅緣、日冕）→
    // 生效：月亮一閃、月華光點往下灑 → 血光滴從四周往上流回月亮。
    // 不是落石，序列不另生共用隕石（ownFallObject）；增益技：主爆發是空中的月閃，不是向外擴張的地面衝擊環（C7）。
    // 只畫既有的吸血與回血，不代表新增增益。
    'FX_ULT_RED_BLOOD_MOON': {
        id: 'FX_ULT_RED_BLOOD_MOON',
        emitters: [
            // 起手：角骷髏法陣，整段詠唱緩轉展開（64 * 1.0 * 1.4 = 89.6px）
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 64, emblem: 'hornSkull', ramp: 'ASH_BLOOD' }, count: 1, lifetime: SR_U4_IMPACT + 0.5, delay: 0, size: 64, vRotation: 0.25,
                partAnim: { scaleFrom: 0.7, scaleTo: 1, ease: 'linear', fadeIn: 0.1, fadeOut: 0.3 } }),
            film('sr_u4', SR_U4_IMPACT),
            // 生效主爆發：月閃（空中柔光，不用硬芯以免洗白；半徑最大的 glow，C2）
            part({ particleType: 'PART', part: { kind: 'glow', radius: 72, ramp: 'ASH_BLOOD' }, count: 1, lifetime: 0.45, delay: SR_U4_IMPACT, size: 72, groundAnchored: true,
                partAnim: { scaleFrom: 0.6, scaleTo: 1.3, fadeOut: 0.6, alpha: 0.6, rise: [{ at: 0, z: SR_U4_MOON_Z }] } }),
            // 月華：光點從月亮高度往下灑到地面
            part({ particleType: 'PART', part: { kind: 'glow', radius: 5, ramp: 'ASH_BLOOD', hard: true }, count: 14, lifetime: [0.6, 0.8], delay: [ULT_SEQUENCE.CHARGED_HIT_AT, SR_U4_IMPACT + 0.3], size: 5, groundAnchored: true,
                shape: 'CIRCLE', shapeRadius: 140,
                partAnim: { fadeIn: 0.2, fadeOut: 0.3, rise: [{ at: 0, z: SR_U4_MOON_Z }, { at: 1, z: 0, ease: 'in' }] } }),
            // 血光上流：血滴從四周往上流回月亮（增益＝上升聚合，vz > 0）
            part({ particleType: 'PART', part: { kind: 'droplet', size: 6, ramp: 'ASH_BLOOD' }, count: [12, 14], lifetime: [0.7, 0.9], delay: [SR_U4_IMPACT, SR_U4_IMPACT + 0.4], size: 6,
                shape: 'CIRCLE', shapeRadius: 150, speed: [-60, -20], vz: [160, 260], drag: 0.02, partAnim: { fadeIn: 0.15, fadeOut: 0.4 } }),
        ],
    },

    // tr_u3 不朽屍王（自身巨量護盾，無傷害，充能式，生效 1.5 s）：骨片從腳底往上攀爬、肋骨刺依序環繞鎖合 →
    // 生效：鎖環一收＋暗紅光 → 毒光上浮
    'FX_ULT_RED_UNDYING': {
        id: 'FX_ULT_RED_UNDYING',
        emitters: [
            // 倒三角法陣（36 * 1.2 * 1.4 = 60.5px）
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 36, emblem: 'invTriangle', ramp: 'ASH_BLOOD' }, count: 1, lifetime: HIT + 0.4, delay: 0, size: 36, vRotation: -0.5,
                partAnim: { scaleFrom: 1.2, scaleTo: 1, fadeIn: 0.08, fadeOut: 0.3 } }),
            film('tr_u3', HIT, { scaleFrom: 0.4, scaleTo: 1 }),
            // 骨片沿身體往上攀爬
            part({ particleType: 'PART', part: { kind: 'shard', size: 8, shape: 'bone', ramp: 'ASH_PHYSICAL' }, count: 8, lifetime: 0.6, delay: [0.2, 1.2], size: 8, groundAnchored: true,
                shape: 'CIRCLE', shapeRadius: 18, vRotation: [-3, 3], partAnim: { fadeIn: 0.2, fadeOut: 0.2, rise: [{ at: 0, z: 0 }, { at: 1, z: 70 }] } }),
            // 生效主爆發：暗紅光
            part({ particleType: 'PART', part: { kind: 'glow', radius: 40, ramp: 'ASH_BLOOD' }, count: 1, lifetime: 0.4, delay: HIT, size: 40,
                partAnim: { scaleFrom: 0.5, scaleTo: 1.2, fadeOut: 0.7 } }),
            // 鎖環一收（32 * 1.4 * 1.4 = 62.7px）
            part({ particleType: 'PART_GROUND', part: { kind: 'wave', radius: 32, ramp: 'ASH_BLOOD' }, count: 1, lifetime: 0.5, delay: HIT, size: 32,
                partAnim: { scaleFrom: 1.4, scaleTo: 1, fadeOut: 0.6 } }),
            // 毒光上浮（vz > 0）
            part({ particleType: 'PART', part: { kind: 'glow', radius: 5, ramp: 'ASH_POISON', hard: true }, count: 8, lifetime: [0.6, 0.9], delay: [HIT + 0.05, HIT + 0.25], size: 5,
                shape: 'CIRCLE', shapeRadius: 24, vz: [50, 100], drag: 0.02, partAnim: { fadeIn: 0.1, fadeOut: 0.5 } }),
        ],
    },

    // tr_u5 鮮血之牆（自身範圍 4 群體護盾，無傷害，充能式，生效 1.5 s）：外圈血骨尖肋先立起、內圈再長出（由外往內）→
    // 生效：凝成血牆輪廓（收縮環）＋血光 → 血珠上浮
    'FX_ULT_RED_BLOOD_WALL': {
        id: 'FX_ULT_RED_BLOOD_WALL',
        emitters: [
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 112, emblem: 'hornSkull', ramp: 'ASH_BLOOD' }, count: 1, lifetime: HIT + 0.5, delay: 0, size: 112,
                partAnim: { scaleFrom: 1.2, scaleTo: 1, fadeIn: 0.08, fadeOut: 0.3 } }),
            film('tr_u5', HIT, { scaleFrom: 0.4, scaleTo: 1 }),
            // 生效主爆發：血牆輪廓（收縮環，不是擴張衝擊環；112 * 1.2 * 1.4 = 188px）
            part({ particleType: 'PART_GROUND', part: { kind: 'wave', radius: 112, ramp: 'ASH_BLOOD', roughness: 0.5, seed: 24 }, count: 1, lifetime: 0.6, delay: HIT, size: 112,
                partAnim: { scaleFrom: 1.2, scaleTo: 1, fadeOut: 0.6 } }),
            part({ particleType: 'PART', part: { kind: 'glow', radius: 48, ramp: 'ASH_BLOOD' }, count: 1, lifetime: 0.4, delay: HIT, size: 48,
                partAnim: { scaleFrom: 0.5, scaleTo: 1.2, fadeOut: 0.7 } }),
            // 血珠上浮（vz > 0）
            part({ particleType: 'PART', part: { kind: 'droplet', size: 6, ramp: 'ASH_BLOOD' }, count: 10, lifetime: [0.7, 1.0], delay: [HIT + 0.05, HIT + 0.3], size: 6,
                shape: 'CIRCLE', shapeRadius: 110, vz: [60, 120], drag: 0.02, partAnim: { fadeIn: 0.15, fadeOut: 0.5 } }),
        ],
    },

    // sr_u2 鮮血契約（自身範圍 8 大補，施法者自損，充能式，生效 1.5 s）：詠唱中血珠從施法者身上螺旋抽出 →
    // 生效：血線往四周分流＋中心血花綻開＋血光 → 血珠從周圍回流上升（治療：主爆發不是向外擴張的地面衝擊環，C7）
    'FX_ULT_RED_BLOOD_PACT': {
        id: 'FX_ULT_RED_BLOOD_PACT',
        emitters: [
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 128, emblem: 'invTriangle', ramp: 'ASH_BLOOD' }, count: 1, lifetime: HIT + 0.5, delay: 0, size: 128, vRotation: 0.4,
                partAnim: { scaleFrom: 0.6, scaleTo: 1, ease: 'linear', fadeIn: 0.15, fadeOut: 0.3 } }),
            film('sr_u2', HIT),
            // 施法者的血被抽出：血珠在身邊螺旋上升
            part({ particleType: 'PART', part: { kind: 'droplet', size: 5, ramp: 'ASH_BLOOD' }, count: 10, lifetime: 0.6, delay: [0.3, 1.3], size: 5,
                shape: 'CIRCLE', shapeRadius: 22, speed: [10, 25], vz: [60, 110], drag: 0.02, partAnim: { fadeIn: 0.2, fadeOut: 0.3 } }),
            // 生效主爆發：血光（柔光，不洗白）
            part({ particleType: 'PART', part: { kind: 'glow', radius: 72, ramp: 'ASH_BLOOD' }, count: 1, lifetime: 0.45, delay: HIT, size: 72,
                partAnim: { scaleFrom: 0.5, scaleTo: 1.2, fadeOut: 0.7, alpha: 0.7 } }),
            // 血線分流：細血痕往四周射向隊友
            part({ particleType: 'PART', part: { kind: 'spark', length: 28, ramp: 'ASH_BLOOD' }, count: 10, lifetime: 0.4, delay: HIT, size: 28,
                shape: 'BURST_DIR', speed: [300, 500], vz: [10, 40], drag: 0.03, partAnim: { fadeOut: 0.5 } }),
            // 回流：血珠從周圍往上浮（vz > 0）
            part({ particleType: 'PART', part: { kind: 'droplet', size: 6, ramp: 'ASH_BLOOD' }, count: [10, 12], lifetime: [0.8, 1.1], delay: [HIT + 0.1, HIT + 0.4], size: 6,
                shape: 'CIRCLE', shapeRadius: 150, speed: [5, 20], vz: [50, 100], drag: 0.02, partAnim: { fadeIn: 0.2, fadeOut: 0.5 } }),
        ],
    },

    // tr_u2 亡靈瘟疫（自身範圍 3 持續腐化，充能式，命中 1.5 s）：詠唱中腐蝕毒泡從地面冒起、膨脹後破掉 →
    // 命中：斷裂毒環擴張＋毒光＋低伏瘴氣由中心往外翻滾＋毒滴
    'FX_ULT_RED_PLAGUE': {
        id: 'FX_ULT_RED_PLAGUE',
        emitters: [
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 96, emblem: 'hornSkull', ramp: 'ASH_POISON' }, count: 1, lifetime: HIT + 0.4, delay: 0, size: 96,
                partAnim: { scaleFrom: 1.2, scaleTo: 1, fadeIn: 0.1, fadeOut: 0.3 } }),
            film('tr_u2', HIT),
            // 毒泡：冒起、膨脹（ease in）後快速破掉
            part({ particleType: 'PART', part: { kind: 'glow', radius: 7, ramp: 'ASH_POISON', hard: true }, count: 12, lifetime: 0.5, delay: [0.2, 1.4], size: 7,
                shape: 'CIRCLE', shapeRadius: 100, vz: [20, 50], partAnim: { scaleFrom: 0.3, scaleTo: 1.6, ease: 'in', fadeIn: 0.2, fadeOut: 0.1 } }),
            // 命中主爆發：斷裂毒環（範圍 3；64 * 1.7 * 1.4 = 152px）
            part({ particleType: 'PART_GROUND', part: { kind: 'wave', radius: 64, ramp: 'ASH_POISON', roughness: 1, seed: 15 }, count: 1, lifetime: 0.6, delay: HIT, size: 64,
                partAnim: { scaleFrom: 0.3, scaleTo: 1.7, fadeOut: 0.6 } }),
            part({ particleType: 'PART_DEBRIS', part: { kind: 'droplet', size: 5, ramp: 'ASH_POISON' }, count: 6, lifetime: [0.5, 0.7], delay: HIT, size: 5,
                shape: 'CIRCLE', shapeRadius: 60, speed: [10, 40], vz: [150, 280], gravity: 1800, partAnim: { fadeOut: 0.3 } }),
        ],
    },

    // mr_u3 時間凝結（單體凝滯＋傷害，充能式，命中 1.5 s）：胸口的時間漩渦往內收 →
    // 命中：漩渦停住、換成靜止的時間切片＋封印環一收＋小擴張環＋暗光（凝滯外觀由狀態層 STASIS 接手）
    'FX_ULT_RED_VOID_PORTAL': {
        id: 'FX_ULT_RED_VOID_PORTAL',
        emitters: [
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 32, emblem: 'invTriangle', ramp: 'ASH_VOID' }, count: 1, lifetime: HIT + 0.4, delay: 0, size: 32, vRotation: 0.6,
                partAnim: { scaleFrom: 1.2, scaleTo: 1, fadeIn: 0.1, fadeOut: 0.3 } }),
            film('mr_u3', HIT, { scaleFrom: 0.6, scaleTo: 1 }),
            // 封印環一收（30 * 1.5 * 1.4 = 63px）
            part({ particleType: 'PART_GROUND', part: { kind: 'wave', radius: 30, ramp: 'ASH_VOID' }, count: 1, lifetime: 0.4, delay: HIT, size: 30,
                partAnim: { scaleFrom: 1.5, scaleTo: 1, fadeOut: 0.5 } }),
            // 傷害：小擴張環（24 * 1.5 * 1.4 = 50.4px）
            part({ particleType: 'PART_GROUND', part: { kind: 'wave', radius: 24, ramp: 'ASH_VOID', roughness: 1, seed: 19 }, count: 1, lifetime: 0.75, delay: HIT, size: 24,
                partAnim: { scaleFrom: 0.3, scaleTo: 1.5, fadeOut: 0.5 } }),
        ],
    },

    // mr_u4 末世毒雨（全場毒雨＋持續傷害，充能式，命中 1.5 s）：酸滴從高處垂直落下、地面濺起小環 →
    // 命中：斷裂毒環擴張＋毒光 → 低伏毒霧
    'FX_ULT_RED_POISON_RAIN': {
        id: 'FX_ULT_RED_POISON_RAIN',
        emitters: [
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 128, emblem: 'hornSkull', ramp: 'ASH_POISON' }, count: 1, lifetime: HIT + 0.5, delay: 0, size: 128,
                partAnim: { scaleFrom: 1.2, scaleTo: 1, fadeIn: 0.1, fadeOut: 0.3 } }),
            film('mr_u4', HIT),
            // 酸滴垂直落下
            part({ particleType: 'PART', part: { kind: 'droplet', size: 6, ramp: 'ASH_POISON' }, count: 14, lifetime: 0.45, delay: [0.6, HIT + 0.4], size: 6, groundAnchored: true,
                shape: 'CIRCLE', shapeRadius: 170, partAnim: { fadeIn: 0.15, rise: [{ at: 0, z: 240 }, { at: 1, z: 0, ease: 'in' }] } }),
            // 地面濺起的小環
            part({ particleType: 'PART_GROUND', part: { kind: 'wave', radius: 10, ramp: 'ASH_POISON' }, count: 10, lifetime: 0.3, delay: [1.0, HIT + 0.8], size: 10,
                shape: 'CIRCLE', shapeRadius: 160, partAnim: { scaleFrom: 0.3, scaleTo: 1.4, fadeOut: 0.5 } }),
            // 命中主爆發：斷裂毒環（96 * 1.6 * 1.4 = 215px）
            part({ particleType: 'PART_GROUND', part: { kind: 'wave', radius: 96, ramp: 'ASH_POISON', roughness: 1, seed: 16 }, count: 1, lifetime: 0.6, delay: HIT, size: 96,
                partAnim: { scaleFrom: 0.3, scaleTo: 1.6, fadeOut: 0.6 } }),
        ],
    },

    // sr_u1 靈魂連結（自身範圍 4 群體禁錮＋沉默，充能式，命中 1.5 s）：詠唱中五個魂火錨點在範圍邊緣長出 →
    // 命中：鎖鏈環瞬間收緊＋錨點間暗紫鏈絲＋內圈衝擊 → 禁錮網紋留在地上
    'FX_ULT_RED_SOUL_WEB': {
        id: 'FX_ULT_RED_SOUL_WEB',
        emitters: [
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 112, emblem: 'invTriangle', ramp: 'ASH_VOID' }, count: 1, lifetime: HIT + 0.3, delay: 0, size: 112, vRotation: 0.5,
                partAnim: { scaleFrom: 1.2, scaleTo: 1, fadeIn: 0.1, fadeOut: 0.3 } }),
            film('sr_u1', HIT),
            // 命中主爆發：鎖鏈環瞬間收緊（96 * 2.0 * 1.4 = 268.8px）
            part({ particleType: 'PART_GROUND', part: { kind: 'wave', radius: 96, ramp: 'ASH_VOID', roughness: 1, seed: 18 }, count: 1, lifetime: 0.45, delay: HIT, size: 96,
                partAnim: { scaleFrom: 2.0, scaleTo: 0.7, fadeIn: 0.08, fadeOut: 0.45 } }),
            // 內圈禁錮衝擊（傷害：擴張貼地環）
            part({ particleType: 'PART_GROUND', part: { kind: 'wave', radius: 48, ramp: 'ASH_VOID', roughness: 1, seed: 19 }, count: 1, lifetime: 0.5, delay: HIT + 0.05, size: 48,
                partAnim: { scaleFrom: 0.3, scaleTo: 1.2, fadeIn: 0.08, fadeOut: 0.5 } }),
            // 禁錮網紋：灰燼法陣內圈留在地上
            part({ particleType: 'PART_GROUND', part: { kind: 'magicCircle', radius: 80, ramp: 'ASH_VOID', layer: 'inner', style: 'ASH', seed: 4 }, count: 1, lifetime: 0.9, delay: HIT + 0.05, size: 80,
                partAnim: { scaleFrom: 0.8, scaleTo: 1, fadeIn: 0.1, fadeOut: 0.5, alpha: 0.85 } }),
        ],
    },

    // sr_u5 惡靈附身（單體強化＋護盾，充能式，生效 1.5 s）：三道鬼影螺旋繞著目標轉、尾段收縮鑽進身體 →
    // 生效：鬼火升騰＋幽光上浮＋小鬼火環（增益：主爆發是空中柔光，不是擴張衝擊環）
    'FX_ULT_RED_POSSESSION': {
        id: 'FX_ULT_RED_POSSESSION',
        emitters: [
            // 印記（36 * 1.2 * 1.4 = 60.5px <= 72px）
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 36, emblem: 'invTriangle', ramp: 'ASH_VOID' }, count: 1, lifetime: HIT + 0.3, delay: 0, size: 36, vRotation: 0.8,
                partAnim: { scaleFrom: 1.2, scaleTo: 1, fadeIn: 0.08, fadeOut: 0.3 } }),
            film('sr_u5', HIT),
            // 生效主爆發：幽光（柔光）
            part({ particleType: 'PART', part: { kind: 'glow', radius: 40, ramp: 'ASH_VOID' }, count: 1, lifetime: 0.45, delay: HIT, size: 40,
                partAnim: { scaleFrom: 0.6, scaleTo: 1.3, fadeOut: 0.7 } }),
            // 幽光上浮（vz > 0）
            part({ particleType: 'PART', part: { kind: 'spark', length: 10, ramp: 'ASH_VOID' }, count: [6, 8], lifetime: [0.6, 0.9], delay: [HIT, HIT + 0.15], size: 10,
                shape: 'CIRCLE', shapeRadius: 20, speed: [-15, 15], vz: [70, 130], drag: 0.02, partAnim: { fadeIn: 0.1, fadeOut: 0.5 } }),
            // 小鬼火環（24 * 1.4 * 1.4 = 47px <= 72px）
            part({ particleType: 'PART_GROUND', part: { kind: 'wave', radius: 24, ramp: 'ASH_VOID', roughness: 1, seed: 19 }, count: 1, lifetime: 0.5, delay: HIT, size: 24,
                partAnim: { scaleFrom: 0.3, scaleTo: 1.4, fadeOut: 0.5 } }),
        ],
    },
};
