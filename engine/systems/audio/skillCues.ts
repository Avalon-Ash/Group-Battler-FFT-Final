// ╔══════════════════════════════════════════════════════════╗
// ║  skillCues — 一招該配哪個聲音                             ║
// ║  職責：從技能資料（元素、對誰有效）推出落地、蓄力、小招與  ║
// ║  狀態的 Cue；例外只寫在 ULT_OWN                            ║
// ║  上游：AudioSystem。[ARCH] 純函式，不碰引擎狀態            ║
// ╚══════════════════════════════════════════════════════════╝
import type { CueId } from '../../../data/audio/cues';
import { DEFAULT_SKILL_DB } from '../../../skillDatabase';
import { EFFECT_DEFS } from '../../../data/status/effect_defs';
import type { EffectKind, GameEvent, Skill, SpatialHazard } from '../../../types';

type Element = NonNullable<Skill['element']>;
/** ult：奧義落地；charge：奧義詠唱；cast：小招起手；small：小招出手、命中範圍與狀態 */
interface ElementCues { ult: CueId; charge: CueId; cast: CueId; small: CueId }

const ELEMENT_CUES: Readonly<Record<Element, ElementCues>> = {
    PHYSICAL:  { ult: 'ULT_QUAKE',     charge: 'CHARGE_PHYSICAL',  cast: 'SLASH',      small: 'IMPACT_GROUND' },
    FIRE:      { ult: 'ULT_FIRE',      charge: 'CHARGE_FIRE',      cast: 'SPELL_CAST', small: 'MAGIC_FIRE' },
    ICE:       { ult: 'ULT_ICE',       charge: 'CHARGE_ICE',       cast: 'SPELL_CAST', small: 'MAGIC_ICE' },
    LIGHTNING: { ult: 'ULT_LIGHTNING', charge: 'CHARGE_LIGHTNING', cast: 'SPELL_CAST', small: 'MAGIC_LIGHTNING' },
    HOLY:      { ult: 'ULT_HOLY',      charge: 'CHARGE_HOLY',      cast: 'SPELL_CAST', small: 'MAGIC_HOLY' },
    ARCANE:    { ult: 'ULT_ARCANE',    charge: 'CHARGE_ARCANE',    cast: 'SPELL_CAST', small: 'MAGIC_ARCANE' },
    VOID:      { ult: 'ULT_VOID',      charge: 'CHARGE_VOID',      cast: 'CAST_DARK',  small: 'MAGIC_DARK' },
    BLOOD:     { ult: 'ULT_BLOOD',     charge: 'CHARGE_BLOOD',     cast: 'CAST_DARK',  small: 'MAGIC_DARK' },
    POISON:    { ult: 'ULT_POISON',    charge: 'CHARGE_POISON',    cast: 'CAST_DARK',  small: 'MAGIC_POISON' },
};

const DARK: ReadonlySet<Element> = new Set<Element>(['VOID', 'BLOOD', 'POISON']);

/** 元素推不出來的：隕石比一般的火重得多；兩招連砍連射的節奏就是聲音本身 */
const ULT_OWN: Readonly<Partial<Record<string, { cue: CueId; charge?: CueId; variant?: number }>>> = {
    mr_u1: { cue: 'ULT_METEOR', charge: 'CHARGE_METEOR' },
    wb_u4: { cue: 'ULT_BLADE', variant: 0 },
    rb_u5: { cue: 'ULT_BLADE', variant: 1 },
};

export function ultVariant(skillId: string | undefined): number | undefined {
    return skillId ? ULT_OWN[skillId]?.variant : undefined;
}

const HAZARD_CUES: Readonly<Record<SpatialHazard['type'], CueId>> = {
    POISON: 'MAGIC_POISON', FIRE: 'MAGIC_FIRE', ICE: 'MAGIC_ICE', GRAVITY: 'MAGIC_DARK', GENERIC: 'MAGIC_ARCANE',
};

