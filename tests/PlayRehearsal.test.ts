import { describe, it, expect } from 'vitest';
import { GameEngine } from '../engine/game';
import { Role, Team } from '../types';
import type { GameEvent, Skill } from '../types';
import { GAME_LOOP_PARAM } from '../constants';
import { roleSkills } from '../engine/core/SkillQueries';
import {
    enterRehearsalArena,
    exitRehearsalArena,
    isSupportiveSkill,
    startRehearsalCast,
    stageIdleHero,
} from '../engine/systems/match/PlayRehearsal';
import {
    createRehearsalCamera,
    isRehearsalCastFinished,
} from '../engine/presentation/RehearsalDirector';
import { VisualMath } from '../engine/math/VisualMath';
import { effectiveViewport } from '../engine/presentation/ViewInsets';
import { AudioSystem } from '../engine/systems/audio/AudioSystem';
import { AudioEngine } from '../engine/audio/AudioEngine';
import { engineAudioField } from '../engine/systems/audio/audioField';

const DT = 1 / GAME_LOOP_PARAM.SIM_HZ;
const ROLES: readonly Role[] = [Role.TANK, Role.WARRIOR, Role.RANGER, Role.MAGE, Role.SUPPORT];
const TEAMS: readonly Team[] = [Team.BLUE, Team.RED];

function stepUntil(engine: GameEngine, maxSec: number, stop?: () => boolean): GameEvent[] {
    const seen: GameEvent[] = [];
    const onEvt = (evt: GameEvent) => seen.push(evt);
    engine.bus.on('GAME_EVENT', onEvt);
    try {
        const steps = Math.ceil(maxSec * GAME_LOOP_PARAM.SIM_HZ);
        for (let i = 0; i < steps && engine.isRunning; i++) {
            engine.tick(DT);
            if (stop?.()) break;
        }
    } finally {
        engine.bus.off('GAME_EVENT', onEvt);
    }
    return seen;
}

