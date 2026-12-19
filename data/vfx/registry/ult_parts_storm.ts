import { VFXAsset } from "../../../types/VFXSchema";
import { part } from "./ult_parts";
import { ULT_SEQUENCE } from "../ult_visuals";

/** 充能式命中時刻（從詠唱開始起算） */
const HIT = ULT_SEQUENCE.CHARGED_HIT_AT;

// ==========================================
// 奧義特效（零件版）— STORM 與 BEAM_SNIPE 類
// STORM：SkillSequences 會把同一效果在「同一點」重播 count 次（間隔 timing），
// 所以每個效果只是一次「小落點」（約 3～5 個粒子），散佈靠 emitter 內的 CIRCLE；
// 陣營紋章不放在落點裡（會疊 N 次），改由 ult_visuals 的 windupFx 只播一次。
// BEAM_SNIPE：光束本體是光束零件（beam_styles.ts → PartPainter.drawBeam），這裡只定義命中點。
// ==========================================

export const ULT_PART_VFX_STORM: Record<string, VFXAsset> = {
    // ---------- STORM 起手紋章（每次施放只播一次） ----------
    'FX_ULT_BLUE_STORM_SIGIL': {
        id: 'FX_ULT_BLUE_STORM_SIGIL',
        emitters: [
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 112, emblem: 'sun', ramp: 'LION_HOLY' }, count: 1, lifetime: 1.8, delay: 0, size: 112, vRotation: 0.5,
                partAnim: { scaleFrom: 0.7, scaleTo: 1, fadeIn: 0.15, fadeOut: 0.3, alpha: 0.85 } }),
        ],
    },
    'FX_ULT_RED_STORM_SIGIL': {
        id: 'FX_ULT_RED_STORM_SIGIL',
        emitters: [
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 112, emblem: 'hornSkull', ramp: 'ASH_FIRE' }, count: 1, lifetime: 1.8, delay: 0, size: 112,
                partAnim: { scaleFrom: 1.2, scaleTo: 1, fadeIn: 0.08, fadeOut: 0.3, alpha: 0.85 } }),
        ],
    },

    // ---------- BLUE STORM 落點 ----------
    // wb_u4 劍刃風暴（自身範圍 3，充能式 8 段）：起手（只播一次）＝日輪紋章＋劍輪（多把能量劍貼地繞身旋轉，整段詠唱加速成形）
    'FX_ULT_BLUE_BLADESTORM_WINDUP': {
        id: 'FX_ULT_BLUE_BLADESTORM_WINDUP',
        emitters: [
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 64, emblem: 'sun', ramp: 'LION_HOLY' }, count: 1, lifetime: HIT + 0.5, delay: 0, size: 64, vRotation: 0.5,
                partAnim: { scaleFrom: 0.7, scaleTo: 1, fadeIn: 0.15, fadeOut: 0.3, alpha: 0.8 } }),
            part({ particleType: 'PART_GROUND', part: { kind: 'construct', shape: 'bladeWheel', size: 224, ramp: 'LION_ARCANE' }, count: 1, lifetime: HIT + 0.85, delay: 0.1, size: 224, vRotation: 9,
                partAnim: { scaleFrom: 0.5, scaleTo: 1, ease: 'linear', fadeIn: 0.15, fadeOut: 0.2 } }),
        ],
    },
    // wb_u4 每一段（散落在範圍內）：切面斬弧＋小閃＋細環＋碎光；不放大白閃（8 段疊起來會洗白）
    'FX_ULT_BLUE_BLADESTORM': {
        id: 'FX_ULT_BLUE_BLADESTORM',
        emitters: [
            part({ particleType: 'PART', part: { kind: 'slashArc', radius: 56, arcDeg: 140, thickness: 12, ramp: 'LION_PHYSICAL' }, count: 1, lifetime: 0.25, delay: 0, size: 56,
                shape: 'CIRCLE', shapeRadius: 15, vRotation: [-10, 10], partAnim: { scaleFrom: 0.8, scaleTo: 1.2, fadeOut: 0.6 } }),
            part({ particleType: 'PART', part: { kind: 'glow', radius: 20, ramp: 'LION_HOLY' }, count: 1, lifetime: 0.2, delay: 0, size: 20,
                partAnim: { scaleFrom: 0.5, scaleTo: 1.2, fadeOut: 0.7 } }),
            part({ particleType: 'PART_GROUND', part: { kind: 'ring', radius: 20, thickness: 5, ramp: 'LION_PHYSICAL' }, count: 1, lifetime: 0.4, delay: 0, size: 40,
                partAnim: { scaleFrom: 0.4, scaleTo: 1.4, fadeOut: 0.5 } }),
            part({ particleType: 'PART_DEBRIS', part: { kind: 'shard', size: 4, shape: 'hex', ramp: 'LION_HOLY' }, count: 2, lifetime: [0.3, 0.4], delay: 0.05, size: 4,
                shape: 'BURST_DIR', speed: [150, 300], vz: [150, 300], gravity: 2000, vRotation: [-8, 8], partAnim: { fadeOut: 0.5 } }),
        ],
    },
    // rb_u2 星辰墜落（全場隨機箭雨，充能式 8 次）：起手（只播一次）＝日輪紋章＋高空星座光點依序亮起
    'FX_ULT_BLUE_STARFALL_WINDUP': {
        id: 'FX_ULT_BLUE_STARFALL_WINDUP',
        emitters: [
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 112, emblem: 'sun', ramp: 'LION_HOLY' }, count: 1, lifetime: HIT + 0.5, delay: 0, size: 112, vRotation: 0.3,
                partAnim: { scaleFrom: 0.7, scaleTo: 1, fadeIn: 0.15, fadeOut: 0.3, alpha: 0.85 } }),
            part({ particleType: 'PART', part: { kind: 'glow', radius: 7, ramp: 'LION_HOLY', hard: true }, count: 8, lifetime: [1.0, 1.3], delay: [0.2, 0.9], size: 7, groundAnchored: true,
                shape: 'CIRCLE', shapeRadius: 170, partAnim: { scaleFrom: 0.4, scaleTo: 1, fadeIn: 0.2, fadeOut: 0.2, rise: [{ at: 0, z: 200 }] } }),
        ],
    },
    // rb_u2 每一顆星矢：拖尾從上方直落（頭在地面、尾巴往上收）＋星光＋擴張星環
    'FX_ULT_BLUE_STARFALL': {
        id: 'FX_ULT_BLUE_STARFALL',
        emitters: [
            part({ particleType: 'PART', part: { kind: 'spark', length: 96, ramp: 'LION_HOLY' }, count: 1, lifetime: 0.3, delay: 0, size: 96, groundAnchored: true,
                partAnim: { scaleFrom: 1, scaleTo: 0.3, fadeOut: 0.6, rotation: Math.PI / 2 } }),
            part({ particleType: 'PART', part: { kind: 'glow', radius: 16, ramp: 'LION_HOLY' }, count: 1, lifetime: 0.3, delay: 0, size: 16,
                partAnim: { scaleFrom: 0.5, scaleTo: 1.3, fadeOut: 0.7 } }),
            part({ particleType: 'PART_GROUND', part: { kind: 'ring', radius: 24, thickness: 4, ramp: 'LION_HOLY' }, count: 1, lifetime: 0.45, delay: 0, size: 48,
                partAnim: { scaleFrom: 0.3, scaleTo: 1.4, fadeOut: 0.5 } }),
        ],
    },
    // rb_u5 疾風百矢（單體極速連射，充能式 8 段叢集）：起手（只播一次）＝目標腳下獅盾印記＋層層收攏的準星環（弓弦光影）
    'FX_ULT_BLUE_VOLLEY_WINDUP': {
        id: 'FX_ULT_BLUE_VOLLEY_WINDUP',
        emitters: [
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 30, emblem: 'lionShield', ramp: 'LION_PHYSICAL' }, count: 1, lifetime: HIT + 0.6, delay: 0, size: 30,
                partAnim: { scaleFrom: 0.7, scaleTo: 1, fadeIn: 0.1, fadeOut: 0.3 } }),
            part({ particleType: 'PART_GROUND', part: { kind: 'ring', radius: 30, thickness: 3, ramp: 'LION_PHYSICAL' }, count: 3, lifetime: 0.6, delay: [0.3, 1.0], size: 30,
                partAnim: { scaleFrom: 1.8, scaleTo: 0.8, ease: 'in', fadeIn: 0.2, fadeOut: 0.2 } }),
        ],
    },
    // rb_u5 每一段：同一方向的密集細矢（方向一致＝看得出射擊方向）＋小閃＋細環
    'FX_ULT_BLUE_OVERLOAD': {
        id: 'FX_ULT_BLUE_OVERLOAD',
        emitters: [
            part({ particleType: 'PART', part: { kind: 'spark', length: 40, ramp: 'LION_PHYSICAL' }, count: 3, lifetime: 0.15, delay: 0, size: 40,
                shape: 'CIRCLE', shapeRadius: 16, partAnim: { scaleFrom: 1, scaleTo: 0.5, fadeOut: 0.6, rotation: 0.25 } }),
            part({ particleType: 'PART', part: { kind: 'glow', radius: 14, ramp: 'LION_LIGHTNING' }, count: 1, lifetime: 0.15, delay: 0, size: 14,
                partAnim: { scaleFrom: 0.5, scaleTo: 1.2, fadeOut: 0.7 } }),
            part({ particleType: 'PART_GROUND', part: { kind: 'ring', radius: 16, thickness: 3, ramp: 'LION_PHYSICAL' }, count: 1, lifetime: 0.3, delay: 0, size: 16,
                partAnim: { scaleFrom: 0.4, scaleTo: 1.4, fadeOut: 0.5 } }),
        ],
    },
    // mb_u4 奧術洪流（範圍 5 彈幕，充能式 8 次）：每個落點＝小藍閃＋細環＋碎晶（不放大白閃，8 次疊起來會洗白）
    'FX_ULT_BLUE_TORRENT': {
        id: 'FX_ULT_BLUE_TORRENT',
        emitters: [
            part({ particleType: 'PART', part: { kind: 'glow', radius: 20, ramp: 'LION_ARCANE' }, count: 1, lifetime: 0.3, delay: 0, size: 20,
                shape: 'CIRCLE', shapeRadius: 10, partAnim: { scaleFrom: 0.5, scaleTo: 1.3, fadeOut: 0.7 } }),
            part({ particleType: 'PART_DEBRIS', part: { kind: 'shard', size: 4, shape: 'hex', ramp: 'LION_ARCANE' }, count: 2, lifetime: [0.35, 0.5], delay: 0, size: 4,
                shape: 'CIRCLE', shapeRadius: 10, speed: [50, 150], vz: [150, 300], gravity: 2000, vRotation: [-8, 8], partAnim: { fadeOut: 0.5 } }),
            part({ particleType: 'PART_GROUND', part: { kind: 'ring', radius: 24, thickness: 4, ramp: 'LION_ARCANE' }, count: 1, lifetime: 0.45, delay: 0, size: 48,
                partAnim: { scaleFrom: 0.3, scaleTo: 1.4, fadeOut: 0.5 } }),
        ],
    },
    // mb_u4 起手（只播一次）：奧術法陣＋光點在高處聚集 → 詠唱尾段彈群分流，沿弧線落向範圍各處（落點效果由 STORM 重播）
    'FX_ULT_BLUE_TORRENT_WINDUP': {
        id: 'FX_ULT_BLUE_TORRENT_WINDUP',
        emitters: [
            part({ particleType: 'PART_GROUND', part: { kind: 'magicCircle', radius: 96, ramp: 'LION_ARCANE', layer: 'outer', style: 'LION', seed: 2 }, count: 1, lifetime: HIT + 0.7, delay: 0, size: 96, vRotation: 0.6,
                partAnim: { scaleFrom: 0.6, scaleTo: 1, fadeIn: 0.15, fadeOut: 0.3 } }),
            // 光點往法陣上空聚集
            part({ particleType: 'PART', part: { kind: 'glow', radius: 6, ramp: 'LION_ARCANE', hard: true }, count: 6, lifetime: 0.7, delay: [0.15, 0.9], size: 6, groundAnchored: true,
                shape: 'RING', shapeRadius: 70, speed: -95, partAnim: { fadeIn: 0.2, fadeOut: 0.1, rise: [{ at: 0, z: 30 }, { at: 1, z: 160 }] } }),
            // 分流彈群：從高處往四周飛出、沿弧線落地
            part({ particleType: 'PART', part: { kind: 'missile', shape: 'orb', length: 16, ramp: 'LION_ARCANE' }, count: 6, lifetime: 0.4, delay: [HIT - 0.2, HIT + 0.25], size: 16, groundAnchored: true,
                shape: 'BURST_DIR', speed: [150, 350], partAnim: { fadeIn: 0.1, rise: [{ at: 0, z: 160 }, { at: 1, z: 0, ease: 'in' }] } }),
        ],
    },
    // sb_u3 英勇讚美（全隊治療＋護盾，充能式 8 次）：起手（只播一次）＝日輪紋章＋音階符片一層層升起
    'FX_ULT_BLUE_HYMN_WINDUP': {
        id: 'FX_ULT_BLUE_HYMN_WINDUP',
        emitters: [
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 112, emblem: 'sun', ramp: 'LION_HOLY' }, count: 1, lifetime: HIT + 0.6, delay: 0, size: 112, vRotation: 0.3,
                partAnim: { scaleFrom: 0.7, scaleTo: 1, fadeIn: 0.15, fadeOut: 0.3, alpha: 0.85 } }),
            part({ particleType: 'PART', part: { kind: 'shard', size: 8, shape: 'hex', ramp: 'LION_HOLY' }, count: 8, lifetime: 0.9, delay: [0.2, 1.2], size: 8,
                shape: 'CIRCLE', shapeRadius: 60, vz: [40, 70], drag: 0.02, vRotation: [-2, 2], partAnim: { fadeIn: 0.2, fadeOut: 0.3 } }),
        ],
    },
    // sb_u3 每一段：和聲柔光波紋＋護盾符片上浮（治療：主爆發是柔光，波紋比柔光小）
    'FX_ULT_BLUE_HYMN': {
        id: 'FX_ULT_BLUE_HYMN',
        emitters: [
            part({ particleType: 'PART', part: { kind: 'glow', radius: 26, ramp: 'LION_HOLY' }, count: 1, lifetime: 0.35, delay: 0, size: 26,
                shape: 'CIRCLE', shapeRadius: 10, vz: [40, 80], partAnim: { scaleFrom: 0.5, scaleTo: 1.2, fadeOut: 0.6 } }),
            part({ particleType: 'PART_GROUND', part: { kind: 'ring', radius: 20, thickness: 4, ramp: 'LION_HOLY', soft: true }, count: 1, lifetime: 0.6, delay: 0, size: 20,
                partAnim: { scaleFrom: 0.4, scaleTo: 1.6, fadeOut: 0.6 } }),
            part({ particleType: 'PART', part: { kind: 'shard', size: 6, shape: 'hex', ramp: 'LION_HOLY' }, count: 1, lifetime: 0.7, delay: 0.05, size: 6,
                shape: 'CIRCLE', shapeRadius: 12, vz: [60, 110], drag: 0.02, vRotation: [-3, 3], partAnim: { fadeIn: 0.1, fadeOut: 0.5 } }),
        ],
    },
    // sb_u5 寧靜之雨（範圍 5 持續治療，充能式 8 次）：起手（只播一次）＝日輪紋章＋大範圍細雨落下
    'FX_ULT_BLUE_RAIN_WINDUP': {
        id: 'FX_ULT_BLUE_RAIN_WINDUP',
        emitters: [
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 112, emblem: 'sun', ramp: 'LION_HOLY' }, count: 1, lifetime: HIT + 0.6, delay: 0, size: 112, vRotation: -0.3,
                partAnim: { scaleFrom: 0.7, scaleTo: 1, fadeIn: 0.15, fadeOut: 0.3, alpha: 0.85 } }),
            part({ particleType: 'PART', part: { kind: 'droplet', size: 4, ramp: 'LION_HOLY' }, count: 12, lifetime: 0.5, delay: [0.6, HIT + 0.3], size: 4, groundAnchored: true,
                shape: 'CIRCLE', shapeRadius: 160, partAnim: { fadeIn: 0.15, rise: [{ at: 0, z: 200 }, { at: 1, z: 0, ease: 'in' }] } }),
        ],
    },
    // sb_u5 每一段：柔和漣漪＋柔光＋治療光點緩緩上浮
    'FX_ULT_BLUE_RAIN': {
        id: 'FX_ULT_BLUE_RAIN',
        emitters: [
            part({ particleType: 'PART', part: { kind: 'glow', radius: 22, ramp: 'LION_HOLY' }, count: 1, lifetime: 0.35, delay: 0, size: 22,
                partAnim: { scaleFrom: 0.5, scaleTo: 1.2, fadeOut: 0.6 } }),
            part({ particleType: 'PART_GROUND', part: { kind: 'ring', radius: 18, thickness: 3, ramp: 'LION_HOLY', soft: true }, count: 1, lifetime: 0.6, delay: 0, size: 18,
                partAnim: { scaleFrom: 0.3, scaleTo: 1.6, fadeOut: 0.6 } }),
            part({ particleType: 'PART', part: { kind: 'glow', radius: 5, ramp: 'LION_HOLY', hard: true }, count: 2, lifetime: [0.6, 0.85], delay: [0.05, 0.15], size: 5,
                shape: 'CIRCLE', shapeRadius: 16, vz: [30, 60], drag: 0.02, partAnim: { fadeIn: 0.2, fadeOut: 0.5 } }),
        ],
    },

    // ---------- RED STORM 落點 ----------
    // wr_u2 血腥旋風（自身範圍 3 吸血，充能式 8 次）：起手（只播一次）＝角骷髏紋章＋低而寬的血刃貼地旋轉、拖出螺旋血帶
    'FX_ULT_RED_BLOODSTORM_WINDUP': {
        id: 'FX_ULT_RED_BLOODSTORM_WINDUP',
        emitters: [
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 96, emblem: 'hornSkull', ramp: 'ASH_BLOOD' }, count: 1, lifetime: HIT + 0.6, delay: 0, size: 96,
                partAnim: { scaleFrom: 1.2, scaleTo: 1, fadeIn: 0.08, fadeOut: 0.3, alpha: 0.85 } }),
            part({ particleType: 'PART_GROUND', part: { kind: 'spiral', radius: 100, arms: 2, turns: 0.5, thickness: 18, ramp: 'ASH_BLOOD' }, count: 1, lifetime: HIT + 0.8 - 0.3, delay: 0.3, size: 100, vRotation: 8,
                partAnim: { scaleFrom: 0.4, scaleTo: 1, ease: 'linear', fadeIn: 0.15, fadeOut: 0.25 } }),
            part({ particleType: 'PART_GROUND', part: { kind: 'slashArc', radius: 90, arcDeg: 200, thickness: 16, ramp: 'ASH_BLOOD' }, count: 1, lifetime: HIT + 0.8 - 0.5, delay: 0.5, size: 90, vRotation: 12,
                partAnim: { scaleFrom: 0.5, scaleTo: 1, ease: 'linear', fadeIn: 0.15, fadeOut: 0.25 } }),
        ],
    },
    // wr_u2 每一段：血斬＋細血環＋血滴（不放大白閃）
    'FX_ULT_RED_BLOODSTORM': {
        id: 'FX_ULT_RED_BLOODSTORM',
        emitters: [
            part({ particleType: 'PART', part: { kind: 'slashArc', radius: 48, arcDeg: 150, thickness: 12, ramp: 'ASH_BLOOD' }, count: 1, lifetime: 0.25, delay: 0, size: 48,
                shape: 'CIRCLE', shapeRadius: 15, vRotation: [-10, 10], partAnim: { scaleFrom: 0.8, scaleTo: 1.2, fadeOut: 0.6 } }),
            part({ particleType: 'PART', part: { kind: 'glow', radius: 18, ramp: 'ASH_BLOOD' }, count: 1, lifetime: 0.2, delay: 0, size: 18,
                partAnim: { scaleFrom: 0.5, scaleTo: 1.2, fadeOut: 0.7 } }),
            part({ particleType: 'PART_GROUND', part: { kind: 'ring', radius: 20, thickness: 5, ramp: 'ASH_BLOOD' }, count: 1, lifetime: 0.4, delay: 0, size: 40,
                partAnim: { scaleFrom: 0.4, scaleTo: 1.4, fadeOut: 0.5 } }),
            part({ particleType: 'PART_DEBRIS', part: { kind: 'droplet', size: 4, ramp: 'ASH_BLOOD' }, count: 2, lifetime: [0.35, 0.5], delay: 0.03, size: 4,
                shape: 'BURST_DIR', speed: [120, 240], vz: [100, 200], gravity: 2000, partAnim: { fadeOut: 0.4 } }),
        ],
    },
    // wr_u4 千刃魔相（自身範圍 3 恐懼，充能式 8 次）：起手（只播一次）＝角骷髏紋章＋施法者背後展開一圈立著的暗影劍刃（多臂魔相，各持一把刀）
    'FX_ULT_RED_UNLIMITED_BLADE_WINDUP': {
        id: 'FX_ULT_RED_UNLIMITED_BLADE_WINDUP',
        emitters: [
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 96, emblem: 'hornSkull', ramp: 'ASH_VOID' }, count: 1, lifetime: HIT + 0.6, delay: 0, size: 96,
                partAnim: { scaleFrom: 1.2, scaleTo: 1, fadeIn: 0.08, fadeOut: 0.3, alpha: 0.85 } }),
            part({ particleType: 'PART', part: { kind: 'construct', shape: 'bladeWheel', size: 160, ramp: 'ASH_VOID' }, count: 1, lifetime: HIT + 0.8 - 0.3, delay: 0.3, size: 160, vRotation: 0.4, groundAnchored: true,
                partAnim: { scaleFrom: 0.3, scaleTo: 1, fadeIn: 0.2, fadeOut: 0.25, rise: [{ at: 0, z: 50 }] } }),
        ],
    },
    // wr_u4 每一段：暗影刀斬＋細暗環＋一道火花（不放大白閃）
    'FX_ULT_RED_UNLIMITED_BLADE': {
        id: 'FX_ULT_RED_UNLIMITED_BLADE',
        emitters: [
            part({ particleType: 'PART', part: { kind: 'slashArc', radius: 48, arcDeg: 120, thickness: 12, ramp: 'ASH_VOID' }, count: 1, lifetime: 0.25, delay: 0, size: 48,
                shape: 'CIRCLE', shapeRadius: 15, vRotation: [-10, 10], partAnim: { scaleFrom: 0.8, scaleTo: 1.2, fadeOut: 0.6 } }),
            part({ particleType: 'PART', part: { kind: 'glow', radius: 18, ramp: 'ASH_VOID' }, count: 1, lifetime: 0.2, delay: 0, size: 18,
                partAnim: { scaleFrom: 0.5, scaleTo: 1.2, fadeOut: 0.7 } }),
            part({ particleType: 'PART_GROUND', part: { kind: 'ring', radius: 20, thickness: 5, ramp: 'ASH_VOID' }, count: 1, lifetime: 0.4, delay: 0, size: 40,
                partAnim: { scaleFrom: 0.4, scaleTo: 1.4, fadeOut: 0.5 } }),
            part({ particleType: 'PART', part: { kind: 'spark', length: 16, ramp: 'ASH_VOID' }, count: 1, lifetime: 0.3, delay: 0, size: 16,
                shape: 'BURST_DIR', speed: [150, 300], drag: 0.05, partAnim: { fadeOut: 0.5 } }),
        ],
    },
    // rr_u3 煉獄火雨（全場火雨，充能式 8 次漸快）：起手（只播一次）＝角骷髏紋章＋斜向燃燒彈幕從高處落下（頭朝左下）
    'FX_ULT_RED_INFERNO_WINDUP': {
        id: 'FX_ULT_RED_INFERNO_WINDUP',
        emitters: [
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 112, emblem: 'hornSkull', ramp: 'ASH_FIRE' }, count: 1, lifetime: HIT + 0.5, delay: 0, size: 112,
                partAnim: { scaleFrom: 1.2, scaleTo: 1, fadeIn: 0.08, fadeOut: 0.3, alpha: 0.85 } }),
            part({ particleType: 'PART', part: { kind: 'spark', length: 40, ramp: 'ASH_FIRE' }, count: 10, lifetime: 0.3, delay: [0.6, HIT + 0.2], size: 40, groundAnchored: true,
                shape: 'CIRCLE', shapeRadius: 200, partAnim: { rotation: 1.95, fadeIn: 0.15, rise: [{ at: 0, z: 220 }, { at: 1, z: 0, ease: 'in' }] } }),
        ],
    },
    // rr_u3 每一個落點：短火舌＋小火光＋細火環＋焦煙（不放大白閃）
    'FX_ULT_RED_INFERNO': {
        id: 'FX_ULT_RED_INFERNO',
        emitters: [
            part({ particleType: 'PART', part: { kind: 'flame', height: 48, ramp: 'ASH_FIRE', jagged: true }, count: 1, lifetime: 0.45, delay: 0, size: 32, groundAnchored: true,
                shape: 'CIRCLE', shapeRadius: 10, partAnim: { scaleFrom: 0.4, scaleTo: 1, fadeOut: 0.5 } }),
            part({ particleType: 'PART', part: { kind: 'glow', radius: 20, ramp: 'ASH_FIRE' }, count: 1, lifetime: 0.25, delay: 0, size: 20,
                partAnim: { scaleFrom: 0.5, scaleTo: 1.3, fadeOut: 0.7 } }),
            part({ particleType: 'PART_GROUND', part: { kind: 'ring', radius: 24, thickness: 4, ramp: 'ASH_FIRE' }, count: 1, lifetime: 0.45, delay: 0, size: 48,
                partAnim: { scaleFrom: 0.3, scaleTo: 1.4, fadeOut: 0.5 } }),
            part({ particleType: 'PART', part: { kind: 'smoke', radius: 20, color: 'CHAR', roughness: 0.8, seed: 9 }, count: 1, lifetime: 0.6, delay: 0.05, size: 20,
                shape: 'CIRCLE', shapeRadius: 10, vz: [30, 60], drag: 0.03, partAnim: { scaleFrom: 0.5, scaleTo: 1.4, fadeIn: 0.15, fadeOut: 0.5, alpha: 0.7 } }),
        ],
    },
    // rr_u5 末日審判（範圍 2 恐懼，充能式 8 次）：起手（只播一次）＝灰燼鏈紋法陣＋虛空電光往中心聚集
    'FX_ULT_RED_DOOM_WINDUP': {
        id: 'FX_ULT_RED_DOOM_WINDUP',
        emitters: [
            part({ particleType: 'PART_GROUND', part: { kind: 'magicCircle', radius: 96, ramp: 'ASH_VOID', layer: 'outer', style: 'ASH', seed: 3 }, count: 1, lifetime: HIT + 0.8, delay: 0, size: 96, vRotation: -0.5,
                partAnim: { scaleFrom: 0.6, scaleTo: 1, fadeIn: 0.15, fadeOut: 0.3 } }),
            part({ particleType: 'PART', part: { kind: 'spark', length: 14, ramp: 'ASH_VOID' }, count: 8, lifetime: 0.6, delay: [0.3, 1.1], size: 14, groundAnchored: true,
                shape: 'RING', shapeRadius: 110, speed: -160, partAnim: { fadeIn: 0.2, fadeOut: 0.2, rise: [{ at: 0, z: 20 }] } }),
        ],
    },
    // rr_u5 每一次判決：紫黑分叉深淵雷劈下＋暗光＋細暗環＋一縷暗煙（不放大白閃）
    'FX_ULT_RED_DOOM': {
        id: 'FX_ULT_RED_DOOM',
        emitters: [
            part({ particleType: 'PART', part: { kind: 'bolt', length: 120, branches: 2, ramp: 'ASH_VOID', seed: 6 }, count: 1, lifetime: 0.25, delay: 0, size: 60, groundAnchored: true,
                shape: 'CIRCLE', shapeRadius: 10, partAnim: { fadeOut: 0.6 } }),
            part({ particleType: 'PART', part: { kind: 'glow', radius: 22, ramp: 'ASH_VOID' }, count: 1, lifetime: 0.3, delay: 0, size: 22,
                partAnim: { scaleFrom: 0.5, scaleTo: 1.3, fadeOut: 0.7 } }),
            part({ particleType: 'PART_GROUND', part: { kind: 'ring', radius: 24, thickness: 4, ramp: 'ASH_VOID' }, count: 1, lifetime: 0.45, delay: 0, size: 48,
                partAnim: { scaleFrom: 0.3, scaleTo: 1.4, fadeOut: 0.5 } }),
            part({ particleType: 'PART', part: { kind: 'smoke', radius: 18, color: 'CHAR', roughness: 0.8, seed: 13 }, count: 1, lifetime: 0.6, delay: 0.05, size: 18,
                vz: [30, 60], drag: 0.03, partAnim: { scaleFrom: 0.5, scaleTo: 1.4, fadeIn: 0.15, fadeOut: 0.5, alpha: 0.65 } }),
        ],
    },
    // mr_u5 靈魂爆燃（範圍 2 連鎖爆炸，充能式 8 次）：起手（只播一次）＝灰燼法陣＋幾顆靈火核心在脈動
    'FX_ULT_RED_SOUL_BURN_WINDUP': {
        id: 'FX_ULT_RED_SOUL_BURN_WINDUP',
        emitters: [
            part({ particleType: 'PART_GROUND', part: { kind: 'magicCircle', radius: 80, ramp: 'ASH_VOID', layer: 'outer', style: 'ASH', seed: 6 }, count: 1, lifetime: HIT + 0.8, delay: 0, size: 80, vRotation: 0.5,
                partAnim: { scaleFrom: 0.6, scaleTo: 1, fadeIn: 0.15, fadeOut: 0.3 } }),
            part({ particleType: 'PART', part: { kind: 'glow', radius: 10, ramp: 'ASH_VOID', hard: true }, count: 6, lifetime: [1.0, 1.4], delay: [0.2, 0.6], size: 10, groundAnchored: true,
                shape: 'CIRCLE', shapeRadius: 70, partAnim: { scaleFrom: 0.5, scaleTo: 1.4, ease: 'in', fadeIn: 0.2, fadeOut: 0.1, rise: [{ at: 0, z: 20 }] } }),
        ],
    },
    // mr_u5 每一次爆燃：紫紅爆光＋靈火舌＋細環＋一顆火星（不放大白閃）
    'FX_ULT_RED_SOUL_BURN': {
        id: 'FX_ULT_RED_SOUL_BURN',
        emitters: [
            part({ particleType: 'PART', part: { kind: 'glow', radius: 22, ramp: 'ASH_BLOOD' }, count: 1, lifetime: 0.3, delay: 0, size: 22,
                partAnim: { scaleFrom: 0.5, scaleTo: 1.3, fadeOut: 0.7 } }),
            part({ particleType: 'PART', part: { kind: 'flame', height: 40, ramp: 'ASH_VOID', jagged: true }, count: 1, lifetime: 0.4, delay: 0, size: 28, groundAnchored: true,
                partAnim: { scaleFrom: 0.4, scaleTo: 1, fadeOut: 0.5 } }),
            part({ particleType: 'PART_GROUND', part: { kind: 'ring', radius: 24, thickness: 4, ramp: 'ASH_VOID' }, count: 1, lifetime: 0.45, delay: 0, size: 48,
                partAnim: { scaleFrom: 0.3, scaleTo: 1.4, fadeOut: 0.5 } }),
            part({ particleType: 'PART', part: { kind: 'spark', length: 10, ramp: 'ASH_FIRE' }, count: 1, lifetime: [0.4, 0.6], delay: 0.05, size: 10,
                shape: 'CIRCLE', shapeRadius: 10, speed: [20, 40], vz: [40, 80], drag: 0.04, partAnim: { fadeOut: 0.6 } }),
        ],
    },
    // sr_u3 靈魂放逐（單體逐出，控制無傷害，DOMAIN 充能式，生效 1.5 s；原本是同一團黑煙重播 8 次的 STORM，玩法不變）：
    // 詠唱中目標腳下裂縫張開、虛空火花被吸進去 → 生效：影體被拖出（黑煙往外上升）＋暗光 → 裂縫閉合
    'FX_ULT_RED_VOODOO': {
        id: 'FX_ULT_RED_VOODOO',
        emitters: [
            // 印記（32 * 1.2 * 1.0 = 38.4px）
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 32, emblem: 'invTriangle', ramp: 'ASH_VOID' }, count: 1, lifetime: HIT + 0.3, delay: 0, size: 32, vRotation: -0.6,
                partAnim: { scaleFrom: 1.2, scaleTo: 1, fadeIn: 0.1, fadeOut: 0.3 } }),
            // 裂縫張開（平貼地面的弧形裂口）
            part({ particleType: 'PART_GROUND', part: { kind: 'slashArc', radius: 40, arcDeg: 160, thickness: 10, ramp: 'ASH_VOID' }, count: 1, lifetime: HIT - 0.6, delay: 0.6, size: 40,
                partAnim: { scaleFrom: 0.2, scaleTo: 1, ease: 'linear', fadeIn: 0.2, rotation: 0.4 } }),
            // 虛空火花被吸進裂縫
            part({ particleType: 'PART', part: { kind: 'spark', length: 10, ramp: 'ASH_VOID' }, count: 8, lifetime: 0.5, delay: [0.4, 1.2], size: 10, groundAnchored: true,
                shape: 'RING', shapeRadius: 50, speed: -90, partAnim: { fadeIn: 0.2, fadeOut: 0.2, rise: [{ at: 0, z: 10 }] } }),
            // 生效主爆發：暗光（柔光；沒有地面衝擊環）
            part({ particleType: 'PART', part: { kind: 'glow', radius: 36, ramp: 'ASH_VOID' }, count: 1, lifetime: 0.35, delay: HIT, size: 36,
                partAnim: { scaleFrom: 0.5, scaleTo: 1.3, fadeOut: 0.7 } }),
            // 影體被拖出：黑煙往外上升（vz > 0）
            part({ particleType: 'PART', part: { kind: 'smoke', radius: 28, color: 'CHAR', roughness: 1, seed: 15 }, count: 3, lifetime: 0.9, delay: [HIT, HIT + 0.1], size: 28,
                shape: 'CIRCLE', shapeRadius: 10, speed: [40, 80], vz: [60, 110], drag: 0.03, partAnim: { scaleFrom: 0.5, scaleTo: 1.3, fadeIn: 0.1, fadeOut: 0.6, alpha: 0.75 } }),
            // 裂縫閉合
            part({ particleType: 'PART_GROUND', part: { kind: 'slashArc', radius: 40, arcDeg: 160, thickness: 10, ramp: 'ASH_VOID' }, count: 1, lifetime: 0.5, delay: HIT, size: 40,
                partAnim: { scaleFrom: 1, scaleTo: 0.1, ease: 'in', fadeOut: 0.3, rotation: 0.4 } }),
        ],
    },

    // ---------- BEAM_SNIPE 命中點（光束本體不變） ----------
    // wb_u5 光速斬擊（單體瞬移斬，充能式，命中 1.5 s）：詠唱中目標腳下浮現獅盾紋章、光晶向目標收攏 →
    // 命中：光束打出同時三道錯開的直線高速劍痕依序交叉（0.07 s 間隔）＋單體衝擊環
    'FX_ULT_BLUE_LIGHTSPEED': {
        id: 'FX_ULT_BLUE_LIGHTSPEED',
        emitters: [
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 36, emblem: 'lionShield', ramp: 'LION_HOLY' }, count: 1, lifetime: HIT + 0.4, delay: 0, size: 36,
                partAnim: { scaleFrom: 0.7, scaleTo: 1, ease: 'linear', fadeIn: 0.1, fadeOut: 0.3 } }),
            // 光晶收攏
            part({ particleType: 'PART', part: { kind: 'shard', size: 8, shape: 'crystal', ramp: 'LION_HOLY' }, count: 8, lifetime: 0.75, delay: [0.4, 0.8], size: 8,
                shape: 'RING', shapeRadius: 60, speed: -70, vRotation: [-6, 6], partAnim: { fadeIn: 0.25, fadeOut: 0.25 } }),
            // 三道直線劍痕（頭端在目標，往後拖尾），依序交叉
            part({ particleType: 'PART', part: { kind: 'spark', length: 144, ramp: 'LION_HOLY' }, count: 1, lifetime: 0.3, delay: HIT, size: 144,
                partAnim: { scaleFrom: 0.4, scaleTo: 1.3, fadeOut: 0.6, rotation: 0.6 } }),
            part({ particleType: 'PART', part: { kind: 'spark', length: 144, ramp: 'LION_PHYSICAL' }, count: 1, lifetime: 0.3, delay: HIT + 0.07, size: 144,
                partAnim: { scaleFrom: 0.4, scaleTo: 1.3, fadeOut: 0.6, rotation: 2.5 } }),
            part({ particleType: 'PART', part: { kind: 'spark', length: 144, ramp: 'LION_HOLY' }, count: 1, lifetime: 0.3, delay: HIT + 0.14, size: 144,
                partAnim: { scaleFrom: 0.4, scaleTo: 1.3, fadeOut: 0.6, rotation: -0.15 } }),
            // 命中主爆發：單體衝擊環（36 * 1.2 * 1.4 = 60.5px <= 72px）
            part({ particleType: 'PART_GROUND', part: { kind: 'ring', radius: 24, thickness: 8, ramp: 'LION_HOLY' }, count: 1, lifetime: 0.75, delay: HIT, size: 36,
                partAnim: { scaleFrom: 0.3, scaleTo: 1.2, fadeOut: 0.6 } }),
        ],
    },
    // mb_u5 聚輝光柱（巨型光束，命中範圍 1，充能式，命中 1.5 s）：日輪烙印＋目標上空六枚稜晶排成一圈慢轉並收攏 →
    // 命中：光束打下（BEAM_SNIPE）＋光芒＋擴張環＋碎晶；終點閃光用柔光，不洗白
    'FX_ULT_BLUE_FOCUS_BEAM': {
        id: 'FX_ULT_BLUE_FOCUS_BEAM',
        emitters: [
            // 日輪烙印（範圍 1 尺寸 <= 108px，48 * 1.0 * 1.4 = 67.2px）
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 48, emblem: 'sun', ramp: 'LION_ARCANE' }, count: 1, lifetime: HIT + 0.4, delay: 0, size: 48, vRotation: 0.8,
                partAnim: { scaleFrom: 0.7, scaleTo: 1, ease: 'linear', fadeIn: 0.1, fadeOut: 0.3 } }),
            // 稜晶：六枚排成一圈懸在目標上空，詠唱期間慢慢收攏到中心（對準）
            part({ particleType: 'PART', part: { kind: 'shard', size: 14, shape: 'crystal', ramp: 'LION_ARCANE' }, count: 6, lifetime: HIT - 0.2, delay: 0.2, size: 14, groundAnchored: true,
                shape: 'RING', shapeRadius: 56, speed: -56 / (HIT - 0.2), vRotation: 1, partAnim: { fadeIn: 0.15, rise: [{ at: 0, z: 70 }] } }),
            part({ particleType: 'PART', part: { kind: 'glow', radius: 40, ramp: 'LION_ARCANE' }, count: 1, lifetime: 0.4, delay: HIT, size: 40,
                partAnim: { scaleFrom: 0.5, scaleTo: 1.3, fadeOut: 0.7 } }),
            part({ particleType: 'PART', part: { kind: 'rays', radius: 48, count: 12, ramp: 'LION_ARCANE' }, count: 1, lifetime: 0.35, delay: HIT, size: 48,
                partAnim: { scaleFrom: 0.6, scaleTo: 1.3, fadeOut: 0.6 } }),
            // 命中主爆發：範圍 1 擴張環（48 * 1.2 * 1.4 = 80.6px）
            part({ particleType: 'PART_GROUND', part: { kind: 'ring', radius: 48, thickness: 8, ramp: 'LION_ARCANE' }, count: 1, lifetime: 0.75, delay: HIT, size: 48,
                partAnim: { scaleFrom: 0.3, scaleTo: 1.2, fadeOut: 0.6 } }),
            part({ particleType: 'PART_DEBRIS', part: { kind: 'shard', size: 6, shape: 'hex', ramp: 'LION_ARCANE' }, count: [4, 6], lifetime: [0.5, 0.7], delay: HIT, size: 6,
                shape: 'BURST_DIR', speed: [150, 300], vz: [150, 300], gravity: 2000, vRotation: [-8, 8], partAnim: { fadeOut: 0.4 } }),
        ],
    },
    // rr_u1 灰燼穿心（單體貫穿斬殺，充能式，命中 1.5 s）：詠唱中鎖定印記收緊、火星往目標聚攏 →
    // 命中：貫穿目標的火矛（PIERCE）＋穿刺點小閃＋碎裂環＋焦灰碎片噴出 → 餘燼與灰煙
    'FX_ULT_RED_RAILGUN': {
        id: 'FX_ULT_RED_RAILGUN',
        emitters: [
            // 鎖定印記：整段詠唱收緊（36 * 1.2 * 1.4 = 60.5px）
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 36, emblem: 'invTriangle', ramp: 'ASH_FIRE' }, count: 1, lifetime: HIT + 0.3, delay: 0, size: 36,
                partAnim: { scaleFrom: 1.2, scaleTo: 0.8, ease: 'linear', fadeIn: 0.1, fadeOut: 0.3 } }),
            // 火星聚攏
            part({ particleType: 'PART', part: { kind: 'glow', radius: 4, ramp: 'ASH_FIRE', hard: true }, count: 8, lifetime: 0.7, delay: [0.5, 0.8], size: 4,
                shape: 'RING', shapeRadius: 50, speed: -70, partAnim: { fadeIn: 0.25, fadeOut: 0.2 } }),
            // 穿刺點小閃（不洗白）
            part({ particleType: 'PART', part: { kind: 'glow', radius: 20, ramp: 'ASH_FIRE', hard: true }, count: 1, lifetime: 0.25, delay: HIT, size: 20,
                partAnim: { scaleFrom: 0.6, scaleTo: 1.2, fadeOut: 0.8 } }),
            // 命中主爆發：單體碎裂環（24 * 1.8 * 1.4 = 60.5px <= 72px）
            part({ particleType: 'PART_GROUND', part: { kind: 'ring', radius: 24, thickness: 8, ramp: 'ASH_FIRE', roughness: 1, seed: 21 }, count: 1, lifetime: 0.45, delay: HIT, size: 24,
                partAnim: { scaleFrom: 0.3, scaleTo: 1.8, fadeOut: 0.5 } }),
            // 焦灰碎片從背後噴出
            part({ particleType: 'PART_DEBRIS', part: { kind: 'shard', size: 6, shape: 'rock', ramp: 'ASH_PHYSICAL', seed: 3 }, count: 6, lifetime: [0.5, 0.7], delay: HIT, size: 6,
                shape: 'BURST_DIR', speed: [200, 350], vz: [60, 160], gravity: 2200, vRotation: [-10, 10], partAnim: { fadeOut: 0.3 } }),
            // 餘燼與灰煙
            part({ particleType: 'PART', part: { kind: 'smoke', radius: 24, color: 'ASH', roughness: 1, seed: 16 }, count: 2, lifetime: 0.8, delay: HIT + 0.05, size: 24,
                shape: 'CIRCLE', shapeRadius: 16, speed: [10, 25], vz: [30, 50], drag: 0.03, partAnim: { scaleFrom: 0.5, scaleTo: 1.3, fadeIn: 0.2, fadeOut: 0.6, alpha: 0.7 } }),
        ],
    },
    // rr_u4 血腥獵殺（單體秒殺，充能式，命中 1.5 s）：獵殺準星在詠唱尾段急速收縮 →
    // 命中：短促一槍（BLOOD_SHOT）＋兩道血痕交叉成十字＋單體血環＋血滴飛濺
    'FX_ULT_RED_HEADHUNTER': {
        id: 'FX_ULT_RED_HEADHUNTER',
        emitters: [
            // 準星印記：快轉並在尾段急縮（32 * 1.5 * 1.4 = 67.2px <= 72px）
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 32, emblem: 'invTriangle', ramp: 'ASH_BLOOD' }, count: 1, lifetime: HIT + 0.2, delay: 0, size: 32, vRotation: 2.5,
                partAnim: { scaleFrom: 1.5, scaleTo: 0.7, ease: 'in', fadeIn: 0.1, fadeOut: 0.3 } }),
            // 準星外環：0.6 s 起急縮到目標身上
            part({ particleType: 'PART_GROUND', part: { kind: 'ring', radius: 28, thickness: 3, ramp: 'ASH_BLOOD' }, count: 1, lifetime: HIT - 0.6, delay: 0.6, size: 28,
                partAnim: { scaleFrom: 1.8, scaleTo: 0.5, ease: 'in', fadeIn: 0.2 } }),
            // 十字血痕
            part({ particleType: 'PART', part: { kind: 'spark', length: 96, ramp: 'ASH_BLOOD' }, count: 1, lifetime: 0.3, delay: HIT, size: 96,
                partAnim: { scaleFrom: 0.4, scaleTo: 1.2, fadeOut: 0.6, rotation: 0.785 } }),
            part({ particleType: 'PART', part: { kind: 'spark', length: 96, ramp: 'ASH_BLOOD' }, count: 1, lifetime: 0.3, delay: HIT + 0.04, size: 96,
                partAnim: { scaleFrom: 0.4, scaleTo: 1.2, fadeOut: 0.6, rotation: 2.356 } }),
            // 命中主爆發：單體血環（32 * 1.55 * 1.4 = 69.4px <= 72px）
            part({ particleType: 'PART_GROUND', part: { kind: 'ring', radius: 32, thickness: 8, ramp: 'ASH_BLOOD', roughness: 1, seed: 22 }, count: 1, lifetime: 0.4, delay: HIT, size: 32,
                partAnim: { scaleFrom: 0.4, scaleTo: 1.55, fadeOut: 0.5 } }),
            part({ particleType: 'PART_DEBRIS', part: { kind: 'droplet', size: 5, ramp: 'ASH_BLOOD' }, count: [6, 8], lifetime: 0.8, delay: HIT, size: 5,
                shape: 'BURST_DIR', speed: [120, 250], vz: [120, 250], gravity: 2200, partAnim: { fadeOut: 0.3 } }),
        ],
    },
    // mr_u2 死亡宣告（單體秒殺，充能式，命中 1.5 s）：死亡符記（角骷髏）浮在目標身上、腳下倒三角收緊 →
    // 命中：纏螺旋的血色死光（BLOOD_LINK）＋血光向內塌縮 → 爆成血霧＋魂煙上竄＋單體暗環
    'FX_ULT_RED_DEATH_FINGER': {
        id: 'FX_ULT_RED_DEATH_FINGER',
        emitters: [
            part({ particleType: 'PART_GROUND', part: { kind: 'sigil', radius: 32, emblem: 'invTriangle', ramp: 'ASH_BLOOD' }, count: 1, lifetime: HIT + 0.3, delay: 0, size: 32, vRotation: 1.2,
                partAnim: { scaleFrom: 1.4, scaleTo: 0.9, ease: 'linear', fadeIn: 0.1, fadeOut: 0.3 } }),
            // 死亡符記：浮在目標身上的角骷髏
            part({ particleType: 'PART', part: { kind: 'sigil', radius: 28, emblem: 'hornSkull', ramp: 'ASH_BLOOD' }, count: 1, lifetime: HIT - 0.3, delay: 0.3, size: 28, groundAnchored: true,
                partAnim: { scaleFrom: 0.6, scaleTo: 1, fadeIn: 0.25, rise: [{ at: 0, z: 60 }] } }),
            // 命中：血光向內塌縮
            part({ particleType: 'PART', part: { kind: 'glow', radius: 28, ramp: 'ASH_BLOOD', hard: true }, count: 1, lifetime: 0.2, delay: HIT, size: 28,
                partAnim: { scaleFrom: 1.4, scaleTo: 0.3, ease: 'in' } }),
            // 單體暗環（28 * 1.6 * 1.4 = 62.7px）
            part({ particleType: 'PART_GROUND', part: { kind: 'ring', radius: 28, thickness: 8, ramp: 'ASH_BLOOD', roughness: 1, seed: 20 }, count: 1, lifetime: 0.5, delay: HIT, size: 28,
                partAnim: { scaleFrom: 0.3, scaleTo: 1.6, fadeOut: 0.5 } }),
            // 由內崩解：血霧爆開
            part({ particleType: 'PART_DEBRIS', part: { kind: 'droplet', size: 5, ramp: 'ASH_BLOOD' }, count: 8, lifetime: 0.7, delay: HIT + 0.15, size: 5,
                shape: 'BURST_DIR', speed: [120, 260], vz: [120, 260], gravity: 2200, partAnim: { fadeOut: 0.3 } }),
            // 魂煙上竄
            part({ particleType: 'PART', part: { kind: 'smoke', radius: 22, color: 'CHAR', roughness: 1, seed: 18 }, count: 2, lifetime: 0.8, delay: HIT + 0.15, size: 22,
                shape: 'CIRCLE', shapeRadius: 10, vz: [60, 110], drag: 0.03, partAnim: { scaleFrom: 0.5, scaleTo: 1.3, fadeIn: 0.15, fadeOut: 0.6, alpha: 0.7 } }),
        ],
    },
};
