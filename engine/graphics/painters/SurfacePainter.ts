import { HexLayout } from "../../../types";
import { RenderStats } from "../../renderers/RenderStats";
import { TerrainLoopAtlas, loopFrameIndex } from "../../renderers/grid/TerrainLoopAtlas";
import { TERRAIN_LIQUID } from "../../../data/vfx/terrainAmbience";

/** 液面這一格貼哪張圖的哪一格、貼在哪（liquidPlacement 填、drawLiquid 與直接提交共用；來源矩形與目的矩形都是 drawImage 的 9 個參數） */
export interface LiquidPlacement {
    sheet: HTMLCanvasElement;
    sx: number; sy: number; sw: number; sh: number;
    dx: number; dy: number; dw: number; dh: number;
}

export function createLiquidPlacement(): LiquidPlacement {
    return { sheet: null as unknown as HTMLCanvasElement, sx: 0, sy: 0, sw: 0, sh: 0, dx: 0, dy: 0, dw: 0, dh: 0 };
}

const LIQUID_PLACEMENT = createLiquidPlacement();

export const SurfacePainter = {
    resetLiquidStats() {
        TerrainLoopAtlas.resetLiquid();
    },

    getLiquidStats() {
        return TerrainLoopAtlas.getLiquidStats();
    },

    /**
     * 液面：從循環影格快取取圖（顏色、layout、量化後 intensity、硬殼變體各一組，參數在 TERRAIN_LIQUID）。
     * 每次呼叫只做一次 drawImage；影格索引由 time 對週期取模決定，頭尾無縫銜接。
     * variant／phase 由呼叫端依格子雜湊給（鄰格硬殼位置與脈動不同步）。
     */
    drawLiquid(
        ctx: CanvasRenderingContext2D,
        x: number, y: number,
        color: string,
        time: number,
        intensity: number,
        layout: HexLayout = 'FLAT',
        variant: number = 0,
        phase: number = 0
    ) {
        if (RenderStats.enabled) RenderStats.beginSubPhase('liquid');

        const p = LIQUID_PLACEMENT;
        SurfacePainter.liquidPlacement(x, y, color, time, intensity, layout, variant, phase, p);
        ctx.drawImage(p.sheet, p.sx, p.sy, p.sw, p.sh, p.dx, p.dy, p.dw, p.dh);

        if (RenderStats.enabled) RenderStats.endSubPhase('liquid');
    },

    /** drawLiquid 的幾何：選哪一組循環影格與哪一格、貼到哪裡。drawLiquid 與直接提交共用這一份 */
    liquidPlacement(
        x: number, y: number,
        color: string,
        time: number,
        intensity: number,
        layout: HexLayout,
        variant: number,
        phase: number,
        out: LiquidPlacement
    ): void {
        const loop = TERRAIN_LIQUID.loop;
        const set = TerrainLoopAtlas.getLiquid(color, layout, intensity, variant);
        const sh = set.sheet;
        const i = loopFrameIndex(time, loop.period, sh.count, phase);
        out.sheet = sh.canvas;
        out.sx = (i % sh.cols) * sh.fw;
        out.sy = Math.floor(i / sh.cols) * sh.fh;
        out.sw = sh.fw;
        out.sh = sh.fh;
        out.dx = x - set.anchorX;
        out.dy = y - set.anchorY;
        out.dw = set.width;
        out.dh = set.height;
    },
};