describe('PlayRehearsal', () => {
    it('does not judge victory, shrink zones, announce kills, log combat, or record replays', () => {
        const engine = new GameEngine({ audio: false });
        let gameOverCount = 0;
        engine.bus.on('GAME_OVER', () => { gameOverCount++; });

        enterRehearsalArena(engine, Role.MAGE, Team.BLUE, 'FEMALE');
        const mapSizeBefore = engine.map.mapKeys.size;
        const ult = roleSkills(engine.skillDB, Role.MAGE, Team.BLUE).find((s) => s.id === 'mb_u1')!;
        const cast = startRehearsalCast(engine, Role.MAGE, Team.BLUE, 'FEMALE', ult)!;
        expect(cast).not.toBeNull();

        // 跑超過預設縮圈間隔（10s），確認縮圈、勝負、播報、戰績、回放全部不觸發
        const events = stepUntil(engine, 12);
        expect(engine.isRehearsal).toBe(true);
        expect(engine.isRunning).toBe(true);
        expect(engine.state.victory.isFinishing).toBe(false);
        expect(engine.state.victory.winningTeam).toBeNull();
        expect(gameOverCount).toBe(0);
        expect(engine.zones.currentShrinkLevel).toBe(0);
        expect(engine.map.mapKeys.size).toBe(mapSizeBefore);
        expect(engine.state.isLastStand).toBe(false);
        expect(engine.logs.length).toBe(0);
        expect(engine.commands.matchStart).toBeNull();
        expect(engine.commands.log.length).toBe(0);
        expect(events.some((e) => e.type === 'KILL_STREAK' || e.type === 'KILL_SPREE')).toBe(false);

        // 木樁不還手且不死光，主角未遭木樁攻擊扣血
        const hero = engine.agents.find((a) => a.id === cast.heroId)!;
        expect(hero.hp).toBe(2400);
        const enemies = engine.agents.filter((a) => a.id !== cast.heroId);
        expect(enemies.length).toBeGreaterThan(0);
        expect(enemies.every((a) => a.hp > 0)).toBe(true);
    });

    it('leaves zero leftovers after exit and restores audio showcase mix', () => {
        const engine = new GameEngine({ audio: false });
        const audioEngine = new AudioEngine({ forceMute: true, skipUrlCheck: true });
        const mixCalls: boolean[] = [];
        const origSetShowcaseMix = audioEngine.setShowcaseMix.bind(audioEngine);
        audioEngine.setShowcaseMix = (enabled: boolean) => {
            mixCalls.push(enabled);
            origSetShowcaseMix(enabled);
        };
        const audio = new AudioSystem(engine.bus, { field: engineAudioField(engine), audioEngine });
        try {
            // 展示模式預設壓低 SFX
            expect(mixCalls.at(-1)).toBe(true);

            enterRehearsalArena(engine, Role.RANGER, Team.BLUE, 'FEMALE');
            expect(mixCalls.at(-1)).toBe(false);

            engine.bus.emit('UI_COMMAND', { type: 'SET_VIEW_INSETS', top: 64, right: 8, bottom: 480, left: 8 });
            const trap = roleSkills(engine.skillDB, Role.RANGER, Team.BLUE).find((s) => s.id === 'rb_a4')!;
            startRehearsalCast(engine, Role.RANGER, Team.BLUE, 'FEMALE', trap);
            stepUntil(engine, 2);
            expect(engine.spatialHazards.length).toBeGreaterThan(0);

            exitRehearsalArena(engine);
            expect(engine.isRehearsal).toBe(false);
            expect(engine.isRunning).toBe(false);
            expect(engine.agents.length).toBe(0);
            expect(engine.spatialHazards.length).toBe(0);
            expect(engine.projectiles.length).toBe(0);
            expect(engine.logs.length).toBe(0);
            expect(engine.commands.matchStart).toBeNull();
            expect(engine.director.viewInsets).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
            expect(mixCalls.at(-1)).toBe(true);
        } finally {
            audio.destroy();
        }
    });

    it('handles rapid re-casting and role/team switching without leaking state', () => {
        const engine = new GameEngine({ audio: false });
        enterRehearsalArena(engine, Role.MAGE, Team.BLUE, 'FEMALE');

        const mbU1 = roleSkills(engine.skillDB, Role.MAGE, Team.BLUE).find((s) => s.id === 'mb_u1')!;
        const mbA1 = roleSkills(engine.skillDB, Role.MAGE, Team.BLUE).find((s) => s.id === 'mb_a1')!;
        const wrU1 = roleSkills(engine.skillDB, Role.WARRIOR, Team.RED,).find((s) => s.id === 'wr_u1')!;

        // 連點同一招與演到一半換招：中斷奧義詠唱時會送出 CAST_CANCEL 收掉蓄力聲
        let cancelEvents = 0;
        const onEvt = (evt: GameEvent) => { if (evt.type === 'CAST_CANCEL') cancelEvents++; };
        engine.bus.on('GAME_EVENT', onEvt);
        try {
            startRehearsalCast(engine, Role.MAGE, Team.BLUE, 'FEMALE', mbU1);
            stepUntil(engine, 0.4);
            startRehearsalCast(engine, Role.MAGE, Team.BLUE, 'FEMALE', mbU1);
            stepUntil(engine, 0.3);
            startRehearsalCast(engine, Role.MAGE, Team.BLUE, 'FEMALE', mbA1);
            stepUntil(engine, 0.3);
        } finally {
            engine.bus.off('GAME_EVENT', onEvt);
        }
        expect(cancelEvents).toBeGreaterThanOrEqual(2);

        // 演到一半換職業與陣營
        stageIdleHero(engine, Role.WARRIOR, Team.RED, 'FEMALE');
        expect(engine.isRunning).toBe(false);
        expect(engine.spatialHazards.length).toBe(0);
        expect(engine.projectiles.length).toBe(0);
        const idleHero = engine.agents.find((a) => a.controller === 'PLAYER')!;
        expect(idleHero.role).toBe(Role.WARRIOR);
        expect(idleHero.team).toBe(Team.RED);

        // 換完後立刻再演一招正常結算
        const cast = startRehearsalCast(engine, Role.WARRIOR, Team.RED, 'FEMALE', wrU1)!;
        const evts = stepUntil(engine, 4, () => isRehearsalCastFinished(engine, cast));
        expect(evts.some((e) => e.type === 'DAMAGE' && e.sourceId === cast.heroId)).toBe(true);
    });

    /** 一招從頭演到尾，每個 tick 走一格鏡頭；回傳倍率與跑出視窗的時刻 */
    const film = (engine: GameEngine, role: Role, team: Team, skill: Skill, reduced: boolean) => {
        const cast = startRehearsalCast(engine, role, team, 'FEMALE', skill)!;
        const camera = createRehearsalCamera(engine, cast, reduced)!;
        const vp = effectiveViewport(engine.screenW, engine.screenH, engine.director.viewInsets);
        const zooms: number[] = [];
        const lost: string[] = [];
        while (!isRehearsalCastFinished(engine, cast)) {
            const shot = camera.update(DT);
            zooms.push(shot.zoom);
            const past = engine.battleTime >= cast.impactTime;
            for (const a of engine.agents) {
                if (a.banished || a.outOfBounds || !(a.id === cast.heroId || (past && a.id === cast.primaryTargetId))) continue;
                const x = (a.px + a.physics.x - shot.x) * shot.zoom - vp.shiftX;
                const ground = VisualMath.getUnitGroundHeight(a, (q, r) => engine.getTerrainHeight(q, r), engine.mapConfig);
                const y = (a.py + a.physics.y - a.physics.z - ground - shot.y) * shot.zoom - vp.shiftY;
                if (Math.abs(x) > vp.w / 2 || Math.abs(y) > vp.h / 2) lost.push(`${skill.id} ${a.id === cast.heroId ? '主角' : '目標'} ${(engine.battleTime - cast.startTime).toFixed(2)}s`);
            }
            engine.tick(DT);
        }
        return { zooms, lost };
    };
    /** 三種版面實際量到的戰場視窗（px） */
    const WINDOWS = {
        '手機直拿': { w: 393, h: 740, insets: { top: 64, right: 12, bottom: 456, left: 12 } },
        '手機橫拿': { w: 852, h: 360, insets: { top: 58, right: 464, bottom: 80, left: 8 } },
        '桌機': { w: 1440, h: 810, insets: { top: 92, right: 703, bottom: 146, left: 80 } },
    } as const;
    const arena = (at: keyof typeof WINDOWS) => {
        const engine = new GameEngine({ audio: false });
        engine.screenW = WINDOWS[at].w;
        engine.screenH = WINDOWS[at].h;
        engine.bus.emit('UI_COMMAND', { type: 'SET_VIEW_INSETS', ...WINDOWS[at].insets });
        enterRehearsalArena(engine, Role.MAGE, Team.BLUE, 'FEMALE');
        return engine;
    };

    it.each(Object.keys(WINDOWS) as (keyof typeof WINDOWS)[])('%s: keeps the hero in the window for the whole cast of every skill, and the target once it is hit', (at) => {
        const engine = arena(at);
        const lost: string[] = [];
        for (const team of TEAMS) for (const role of ROLES) for (const skill of roleSkills(engine.skillDB, role, team)) {
            lost.push(...film(engine, role, team, skill, false).lost.slice(0, 1));
        }
        expect(lost).toEqual([]);
    });

    it('opens an ultimate close on the hero and pulls back; with reduced motion the camera never pushes in', () => {
        const engine = arena('手機直拿');
        const ult = roleSkills(engine.skillDB, Role.MAGE, Team.BLUE).find((s) => s.tag === 'ULT')!;
        const { zooms } = film(engine, Role.MAGE, Team.BLUE, ult, false);
        expect(Math.max(...zooms) / Math.min(...zooms)).toBeGreaterThan(1.5);
        const still = film(engine, Role.MAGE, Team.BLUE, ult, true).zooms;
        expect(Math.max(...still)).toBeCloseTo(still[0], 6);
    });

    it('casts and lands a real effect for every skill across all 5 roles, both teams, and all 4 tags', () => {
        const engine = new GameEngine({ audio: false });
        enterRehearsalArena(engine, Role.WARRIOR, Team.BLUE, 'FEMALE');

        const failures: string[] = [];
        let checked = 0;

        for (const team of TEAMS) {
            for (const role of ROLES) {
                const skills = roleSkills(engine.skillDB, role, team);
                for (const skill of skills) {
                    checked++;
                    const outcome = runSingleSkillCheck(engine, role, team, skill);
                    if (!outcome.ok) failures.push(`${team === Team.BLUE ? 'BLUE' : 'RED'}/${role}/${skill.tag}/${skill.id}(${skill.name}): ${outcome.reason}`);
                }
            }
        }

        expect(checked).toBe(170);
        expect(failures).toEqual([]);
    });
});

