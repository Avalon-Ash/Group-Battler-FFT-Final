// ╔══════════════════════════════════════════════════════════╗
// ║  HeadMarks — 頭頂的立體標記：暈眩的星星、恐懼的骷髏        ║
// ║  職責：依 headMarkOf（StatusActivity）替每隻單位擺標記。   ║
// ║        星星繞著頭轉、後面拖光；骷髏浮在頭上發抖。          ║
// ║  上游：UnitLayer.headTop（這一幀頭骨的位置，低頭就跟著低）║
// ║  、WorldSpace、R3D_HEAD_MARK。                             ║
// ║  [ARCH] 有深度：繞到頭後面會被頭擋住。排在被擋住剪影之後， ║
// ║  才不會被當成擋住單位的東西（剪影會把它染成陣營色）。      ║
// ║  [ARCH] 明暗與描邊烘在頂點色裡、不受光：五種地形都一樣亮。 ║
// ║  每種形狀一個 InstancedMesh。                              ║
// ║  [ARCH] 位置由戰鬥時間算出，不存狀態；暫停就停。           ║
// ║  [ARCH] 建構時就掛進場景（沒有標記時數量 0），開門前的     ║
// ║  著色器暖機會編到它。                                      ║
// ╚══════════════════════════════════════════════════════════╝
import {
    AdditiveBlending, BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Euler, Float32BufferAttribute,
    InstancedMesh, Matrix4, MeshBasicMaterial, Object3D, Quaternion, SphereGeometry, Vector3, type Camera, type Scene,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HUD_ANCHOR } from '../../../../constants';
import { R3D_HEAD_MARK as M } from '../../../../constants/render3d';
import { resolveBodyType } from '../../../../data/units/appearance/bodyTypes';
import { projectionTopHeight } from '../../../../data/units/appearance/projection';
import { STATUS_PARTS } from '../../../../data/vfx/status_parts';
import type { Agent } from '../../../game';
import { headMarkOf, statusFraction } from '../../../renderers/status/StatusActivity';
import { WorldSpace } from '../../WorldSpace';
import type { UnitLayer } from './UnitLayer';
import { uploadIfChanged } from '../instanceUpload';

const TAU = Math.PI * 2;
const LIGHT = new Vector3(...M.LIGHT).normalize();

/** 依每面朝向把明暗寫進頂點色 */
function shade(source: BufferGeometry, lit: string, dark: string): BufferGeometry {
    const g = source.index ? source.toNonIndexed() : source;
    g.deleteAttribute('uv');
    const normal = g.attributes.normal, n = new Vector3(), a = new Color(dark), b = new Color(lit), c = new Color(), colors: number[] = [];
    for (let i = 0; i < normal.count; i++) {
        const k = (n.fromBufferAttribute(normal, i).dot(LIGHT) + 1) / 2;
        colors.push(...c.lerpColors(a, b, k * k * (3 - 2 * k)).toArray());
    }
    g.setAttribute('color', new Float32BufferAttribute(colors, 3));
    return g;
}

/** 加上描邊：放大一圈、內外翻面的外殼 */
function withInk(body: BufferGeometry, ink: string, scale: number): BufferGeometry {
    const hull = body.clone().scale(scale, scale, scale), p = hull.attributes.position, c = new Color(ink), v = new Vector3(), w = new Vector3();
    for (let i = 0; i < p.count; i += 3) {
        v.fromBufferAttribute(p, i + 1);
        w.fromBufferAttribute(p, i + 2);
        p.setXYZ(i + 1, w.x, w.y, w.z);
        p.setXYZ(i + 2, v.x, v.y, v.z);
    }
    for (let i = 0; i < p.count; i++) hull.attributes.color.setXYZ(i, c.r, c.g, c.b);
    return mergeGeometries([body, hull]);
}

