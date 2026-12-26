// ╔══════════════════════════════════════════════════════════╗
// [ARCH] Sole writer of GroundPriority per-cell budgets; both teams use progress-driven zone fills (section 12).
// ║  GridRenderStrategy — 地塊／障礙／危害／疊層 RenderOp 提交 ║
// ║  射程高亮：getSkillRange，機動技不吃高度。                ║
// ║  職責：每格提交 TERRAIN、OBSTACLE、HAZARD、OVERLAY         ║
// ║  [ARCH] 座標規則見 engine/renderers/RenderSpec.ts §2、§3：  ║
// ║  op.y＝足跡 Y（不含高度，與單位同一把尺），op.ty＝繪製 Y  ║
// ║  漂浮位移（§5，VisualMath.floatBobAt）只加在 op.ty。       ║
// ╚══════════════════════════════════════════════════════════╝

import { GameEngine, Agent } from "../../game";
import { GridCache } from "./GridCache";
import { RenderList, RenderOpType } from "../RenderList";
import { Hex, Skill, SpatialHazard } from "../../../types";
import { HEX_SIZE, ISO_SCALE_Y, ZONE_RENDER, GRID_TRANSITION_PARAM, UNIT_OUTLINE } from "../../../constants";
import { HexUtils } from "../../utils";
import { VisualMath } from "../../math/VisualMath";

import { groundPriority, GroundFlag as F, isCasterCenteredTelegraph } from './GroundPriority';
import { HAZARD_VISUALS } from '../../../data/vfx/hazard_visuals';
import { STATUS_VISUALS } from '../../../data/vfx/status_visuals';
import { aimedCast } from '../../systems/ui/castTargeting';
import { outlineKindOf } from '../units/outlineKind';

/** 同一格有好幾個危害時誰當底：中心圖案在這格的先，再看剩多久，平手取先來的。給 type 就只比那一種 */
function topHazard(list: readonly SpatialHazard[], q: number, r: number, type?: SpatialHazard['type']): SpatialHazard | undefined {
    let best: SpatialHazard | undefined, bestRank = -Infinity;
    for (const h of list) {
        if (type !== undefined && h.type !== type) continue;
        const centered = h.centerQ === q && h.centerR === r && HAZARD_VISUALS[h.type].centerLayers !== undefined;
        const rank = centered ? Infinity : h.duration;
        if (best === undefined || rank > bestRank) { best = h; bestRank = rank; }
    }
    return best;
}

export class GridRenderStrategy {
    private _unitPresence = new Set<string>();
    private _unitVisualStatus = new Map<string, string>();
    /** 要亮腳下那格的單位（PLAY 主角，outlineKindOf）：格 key → 標示種類 */
    private _markerTiles = new Map<string, keyof typeof UNIT_OUTLINE>();

