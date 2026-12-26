// ╔══════════════════════════════════════════════════════════╗
// ║  cameraFraming — 取景的純計算（ADR 0086）                  ║
// ║  職責：框住一個範圍要多大倍率、中心在哪；全島取景。        ║
// ║  上游：DirectorSystem、開場置中（useGameCamera）。         ║
// ║  [ARCH] 座標是畫面上的世界位置（已扣高度）；回傳的中心是   ║
// ║  有效區域的中心，讓開 UI 的位移由呼叫端加。                ║
// ╚══════════════════════════════════════════════════════════╝

import { BLOCK_HEIGHT, GAME_CAMERA_FIT, HEX_SIZE } from '../../constants';
import type { GameEngine } from '../game';
import { HexUtils } from '../utils';

export interface Box { minX: number; maxX: number; minY: number; maxY: number }
export interface ShotFrame { x: number; y: number; zoom: number }
/** fits＝全島放得下；false＝被縮放下限卡住，兩側在畫面外 */
export interface LandFrame extends ShotFrame { fits: boolean }

export function boxOf(points: readonly { x: number; y: number }[], margin: number): Box | null {
    if (points.length === 0) return null;
    const box = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
    for (const p of points) {
        box.minX = Math.min(box.minX, p.x - margin);
        box.maxX = Math.max(box.maxX, p.x + margin);
        box.minY = Math.min(box.minY, p.y - margin);
        box.maxY = Math.max(box.maxY, p.y + margin);
    }
    return box;
}

/** 剛好框住：中心與沒夾過的倍率 */
export function fitBox(box: Box, w: number, h: number): ShotFrame {
    return {
        x: (box.minX + box.maxX) / 2,
        y: (box.minY + box.maxY) / 2,
        zoom: Math.min(w / (box.maxX - box.minX), h / (box.maxY - box.minY)),
    };
}

/** 現在還在的地塊頂面範圍；沒有地塊回 null */
export function landBox(engine: GameEngine): Box | null {
    const tops: { x: number; y: number }[] = [];
    for (const key of engine.mapKeys) {
        const [q, r] = key.split(',').map(Number);
        const p = HexUtils.toPx(q, r, engine.mapConfig);
        tops.push({ x: p.x, y: p.y - engine.getTerrainHeight(q, r) });
    }
    return boxOf(tops, HEX_SIZE * GAME_CAMERA_FIT.PAD_HEXES / 2);
}

export function landFrame(box: Box, layout: 'FLAT' | 'POINTY', w: number, h: number): LandFrame {
    const f = fitBox(box, w, h);
    const offset = layout === 'FLAT' ? GAME_CAMERA_FIT.FLAT_OFFSET_BLOCKS : GAME_CAMERA_FIT.POINTY_OFFSET_BLOCKS;
    return {
        x: f.x,
        y: f.y + BLOCK_HEIGHT * offset,
        zoom: Math.max(GAME_CAMERA_FIT.MIN_ZOOM, Math.min(GAME_CAMERA_FIT.MAX_ZOOM, f.zoom)),
        fits: f.zoom >= GAME_CAMERA_FIT.MIN_ZOOM,
    };
}
