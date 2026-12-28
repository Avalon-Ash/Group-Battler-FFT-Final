// ╔══════════════════════════════════════════════════════════════════╗
// ║  VisualSystem — 視覺事件路由器 (Visual Event Facade)             ║
// ║                                                                  ║
// ║  職責：                                                          ║
// ║    接收每幀的 GameEvent[]，依事件類型路由至正確的子系統           ║
// ║    本類不持有任何外觀資料，只做分發，不做決策                     ║
// ║  [ARCH] 遵守 RenderSpec §4.1 目標錨點採樣時點規則：             ║
// ║    CAST_START 僅當單體有詠唱非投射物且目標仍在集合時傳遞綁定選項 ║
// ║    （targetId, lockAt）；AOE／投射物／天降類／無有效目標維持靜態快照 ║
// ║    天降類＝序列有 HEAVEN_FALL 動作或 ultImpactDelay > 0           ║
// ║    （ownFallObject 的天降招落下物畫在資產裡，序列沒有該動作）      ║
// ║    CAST_START 一律標 castRun：CAST_BREAK 只清掉那次詠唱序列        ║
// ║  [ARCH] 施放編號交給 UltContact 辨識實際命中的主特效。           ║
// ║  [ARCH] 投射物多段奧義（序列有 impact）：命中動作不在施放序列裡，  ║
// ║    PROJECTILE_HIT（＝傷害第 0 段）那一刻播 impact，目標錨點每幀跟隨 ║
// ║    到最後一個落點（binding.lockAt＝抵達＋最後一個動作的 delay），   ║
// ║    和 SkillExecutor.deliverHits 的鎖定原目標一致；不改任何座標規則 ║
// ║                                                                  ║
// ║  子系統分工 (SSOT 邊界)：                                        ║
// ║    StatusPresentationSystem → 先複製純量至 view 固定 receipt    ║
// ║    STATUS_OBSERVATION 至此結束，不派送 HUD / VFX。              ║
// ║    EventHUDMapper  → DAMAGE / HEAL / CC / CAST 事件 → HUDSystem  ║
// ║    EventVFXMapper  → 粒子特效事件 → VFXSystem                    ║
// ║    SequenceSystem  → CAST_START 技能序列排程                      ║
// ╚══════════════════════════════════════════════════════════════════╝

import { ultFeelStore } from "./vfx/UltFeelStore";
import { unitBeats } from "./vfx/UnitBeats";
import { CONTACT, lesserBeat } from "../../data/vfx/ult_contact";
import { StatusPresentationSystem } from "./StatusPresentationSystem";
import { GameEngine } from "../game";
import { Agent, GameEvent } from "../../types";
import { UnitVFXHandler } from "./visuals/handlers/UnitVFXHandler";
import type { VFXSequence } from "../../types/VFXSchema";
import { VFXSystem } from "./vfx";
import { HUDSystem } from "./hud";
import { GridSystem } from "../systems/grid";
import { CameraSystem } from "./CameraSystem";
import { CameraImpactSink } from "./ShakeDirector";
import { SequenceSystem } from "./visuals/SequenceSystem";
import { EventHUDMapper } from "./visuals/EventHUDMapper";
import { EventVFXMapper } from "./visuals/EventVFXMapper";
import { VisualMath } from "../math/VisualMath";
import { SKILL_SEQUENCES } from "../../data/vfx/SkillSequences";
import { impactColor, ultImpactDelay } from "../../data/vfx/ult_visuals";
import { IMPACT_FX } from "../../data/vfx/impact_fx";
import { HexUtils } from "../utils";
import { HEX_SIZE, ISO_SCALE_Y, VISUAL_MATH_PARAM, VFX_PRESENTATION_PARAM } from "../../constants";

export class VisualSystem {
    private hudMapper: EventHUDMapper;
    private vfxMapper: EventVFXMapper;
    private filmsPrepared = new WeakSet<Agent>();
    private impactSinks = new WeakMap<GameEngine, CameraImpactSink>();

    constructor() {
        this.hudMapper = new EventHUDMapper();
        this.vfxMapper = new EventVFXMapper();
    }
    public reset() { this.hudMapper.reset(); }

    private getImpactSink(engine: GameEngine): CameraImpactSink {
        let sink = this.impactSinks.get(engine);
        if (!sink) {
            sink = {
                reportImpact: (kind, intensity, targetId) => {
                    engine.bus.emit('CAMERA_IMPACT', { kind, intensity, targetId });
                }
            };
            this.impactSinks.set(engine, sink);
        }
        return sink;
    }

