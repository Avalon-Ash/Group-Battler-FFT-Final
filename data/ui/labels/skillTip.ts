import type { Skill, SkillStatus, StatusAction } from '../../../types';
import { SKILL_STAT_FIELDS } from './l3';
import { SKILL_EDIT_CC_OPTIONS } from './l4';

/** 技能說明（PLAY 的技能鈕與選主角畫面）：敘述、附帶狀態、數值。全部從技能資料導出，改技能不用另外改字。 */
export interface SkillTip {
    readonly name: string;
    readonly desc: string;
    /** 附帶的狀態，例如「暈眩 1.5 秒」 */
    readonly effects: readonly string[];
    /** 例如「威力 150」「冷卻 7s」；是 0 的不列。威力是負的就是補血，寫成「治療 400」 */
    readonly stats: readonly string[];
}

const STATUS_NAME: ReadonlyMap<string, string> = new Map(SKILL_EDIT_CC_OPTIONS.map((o) => [o.value, String(o.label)]));
const isTiles = (s: SkillStatus): boolean => s === 'KNOCKBACK' || s === 'PULL';

function statusText({ status, duration, force }: StatusAction): string {
    const name = STATUS_NAME.get(status) ?? status;
    if (isTiles(status)) return force ? `${name} ${force} 格` : name;
    if (status === 'SHIELD') return force ? `${name} ${force}` : name;
    return duration ? `${name} ${duration} 秒` : name;
}

/** 直接附帶的狀態，加上陷阱踩到才觸發的（前面標「踩到」）；機率觸發的寫在敘述裡，不混進來 */
export function skillTip(skill: Skill): SkillTip {
    const statuses = [...(skill.onHit ?? []), ...(skill.onEnd ?? [])].filter((a): a is StatusAction => a.action === 'STATUS');
    const traps = (skill.onImpact ?? []).flatMap((a) => a.onEnter ?? []);
    return {
        name: skill.name,
        desc: skill.desc ?? '',
        effects: [...new Set([...statuses.map(statusText), ...traps.map((a) => `踩到：${statusText(a)}`)])],
        stats: [
            ...(skill.power < 0 ? [`治療 ${-skill.power}`] : []),
            ...SKILL_STAT_FIELDS.filter((f) => skill[f.key] > 0).map((f) => `${f.label} ${skill[f.key]}${f.suffix}`),
            ...(skill.type === 'AOE' && skill.aoeRadius ? [`範圍 ${skill.aoeRadius}`] : []),
        ],
    };
}
