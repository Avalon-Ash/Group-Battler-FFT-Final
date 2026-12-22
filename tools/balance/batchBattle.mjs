// ╔══════════════════════════════════════════════════════════╗
// ║  batchBattle — batch-sim 的一場戰鬥與量測掛鉤              ║
// ║  在 worker 裡執行（runner.mjs）；彙整在 batch-sim.mjs。    ║
// ║  [ARCH] 佈陣只經 tools/sim/headlessBattle.ts（ADR 0028）， ║
// ║  不自己挑出生格、不洗牌、不自己放人。                    ║
// ╚══════════════════════════════════════════════════════════╝
import { SIM_STEP_S, stepSimulation } from '../../engine/core/Replay';
import { buildHeadlessBattle } from '../sim/headlessBattle';
import { SIM_SCENARIOS } from './simFingerprint';
import { SkillExecutor } from '../../engine/systems/combat/SkillExecutor';
import { CombatSystem } from '../../engine/systems/combat/CombatSystem';
import { CCManager } from '../../engine/systems/combat/CCManager';
import { EffectSystem } from '../../engine/systems/status/EffectSystem';
import { HazardSystem } from '../../engine/systems/HazardSystem';
import { HazardManager } from '../../engine/systems/combat/HazardManager';
import { Agent } from '../../engine/core/Agent';
import { Team } from '../../types';
import { DEFAULT_SKILL_DB } from '../../skillDatabase';

export { SIM_STEP_S, Team, DEFAULT_SKILL_DB };

