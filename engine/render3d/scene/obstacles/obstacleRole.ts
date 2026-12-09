// ╔══════════════════════════════════════════════════════════╗
// ║  obstacleRole — 障礙物在場景結構裡的角色與造形挑選（純函式）║
// ║  職責：只看六個鄰格的事實（是不是路、是不是障礙物、高度）  ║
// ║        決定這個障礙物是門柱、崖頂、成團還是孤立；再用格座  ║
// ║        標的三色著色挑造形與朝向。                          ║
// ║  上游：ObstacleLayer（地圖版本變了才重算）。               ║
// ║  [ARCH] ADR 0044：角色不存進地圖，繪製層從路格與高度推；   ║
// ║  不照抄生成器的擺放邏輯，換配方也適用（scene-design §2.1 的║
// ║  鄰格查表）。                                              ║
// ║  [ARCH] 六角格相鄰兩格的 (q − r) mod 3 一定不同，所以用它  ║
// ║  挑造形與朝向：相鄰的障礙物不會同造形同朝向。              ║
// ╚══════════════════════════════════════════════════════════╝

import { HexUtils } from '../../../utils';

/** 優先序由前到後：貼路 → 貼崖 → 有相鄰障礙物 → 孤立 */
export type ObstacleRole = 'GATE' | 'RIDGE' | 'CLUMP' | 'LONE';

export interface ObstacleSurroundings {
    isRoad(q: number, r: number): boolean;
    isObstacle(q: number, r: number): boolean;
    /** 地形高度（世界像素）；不在地圖上回 undefined */
    heightOf(q: number, r: number): number | undefined;
}

/** 相鄰格三色著色的顏色數（六角格的最小值） */
export const HEX_COLORS = 3;

/**
 * @param ridgeDropPx 往相鄰格的落差達到這個高度（世界像素）才算崖頂
 */
export function obstacleRole(q: number, r: number, around: ObstacleSurroundings, ridgeDropPx: number): ObstacleRole {
    const here = around.heightOf(q, r) ?? 0;
    let road = false;
    let ridge = false;
    let clump = false;
    for (const n of HexUtils.neighbors({ q, r })) {
        if (around.isRoad(n.q, n.r)) road = true;
        if (around.isObstacle(n.q, n.r)) clump = true;
        const h = around.heightOf(n.q, n.r);
        if (h !== undefined && here - h >= ridgeDropPx) ridge = true;
    }
    if (road) return 'GATE';
    if (ridge) return 'RIDGE';
    return clump ? 'CLUMP' : 'LONE';
}

/** 相鄰兩格一定不同的 0～2 */
export function hexColor(q: number, r: number): number {
    return (((q - r) % HEX_COLORS) + HEX_COLORS) % HEX_COLORS;
}

export interface ObstaclePick {
    /** 這個角色的造形清單裡的第幾個 */
    shape: number;
    /** 繞 Y 軸轉幾步（一步 60 度，0～5）；相鄰兩格不同 */
    turn: number;
}

/**
 * @param shapeCount 這個角色有幾種造形（≥ 1）
 * @param flip 這一格固定的 0～1 雜湊值，只用來決定要不要多轉半圈
 */
export function pickObstacle(q: number, r: number, shapeCount: number, flip: number, out: ObstaclePick): ObstaclePick {
    const color = hexColor(q, r);
    out.shape = color % shapeCount;
    out.turn = color + (flip < 0.5 ? 0 : HEX_COLORS);
    return out;
}
