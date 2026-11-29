import { Agent, GameEngine } from "../../game";
import { Projectile, Skill, Team } from "../../../types";
import {
  PROJECTILE_VISUALS,
  DEFAULT_PROJECTILE_KEY,
} from "../../../data/vfx/projectile_visuals";
import { TrajectoryMath, Point3D } from "../../math/TrajectoryMath";
import { VisualMath } from "../../math/VisualMath";
import { HexUtils } from "../../utils";
import { SkillExecutor } from "./SkillExecutor";
import { isSkillTarget } from "../../core/SkillQueries";
import { runEndActions, runImpactActions } from "./SkillActions";
import { HazardManager } from "./HazardManager";
import { castAim } from "./SkillStateMachine";
import { ISO_SCALE_Y, COMBAT_PARAM, PROJECTILE_RULES } from "../../../constants";
import { random } from "../../math/rng";
import { unitEventPos, pointEventPos } from "../../events/EventPos";
import { sameSide } from '../../core/Allegiance';

export class ProjectileSystem {
  private pool: Projectile[] = [];

  constructor() {
    for (let i = 0; i < 60; i++) this.pool.push(this.createEmptyProjectile());
  }

  /** 換局：飛行中的投射物全部歸還。 */
  public reset(engine: GameEngine) {
    for (const p of engine.projectiles) this.release(p);
    engine.projectiles = [];
  }