/** 沒列的狀態（緩速、定身、流血、沉默…）聽起來像施加它的那個元素 */
const STATUS_CUES: Readonly<Partial<Record<EffectKind, CueId>>> = {
    STUN: 'CC_STUN', TAUNT: 'CC_STUN', BLIND: 'CC_STUN', POLYMORPH: 'CC_STUN',
    INVINCIBLE: 'SHIELD', REFLECT: 'SHIELD', HASTE: 'WIND', HOT: 'MAGIC_HEAL',
};

const byId = new Map(DEFAULT_SKILL_DB.map(s => [s.id, s]));

/** 坦克、牧師、戰士的小招裡，「雷」只是藍方的科技色（聖盾投影、靈泉湧流、聖鎖牽引），聽起來要是聖光 */
function elementOf(skill: Partial<Skill> | undefined): Element {
    const element = skill?.element ?? 'PHYSICAL';
    const realThunder = skill?.tag === 'ULT' || skill?.role === 'MAGE' || skill?.role === 'RANGER';
    return element === 'LIGHTNING' && !realThunder ? 'HOLY' : element;
}

/** 不傷人、給友軍好處的（治療、護盾、強化）；威力 0 的恐懼、放逐、時停不算 */
function helps(skill: Skill): boolean {
    if (skill.power !== 0) return skill.power < 0;
    return [...(skill.onImpact ?? []), ...(skill.onHit ?? []), ...(skill.onEnd ?? [])].some(a => a.action === 'STATUS' &&
        (a.status === 'SHIELD' || (a.status in EFFECT_DEFS && EFFECT_DEFS[a.status as EffectKind].polarity === 'BUFF')));
}

export function ultCue(skillId: string | undefined): CueId {
    const skill = skillId ? byId.get(skillId) : undefined;
    if (!skill) return ELEMENT_CUES.PHYSICAL.ult;
    const own = ULT_OWN[skill.id];
    if (own) return own.cue;
    const element = elementOf(skill);
    if (helps(skill)) return DARK.has(element) ? 'ULT_PACT' : 'ULT_BLESS';
    return ELEMENT_CUES[element].ult;
}

export function castCue(skill: Partial<Skill> | undefined): CueId {
    const cues = ELEMENT_CUES[elementOf(skill)];
    return skill?.tag === 'ULT' ? ULT_OWN[skill.id ?? '']?.charge ?? cues.charge : cues.cast;
}

export function projectileCue(skill: Partial<Skill> | undefined): CueId {
    const element = elementOf(skill);
    if (skill?.role === 'RANGER' && (skill.tag === 'BASIC' || element === 'PHYSICAL')) return 'BOW';
    return element === 'PHYSICAL' ? 'SLASH' : ELEMENT_CUES[element].small;
}

/** 小招的範圍命中；奧義的落地聲由 CAMERA_IMPACT 播，這裡不重複 */
export function areaCue(skill: Partial<Skill> | undefined): CueId | undefined {
    return skill?.tag === 'ULT' ? undefined : ELEMENT_CUES[elementOf(skill)].small;
}

export function hazardCue(kind: SpatialHazard['type'] | undefined): CueId {
    return HAZARD_CUES[kind ?? 'GENERIC'];
}

/** 新套上的才出聲：免疫、延長與刷新不響 */
export function statusCue(event: GameEvent): CueId | undefined {
    if (event.grantedAmount !== undefined) return 'SHIELD';
    if (event.statusResult === 'IMMUNE') return undefined;
    if (!event.effectKind) return 'WIND';                       // 突進、瞬移、推開、拉近
    if (!event.statusNew) return undefined;
    const element = elementOf((event.skillId ? byId.get(event.skillId) : undefined) ?? { element: event.element });
    return STATUS_CUES[event.effectKind] ?? (element === 'PHYSICAL' ? 'SLASH' : ELEMENT_CUES[element].small);
}
