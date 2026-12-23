import { GameEngine } from "../../game";
import { HexUtils } from "../../utils";
import { Hex, HexSpatialLookup } from "../../../types";
import { BLOCK_HEIGHT, HEX_SIZE, GRID_SPATIAL } from "../../../constants";
import { VisualMath } from "../../math/VisualMath";

export class GridSpatial {
    public static getHexAtWorldPoint(wx: number, wy: number, engine: GameEngine, cache?: HexSpatialLookup): Hex | null {
        if (cache?.ensure) {
            cache.ensure(engine);
        }
        // 解算高度步進，匹配視覺投影
        const maxHeight = GRID_SPATIAL.PICK_MAX_HEIGHT; 
        const step = BLOCK_HEIGHT;
        let bestHex: Hex | null = null;
        let bestH: number = GRID_SPATIAL.PICK_INITIAL_HEIGHT;

        for (let h = 0; h <= maxHeight; h += step) {
            // 修正：解算 Y 軸時應考慮 Z 的物理貢獻
            // 視覺投影 vy = y - z -> y = vy + z
            const testY = wy + h; 
            const rounded = HexUtils.fromPx(wx, testY, engine.mapConfig);
            const key = HexUtils.key(rounded);

            let tilePx: number;
            let tilePy: number;
            let tileH: number;

            if (cache) {
                const tile = cache.tileMap.get(key);
                if (!tile) continue;
                tilePx = tile.px;
                tilePy = tile.py;
                tileH = tile.h;
            } else {
                if (!engine.mapKeys.has(key)) continue;
                const pos = HexUtils.toPx(rounded.q, rounded.r, engine.mapConfig);
                tilePx = pos.x;
                tilePy = pos.y;
                tileH = engine.map.getTerrainHeight(rounded.q, rounded.r);
            }

            const visualTopY = VisualMath.getIsoVisualY(tilePy, tileH);
            const dx = Math.abs(wx - tilePx);
            const dy = Math.abs(wy - visualTopY);
            
            if (dx < HEX_SIZE * GRID_SPATIAL.PICK_HALF_WIDTH_FACTOR && dy < HEX_SIZE * GRID_SPATIAL.PICK_HALF_HEIGHT_FACTOR) {
                if (tileH >= bestH) {
                    bestHex = rounded;
                    bestH = tileH;
                }
            }
        }
        return bestHex;
    }
}