  public update(dt: number, engine: GameEngine, skillExecutor: SkillExecutor) {
    const list = engine.projectiles;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      if (!p.active) {
        this.removeProjectile(i, engine);
        continue;
      }

      // 1. Advance Time
      const dtStep = dt / p.totalDuration;
      p.t = Math.min(1.0, p.t + dtStep);

      // 2. Calculate True 3D Position (SSOT)
      this.updatePosition(p, engine);

      // 3. Impact Check
      if (p.t >= 1.0) {
        this.handleImpact(p, engine, skillExecutor);
        this.removeProjectile(i, engine);
      }
    }
  }

  private updatePosition(p: Projectile, engine: GameEngine) {
    if (p.targetId && !p.targetId.startsWith("ground-")) {
      const target = engine.agents.find((a) => a.id === p.targetId);
      if (target && target.hp > 0) {
        const targetPoint = VisualMath.getUnitAnchor(target, engine);
        p.endX = targetPoint.x;
        p.endY = targetPoint.y;
        p.endZ = targetPoint.z;
        p.targetHexQ = target.q;
        p.targetHexR = target.r;
      }
    }

    const start: Point3D = { x: p.startX, y: p.startY / ISO_SCALE_Y, z: p.startZ };
    const end: Point3D = { x: p.endX, y: p.endY  / ISO_SCALE_Y, z: p.endZ };

    // Use SSOT evaluate function in Pure 3D space
    const pos = TrajectoryMath.evaluate(p.trajectoryInfo, start, end, p.t);

    p.x = pos.x;
    p.y = pos.y * ISO_SCALE_Y; // Scale back to isometric space for rendering compatibility
    p.z = pos.z;
  }

  private handleImpact(
    p: Projectile,
    engine: GameEngine,
    skillExecutor: SkillExecutor,
  ) {
    const source = engine.agents.find((a) => a.id === p.sourceId);
    const hitPos = pointEventPos(p.endX, p.endY);

    if (p.skill.type === "AOE") {
      const targetHex = { q: p.targetHexQ, r: p.targetHexR };
      const impactCells = HexUtils.range(targetHex, p.skill.aoeRadius || 1);
      const preRollCrit = p.skill.hits ? undefined : (p.skill.power > 0 ? random() < COMBAT_PARAM.CRIT_CHANCE : false);

      const victims: Agent[] = [];
      impactCells.forEach((cell) => {
        const t = engine.getAgentAt(cell.q, cell.r);
        if (t && t.hp > 0 && !t.banished) {
          if (isSkillTarget(p.skill, p, t)) victims.push(t);
        }
      });
      if (source) skillExecutor.deliverHits(source, p.skill, victims, hitPos, engine, preRollCrit, impactCells);
      
      if (source) {
          runImpactActions(source, p.skill, impactCells, targetHex, engine);
          runEndActions(source, p.skill, engine);
      }

      engine.events.push({
        type: "IMPACT_AOE",
        pos: hitPos,
        skill: p.skill,
        color: p.skill.color,
        sourceId: p.sourceId,
        targetId: p.targetId,
      });
    } else {
      const target = engine.agents.find((a) => a.id === p.targetId);
      if (target && target.hp > 0 && !target.banished) {
        if (source)
          skillExecutor.deliverHits(source, p.skill, [target], undefined, engine, undefined);
      }
      if (source) {
        runEndActions(source, p.skill, engine);
      }
      engine.events.push({
        type: "PROJECTILE_HIT",
        pos: hitPos,
        skill: p.skill,
        sourceId: p.sourceId,
        targetId: p.targetId,
      });
    }
  }

  private removeProjectile(idx: number, engine: GameEngine) {
    const removing = engine.projectiles[idx];
    if (removing) this.release(removing);
    const last = engine.projectiles.pop();
    if (last && idx < engine.projectiles.length) engine.projectiles[idx] = last;
  }

  public spawnProjectile(source: Agent, skill: Skill, engine: GameEngine) {
    if (source.spawnTimer > 0) return; // [FIX] Unit still spawning, px/py might be uninitialized (0,0)
    
    const target =
      skill.type === "AOE" ? source.targetHex || castAim(source) : castAim(source);
    if (!target) return;

    const targetId =
      target instanceof Agent ? target.id : `ground-${target.q},${target.r}`;
    
    let targetQ = 0;
    let targetR = 0;
    
    // [FIX] Directly use target agent position if available instead of fetching by ID.
    // This prevents falling back to 0,0,-9999 if the target agent just died and was removed from engine.agents.
    // 起點＝棋座核心（SSOT：VisualMath.getCoreAnchor）；目標端才用身體中心
    const launchPoint = VisualMath.getCoreAnchor(source, engine);
    let targetPoint: Point3D;
    if ((target as Agent).id && (target as Agent).px !== undefined) {
      targetPoint = VisualMath.getUnitAnchor(target as Agent, engine);
      targetQ = (target as Agent).q;
      targetR = (target as Agent).r;
    } else {
      targetPoint = VisualMath.resolveTargetPoint(targetId, engine);
      if (targetId.startsWith("ground-")) {
        const parts = targetId.replace("ground-", "").split(",");
        targetQ = parseInt(parts[0]);
        targetR = parseInt(parts[1]);
      }
    }

    const dx = targetPoint.x - launchPoint.x;
    const dy = targetPoint.y - launchPoint.y;
    const totalDist = Math.sqrt(dx * dx + dy * dy);
    const speed = skill.projectileSpeed || PROJECTILE_RULES.DEFAULT_SPEED;

    const p = this.pool.pop() || this.createEmptyProjectile();
    p.active = true;
    p.id = engine.nextId("PRJ");
    p.sourceId = source.id;
    p.team = source.team;
    p.side = source.side;
    p.skill = skill;
    p.t = 0;
    p.totalDuration = Math.max(PROJECTILE_RULES.MIN_DURATION, totalDist / speed);
    p.startX = launchPoint.x;
    p.startY = launchPoint.y;
    p.startZ = launchPoint.z;
    p.endX = targetPoint.x;
    p.endY = targetPoint.y;
    p.endZ = targetPoint.z;
    p.targetId = targetId;
    p.targetHexQ = targetQ;
    p.targetHexR = targetR;

    const requested = skill.visualProjectileEffect || skill.visual || DEFAULT_PROJECTILE_KEY;
    const lookKey = PROJECTILE_VISUALS[requested] ? requested : DEFAULT_PROJECTILE_KEY;
    const def = PROJECTILE_VISUALS[lookKey];

    p.trajectoryInfo = {
      type: def.trajectory,
      arcHeight: def.arcHeight,
      wobbleFreq: def.wobbleFreq,
      wobbleAmp: def.wobbleAmp,
      spinSpeed: def.spinSpeed,
      dipAmount: def.dipAmount,
      lookKey,
    };

    this.updatePosition(p, engine);

    engine.projectiles.push(p);
    engine.events.push({
      type: "PROJECTILE_SPAWN",
      pos: unitEventPos(source, engine),
      skill,
      sourceId: source.id,
      targetId,
    });
  }

  private release(p: Projectile) {
    p.active = false;
    this.pool.push(p);
  }

  private createEmptyProjectile(): Projectile {
    return {
      id: "",
      active: false,
      createdAt: 0,
      lifespan: 0,
      x: 0,
      y: 0,
      z: 0,
      t: 0,
      totalDuration: 0,
      startX: 0,
      startY: 0,
      startZ: 0,
      endX: 0,
      endY: 0,
      endZ: 0,
      targetId: "",
      targetHexQ: 0,
      targetHexR: 0,
      targetPos: { x: 0, y: 0 },
      speed: 0,
      skill: {} as Skill,
      sourceId: "",
      team: Team.BLUE,
      side: Team.BLUE,
      trajectoryInfo: { type: "LINEAR", lookKey: DEFAULT_PROJECTILE_KEY },
    };
  }
}
