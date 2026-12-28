// ╔══════════════════════════════════════════════════════════╗
// ║  skillCues — 一招該配哪個聲音                             ║
// ║  職責：從技能資料（元素、對誰有效）推出落地、蓄力、小招與  ║
// ║  狀態的 Cue；例外只寫在 ULT_OWN                            ║
// ║  上游：AudioSystem。[ARCH] 純函式，不碰引擎狀態            ║
// ╚══════════════════════════════════════════════════════════╝
import type { CueId } from '../../../data/audio/cues';
import { DEFAULT_SKILL_DB } from '../../../skillDatabase';
import { EFFECT_DEFS } from '../../../data/status/effect_defs';
import { Role, type EffectKind, type GameEvent, type Skill, type SpatialHazard } from '../../../types';

type Element = NonNullable<Skill['element']>;
/** ult：奧義落地；charge：奧義詠唱；cast：小招起手與出手；small：小招炸開、命中範圍與狀態 */
interface ElementCues { ult: CueId; charge: CueId; cast?: CueId; small: CueId }

const ELEMENT_CUES: Readonly<Record<Element, ElementCues>> = {
    PHYSICAL:  { ult: 'ULT_QUAKE',     charge: 'CHARGE_PHYSICAL',                      small: 'IMPACT_GROUND' },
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

/** 物理小招起手沒有聲音：刀的破風在揮下去那一刻（BLADE_SWUNG），弓在放箭時 */
export function castCue(skill: Partial<Skill> | undefined): CueId | undefined {
    const cues = ELEMENT_CUES[elementOf(skill)];
    return skill?.tag === 'ULT' ? ULT_OWN[skill.id ?? '']?.charge ?? cues.charge : cues.cast;
}

/** 出手只有氣流或弓弦，爆炸留到打中那一刻（hitCues） */
export function projectileCue(skill: Partial<Skill> | undefined): CueId {
    const element = elementOf(skill);
    return skill?.role === 'RANGER' ? 'BOW' : ELEMENT_CUES[element].cast ?? 'SLASH';
}

interface HitCues { light: CueId; heavy: CueId }
const BLUNT_HIT: HitCues = { light: 'HIT_LIGHT', heavy: 'HIT_HEAVY' };
const BLADE_HIT: HitCues = { light: 'CUT_LIGHT', heavy: 'CUT_HEAVY' };
const HIT_CUES: Readonly<Partial<Record<Role, HitCues>>> = {
    [Role.TANK]: BLADE_HIT, [Role.WARRIOR]: BLADE_HIT, [Role.RANGER]: { light: 'HIT_ARROW', heavy: 'HIT_ARROW' },
};

type HitBy = Pick<Partial<Skill>, 'role' | 'tag' | 'element'>;

/** 打中時會炸開的：法師與牧師的元素招，加上弓手的主動技（爆彈與法球） */
export function isSpell({ role, tag, element = 'PHYSICAL' }: HitBy): boolean {
    return element !== 'PHYSICAL' && (role === 'MAGE' || role === 'SUPPORT' || (role === 'RANGER' && tag === 'ACTIVE'));
}

const BLOCK_CUES: Readonly<Partial<Record<Role, CueId>>> = { [Role.TANK]: 'BLOCK', [Role.WARRIOR]: 'BLOCK', [Role.RANGER]: 'BLOCK_ARROW' };

/**
 * 受擊照打人的那一隻手上拿什麼：劍與斧是切開，箭是釘進去，法術是那個元素炸開，撞擊是鈍的。看職業不看招名（盾擊、頭槌畫面上也是揮刀）。
 * 打在盾上換成盾的聲音；法術炸在盾上和炸在身上一樣。
 */
export function hitCues(by: HitBy, blocked = false): HitCues {
    const { role } = by;
    if (isSpell(by)) { const { small } = ELEMENT_CUES[elementOf(by)]; return { light: small, heavy: small }; }
    const onShield = blocked && role && BLOCK_CUES[role];
    if (onShield) return { light: onShield, heavy: onShield };
    return (role && HIT_CUES[role]) ?? BLUNT_HIT;
}

/** 跟著別的聲音一起跳的數字，自己不出聲：格擋（聲音跟著同一擊的扣血或吸收）、閃避（揮刀已經聽得到）、反傷、反噬、燃魔 */
const QUIET_NUMBERS: ReadonlySet<string> = new Set(['MISS', 'BLOCK', '反傷', 'RECOIL', 'BURN']);

/** 這次扣血有沒有東西真的打到身上。中毒、著火、踩在危險區只是跳血，不出受擊聲 */
export function isStruck(event: GameEvent): boolean {
    return !event.periodicKind && !QUIET_NUMBERS.has(event.text ?? '');
}

/** 小招的範圍命中；奧義的落地聲由 CAMERA_IMPACT 播，這裡不重複 */
export function areaCue(skill: Partial<Skill> | undefined): CueId | undefined {
    return skill?.tag === 'ULT' ? undefined : ELEMENT_CUES[elementOf(skill)].small;
}

export function hazardCue(kind: SpatialHazard['type'] | undefined): CueId {
    return HAZARD_CUES[kind ?? 'GENERIC'];
}

/** 新套上的才出聲：免疫、延長與刷新不響。物理招附帶的緩速、定身不另外出聲：這些招都會打到人，受擊聲就是它 */
export function statusCue(event: GameEvent): CueId | undefined {
    if (event.grantedAmount !== undefined) return 'SHIELD';
    if (event.statusResult === 'IMMUNE') return undefined;
    if (!event.effectKind) return 'WIND';                       // 突進、瞬移、推開、拉近
    if (!event.statusNew) return undefined;
    const element = elementOf((event.skillId ? byId.get(event.skillId) : undefined) ?? { element: event.element });
    return STATUS_CUES[event.effectKind] ?? (element === 'PHYSICAL' ? undefined : ELEMENT_CUES[element].small);
}
