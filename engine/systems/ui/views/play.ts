// ╔══════════════════════════════════════════════════════════╗
// ║  play — PLAY 模式給 UI 的投影（選主角畫面）                ║
// ║  職責：某個職業的主角四個技能槽各有哪些技能可選；戰鬥 HUD   ║
// ║        的技能列（selectHeroBar）。（勝負判斷                 ║
// ║        在 session.ts 的 playOutcome，避免把標籤表拉進進入點）。║
// ║  上游：components/ui/play/PlaySetup.tsx（P4，docs/plans/   ║
// ║        play-mode.md）。                                     ║
// ║  [ARCH] 能帶哪些技能只看 SkillQueries.roleSkills（和生成   ║
// ║  單位同一個判斷）。                                         ║
// ╚══════════════════════════════════════════════════════════╝

export { PLAY_DEFAULT_TEAM } from '../../match/Deployment';
import type { BodyTypeId, CastTargeting, Role, Skill, Team } from '../../../../types';
import type { GameEngine } from '../../../game';
import { activationBlock, playerCastRefusal, type ActivationBlock } from '../../combat/SkillStateMachine';
import { roleSkills, skillTeams, targetModeOf } from '../../../core/SkillQueries';
import { isCastTarget, nearestCastTarget } from '../castTargeting';
import { SKILL_SLOT_TAGS } from '../../../../data/ui/labels/l3';
import { resolveBodyType } from '../../../../data/units/appearance/bodyTypes';
import { skillTip, type SkillTip } from '../../../../data/ui/labels/skillTip';

export interface PlayLoadoutSlot {
    readonly slot: number;
    readonly tag: Skill['tag'];
    readonly skills: readonly (Pick<Skill, 'id' | 'name' | 'visual' | 'color'> & { readonly tip: SkillTip })[];
}

/** 主角這個陣營、這個職業每一槽可選的技能（依 SKILL_SLOT_TAGS 的槽位順序；資料庫順序）。 */
export function playLoadoutOptions(db: readonly Skill[], role: Role, team: Team): readonly PlayLoadoutSlot[] {
    const own = roleSkills(db, role, team);
    return SKILL_SLOT_TAGS.map((tag, slot) => ({
        slot,
        tag,
        skills: own.filter((s) => s.tag === tag).map((s) => ({ id: s.id, name: s.name, visual: s.visual, color: s.color, tip: skillTip(s) })),
    }));
}


/** PLAY 戰鬥 HUD（P5）的一個技能槽 */
export interface HeroSkillSlotView {
    readonly slot: number;
    /** 技能 id（技能鈕縮寫 skillShortLabel 的例外表用它查） */
    readonly skillId: string;
    readonly name: string;
    readonly tag: Skill['tag'];
    /** 技能說明：滑過技能鈕、瞄準中顯示 */
    readonly tip: SkillTip;
    /** 選目標方式（SkillQueries.targetModeOf） */
    readonly mode: CastTargeting['mode'];
    /** 對誰有效（SkillQueries.skillTeams）：HUD 的對象標記讀它 */
    readonly teams: CastTargeting['teams'];
    /** 現在放不放得出來；不能放時的原因（SkillStateMachine.activationBlock，和 AI 同一個判斷） */
    readonly block: ActivationBlock | null;
    /** 按了會被拒收的原因（SkillStateMachine.playerCastRefusal，和 ORDER_CAST 驗證同一個判斷，ADR 0026）；技能鈕依它變暗與提示 */
    readonly refusal: 'COOLDOWN' | 'MANA' | null;
    /** 現在按下去打不打得到：SELF 與可點地面的招一律 true；只能對單位的招：主角自己是合法目標就算打得到，否則看最近的合法目標在不在射程內（castTargeting.nearestCastTarget）。技能鈕依它亮或暗（使用者 2026-12-15） */
    readonly targetInRange: boolean;
    /** 冷卻剩幾成（0＝好了、1＝剛放） */
    readonly cooldownFrac: number;
    /** 冷卻還剩幾秒（無條件進位；0＝好了） */
    readonly cooldownSec: number;
    /** 施放要多少魔力 */
    readonly cost: number;
    /** 還差多少魔力（0＝夠） */
    readonly manaShort: number;
    /** 技能圖示（SkillIcon 讀這兩個；HUD 技能鈕只放圖示，名稱放提示） */
    readonly visual: Skill['visual'];
    readonly color: string;
}