/** 切面五角星：前後各一個尖頂（半徑 1） */
function starGeometry(): BufferGeometry {
    const S = M.STARS, points = S.POINTS * 2, pos: number[] = [];
    const rim = (i: number) => {
        const r = i % 2 ? S.INNER : 1, a = TAU / 4 + (i / points) * TAU;
        return [Math.cos(a) * r, Math.sin(a) * r, 0];
    };
    for (let i = 0; i < points; i++) {
        const a = rim(i), b = rim(i + 1);
        pos.push(...a, ...b, 0, 0, S.RIDGE, ...b, ...a, 0, 0, -S.RIDGE);
    }
    const g = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return withInk(shade(g, S.LIT, S.DARK), S.INK, S.INK_SCALE);
}

const SHAPES = {
    ball: ([r, w, h]: readonly number[]) => new SphereGeometry(r, w, h),
    tube: ([top, bottom, h, n]: readonly number[]) => new CylinderGeometry(top, bottom, h, n),
    cone: ([r, h, n]: readonly number[]) => new ConeGeometry(r, h, n),
    box: ([x, y, z]: readonly number[]) => new BoxGeometry(x, y, z),
} as const;

/** 小骷髏：照零件表（R3D_HEAD_MARK.SKULL.PARTS）拼起來 */
function skullGeometry(): BufferGeometry {
    const K = M.SKULL, parts = K.PARTS.flatMap(({ shape, dims, at: [x, y, z], size, tilt, hole, mirror }) =>
        (mirror ? [1, -1] : [1]).map((side) => shade(
            SHAPES[shape](dims).scale(...size).rotateZ(side * tilt).translate(side * x, y, z),
            hole ? K.HOLE : K.LIT, hole ? K.HOLE : K.DARK,
        )));
    return withInk(mergeGeometries(parts), K.INK, K.INK_SCALE);
}

/** 星星後面的光：半徑 1 的一段圓弧，頭寬尾尖、往尾端淡掉 */
function trailGeometry(): BufferGeometry {
    const T = M.STARS.TRAIL, pos: number[] = [], colors: number[] = [], index: number[] = [], c = new Color(T.COLOR);
    for (let i = 0; i <= T.STEPS; i++) {
        const u = i / T.STEPS, a = -u * T.ARC_RAD;
        for (const s of [-1, 1]) {
            pos.push(Math.cos(a), s * (1 - u) ** T.TAPER, Math.sin(a));
            colors.push(c.r, c.g, c.b, (1 - u) ** T.FADE);
        }
        if (i < T.STEPS) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(pos, 3)).setAttribute('color', new Float32BufferAttribute(colors, 4));
    g.setIndex(index);
    return g;
}

