
import { GameEngine } from "../../game";
import { HexUtils } from "../../utils";
import { HexLayout } from "../../../types";
import { HexMath } from "../../math/HexMath";
import { HexGeometry } from "../../graphics/utils/HexGeometry";

export interface CachedTile {
    q: number;
    r: number;
    px: number;
    py: number;
    h: number;
    key: string;
}

const EDGE_COUNT = 6;
const edgeTables = new Map<HexLayout, readonly number[]>();

/**
 * 「邊 → 鄰格方向」對照：[i]＝HexGeometry.getVertices 的邊 i（頂點 i → i+1）外側那個鄰格在 HexMath.directions 的索引。
 * 由 HexMath.neighbors（鄰格方向）與 HexUtils.toPx（等距投影後的鄰格中心位置）推導：
 * 取鄰格中心的相對方向，找最接近的邊中點（夾角餘弦最大）。每種 layout 只算一次。
 */
export function getEdgeTable(layout: HexLayout): readonly number[] {
    const cached = edgeTables.get(layout);
    if (cached) return cached;

    const cfg = { w: 1, h: 1, offsetX: 0, offsetY: 0, layout };
    const verts = HexGeometry.getVertices(1, true, layout);
    const origin = HexUtils.toPx(0, 0, cfg);
    const nbs = HexMath.neighbors({ q: 0, r: 0 });

    const edgeToDir: number[] = new Array(EDGE_COUNT).fill(-1);
    for (let d = 0; d < nbs.length; d++) {
        const p = HexUtils.toPx(nbs[d].q, nbs[d].r, cfg);
        const dx = p.x - origin.x, dy = p.y - origin.y;
        const dl = Math.hypot(dx, dy);
        let best = -1, bestCos = -Infinity;
        for (let i = 0; i < EDGE_COUNT; i++) {
            const a = verts[i], b = verts[(i + 1) % EDGE_COUNT];
            const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
            const cos = (dx * mx + dy * my) / (dl * Math.hypot(mx, my));
            if (cos > bestCos) { bestCos = cos; best = i; }
        }
        if (edgeToDir[best] !== -1) throw new Error(`GridCache.getEdgeTable: edge ${best} claimed twice (layout ${layout})`);
        edgeToDir[best] = d;
    }
    if (edgeToDir.some(v => v === -1)) throw new Error(`GridCache.getEdgeTable: incomplete mapping (layout ${layout})`);

    edgeTables.set(layout, edgeToDir);
    return edgeToDir;
}

/**
 * 計算單格六條邊（索引對應 HexGeometry.getVertices 的邊 i：頂點 i → i+1，經 getEdgeTable 對到鄰格方向）
 * 的鄰格高度落差（heightAt 對不存在的格回傳 undefined），寫進 out 並回傳它：
 * - 有鄰格：h − 鄰格高度（正＝鄰格較低／崖落差，0＝平地，負＝鄰格較高）
 * - 沒有鄰格（邊界格）：voidDrop，視為往虛空落差，不視為較高的鄰格。
 * 地塊（TerrainMesh）與地被（GroundCover）共用，鄰格判定只定義在此。
 */
export function computeEdgeDrops(
    q: number,
    r: number,
    h: number,
    layout: HexLayout,
    heightAt: (q: number, r: number) => number | undefined,
    out: Float32Array,
    voidDrop: number,
): Float32Array {
    const table = getEdgeTable(layout);
    for (let i = 0; i < EDGE_COUNT; i++) {
        const dir = HexMath.directions[table[i]];
        const nh = heightAt(q + dir.q, r + dir.r);
        out[i] = nh === undefined ? voidDrop : h - nh;
    }
    return out;
}

export class GridCache {
    public tileMap: Map<string, CachedTile> = new Map();
    public tileList: CachedTile[] = []; 
    private lastMapVersion: number = -1;

    public reset() {
        this.tileMap.clear();
        this.tileList = [];
        this.lastMapVersion = -1;
    }

    public ensure(engine: GameEngine) {
        if (this.lastMapVersion !== engine.mapVersion || this.tileList.length === 0) {
            this.rebuild(engine);
        }
    }

    private rebuild(engine: GameEngine) {
        this.tileList = [];
        this.tileMap.clear();
        this.lastMapVersion = engine.mapVersion;
        
        engine.mapKeys.forEach(k => {
            const [q, r] = k.split(',').map(Number);
            // Use standard HexUtils which delegates to HexMath for precision
            const pos = HexUtils.toPx(q, r, engine.mapConfig);
            const h = engine.map.getTerrainHeight(q, r);
            
            const tile: CachedTile = { q, r, px: pos.x, py: pos.y, h, key: k };
            
            this.tileList.push(tile);
            this.tileMap.set(k, tile);
        });

        // Painter's Algorithm: Sort by visual depth (Screen Y)
        // This ensures back tiles are drawn before front tiles.
        this.tileList.sort((a, b) => a.py - b.py);
    }
}
