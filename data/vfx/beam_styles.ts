// =========================================================================================
// 光束樣式表（SSOT）
// SkillSequences 的 BEAM 動作只能引用這裡的鍵（tests/ReferenceIntegrity.test.ts 檢查）。
// 光束一律畫成可平鋪的光束零件（PartPainter.drawBeam，part kind 'beam'）：樣式決定寬度與邊緣，
// 色階取施法者陣營（可依樣式覆寫）；沒有陣營的後備光束用 NEUTRAL_BEAM_RAMP_ID。
// =========================================================================================

import { Team } from '../../types';
import type { VFXRampId } from './parts/vfxPalette';
import type { BeamEdge } from '../../engine/renderers/vfxparts/PartSpec';

/** 光砲每一招的特徵；外形與節奏的共同參數在 VFX_PARTS.LANCE */
export interface LanceStyle {
    /** 打到目標之後撐多久（秒，含收尾） */
    hold: number;
    /** 纏繞的螺旋 */
    helix?: boolean;
    /** 兩端的法陣盤 */
    seals?: boolean;
    /** 沿路炸開的震波環數 */
    rings?: number;
    /** 打到後往目標身後再貫穿多遠（世界 px） */
    pierce?: number;
    /** 刀光：整條收成中間寬、兩端尖 */
    blade?: boolean;
}

export interface BeamStyleDef {
    /** 起始寬度（canvas 單位）；隨生命週期收窄 */
    width: number;
    /** 兩側滾動虛線（聚能光束）；也讓寬度以 1.5→0.5 收窄（舊版死光曲線） */
    dashedEdges?: boolean;
    /** 光砲（奧義級）：VFX_PARTS.LANCE 的外形與節奏——前緣衝到目標、撐住、收尾流向目標；edge 用 'lance' */
    lance?: LanceStyle;
    /** 光束零件的邊緣樣式 */
    edge: BeamEdge;
    /** 依陣營覆寫色階（未列的陣營用 FACTION_BEAM_RAMP_ID） */
    teamRamp?: Partial<Record<Team, VFXRampId>>;
}

const DEFS = {
    GENERIC_BEAM: { width: 6, edge: 'clean' },
    SLASH_CONNECT: { width: 10, edge: 'clean' },
    DEATH_RAY: { width: 14, dashedEdges: true, edge: 'dashed' },
    /** 光砲：白熱芯＋外鞘＋螺旋＋兩端法陣盤（mb_u5 聚輝光柱） */
    LANCE: { width: 24, lance: { hold: 0.8, helix: true, seals: true }, edge: 'lance' },
    /** 刀光：瞬移斬劃過的一道（wb_u5 光速斬擊） */
    FLASH_CUT: { width: 26, lance: { hold: 0.5, blade: true }, edge: 'lance' },
    /** 閃電束：細而亮 */
    LIGHTNING_BEAM: { width: 5, edge: 'zigzag', teamRamp: { [Team.BLUE]: 'LION_LIGHTNING' } },
    /** 灰燼：貫穿目標的火矛，沿路震波環（rr_u1 灰燼穿心） */
    PIERCE: { width: 15, lance: { hold: 0.55, rings: 4, pierce: 110 }, edge: 'lance', teamRamp: { [Team.RED]: 'ASH_FIRE' } },
    /** 灰燼：短促一槍（rr_u4 血腥獵殺） */
    BLOOD_SHOT: { width: 17, lance: { hold: 0.35, rings: 1, pierce: 60 }, edge: 'lance' },
    /** 灰燼：纏著螺旋的血色死光，撐最久（mr_u2 死亡宣告） */
    BLOOD_LINK: { width: 32, lance: { hold: 0.95, helix: true, seals: true }, edge: 'lance' },
} as const satisfies Record<string, BeamStyleDef>;

/** 光束的陣營色：管身取 ramp.main、最內芯取 ramp.core（獅心＝金白、灰燼＝緋紅） */
export const FACTION_BEAM_RAMP_ID: Record<Team, VFXRampId> = {
    [Team.BLUE]: 'LION_HOLY',
    [Team.RED]: 'ASH_BLOOD',
};
/** 沒有陣營的後備光束（CinematicVFXHandler 找不到序列時）用的中性色階 */
export const NEUTRAL_BEAM_RAMP_ID: VFXRampId = 'STATUS_SLATE';

export type BeamStyleId = keyof typeof DEFS;
export const BEAM_STYLES: Record<BeamStyleId, BeamStyleDef> = DEFS;