    /** 每畫一幀看誰的刀開始往下揮。flush 只在有事件的那一格才跑，靠它會等到打中才出聲 */
    public watchSwings(engine: GameEngine): void {
        for (const a of engine.agents) {
            const swung = unitBeats.swings.struck(a);
            if (swung) engine.bus.emit('BLADE_SWUNG', { skill: swung, worldX: a.px });
        }
    }

    public flush(
        events: GameEvent[], 
        engine: GameEngine, 
        vfx: VFXSystem, 
        hud: HUDSystem, 
        grid: GridSystem,
        _camera: CameraSystem,
        sequences: SequenceSystem
    ) {
        for (const a of engine.agents) {
            if (!this.filmsPrepared.has(a)) { this.filmsPrepared.add(a); UnitVFXHandler.prepareFilms(a, engine); }
            if (a.castingSkillIdx !== -1) unitBeats.swings.drop(a);
        }
        if (events.length === 0) return;
        const impacts = this.getImpactSink(engine);
        events.forEach(event => {
            StatusPresentationSystem.process(event, engine.agents);
            if (event.type === 'STATUS_OBSERVATION') return;
            unitBeats.swings.released(event, engine.battleTime, engine.agents);
            this.hudMapper.process(event, engine, hud, grid, impacts);
            if (event.type === 'CAST_FINISH' || event.type === 'PROJECTILE_HIT' || event.type === 'IMPACT_AOE') {
                ultFeelStore.contact.landed(event, engine.battleTime);
            }
            if (event.type === 'PROJECTILE_HIT' && event.skill?.id) {
                const impact = SKILL_SEQUENCES[event.skill.id]?.impact;
                if (impact) this.runImpact(impact, event, engine, vfx, sequences);
            }
            if (event.type === 'CAST_START' && event.skill) {
                const sequence = event.skill.id ? SKILL_SEQUENCES[event.skill.id] : undefined;
                if (sequence) {
                    const target3D = this.resolveSequenceTarget(event, engine);
                    // 命中對齊傷害：傷害在 詠唱＋ultImpactDelay（天降類的落下時間，其他 0）結算，序列延後 (那一刻 − hitAt) 才開始；
                    // 詠唱被打斷時 CAST_BREAK 取消整串（VFXSequence.hitAt）
                    const impactAt = (event.skill.cast || 0) + ultImpactDelay(event.skill.id);
                    const startDelay = Math.max(0, impactAt - (sequence.hitAt ?? 0));

                    // F02: 僅為 CAST_START 下符合資格的單體非投射物技能啟用動態目標綁定
                    const isEligibleSingle =
                        event.skill.type === 'SINGLE' &&
                        (event.skill.cast || 0) > 0 &&
                        (!event.skill.projectileSpeed || event.skill.projectileSpeed <= 0) &&
                        sequence.actions.every(a => a.type !== 'HEAVEN_FALL') &&
                        ultImpactDelay(event.skill.id) === 0 &&
                        Boolean(event.targetId && engine.agents.some(a => a.id === event.targetId));

                    const options = isEligibleSingle ? {
                        targetId: event.targetId,
                        lockAt: engine.battleTime + (event.skill.cast || 0),
                        castRun: true,
                    } : { castRun: true };

                    sequences.run(sequence, target3D, engine, vfx, event.sourceId, startDelay, options);
                    if (event.skill.tag === 'ULT' && event.sourceId) ultFeelStore.contact.start(event.sourceId, sequence.id);
                    if (event.skill.tag === 'ULT') ultFeelStore.hits.record(event.pos, engine.battleTime, 1, 0, impactColor(event.skill), 0, 0, event.skill.cast || 0);
                    return; 
                }
            }
            
            // 被打斷與玩家自己取消（CAST_CANCEL，ADR 0026）都要清掉這次的詠唱序列
            if ((event.type === 'CAST_BREAK' || event.type === 'CAST_CANCEL') && event.sourceId) {
                sequences.cancel(event.sourceId, vfx);
                // Also let Mapper handle the particles
            }

            // 受擊反應不攔截原有 HIT / CRIT / MASSIVE 分級與中段震動。
            this.recordImpact(event, engine);
            if (event.shoved) this.shove(event, engine);
            if (event.type === 'DAMAGE' && !event.text && (event.value ?? 0) > 0) unitBeats.swings.landed(event, engine.battleTime, engine.agents);
            if (event.type === 'DAMAGE' && !ultFeelStore.contact.hit(event, engine.battleTime, engine.agents)) this.recoil(event, engine);
            this.vfxMapper.process(event, engine, vfx, grid, impacts, sequences);
        });
        ultFeelStore.contact.flush(engine);
    }

