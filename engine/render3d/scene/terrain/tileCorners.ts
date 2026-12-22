// 地塊頂面六個角的場景位置（格心為原點、y＝0）。地塊稜柱（TerrainMesh.buildPrism）與地被層（GroundCover）共用，
// 角的順序就是 computeEdgeDrops 的邊順序（邊 i＝角 i 到角 i+1）。

import { Vector3 } from 'three';
import { HEX_SIZE } from '../../../../constants';
import type { HexLayout } from '../../../../types';
import { HexGeometry } from '../../../graphics/utils/HexGeometry';
import { WorldSpace } from '../../WorldSpace';

export function tileCorners(layout: HexLayout): Vector3[] {
    return HexGeometry.getVertices(HEX_SIZE, false, layout).map((v) => WorldSpace.fromUnprojected(v.x, v.y, 0, new Vector3()));
}

/** 六角的一條邊：兩端、外法線、中心到邊的距離 */
export interface PrismEdge {
    a: Vector3;
    b: Vector3;
    nx: number;
    nz: number;
    apothem: number;
}

/** 六條邊，順序同角（邊 i 從角 i 到角 i＋1） */
export function hexEdges(corners: readonly Vector3[]): PrismEdge[] {
    return corners.map((a, i) => {
        const b = corners[(i + 1) % corners.length];
        // 外法線是這條邊中點的方向
        const apothem = Math.hypot(a.x + b.x, a.z + b.z) / 2;
        return { a, b, nx: (a.x + b.x) / 2 / apothem, nz: (a.z + b.z) / 2 / apothem, apothem };
    });
}
