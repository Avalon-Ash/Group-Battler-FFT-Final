import { AUDIO, type AudioTier } from '../../constants';

export type AudioBusType = 'master' | 'music' | 'sfx' | 'ui';

export type SynthId =
    | 'HIT_LIGHT'
    | 'HIT_HEAVY'
    | 'SLASH'
    | 'BOW'
    | 'FIRE'
    | 'ICE'
    | 'HEAL'
    | 'DEATH'
    | 'SPAWN'
    | 'COLLAPSE'
    | 'RUMBLE'
    | 'STUN'
    | 'UI_CLICK'
    | 'UI_HOVER'
    | 'UI_START'
    | 'VICTORY'
    | 'DEFEAT'
    | 'BGM_PAD';

export type CueId =
    | 'KILL_SPREE_1'
    | 'KILL_SPREE_2'
    | 'KILL_SPREE_3'
    | 'KILL_SPREE_4'
    | 'KILL_SPREE_5'
    | 'KILL_SPREE_6'
    | 'KILL_SPREE_7'
    | 'HIT_LIGHT'
    | 'HIT_HEAVY'
    | 'HIT_ARROW'
    | 'CUT_LIGHT'
    | 'CUT_HEAVY'
    | 'BLOCK'
    | 'BLOCK_ARROW'
    | 'SLASH'
    | 'BOW'
    | 'SPELL_CAST'
    | 'MAGIC_FIRE'
    | 'MAGIC_ICE'
    | 'MAGIC_HEAL'
    | 'DEATH'
    | 'DEATH_FEMALE'
    | 'SPAWN'
    | 'COLLAPSE'
    | 'RUMBLE'
    | 'ULT_FIRE'
    | 'ULT_METEOR'
    | 'ULT_ICE'
    | 'ULT_LIGHTNING'
    | 'ULT_HOLY'
    | 'ULT_BLESS'
    | 'ULT_ARCANE'
    | 'ULT_VOID'
    | 'ULT_BLOOD'
    | 'ULT_PACT'
    | 'ULT_POISON'
    | 'ULT_QUAKE'
    | 'ULT_BLADE'
    | 'CHARGE_FIRE'
    | 'CHARGE_METEOR'
    | 'CHARGE_ICE'
    | 'CHARGE_LIGHTNING'
    | 'CHARGE_HOLY'
    | 'CHARGE_ARCANE'
    | 'CHARGE_VOID'
    | 'CHARGE_BLOOD'
    | 'CHARGE_POISON'
    | 'CHARGE_PHYSICAL'
    | 'MAGIC_LIGHTNING'
    | 'MAGIC_HOLY'
    | 'MAGIC_DARK'
    | 'MAGIC_POISON'
    | 'MAGIC_ARCANE'
    | 'WIND'
    | 'SHIELD'
    | 'CAST_DARK'
    | 'IMPACT_GROUND'
    | 'CC_STUN'
    | 'UI_CLICK'
    | 'UI_HOVER'
    | 'UI_START'
    | 'VICTORY'
    | 'DEFEAT';

export interface CueDef {
    files: string[];
    tier: AudioTier;
    throttleMs?: number;
    pitchJitter?: number;
    /** 治療與獻祭仍讓其他聲音退開，但不加落地的低音衝擊。 */
    subImpact?: boolean;
    /** 密集的兵器聲，在至少兩個版本已載入時不連續抽到同一檔。 */
    varyTakes?: boolean;
    /** 檔案缺失或尚未載入時的程序化合成後備；省略則該次靜音 */
    synth?: SynthId;
    /** 互斥群組：同群組同一時間只播一條；rank 較高的打斷正在播的，相同或較低的丟掉 */
    exclusive?: { group: CueExclusiveGroup; rank: number };
}

type CueExclusiveGroup = 'ANNOUNCER';

/** KILL_SPREE 事件的 value（1＝全場首殺，2～7＝擊殺者本場累計擊殺數）→ 播報 Cue */
export const KILL_SPREE_CUE_BY_TIER: Readonly<Partial<Record<number, CueId>>> = {
    1: 'KILL_SPREE_1',
    2: 'KILL_SPREE_2',
    3: 'KILL_SPREE_3',
    4: 'KILL_SPREE_4',
    5: 'KILL_SPREE_5',
    6: 'KILL_SPREE_6',
    7: 'KILL_SPREE_7'
};

