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