    public submit(
        cache: GridCache,
        renderList: RenderList,
        engine: GameEngine, 
        hoveredHex: Hex | null, 
        transitionT: number,      
        transitionPhase: 'IN' | 'OUT' | 'IDLE',
        globalTime: number
    ) {
        if (transitionPhase === 'OUT' && transitionT > GRID_TRANSITION_PARAM.OUT_SKIP_T) return;

        cache.ensure(engine);
        const scene = engine.currentScene;
        // 漂浮位移只加在繪製位置 ty（不進排序鍵 op.y）；同一個值也由 RenderPipeline 併入繪製用地面高度（見 RenderSpec）
        const floating = VisualMath.isFloatingBiome(scene.textureType);

        this._unitPresence.clear();
        this._unitVisualStatus.clear();
        this._markerTiles.clear();
        groundPriority.begin(cache.tileList);

        for (const a of engine.agents) {
            if (a.hp > 0) {
                const key = `${a.q},${a.r}`;
                this._unitPresence.add(key);
                if (a.view.visualStatus !== 'NONE') this._unitVisualStatus.set(key, a.view.visualStatus);
                const marker = outlineKindOf(a);
                if (marker) this._markerTiles.set(key, marker);

                // Check for casting AOE to highlight
                if (a.castingSkillIdx !== -1 && a.currentTelegraph) {
                    const skill = a.skills[a.castingSkillIdx];
                    if (skill) {
                        // 腳下的範圍由詠唱圖案表示：佔住這些格，但不上底色
                        const pattern = isCasterCenteredTelegraph(a, skill);
                        const telegraph = a.currentTelegraph;
                        for (let i = 0; i < telegraph.length; i++) {
                            const c = telegraph[i];
                            if (pattern) groundPriority.mark(c.q, c.r, F.Cast);
                            else groundPriority.addCast(c.q, c.r, a);
                        }
                    }
                }
            }
        }

        // PLAY 瞄準中：射程格改看瞄準的那一招與主角；範圍技在游標格（已是「點下去會施放的位置」，
        // tapIntent.hoverHexOf）畫出命中範圍，用和詠唱預警同一個 getImpactArea 與同一層 Cast 疊層
        const aimed = aimedCast(engine);
        const rangeSkill = aimed ? aimed.skill : null;
        const rangeOwner = aimed ? aimed.hero : null;
        if (aimed && hoveredHex && aimed.skill.type === 'AOE') {
            for (const c of engine.movement.targeting.getImpactArea(aimed.hero, hoveredHex, aimed.skill, engine)) {
                groundPriority.addCast(c.q, c.r, aimed.hero);
            }
        }

        for (const tile of cache.tileList) {
            const { q, r, px, py, h, key } = tile;
            
            // 使用 VisualMath 進行轉場位移解算
            const offset = VisualMath.getTransitionOffset(px, py, engine.mapConfig, transitionT, transitionPhase);
            const visualBaseY = py + offset;
            const visualSurfaceY = VisualMath.getIsoVisualY(visualBaseY, h);
            const bob = floating ? VisualMath.floatBobAt(px, py, globalTime) : 0;

            if (Math.abs(offset) > GRID_TRANSITION_PARAM.CULL_OFFSET_PX) continue;

            const obstacleType = engine.obstacles.get(key);
            if (obstacleType) {
                const op = renderList.next();
                op.type = RenderOpType.OBSTACLE;
                op.tq = q; op.tr = r; op.th = h; 
                op.tx = px; op.ty = visualSurfaceY + bob; 
                // 排序只看足跡 Y，不加高度：舊的 h*TERRAIN_SORT_SCALE 讓高地上的障礙物排到同一座高台上前方單位之後，
                // 蓋住單位（docs/archive/DEPTH_ORDER_FINDINGS.md，穩定錯序 449→50）。同格時 subLayer 決定先後。
                op.y = visualBaseY;
                op.ttype = obstacleType;
            }

            const hazardsAtTile = engine.getSpatialHazardsAt(q, r);
            const base = topHazard(hazardsAtTile, q, r);
            for (const h of hazardsAtTile) {
                // 同一種危害疊在同一格只畫一份
                if (topHazard(hazardsAtTile, q, r, h.type) !== h) continue;
                const hOp = renderList.next();
                hOp.type = RenderOpType.HAZARD;
                hOp.tq = q; hOp.tr = r; hOp.th = tile.h;
                hOp.tx = px; hOp.ty = visualSurfaceY + bob; 
                hOp.y = visualBaseY; // 同上：危害不再因格高排到站在其上的單位之後（DEPTH_ORDER_FINDINGS §1-2）
                hOp.oHazard = h;
                hOp.oHazardBase = h === base;
                hOp.time = globalTime;
            }

            const op = renderList.next();
            op.type = RenderOpType.TERRAIN;
            op.tq = q; op.tr = r; op.th = h;
            op.tx = px; op.ty = visualBaseY + bob; 
            op.y = visualBaseY; // Sorting based on footprint
            op.tsize = HEX_SIZE; op.ttype = scene.textureType;
            op.oStatus = this._unitVisualStatus.get(key);
            // 主角腳下那格的地塊光（UNIT_OUTLINE.TILE_LIGHT；GridOverlays 的 LIGHT 層，優先序最低）
            const marker = this._markerTiles.get(key);
            if (marker) { op.oLightCol = UNIT_OUTLINE[marker].COLOR; op.oLightInt = UNIT_OUTLINE[marker].TILE_LIGHT; }
            op.oDanger = engine.zones.getZoneAt(q, r); 
            
            // Mix player hover range and AI casting AOE
            const isHoverRange = this.checkIsRange(q, r, h, rangeSkill, rangeOwner, engine);
            const isCastAOE = groundPriority.castColorAt(q, r) !== undefined;
            const isHover = hoveredHex ? (hoveredHex.q === q && hoveredHex.r === r) : false;
            const isWarning = engine.map.warningTiles.has(key);
            const isLastStand = engine.state.isLastStand && engine.state.finalHex?.q === q && engine.state.finalHex?.r === r;

            // 先寫好每格有哪些種類，畫的時候才問最高的是哪一種
            const zone = op.oDanger;
            const zoneShown = zone && (HexUtils.dist(tile, zone) < zone.progress * (zone.radius + ZONE_RENDER.WAVE_OVERSHOOT) + ZONE_RENDER.WAVE_WIDTH);
            const status = op.oStatus ? STATUS_VISUALS[op.oStatus] : undefined;
            groundPriority.mark(q, r,
                (isWarning ? F.Warning : 0) | (isLastStand ? F.LastStand : 0) | (base ? F.Hazard : 0) |
                (status?.floorColor ? F.Status : 0) | (zoneShown ? F.Zone : 0) |
                (op.oLightCol && op.oLightInt > 0 ? F.Light : 0));
            op.oDrape = groundPriority.drapeAt(q, r);

            op.oHasUnit = !engine.isRunning && this._unitPresence.has(key);
            op.time = globalTime;

            // Submit a separate OVERLAY op for range/hover/warning/laststand
            if (isHoverRange || isCastAOE || isHover || isWarning || isLastStand) {
                const overlayOp = renderList.next();
                overlayOp.type = RenderOpType.OVERLAY;
                overlayOp.tq = q; overlayOp.tr = r; overlayOp.th = h;
                overlayOp.tx = px; overlayOp.ty = visualBaseY + bob; 
                overlayOp.y = visualBaseY; 
                // 疊層畫在格子頂面：與地塊同鍵，subLayer（42）排在同格障礙（44）與單位（46）之前；
                // 舊的半格前緣 sortBias 會蓋住同格的障礙物（拿掉障礙物 h*0.7 加成後才顯現，DEPTH_ORDER_FINDINGS）。
                overlayOp.sortBias = 0;
                overlayOp.tsize = HEX_SIZE;
                overlayOp.oRange = isHoverRange;
                overlayOp.oRangeCol = rangeSkill?.color || '';
                overlayOp.oHover = isHover;
                overlayOp.oWarning = isWarning;
                overlayOp.oLastStand = isLastStand;
                overlayOp.time = globalTime;
            }
        }

        // Render collapsing tiles
        for (const [, tile] of engine.zones.collapsingTiles.entries()) {
            const { q, r, z, h } = tile;
            const pos = HexUtils.toPx(q, r, engine.mapConfig);
            
            const offset = VisualMath.getTransitionOffset(pos.x, pos.y, engine.mapConfig, transitionT, transitionPhase);
            // z is negative when falling. In isometric, lower z means higher visual Y.
            const fallVisualOffset = -z * ISO_SCALE_Y;
            const visualBaseY = pos.y + offset + fallVisualOffset;

            if (Math.abs(offset) > GRID_TRANSITION_PARAM.CULL_OFFSET_PX) continue;

            const op = renderList.next();
            op.type = RenderOpType.TERRAIN;
            op.tq = q; op.tr = r; op.th = h; // Keep original height for block thickness
            op.tx = pos.x; op.ty = visualBaseY + (floating ? VisualMath.floatBobAt(pos.x, pos.y, globalTime) : 0); 
            op.y = pos.y + offset; // Sorting based on initial footprint, ignore falling Z
            op.z = z; // Negative Z indicates falling and used to darken it (terrainFallFade)
            op.tsize = HEX_SIZE; op.ttype = scene.textureType;
            op.oStatus = undefined;
            op.oDanger = undefined; 
            op.oRange = false;
            op.oHover = false;
            op.oWarning = false;
            op.oHasUnit = false;
            op.time = globalTime;
        }
    }

    private checkIsRange(q: number, r: number, h: number, skill: Skill | null, highlight: Agent | null, engine: GameEngine): boolean {
        if (!skill || !highlight) return false;
        return HexUtils.dist(highlight, { q, r }) <= engine.getSkillRange(highlight, q, r, skill);
    }
}