/** PLAY 戰鬥 HUD 的投影：主角的技能槽、血量魔力、瞄準中的槽、是否在跑。不在 PLAY 是 null。 */
export interface HeroBarView {
    readonly heroId: string;
    readonly alive: boolean;
    /** 頭像用 */
    readonly role: Role;
    readonly team: Team;
    readonly bodyType: BodyTypeId;
    /** 整數；活著至少是 1 */
    readonly hp: number;
    readonly maxHp: number;
    readonly mp: number;
    readonly maxMp: number;
    readonly slots: readonly HeroSkillSlotView[];
    readonly aimSlot: number | null;
    readonly isRunning: boolean;
    readonly timeScale: number;
}

/** 使用者自己調的鏡頭縮放；還由導播控制（沒調過、剛重置）是 null。PlayHUD 用它記住與還原縮放 */
export const selectManualZoom = (engine: GameEngine): number | null => engine.renderer?.camera?.getManualZoom() ?? null;

/** 數值變化小於這個量就當沒變（HUD 不用每個 tick 重繪；冷卻條的解析度） */
const BAR_RESOLUTION = 0.02;
const quantize = (x: number) => Math.round(x / BAR_RESOLUTION) * BAR_RESOLUTION;
const heroBarCache = new WeakMap<GameEngine, { key: string; view: HeroBarView }>();

export function selectHeroBar(engine: GameEngine): HeroBarView | null {
    const heroId = engine.matchFlow?.isPlay ? engine.matchFlow.playHeroId : null;
    const hero = heroId ? engine.agents.find((a) => a.id === heroId) : undefined;
    if (!hero) return null;
    const alive = hero.hp > 0;
    const slots: HeroSkillSlotView[] = [];
    hero.skillIds.forEach((id, slot) => {
        const skill = id ? engine.skillDB.find((s) => s.id === id) : undefined;
        // 普攻不給按鈕：攻擊靠點敵人（ORDER_ATTACK 走過去打）與沒指令時的反擊（使用者 2026-12-16，MOBA 式）
        if (!skill || skill.tag === 'BASIC') return;
        // 開戰前 skills 還是空的：activationBlock 讀 skills，開戰後才有意義
        const block = engine.battleStarted ? activationBlock(hero, slot) : null;
        const refusal = engine.battleStarted ? playerCastRefusal(hero, slot) : null;
        const mode = targetModeOf(skill);
        const targetInRange = mode !== 'UNIT' || isCastTarget(engine, hero, slot, hero) || nearestCastTarget(engine, hero, slot)?.inRange === true;
        const cooldown = Math.max(0, hero.curCDs[slot] || 0);
        const cooldownFrac = skill.cd > 0 ? quantize(Math.min(1, cooldown / skill.cd)) : 0;
        slots.push({ slot, skillId: skill.id, name: skill.name, tag: skill.tag, tip: skillTip(skill), mode, teams: skillTeams(skill), block, refusal, targetInRange, cooldownFrac, cooldownSec: Math.ceil(cooldown), cost: skill.cost, manaShort: Math.max(0, Math.ceil(skill.cost - hero.mp)), visual: skill.visual, color: skill.color });
    });
    const aim = engine.state.aim;
    const view: HeroBarView = {
        heroId: hero.id,
        alive,
        role: hero.role,
        team: hero.team,
        bodyType: resolveBodyType(hero),
        hp: Math.ceil(Math.max(0, hero.hp)),
        maxHp: Math.round(hero.maxHp),
        mp: Math.floor(Math.max(0, hero.mp)),
        maxMp: Math.round(hero.maxMp),
        slots,
        aimSlot: aim && aim.agentId === hero.id ? aim.slot : null,
        isRunning: engine.isRunning,
        timeScale: engine.state.time.targetTimeScale,
    };
    const key = JSON.stringify(view);
    const prev = heroBarCache.get(engine);
    if (prev && prev.key === key) return prev.view;
    heroBarCache.set(engine, { key, view });
    return view;
}
