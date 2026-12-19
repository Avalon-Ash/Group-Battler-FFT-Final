// 沙漠閃黑（2026-12-19）：障礙物模型裡面積趨近 0 的三角形，法線算不出來（NaN），泛光把那一個像素擴成整塊純黑。
// 走 ObstacleLayer 真正的載入路徑檢查每一個模型檔；顯示卡上的實跑檢查是 npm run r3d:nan-check。
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import * as path from 'node:path';
import { Quaternion, Vector3, type InstancedMesh, type MeshLambertMaterial } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { R3D_OBSTACLE } from '../constants/render3d';
import { ObstacleLayer } from '../engine/render3d/scene/obstacles/ObstacleLayer';

const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'public', R3D_OBSTACLE.DIR);
/** 三角形的高 ÷ 最長邊：低於它就是 32 位元浮點分不出面積 */
const MIN_ASPECT = 1e-6;
const files = readdirSync(DIR).filter((f) => f.endsWith('.glb'));

async function loadLayer(file: string): Promise<ObstacleLayer> {
    vi.spyOn(GLTFLoader.prototype, 'load').mockImplementation(function (this: GLTFLoader, _url, onLoad, _progress, onError) {
        const bytes = readFileSync(path.join(DIR, file));
        this.parse(new Uint8Array(bytes).buffer, '', onLoad, onError);
    });
    const layer = new ObstacleLayer();
    const shape = { file, heightPx: 1, color: 0xffffff };
    layer.isSettled(shape);
    await vi.waitFor(() => expect(layer.isSettled(shape)).toBe(true));
    return layer;
}
const meshOf = (layer: ObstacleLayer) => layer.group.children[0] as InstancedMesh;

afterEach(() => { vi.restoreAllMocks(); });

describe('3D 障礙物模型的法線', () => {
    it('有模型檔可以檢查', () => expect(files.length).toBeGreaterThan(0));

    it.each(files)('%s：沒有退化的三角形，每個法線都是單位長', async (file) => {
        const { geometry } = meshOf(await loadLayer(file));
        const pos = geometry.getAttribute('position');
        const normal = geometry.getAttribute('normal');
        const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
        let slivers = 0;
        let badNormals = 0;
        for (let i = 0; i < pos.count; i += 3) {
            a.fromBufferAttribute(pos, i);
            b.fromBufferAttribute(pos, i + 1).sub(a);
            c.fromBufferAttribute(pos, i + 2).sub(a);
            const longestSq = Math.max(b.lengthSq(), c.lengthSq(), b.distanceToSquared(c));
            if (!(b.cross(c).length() > longestSq * MIN_ASPECT)) slivers++;
            for (let v = i; v < i + 3; v++) if (!(Math.abs(a.fromBufferAttribute(normal, v).length() - 1) < 1e-3)) badNormals++;
        }
        expect({ slivers, badNormals }).toEqual({ slivers: 0, badNormals: 0 });
    });

    it('材質讀幾何的面法線，不用螢幕導數重算（導數是 0 時 normalize 得到 NaN）', async () => {
        const mesh = meshOf(await loadLayer(files[0]));
        expect((mesh.material as MeshLambertMaterial).flatShading).toBe(false);
    });

    it.each([[0, 0], [1, 1]])('高度 %s 的額外模型畫 %s 個（壓成一片時法線換算會除以 0）', async (height, drawn) => {
        const layer = await loadLayer(files[0]);
        const shape = { file: files[0], heightPx: 1, color: 0xffffff };
        layer.setExtras([{ shape, position: new Vector3(), rotation: new Quaternion(), height, half: [1, 1] }]);
        const map = { generation: 0, obstacles: new Map(), roads: new Set<string>(), hasObstacle: () => false, heightMap: new Map() };
        layer.sync({ ops: [], count: 0 }, { w: 1, h: 1, offsetX: 0, offsetY: 0, layout: 'FLAT' }, map);
        expect(meshOf(layer).count).toBe(drawn);
    });
});