    private shove(event: GameEvent, engine: GameEngine): void {
        const target = engine.agents.find(a => a.id === event.targetId);
        if (target) unitBeats.bodies.shoved(target, engine.battleTime);
    }

    /** 小招與普攻打到的人往後仰；剛挨過更重的一下就不換成輕的 */
    private recoil(event: GameEvent, engine: GameEngine): void {
        const beat = lesserBeat(event);
        const target = beat && engine.agents.find(a => a.id === event.targetId);
        if (!beat || !target) return;
        const last = unitBeats.bodies.blow(target);
        if (last && engine.battleTime - last.at < CONTACT.bodyGap && last.beat.squash >= beat.squash) return;
        unitBeats.bodies.hit(target, engine.agents.find(a => a.id === event.sourceId), beat, engine.battleTime);
    }

    /** 場景反應的紀錄：每次扣血一筆，小招的範圍命中一筆（奧義的重音由 UltContact 記） */
    private recordImpact(event: GameEvent, engine: GameEngine): void {
        const { skill } = event;
        const hits = ultFeelStore.hits;
        if (event.type === 'IMPACT_AOE' && skill && skill.tag !== 'ULT' && (skill.power ?? 0) > 0) {
            hits.record(event.pos, engine.battleTime, IMPACT_FX.ACTIVE_FORCE, (skill.aoeRadius ?? 1) * HEX_SIZE * Math.sqrt(3), impactColor(skill));
            return;
        }
        const value = event.value ?? 0;
        if (event.type !== 'DAMAGE' || event.text || event.periodicKind || value <= 0 || !skill) return;
        const source = engine.agents.find(a => a.id === event.sourceId);
        const dx = source ? event.pos.x - source.px : 0, dy = source ? (event.pos.y - source.py) / ISO_SCALE_Y : 0;
        const len = Math.hypot(dx, dy);
        const force = Math.max(IMPACT_FX.FORCE_MIN, value / IMPACT_FX.DAMAGE_FULL) * (event.crit ? IMPACT_FX.CRIT : 1);
        hits.record(event.pos, engine.battleTime, force, 0, impactColor(skill), len > 1 ? dx / len : 0, len > 1 ? dy / len : 0);
    }

    /** 序列落點：目標單位的錨點；地面目標或解析失敗（目標已死）時退回事件位置所在格的地面。 */
    private resolveSequenceTarget(event: GameEvent, engine: GameEngine) {
        const target3D = VisualMath.resolveTargetPoint(event.targetId || "", engine);
        // SSOT FIX: If target is ground or if resolution failed (e.g. target died), ensure we fall back to the event position
        if (target3D.z === -VISUAL_MATH_PARAM.MISSING_TARGET_DEPTH || !event.targetId || event.targetId.startsWith('ground-')) {
            target3D.x = event.pos.x;
            target3D.y = event.pos.y;

            // Fix: Use event position to find hex and get terrain height
            const hex = HexUtils.fromPx(event.pos.x, event.pos.y, engine.mapConfig);
            target3D.z = engine.getTerrainHeight(hex.q, hex.r) + VFX_PRESENTATION_PARAM.TARGET_Z_BIAS_PX; // Add bias to prevent ground clipping
        }
        return target3D;
    }

    /** 投射物多段命中：抵達那一刻起排 impact 動作，落點跟著被打中的目標到最後一個動作。 */
    private runImpact(impact: VFXSequence, event: GameEvent, engine: GameEngine, vfx: VFXSystem, sequences: SequenceSystem) {
        let span = 0;
        for (const action of impact.actions) span = Math.max(span, action.delay ?? 0);
        const bound = Boolean(event.targetId && engine.agents.some(a => a.id === event.targetId));
        sequences.run(impact, this.resolveSequenceTarget(event, engine), engine, vfx, event.sourceId, 0,
            bound ? { targetId: event.targetId, lockAt: engine.battleTime + span } : undefined);
    }
}
