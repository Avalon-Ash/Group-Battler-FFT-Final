
// ╔══════════════════════════════════════════════════════════╗
// ║  [FACADE] MapSystem — 地圖系統對外統一入口               ║
// ║  本檔負責：地圖生成觸發、地形資料讀寫、版本控制         ║
// ╚══════════════════════════════════════════════════════════╝

import { GameEngine, Agent } from "../game";
import { HexUtils } from "../utils";
import { MovementType } from "../../types";
import { MapGenerator } from "./map/MapGenerator";
import { MapSpatial } from "./map/MapSpatial";
import { VisualMath } from "../math/VisualMath";
import { PhysicsEngine } from "../physics/PhysicsEngine";
export class MapSystem {
    /** 整張地圖重建的次數（換地圖、重新生成）；縮圈塌陷不算，那只動 engine.mapVersion */
    public generation = 0;
    public agentMap: Map<number, Agent> = new Map();
    public mapKeys: Set<string> = new Set();
    public warningTiles: Set<string> = new Set();
    private validHashes: Set<number> = new Set();
    public obstacles: Map<string, string> = new Map();
    public obstaclesHash: Set<number> = new Set();
    public heightMap: Map<string, number> = new Map();
    public roads: Set<string> = new Set();
    constructor() {}
    public registerAgent(agent: Agent) {
        const hash = HexUtils.hash(agent.q, agent.r);
        this.agentMap.set(hash, agent);
    }
    public unregisterAgent(agent: Agent) {
        const hash = HexUtils.hash(agent.q, agent.r);
        if (this.agentMap.get(hash) === agent) {
            this.agentMap.delete(hash);
        }
    }
    public removeAgentAt(q: number, r: number) {
        const hash = HexUtils.hash(q, r);
        this.agentMap.delete(hash);
    }
    public getAgentAt(q: number, r: number): Agent | undefined {
        const agent = this.agentMap.get(HexUtils.hash(q, r));
        return (agent && agent.hp > 0) ? agent : undefined;
    }
    public updateAgentPosition(agent: Agent, newQ: number, newR: number, engine: GameEngine) {
        // 腳底（腳下地面高度＋physics.z）在換格前後必須連續。腳下地面高度的唯一定義是
        // VisualMath.getUnitGroundHeight：走路抵達下一格時它已經過渡到目標高度，差值為 0，
        // 瞬移／衝刺／擊退則依高度差由 physics.z 吸收（再由 PhysicsEngine 落下或夾平）。
        const heightAt = (q: number, r: number) => engine.getTerrainHeight(q, r);
        const oldH = VisualMath.getUnitGroundHeight(agent, heightAt, engine.mapConfig);
        const newH = VisualMath.getUnitGroundHeight({ q: newQ, r: newR, isMoving: agent.isMoving, path: agent.path, moveProgress: agent.moveProgress, px: agent.px, py: agent.py, physics: agent.physics }, heightAt, engine.mapConfig);
        const deltaH = oldH - newH;
        PhysicsEngine.absorbGroundShift(agent, deltaH);
        this.agentMap.delete(HexUtils.hash(agent.q, agent.r));
        agent.q = newQ;
        agent.r = newR;
        this.agentMap.set(HexUtils.hash(agent.q, agent.r), agent);

        // [FIX] 編輯模式下 tick() 不執行，px/py 不會被 MovementSystem 插值。
        // 手動將 px/py 貼合至新格子的像素中心，
        // 使棋座視覺座標與 q/r 邏輯座標保持一致（SSOT）。
        if (!engine.isRunning) {
            const p = HexUtils.toPx(newQ, newR, engine.mapConfig);
            agent.px = p.x;
            agent.py = p.y;
            // physics.z 已由上方 deltaH 補正，代表跨高度的高差
            // 視覺高度由 UnitFrame（engine/renderers/frame）經 VisualMath.getUnitGroundHeight 計算，不需額外設定
        }
    }
    public clearAgents() {
        this.agentMap.clear();
    }
    public getTerrainHeight(q: number, r: number): number { return this.heightMap.get(HexUtils.key({q, r})) || 0; }
    public getHeightByKey(key: string): number { return this.heightMap.get(key) || 0; }
    public getMapKeys(): Set<string> { return this.mapKeys; }
    public isValid(q: number, r: number) { return this.validHashes.has(HexUtils.hash(q, r)); }
    public isValidHash(h: number) { return this.validHashes.has(h); }
    public resetData() {
        this.mapKeys.clear();
        this.warningTiles.clear();
        this.validHashes.clear();
        this.obstacles.clear();
        this.obstaclesHash.clear();
        this.heightMap.clear();
        this.roads.clear();
    }
    public registerTile(q: number, r: number) {
        const k = HexUtils.key({q, r});
        const h = HexUtils.hash(q, r);
        this.mapKeys.add(k);
        this.validHashes.add(h);
    }
    public removeTile(q: number, r: number) {
        const k = HexUtils.key({q, r});
        const h = HexUtils.hash(q, r);
        this.validHashes.delete(h);
        this.mapKeys.delete(k);
        this.heightMap.delete(k);
        this.obstacles.delete(k);
        this.obstaclesHash.delete(h);
        this.roads.delete(k);
        this.removeAgentAt(q, r);
    }
    public setHeight(key: string, height: number) { this.heightMap.set(key, height); }
    public setRoad(key: string) {
        if (!this.mapKeys.has(key)) return;
        this.roads.add(key);
    }
    public setObstacle(q: number, r: number, type: string) {
        if (!this.isValid(q, r)) return;
        const k = HexUtils.key({q, r});
        const h = HexUtils.hash(q, r);
        this.obstacles.set(k, type);
        this.obstaclesHash.add(h);
    }
    public removeObstacle(q: number, r: number) {
        const k = HexUtils.key({q, r});
        const h = HexUtils.hash(q, r);
        this.obstacles.delete(k);
        this.obstaclesHash.delete(h);
    }
    public toggleObstacle(q: number, r: number, engine: GameEngine, type: string = 'WALL') {
        if (!this.isValid(q, r)) return;
        const k = HexUtils.key({q, r});
        const h = HexUtils.hash(q, r);
        if (this.obstaclesHash.has(h)) {
            this.obstacles.delete(k);
            this.obstaclesHash.delete(h);
        } else {
            if (!this.getAgentAt(q, r)) {
                this.obstacles.set(k, type);
                this.obstaclesHash.add(h);
            }
        }
    }
    public randomizeEnvironment(engine: GameEngine) { MapGenerator.randomize(this, engine); }
    public rebuildMap(engine: GameEngine) { MapGenerator.rebuild(this, engine); }
    public isBlocked(q: number, r: number, engine: GameEngine, ignoreId: string | null = null, movementType: MovementType = MovementType.GROUND): boolean {
        return MapSpatial.isBlocked(this, q, r, engine, ignoreId, movementType);
    }
    public hasObstacle(q: number, r: number): boolean {
        return MapSpatial.hasObstacle(this, q, r);
    }
    public hasObstacleHash(h: number): boolean {
        return this.obstaclesHash.has(h);
    }
}