/** 累計擊殺播報：First Blood、Killing Spree、Rampage、Dominating、Unstoppable、Godlike、Massacre。沒有合成後備：語音缺檔就靜音 */
function killSpreeCue(tier: number): CueDef {
    return {
        files: [`assets/audio/voice/kill_${tier}.ogg`],
        tier: 'ANNOUNCER',
        exclusive: { group: 'ANNOUNCER', rank: tier }
    };
}

function files(name: string, count: number): string[] {
    return Array.from({ length: count }, (_, i) => `assets/audio/sfx/${name}_${i + 1}.ogg`);
}

function ultCueDef(name: string): CueDef {
    return { files: files(`ult_${name}`, 2), tier: 'LEAD', throttleMs: 0, pitchJitter: 0.04, synth: 'HIT_HEAVY' };
}

/** 奧義蓄力：1.45 秒往上爬，最高點貼著落地，所以音高不抖（抖了長度會變） */
// 檔案尚未載入時，用 FIRE 的氣流代替 HEAL 的琶音。
function chargeCueDef(name: string): CueDef {
    return { files: [`assets/audio/sfx/charge_${name}.ogg`], tier: 'MID', throttleMs: 100, pitchJitter: 0, synth: 'FIRE' };
}

function smallCueDef(name: string, count: number, synth: SynthId): CueDef {
    return { files: files(name, count), tier: 'MID', throttleMs: 90, pitchJitter: AUDIO.PITCH_JITTER, synth };
}

/**
 * 音訊 Cue 表 SSOT
 */