function runSingleSkillCheck(
    engine: GameEngine,
    role: Role,
    team: Team,
    skill: Skill,
): { ok: boolean; reason?: string } {
    const cast = startRehearsalCast(engine, role, team, 'FEMALE', skill);
    if (!cast) return { ok: false, reason: 'startRehearsalCast returned null' };

    const heroBefore = engine.agents.find((a) => a.id === cast.heroId);
    if (!heroBefore) return { ok: false, reason: 'hero missing' };
    const startPos = { q: heroBefore.q, r: heroBefore.r };
    const startAllyHp = new Map(
        engine.agents.filter((a) => a.team === team).map((a) => [a.id, a.hp]),
    );
    const startEnemyHp = new Map(
        engine.agents.filter((a) => a.team !== team).map((a) => [a.id, a.hp]),
    );

    const events = stepUntil(engine, 6.5, () => isRehearsalCastFinished(engine, cast));
    const hero = engine.agents.find((a) => a.id === cast.heroId);
    if (!hero) return { ok: false, reason: 'hero vanished' };

    const didCast = hero.castingSkillIdx === -1 && hero.order === null;
    if (!didCast) return { ok: false, reason: `cast did not complete (casting=${hero.castingSkillIdx}, order=${hero.order?.type ?? 'none'})` };

    const damagedEnemy = events.some((e) => e.type === 'DAMAGE' && e.targetId !== cast.heroId)
        || engine.agents.some((a) => a.team !== team && a.hp < (startEnemyHp.get(a.id) ?? a.maxHp));
    const healedAlly = events.some((e) => e.type === 'HEAL' && (e.value ?? 0) > 0)
        || engine.agents.some((a) => a.team === team && a.hp > (startAllyHp.get(a.id) ?? 0));
    const appliedStatusOrShield = events.some((e) => e.type === 'CC_APPLIED' || e.type === 'STATUS_OBSERVATION')
        || engine.agents.some((a) => a.shield > 0 || a.banished || a.effects.STUN.remaining > 0 || a.effects.FEAR.remaining > 0 || a.effects.ROOT.remaining > 0 || a.effects.HASTE.remaining > 0 || a.effects.INVINCIBLE.remaining > 0 || a.effects.LIFESTEAL.remaining > 0 || a.effects.HOT.remaining > 0 || a.effects.TAUNT.remaining > 0);
    const spawnedHazard = engine.spatialHazards.length > 0 || events.some((e) => e.type === 'HAZARD_SPAWN');
    const moved = hero.q !== startPos.q || hero.r !== startPos.r;

    if (isSupportiveSkill(skill)) {
        if (skill.power < 0 && !healedAlly) return { ok: false, reason: 'heal skill did not heal any ally' };
        if (!healedAlly && !appliedStatusOrShield) return { ok: false, reason: 'supportive skill produced no heal/shield/buff' };
        return { ok: true };
    }

    if (skill.power > 0 && !damagedEnemy) {
        return { ok: false, reason: 'damage skill did not damage any enemy dummy' };
    }
    if (!damagedEnemy && !appliedStatusOrShield && !spawnedHazard && !moved) {
        return { ok: false, reason: 'no observable combat effect' };
    }
    return { ok: true };
}