export function createRunner({ SEED, MAX_TIME, DT_ARG, SWAP }) {
    // 預設步長＝遊戲的固定步長，走模擬前進的唯一入口（engine/core/Replay.ts）；--dt 只做 A/B，才直接 tick
    const DT = DT_ARG === null ? SIM_STEP_S : Number(DT_ARG);
    const step = (engine) => (DT_ARG === null ? stepSimulation(engine) : engine.tick(DT));

    // ── 量測掛鉤 ──
    let cur = null; // 目前這場的統計

    // 1. 全局 HP 扣減攔截（測量總失血，涵蓋技能直接、DOT、危害、縮圈墜落、反傷等所有來源）
    const _hpMap = new WeakMap();
    Object.defineProperty(Agent.prototype, 'hp', {
        get() { return _hpMap.get(this) ?? 0; },
        set(val) {
            const old = _hpMap.get(this) ?? val;
            _hpMap.set(this, val);
            if (cur && cur.active && val < old) {
                const loss = old - val;
                cur.hpLost[this.team] = (cur.hpLost[this.team] || 0) + loss;
            }
        },
        configurable: true
    });

    // 2. 技能直接命中扣血、護盾吸收、擊殺、吸血與反傷
    const origResolve = SkillExecutor.prototype.resolveHit;
    SkillExecutor.prototype.resolveHit = function (source, target, skill, ...rest) {
        if (!cur || !target) return origResolve.call(this, source, target, skill, ...rest);
        const hp0 = target.hp, sh0 = target.shield ?? 0;
        const sourceHp0 = source ? source.hp : 0;
        const out = origResolve.call(this, source, target, skill, ...rest);
        const dHp = target.hp - hp0;
        const s = (cur.skills[skill.id] ??= { dmg: 0, directDmg: 0, dotDmg: 0, heal: 0, absorbed: 0, hits: 0, kills: 0, reflected: 0 });
        s.hits++;
        if (dHp < 0) {
            const dmg = -dHp;
            s.dmg += dmg;
            s.directDmg = (s.directDmg || 0) + dmg;
        } else if (dHp > 0) {
            s.heal += dHp;
        }
        const dSh = sh0 - (target.shield ?? 0);
        if (dSh > 0 && target.team !== source?.team) s.absorbed += dSh;
        if (hp0 > 0 && target.hp <= 0) s.kills++;

        // 吸血回復歸到技能 heal、反傷造成的自損另列 reflected
        if (source) {
            const dSourceHp = source.hp - sourceHp0;
            if (dSourceHp > 0) {
                s.heal += dSourceHp;
            } else if (dSourceHp < 0) {
                s.reflected = (s.reflected || 0) + (-dSourceHp);
            }
        }
        return out;
    };

    // 3. DOT 歸屬：記錄目標單位身上 DOT 是由哪個技能施放
    const origApplyCC = CCManager.applyCC;
    CCManager.applyCC = function (source, target, skill, type, ...rest) {
        if (cur && type === 'DOT' && target && skill) {
            cur.targetDotSkill[target.id] = skill.id;
        }
        return origApplyCC.call(this, source, target, skill, type, ...rest);
    };

    // 4. DOT 每幀扣血歸屬到技能
    const origEffectUpdate = EffectSystem.prototype.update;
    EffectSystem.prototype.update = function (agent, dt, engine) {
        if (!cur || agent.hp <= 0 || agent.banished || agent.outOfBounds) {
            return origEffectUpdate.call(this, agent, dt, engine);
        }
        const dotRemaining = agent.effects.DOT.remaining;
        const dotVal = agent.effects.DOT.value;
        const hp0 = agent.hp;
        const sh0 = agent.shield ?? 0;

        const out = origEffectUpdate.call(this, agent, dt, engine);

        if (dotRemaining > 0 && dotVal > 0) {
            const amount = dotVal * dt;
            const absorbed = Math.min(sh0, amount);
            const dealt = Math.min(hp0, Math.max(0, amount - absorbed));
            const skillId = cur.targetDotSkill[agent.id];
            if (skillId && dealt > 0) {
                const s = (cur.skills[skillId] ??= { dmg: 0, directDmg: 0, dotDmg: 0, heal: 0, absorbed: 0, hits: 0, kills: 0, reflected: 0 });
                s.dotDmg = (s.dotDmg || 0) + dealt;
                s.dmg += dealt;
                if (hp0 > 0 && agent.hp <= 0) {
                    s.kills++;
                }
            }
        }
        return out;
    };

    // 5. 危害區（地面效果）傷害歸屬：spawnHazards 時記下 hazard→技能，跳傷時包住 applyHazardEffect 量扣血
    const origSpawnHazards = HazardManager.spawnHazards;
    HazardManager.spawnHazards = function (source, cells, skill, engine, center) {
        const before = new Set(engine.state.spatialHazards);
        const out = origSpawnHazards.call(this, source, cells, skill, engine, center);
        if (cur) for (const h of engine.state.spatialHazards) if (!before.has(h)) cur.hazardSkill.set(h.id, skill.id);
        return out;
    };
    const origHazardEffect = HazardSystem.prototype.applyHazardEffect;
    HazardSystem.prototype.applyHazardEffect = function (agent, hazard, engine) {
        if (!cur) return origHazardEffect.call(this, agent, hazard, engine);
        const hp0 = agent.hp;
        const out = origHazardEffect.call(this, agent, hazard, engine);
        const dealt = Math.max(0, hp0 - agent.hp);
        const skillId = cur.hazardSkill.get(hazard.id);
        if (skillId && dealt > 0) {
            const s = (cur.skills[skillId] ??= { dmg: 0, directDmg: 0, dotDmg: 0, hazardDmg: 0, heal: 0, absorbed: 0, hits: 0, kills: 0, reflected: 0 });
            s.hazardDmg = (s.hazardDmg || 0) + dealt;
            s.dmg += dealt;
            if (hp0 > 0 && agent.hp <= 0) s.kills++;
        }
        return out;
    };

    const countCast = (skill) => { if (cur && skill) (cur.casts[skill.id] = (cur.casts[skill.id] ?? 0) + 1); };
    const origInstant = SkillExecutor.prototype.executeInstantSkill;
    SkillExecutor.prototype.executeInstantSkill = function (a, s, e) { countCast(s); return origInstant.call(this, a, s, e); };
    const origSpawn = CombatSystem.prototype.spawnProjectile;
    CombatSystem.prototype.spawnProjectile = function (a, s, e) { countCast(s); return origSpawn.call(this, a, s, e); };

    return (b) => {
        // 佈陣走共用入口（規則在 Deployment.ts）；--swapSides＝兩陣營對調隊伍，藍方改站右邊
        const { engine } = buildHeadlessBattle({ seed: SEED * 100000 + b, setup: SIM_SCENARIOS.TEAMS, mirrorSides: SWAP });
        cur = {
            skills: {},
            casts: {},
            targetDotSkill: {},
            hazardSkill: new Map(),
            hpLost: { [Team.BLUE]: 0, [Team.RED]: 0 },
            active: true
        };
        let winner = null;
        engine.bus.on('GAME_OVER', (d) => { winner = d.winner ?? 'DRAW'; });
        const lineup = engine.agents.map((a) => ({ id: a.id, team: a.team, role: a.role, skills: [...a.skillIds] }));
        engine.play();
        let t = 0;
        while (winner === null && t < MAX_TIME) { step(engine); t += DT; }
        cur.active = false;
        const survivors = engine.agents.filter((a) => a.hp > 0 && !a.outOfBounds).map((a) => a.id);

        // 統計本場失血與傷害歸屬
        const skillToTeam = {};
        for (const u of lineup) {
            for (const sid of u.skills) if (sid) skillToTeam[sid] = u.team;
        }
        let blueSkillDmg = 0;
        let redSkillDmg = 0;
        for (const [sid, sk] of Object.entries(cur.skills)) {
            if (skillToTeam[sid] === Team.BLUE) blueSkillDmg += sk.dmg;
            else if (skillToTeam[sid] === Team.RED) redSkillDmg += sk.dmg;
        }
        const blueHpLost = cur.hpLost[Team.BLUE] || 0;
        const redHpLost = cur.hpLost[Team.RED] || 0;
        const totalHpLost = blueHpLost + redHpLost;
        const attributedDmg = blueSkillDmg + redSkillDmg;
        const unattributedDmg = Math.max(0, totalHpLost - attributedDmg);

        const record = {
            i: b,
            scene: engine.currentScene?.id,
            winner: winner ?? 'TIMEOUT',
            time: +t.toFixed(1),
            lineup,
            survivors,
            skills: cur.skills,
            casts: cur.casts,
            hpLoss: {
                blueHpLost,
                redHpLost,
                totalHpLost,
                blueSkillDmg,
                redSkillDmg,
                attributedDmg,
                unattributedDmg
            }
        };
        cur = null;
        engine.stop();
        engine.destroy?.();
        return record;
    };
}
