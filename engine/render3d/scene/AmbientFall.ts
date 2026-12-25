// ╔══════════════════════════════════════════════════════════╗
// ║  AmbientFall：空中飄落的小東西（畫面選項 ambientFall）      ║
// ║  職責：戰場上空飄花瓣、雪、灰燼或光塵（依地形，             ║
// ║    R3D_AMBIENT_FALL.BIOMES）；一個 InstancedMesh、一次繪製。║
// ║  上游：R3D_AMBIENT_FALL、TerrainMesh 的戰場中心與半徑。     ║
// ║  [ARCH] 位置是每片自己的相位算出來的（起點雜湊＋時間），   ║
// ║    不存狀態、不配置；時間用真實時間（暫停時照樣飄）。       ║
// ║  [ARCH] 建構時就掛進場景（沒有實例時數量 0），開門前的      ║
// ║    著色器暖機會編到它。                                     ║
// ╚══════════════════════════════════════════════════════════╝

import { Color, DoubleSide, InstancedMesh, Matrix4, MeshLambertMaterial, PlaneGeometry, Quaternion, Vector3, type Scene } from 'three';
import { R3D_AMBIENT_FALL as F } from '../../../constants/render3d';
import type { SceneTheme } from '../../../types';
import { floatXorHash2 } from '../../math/hash';
import { uploadIfChanged } from './instanceUpload';

type BiomeKey = SceneTheme['textureType'];

export function createAmbientFall(scene: Scene): AmbientFall {
    return new AmbientFall(scene);
}

export class AmbientFall {
    private readonly mesh: InstancedMesh<PlaneGeometry, MeshLambertMaterial>;
    private readonly matrix = new Matrix4();
    private readonly position = new Vector3();
    private readonly rotation = new Quaternion();
    private readonly scale = new Vector3();
    private readonly axis = new Vector3();
    private readonly color = new Color();
    private biome: BiomeKey | null = null;

    constructor(scene: Scene) {
        // 又透明又雙面的內建材質 three 預設畫兩次、每次都重算著色器設定；這是薄片，一次就夠（ADR 0084）
        const material = new MeshLambertMaterial({ side: DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false, opacity: F.OPACITY });
        this.mesh = new InstancedMesh(new PlaneGeometry(1, 1), material, F.MAX);
        // 先建出實例色緩衝：暖機時編到的就是有實例色的那一支，開門後不會因為第一次 setColorAt 重編
        this.mesh.setColorAt(0, this.color.setRGB(1, 1, 1));
        this.mesh.count = 0;
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = F.RENDER_ORDER;
        scene.add(this.mesh);
    }

    /**
     * @param biome 目前的地形
     * @param center 戰場中心（場景座標）；radius 戰場半徑（場景單位）
     * @param timeS 真實時間（秒）
     */
    public sync(biome: BiomeKey, center: Vector3, radius: number, timeS: number): void {
        const cfg = F.BIOMES[biome];
        if (!cfg || radius <= 0) {
            this.mesh.count = 0;
            this.mesh.visible = false;
            return;
        }
        if (this.biome !== biome) {
            this.biome = biome;
            this.mesh.material.emissive.setHex(cfg.color).multiplyScalar(cfg.glow);
        }
        const n = Math.min(F.MAX, cfg.count);
        const spread = radius * F.SPREAD_OF_RADIUS;
        for (let i = 0; i < n; i++) {
            const h0 = floatXorHash2(i, 1, F.SEED), h1 = floatXorHash2(i, 2, F.SEED), h2 = floatXorHash2(i, 3, F.SEED), h3 = floatXorHash2(i, 4, F.SEED);
            // 每片自己的週期：從頂落到底（cfg.speed 為負＝往上飄，熔岩的灰燼）
            const cycle = F.HEIGHT / Math.abs(cfg.speed);
            const phase = ((timeS / cycle + h3) % 1 + 1) % 1;
            const y = cfg.speed > 0 ? F.HEIGHT * (1 - phase) : F.HEIGHT * phase;
            const ang = h0 * Math.PI * 2;
            const dist = Math.sqrt(h1) * spread;
            const sway = Math.sin(timeS * F.SWAY_FREQ + h2 * Math.PI * 2) * cfg.sway;
            this.position.set(center.x + Math.cos(ang) * dist + sway, center.y + F.BASE_Y + y, center.z + Math.sin(ang) * dist + sway * F.SWAY_Z);
            this.axis.set(h1 - 0.5, h2 - 0.5 + F.AXIS_LIFT, h0 - 0.5).normalize();
            this.rotation.setFromAxisAngle(this.axis, timeS * cfg.spin * (h2 + 0.5) + h3 * Math.PI * 2);
            const size = cfg.size * (F.SIZE_MIN + (1 - F.SIZE_MIN) * h2);
            this.scale.set(size, size * cfg.aspect, size);
            this.mesh.setMatrixAt(i, this.matrix.compose(this.position, this.rotation, this.scale));
            this.color.setHex(cfg.color).multiplyScalar(1 - F.COLOR_JITTER * h0);
            this.mesh.setColorAt(i, this.color);
        }
        this.mesh.count = n;
        this.mesh.visible = n > 0;
        this.mesh.instanceMatrix.needsUpdate = true;
        if (this.mesh.instanceColor) uploadIfChanged(this.mesh.instanceColor, n);
    }
}