export const CUE_TABLE: Record<CueId, CueDef> = {
    KILL_SPREE_1: killSpreeCue(1),
    KILL_SPREE_2: killSpreeCue(2),
    KILL_SPREE_3: killSpreeCue(3),
    KILL_SPREE_4: killSpreeCue(4),
    KILL_SPREE_5: killSpreeCue(5),
    KILL_SPREE_6: killSpreeCue(6),
    KILL_SPREE_7: killSpreeCue(7),
    HIT_LIGHT: {
        varyTakes: true,
        files: [
            'assets/audio/sfx/hit_light_1.ogg',
            'assets/audio/sfx/hit_light_2.ogg',
            'assets/audio/sfx/hit_light_3.ogg',
            'assets/audio/sfx/hit_light_4.ogg'
        ],
        tier: 'LIGHT',
        throttleMs: AUDIO.CUE_THROTTLE_MS,
        pitchJitter: AUDIO.PITCH_JITTER,
        synth: 'HIT_LIGHT'
    },
    HIT_HEAVY: {
        varyTakes: true,
        files: [
            'assets/audio/sfx/hit_heavy_1.ogg',
            'assets/audio/sfx/hit_heavy_2.ogg',
            'assets/audio/sfx/hit_heavy_3.ogg',
            'assets/audio/sfx/hit_heavy_4.ogg'
        ],
        tier: 'HEAVY',
        throttleMs: 60,
        pitchJitter: AUDIO.PITCH_JITTER,
        synth: 'HIT_HEAVY'
    },
    // 劍與斧砍中：切開的那一下在前面，重量墊在後面（tools/assets/audio/build_sfx.py 的 cut）
    CUT_LIGHT: { varyTakes: true, files: files('cut_light', 4), tier: 'LIGHT', throttleMs: AUDIO.CUE_THROTTLE_MS, pitchJitter: AUDIO.PITCH_JITTER, synth: 'SLASH' },
    CUT_HEAVY: { varyTakes: true, files: files('cut_heavy', 4), tier: 'HEAVY', throttleMs: 60, pitchJitter: AUDIO.PITCH_JITTER, synth: 'SLASH' },
    HIT_ARROW: { varyTakes: true, files: files('hit_arrow', 3), tier: 'LIGHT', throttleMs: AUDIO.CUE_THROTTLE_MS, pitchJitter: AUDIO.PITCH_JITTER, synth: 'HIT_LIGHT' },
    // 打在坦克的木盾上：低沉的悶響，沒有金屬餘音
    BLOCK: { varyTakes: true, files: files('block', 4), tier: 'LIGHT', throttleMs: AUDIO.CUE_THROTTLE_MS, pitchJitter: AUDIO.PITCH_JITTER, synth: 'HIT_HEAVY' },
    BLOCK_ARROW: { varyTakes: true, files: files('block_arrow', 3), tier: 'LIGHT', throttleMs: AUDIO.CUE_THROTTLE_MS, pitchJitter: AUDIO.PITCH_JITTER, synth: 'HIT_LIGHT' },
    SLASH: {
        varyTakes: true,
        files: [
            'assets/audio/sfx/slash_1.ogg',
            'assets/audio/sfx/slash_2.ogg',
            'assets/audio/sfx/slash_3.ogg',
            'assets/audio/sfx/slash_4.ogg'
        ],
        tier: 'MID',
        throttleMs: 70,
        pitchJitter: AUDIO.PITCH_JITTER,
        synth: 'SLASH'
    },
    BOW: {
        varyTakes: true,
        files: [
            'assets/audio/sfx/bow_1.ogg',
            'assets/audio/sfx/bow_2.ogg',
            'assets/audio/sfx/bow_3.ogg'
        ],
        tier: 'LIGHT',
        throttleMs: 80,
        pitchJitter: AUDIO.PITCH_JITTER,
        synth: 'BOW'
    },
    SPELL_CAST: {
        files: [
            'assets/audio/sfx/spell_cast_1.ogg',
            'assets/audio/sfx/spell_cast_2.ogg',
            'assets/audio/sfx/spell_cast_3.ogg'
        ],
        tier: 'MID',
        throttleMs: 100,
        pitchJitter: AUDIO.PITCH_JITTER,
        synth: 'FIRE'
    },
    MAGIC_FIRE: {
        files: [
            'assets/audio/sfx/magic_fire_1.ogg',
            'assets/audio/sfx/magic_fire_2.ogg',
            'assets/audio/sfx/magic_fire_3.ogg'
        ],
        tier: 'MID',
        throttleMs: 90,
        pitchJitter: AUDIO.PITCH_JITTER,
        synth: 'FIRE'
    },
    MAGIC_ICE: {
        files: [
            'assets/audio/sfx/magic_ice_1.ogg',
            'assets/audio/sfx/magic_ice_2.ogg',
            'assets/audio/sfx/magic_ice_3.ogg'
        ],
        tier: 'MID',
        throttleMs: 90,
        pitchJitter: AUDIO.PITCH_JITTER,
        synth: 'HIT_LIGHT'
    },
    MAGIC_HEAL: {
        files: [
            'assets/audio/sfx/magic_heal_1.ogg',
            'assets/audio/sfx/magic_heal_2.ogg',
            'assets/audio/sfx/magic_heal_3.ogg'
        ],
        tier: 'LIGHT',
        throttleMs: 120,
        pitchJitter: AUDIO.PITCH_JITTER,
        synth: 'FIRE'
    },
    DEATH: {
        files: [
            'assets/audio/sfx/death_1.ogg',
            'assets/audio/sfx/death_2.ogg',
            'assets/audio/sfx/death_3.ogg'
        ],
        tier: 'HEAVY',
        throttleMs: 100,
        pitchJitter: AUDIO.PITCH_JITTER,
        synth: 'DEATH'
    },
    DEATH_FEMALE: { // 女性體型（resolveBodyType）的死亡聲
        files: [
            'assets/audio/sfx/death_f_1.ogg',
            'assets/audio/sfx/death_f_2.ogg',
            'assets/audio/sfx/death_f_3.ogg'
        ],
        tier: 'HEAVY',
        throttleMs: 100,
        pitchJitter: AUDIO.PITCH_JITTER,
        synth: 'DEATH'
    },
    SPAWN: {
        files: [
            'assets/audio/sfx/spawn_1.ogg',
            'assets/audio/sfx/spawn_2.ogg',
            'assets/audio/sfx/spawn_3.ogg'
        ],
        tier: 'MID',
        throttleMs: 100,
        pitchJitter: AUDIO.PITCH_JITTER,
        synth: 'FIRE'
    },
    COLLAPSE: {
        files: [
            'assets/audio/sfx/collapse_1.ogg',
            'assets/audio/sfx/collapse_2.ogg',
            'assets/audio/sfx/collapse_3.ogg'
        ],
        tier: 'HEAVY',
        throttleMs: 150,
        pitchJitter: AUDIO.PITCH_JITTER,
        synth: 'COLLAPSE'
    },
    RUMBLE: {
        files: [
            'assets/audio/sfx/rumble_1.ogg',
            'assets/audio/sfx/rumble_2.ogg',
            'assets/audio/sfx/rumble_3.ogg'
        ],
        tier: 'HEAVY',
        throttleMs: 200,
        pitchJitter: 0.04,
        synth: 'RUMBLE'
    },
    // 落地和餘韻在同一個檔：分開播的話，餘韻會被自己這一下的讓位壓掉
    ULT_FIRE: ultCueDef('fire'),
    ULT_METEOR: ultCueDef('meteor'),
    ULT_ICE: ultCueDef('ice'),
    ULT_LIGHTNING: ultCueDef('lightning'),
    ULT_HOLY: ultCueDef('holy'),
    ULT_BLESS: { ...ultCueDef('bless'), subImpact: false, synth: 'FIRE' },
    ULT_ARCANE: ultCueDef('arcane'),
    ULT_VOID: ultCueDef('void'),
    ULT_BLOOD: ultCueDef('blood'),
    ULT_PACT: { ...ultCueDef('pact'), subImpact: false, synth: 'FIRE' },
    ULT_POISON: ultCueDef('poison'),
    ULT_QUAKE: ultCueDef('quake'),
    // 第一檔八刀、第二檔八箭，固定速率讓第八段貼齊 0.35 秒。
    ULT_BLADE: { ...ultCueDef('blade'), pitchJitter: 0, throttleMs: 500 },
    CHARGE_FIRE: chargeCueDef('fire'),
    CHARGE_METEOR: chargeCueDef('meteor'),
    CHARGE_ICE: chargeCueDef('ice'),
    CHARGE_LIGHTNING: chargeCueDef('lightning'),
    CHARGE_HOLY: chargeCueDef('holy'),
    CHARGE_ARCANE: chargeCueDef('arcane'),
    CHARGE_VOID: chargeCueDef('void'),
    CHARGE_BLOOD: chargeCueDef('blood'),
    CHARGE_POISON: chargeCueDef('poison'),
    CHARGE_PHYSICAL: chargeCueDef('physical'),
    MAGIC_LIGHTNING: smallCueDef('magic_lightning', 3, 'HIT_HEAVY'),
    MAGIC_HOLY: smallCueDef('magic_holy', 3, 'FIRE'),
    MAGIC_DARK: smallCueDef('magic_dark', 3, 'FIRE'),
    MAGIC_POISON: smallCueDef('magic_poison', 3, 'FIRE'),
    MAGIC_ARCANE: smallCueDef('magic_arcane', 3, 'FIRE'),
    WIND: smallCueDef('wind', 3, 'SLASH'),
    SHIELD: { ...smallCueDef('shield', 3, 'HIT_HEAVY'), varyTakes: true },
    CAST_DARK: smallCueDef('cast_dark', 2, 'FIRE'),
    IMPACT_GROUND: {
        files: [
            'assets/audio/sfx/impact_ground_1.ogg',
            'assets/audio/sfx/impact_ground_2.ogg',
            'assets/audio/sfx/impact_ground_3.ogg'
        ],
        tier: 'HEAVY',
        throttleMs: 120,
        pitchJitter: AUDIO.PITCH_JITTER,
        synth: 'COLLAPSE'
    },
    CC_STUN: {
        files: [
            'assets/audio/sfx/cc_stun_1.ogg',
            'assets/audio/sfx/cc_stun_2.ogg',
            'assets/audio/sfx/cc_stun_3.ogg'
        ],
        tier: 'MID',
        throttleMs: 100,
        pitchJitter: AUDIO.PITCH_JITTER,
        synth: 'HIT_HEAVY'
    },
    UI_CLICK: {
        files: [
            'assets/audio/sfx/ui_click_1.ogg',
            'assets/audio/sfx/ui_click_2.ogg',
            'assets/audio/sfx/ui_click_3.ogg'
        ],
        tier: 'UI_CLICK',
        throttleMs: 40,
        pitchJitter: 0.04,
        synth: 'UI_CLICK'
    },
    UI_HOVER: {
        files: [
            'assets/audio/sfx/ui_hover_1.ogg',
            'assets/audio/sfx/ui_hover_2.ogg',
            'assets/audio/sfx/ui_hover_3.ogg'
        ],
        tier: 'UI_HOVER',
        throttleMs: 50,
        pitchJitter: 0.02,
        synth: 'UI_HOVER'
    },
    UI_START: {
        files: [
            'assets/audio/sfx/ui_start_1.ogg',
            'assets/audio/sfx/ui_start_2.ogg'
        ],
        tier: 'UI_START',
        throttleMs: 300,
        pitchJitter: 0.02,
        synth: 'UI_START'
    },
    VICTORY: {
        files: [
            'assets/audio/sfx/victory_1.ogg'
        ],
        tier: 'VICTORY',
        throttleMs: 500,
        pitchJitter: 0.0,
        synth: 'VICTORY'
    },
    DEFEAT: {
        files: [
            'assets/audio/sfx/defeat_1.ogg',
            'assets/audio/sfx/defeat_2.ogg'
        ],
        tier: 'DEFEAT',
        throttleMs: 500,
        pitchJitter: 0.0,
        synth: 'DEFEAT'
    }
};