export class HeadMarks {
    private readonly solid = new MeshBasicMaterial({ vertexColors: true, transparent: true });
    private readonly light = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true, blending: AdditiveBlending });
    public readonly stars = this.mesh(starGeometry(), this.solid, M.STARS.COUNT, 0);
    public readonly skulls = this.mesh(skullGeometry(), this.solid, 1, 0);
    public readonly trails = this.mesh(trailGeometry(), this.light, M.STARS.COUNT, 1);
    private readonly all = [this.stars, this.skulls, this.trails];
    private readonly top = new Vector3();
    private readonly toCamera = new Vector3();
    private readonly screenUp = new Vector3();
    private readonly facing = new Quaternion();
    private readonly turn = new Quaternion();
    private readonly euler = new Euler();
    private readonly matrix = new Matrix4();
    private readonly at = new Vector3();
    private readonly size = new Vector3();
    private units: UnitLayer | null = null;
    private time = 0;

    constructor(scene: Scene) {
        scene.add(...this.all);
    }

    /** time 是戰鬥時間；在 UnitLayer.sync 之後呼叫 */
    public sync(units: UnitLayer, camera: Camera, time: number): void {
        this.stars.count = this.skulls.count = this.trails.count = 0;
        this.units = units;
        this.time = time;
        this.facing.copy(camera.quaternion);
        this.toCamera.set(0, 0, 1).applyQuaternion(camera.quaternion);
        this.screenUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
        units.forEach(this.place);
        for (const mesh of this.all) {
            mesh.visible = mesh.count > 0;
            if (mesh.visible) uploadIfChanged(mesh.instanceMatrix, mesh.count);
        }
    }

    public dispose(): void {
        for (const mesh of this.all) {
            mesh.removeFromParent();
            mesh.geometry.dispose();
            mesh.dispose();
        }
        this.solid.dispose();
        this.light.dispose();
    }

    private readonly place = (agent: Agent, root: Object3D): void => {
        const key = headMarkOf(agent);
        if (!key || !this.units?.headTop(agent, this.top)) return;
        const grow = Math.min(1, statusFraction(key, agent) / M.SHRINK);
        // 血條的下緣在畫面上多高：頭髮高的角色，標記往下壓，不伸進血條
        const roof = root.position.dot(this.screenUp) + WorldSpace.groundLength(projectionTopHeight(resolveBodyType(agent)) + HUD_ANCHOR.barHeadMargin - M.BAR_BELOW_ANCHOR_PX);
        if (STATUS_PARTS[key].headMark === 'stars') this.placeStars(roof, grow);
        else this.placeSkull(roof, grow);
    };

    private placeStars(roof: number, grow: number): void {
        const S = M.STARS, t = this.time, { top } = this;
        const orbit = WorldSpace.groundLength(S.ORBIT_PX), size = WorldSpace.groundLength(S.SIZE_PX) * grow;
        top.y += WorldSpace.heightLength(S.LIFT_PX);
        // 繞到最後面的那一顆在畫面上最高
        this.keepBelow(top, roof - size - orbit * -this.screenUp.z);
        for (let i = 0; i < S.COUNT; i++) {
            const a = (i / S.COUNT) * TAU + t * S.SPEED;
            this.at.set(top.x + Math.cos(a) * orbit, top.y + WorldSpace.heightLength(Math.sin(a * 2 + i) * S.WAVE_PX), top.z + Math.sin(a) * orbit);
            this.turn.setFromEuler(this.euler.set(S.PITCH_RAD, Math.sin(t * S.YAW_SPEED + i * 2) * S.YAW_RAD, t * S.SPIN + i)).premultiply(this.facing);
            this.put(this.stars, this.size.setScalar(size));
            this.turn.setFromEuler(this.euler.set(0, -a, 0));
            this.at.x = top.x;
            this.at.z = top.z;
            this.put(this.trails, this.size.set(orbit, WorldSpace.heightLength(S.TRAIL.HALF_PX) * grow, orbit));
        }
    }

    private placeSkull(roof: number, grow: number): void {
        const K = M.SKULL, t = this.time, size = WorldSpace.groundLength(K.SIZE_PX) * grow;
        this.at.copy(this.top);
        this.at.x += WorldSpace.groundLength(Math.sin(t * K.SHIVER_SPEED) * K.SHIVER_PX);
        this.at.y += WorldSpace.heightLength(K.LIFT_PX + Math.sin(t * K.BOB_SPEED) * K.BOB_PX);
        this.keepBelow(this.at, roof - size);
        // 往鏡頭推：正交相機，畫面上不會動，只是不會埋進高高的頭髮裡
        this.at.addScaledVector(this.toCamera, WorldSpace.groundLength(K.TOWARD_CAMERA_PX));
        this.turn.setFromEuler(this.euler.set(K.PITCH_RAD, Math.sin(t * K.YAW_SPEED) * K.YAW_RAD, Math.sin(t * K.ROLL_SPEED) * K.ROLL_RAD)).premultiply(this.facing);
        this.put(this.skulls, this.size.setScalar(size));
    }

    /** 沿畫面的上下方向把點壓到這個高度以下 */
    private keepBelow(point: Vector3, height: number): void {
        const over = point.dot(this.screenUp) - height;
        if (over > 0) point.addScaledVector(this.screenUp, -over);
    }

    private put(mesh: InstancedMesh, size: Vector3): void {
        if (mesh.count < mesh.instanceMatrix.count) mesh.setMatrixAt(mesh.count++, this.matrix.compose(this.at, this.turn, size));
    }

    private mesh(geometry: BufferGeometry, material: MeshBasicMaterial, perUnit: number, after: number): InstancedMesh {
        const mesh = new InstancedMesh(geometry, material, M.MAX_UNITS * perUnit);
        mesh.count = 0;
        mesh.frustumCulled = false;
        mesh.renderOrder = M.RENDER_ORDER + after;
        return mesh;
    }
}
