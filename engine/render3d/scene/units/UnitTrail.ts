// ╔══════════════════════════════════════════════════════════╗
// ║  UnitTrail — 衝刺拖曳光、起訖地面光環與刀光                ║
// ║  職責：沿衝刺路徑拉一條陣營色光帶（頭寬亮、尾窄淡），       ║
// ║        起點與終點各一圈短暫的地面光環；揮刀時畫刀剛掃過的   ║
// ║        那一片（ADR 0070）。                                 ║
// ║  上游：RenderPipeline.worldOps 裡 UNIT op 的 UnitFrame     ║
// ║        （ghosts／ghostCount，已含 AFTERIMAGE.LINGER_SEC    ║
// ║        停留淡出，RenderSpec §10）；不新增模擬狀態。         ║
// ║  [ARCH] 座標只經 WorldSpace（fromUnitFrame、fromGroundPlane║
// ║  、groundLength；RenderSpec §15），本檔不自己換算座標。     ║
// ║  [ARCH] 陣營色只讀 constants/palette.ts 的 TEAM_COLORS；    ║
// ║  光帶與光環參數只在 constants/render3d.ts 的 R3D_TRAIL。    ║
// ║  [ARCH] 刀光的位置＝BladePath（動作本身的路）× UnitLayer    ║
// ║  給的模型矩陣，往回取 BLADE.TAIL_S 秒；亮度看刀尖當時多快， ║
// ║  所以不必知道現在是抬手還是揮擊。                           ║
// ║  [ARCH] 純函式 computeUnitTrail 由 UnitFrame 導出點列與     ║
// ║  起訖光環，無跨幀狀態；全部單位的光帶與光環共用一個動態網格 ║
// ║  （一次繪製，加法混合、深度測試開、深度寫入關），每幀原地   ║
// ║  重寫頂點緩衝，零每幀配置。著色器暖機由世界閘門的           ║
// ║  ShaderWarmup 經 createWarmupMesh 涵蓋（ADR 0041 第 7 條）。║
// ╚══════════════════════════════════════════════════════════╝

import {
    AdditiveBlending,
    BufferAttribute,
    BufferGeometry,
    Color,
    DoubleSide,
    DynamicDrawUsage,
    Group,
    Mesh,
    ShaderMaterial,
    Vector3,
} from 'three';
import { AFTERIMAGE, TEAM_COLORS } from '../../../../constants';
import { R3D_TRAIL } from '../../../../constants/render3d';
import { Team } from '../../../../types';
import { RenderOpType, type RenderOpsView } from '../../../renderers/RenderList';
import type { UnitFrame } from '../../../renderers/frame/UnitFrame';
import { swingProgress } from '../../../../data/units/appearance/swing';
import { WorldSpace } from '../../WorldSpace';
import { bladeAt } from './BladePath';
import type { UnitLayer, UnitSwing } from './UnitLayer';

interface TrailRibbonPoint {
    x: number;
    y: number;
    z: number;
    width: number;
    alpha: number;
}

interface TrailRing {
    x: number;
    y: number;
    z: number;
    radius: number;
    alpha: number;
}

interface UnitTrailData {
    pointCount: number;
    readonly points: readonly TrailRibbonPoint[];
    color: string;
    hasRings: boolean;
    readonly startRing: TrailRing;
    readonly endRing: TrailRing;
}

const MAX_RIBBON_POINTS = AFTERIMAGE.MAX_GHOSTS + 1;
const VERTS_PER_QUAD = 4;
const INDICES_PER_QUAD = 6;
const POS_SIZE = 3;
const UV_SIZE = 2;
const COLOR_SIZE = 4;
const KIND_SIZE = 1;
const KIND_RIBBON = 0;
const KIND_RING = 1;
const KIND_BLADE = 2;
const TANGENT_EPS = 1e-6;

const pointScratch = new Vector3();
const bladeBase = new Vector3();
const bladeTip = new Vector3();

/** 陣營色只讀 TEAM_COLORS；預先轉成線性 RGB 給頂點屬性，避免每幀解析色碼 */
const TEAM_LINEAR_RGB: Readonly<Record<Team, Color>> = {
    [Team.BLUE]: new Color(TEAM_COLORS[Team.BLUE].primary),
    [Team.RED]: new Color(TEAM_COLORS[Team.RED].primary),
};

const TRAIL_VERTEX_SHADER = /* glsl */ `
attribute vec4 color;
attribute float aKind;

varying vec2 vUv;
varying vec4 vColor;
varying float vKind;

void main() {
    vUv = uv;
    vColor = color;
    vKind = aKind;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const TRAIL_FRAGMENT_SHADER = /* glsl */ `
uniform float uGain;
uniform float uCoreMix;
uniform float uRingInner;
uniform vec2 uBlade;

varying vec2 vUv;
varying vec4 vColor;
varying float vKind;

void main() {
    float mask;
    float core;
    if (vKind < 0.5) {
        float across = clamp(1.0 - abs(vUv.x), 0.0, 1.0);
        mask = across * across;
        core = mask * mask;
    } else if (vKind > 1.5) {
        // 刀掃過的面：x 0＝刀根、1＝刀尖，越近刀尖越亮，尖端收邊
        float x = vUv.x;
        mask = x * x * (1.0 - smoothstep(0.93, 1.0, x));
        core = smoothstep(0.45, 0.95, x) * uBlade.x / max(uCoreMix, 0.001);
    } else {
        float r = length(vUv);
        float mid = (uRingInner + 1.0) * 0.5;
        float band = smoothstep(uRingInner, mid, r) * (1.0 - smoothstep(mid, 1.0, r));
        mask = band;
        core = band * band;
    }
    float a = vColor.a * mask;
    if (a <= 0.001) discard;
    vec3 rgb = mix(vColor.rgb, vec3(1.0), core * uCoreMix) * uGain;
    if (vKind > 1.5) rgb *= uBlade.y;
    gl_FragColor = vec4(rgb, a);
}
`;

/** 拖曳光的陣營色（唯一來源：constants/palette.ts 的 TEAM_COLORS） */
export function trailTeamColor(team: Team): string {
    return TEAM_COLORS[team].primary;
}

/** 預先配置一隻單位的拖曳光暫存槽位（每幀重用、無配置） */
export function createUnitTrailData(): UnitTrailData {
    const points: TrailRibbonPoint[] = [];
    for (let i = 0; i < MAX_RIBBON_POINTS; i++) {
        points.push({ x: 0, y: 0, z: 0, width: 0, alpha: 0 });
    }
    return {
        pointCount: 0,
        points,
        color: TEAM_COLORS[Team.BLUE].primary,
        hasRings: false,
        startRing: { x: 0, y: 0, z: 0, radius: 0, alpha: 0 },
        endRing: { x: 0, y: 0, z: 0, radius: 0, alpha: 0 },
    };
}

/**
 * 純函式：由一隻單位這一幀的 UnitFrame（腳點與 ghosts）導出光帶點列與起訖地面光環。
 * 點列由頭（單位腳點）往尾（最舊軌跡點）排列，寬度與不透明度單調不增；
 * 沒有 ghosts（或屍體、不可見、放逐中、淡完）時 pointCount＝0 且 hasRings＝false。
 */
export function computeUnitTrail(frame: UnitFrame, out: UnitTrailData): UnitTrailData {
    const agent = frame.agent;
    out.color = trailTeamColor(agent.team);

    const ghostCount = Math.min(frame.ghostCount, AFTERIMAGE.MAX_GHOSTS);
    if (!frame.visible || frame.isCorpse || agent.banished || ghostCount <= 0) {
        out.pointCount = 0;
        out.hasRings = false;
        out.startRing.alpha = 0;
        out.endRing.alpha = 0;
        return out;
    }

    // UnitFrameStore 在停留期間把所有 ghosts 的 alpha 等比乘上 linger 比例；以第 0 個 ghost 還原 0..1 淡出係數
    const fade = Math.min(1, Math.max(0, frame.ghosts[0].alpha / AFTERIMAGE.ALPHA_NEAREST));
    if (fade <= 0) {
        out.pointCount = 0;
        out.hasRings = false;
        out.startRing.alpha = 0;
        out.endRing.alpha = 0;
        return out;
    }

    const totalPoints = ghostCount + 1;
    out.pointCount = totalPoints;

    const airPx = Number.isFinite(agent.physics.z) ? agent.physics.z : 0;
    const baseGroundH = frame.footY - frame.drawY;
    const headWidth = WorldSpace.groundLength(R3D_TRAIL.HEAD_WIDTH_PX);
    const tailWidth = WorldSpace.groundLength(R3D_TRAIL.TAIL_WIDTH_PX);

    // 點 0：單位目前腳底位置（略抬 RIBBON_LIFT_PX 避開地塊頂面共面）
    WorldSpace.fromUnitFrame(frame, airPx + R3D_TRAIL.RIBBON_LIFT_PX, pointScratch);
    const p0 = out.points[0];
    p0.x = pointScratch.x;
    p0.y = pointScratch.y;
    p0.z = pointScratch.z;
    p0.width = headWidth;
    p0.alpha = R3D_TRAIL.HEAD_ALPHA * fade;

    // 點 1..ghostCount：由近到遠沿 UnitFrame.ghosts 排列
    const invSpan = 1 / (totalPoints - 1);
    for (let i = 0; i < ghostCount; i++) {
        const g = frame.ghosts[i];
        const gz = Number.isFinite(g.z) ? g.z : 0;
        const liftH = gz + R3D_TRAIL.RIBBON_LIFT_PX;
        WorldSpace.fromGroundPlane(
            frame.footX + g.dx,
            frame.drawY + g.dy - liftH,
            baseGroundH + liftH,
            pointScratch,
        );
        const t = (i + 1) * invSpan;
        const u = 1 - t;
        const pt = out.points[i + 1];
        pt.x = pointScratch.x;
        pt.y = pointScratch.y;
        pt.z = pointScratch.z;
        pt.width = headWidth + (tailWidth - headWidth) * t;
        pt.alpha = (R3D_TRAIL.TAIL_ALPHA + (R3D_TRAIL.HEAD_ALPHA - R3D_TRAIL.TAIL_ALPHA) * Math.pow(u, R3D_TRAIL.ALPHA_POWER)) * fade;
    }

    // 起訖地面光環：由同一份 linger 淡出係數導出，在 RING_DURATION_SEC 內先淡完
    const ringElapsed = (1 - fade) * AFTERIMAGE.LINGER_SEC;
    const ringProgress = R3D_TRAIL.RING_DURATION_SEC > 0
        ? Math.min(1, Math.max(0, ringElapsed / R3D_TRAIL.RING_DURATION_SEC))
        : 1;
    const ringFade = 1 - ringProgress;

    if (ringFade > 0) {
        out.hasRings = true;
        const ringRadius = WorldSpace.groundLength(
            R3D_TRAIL.RING_RADIUS_PX * (1 + ringProgress * (R3D_TRAIL.RING_EXPAND_SCALE - 1)),
        );

        const lastGhost = frame.ghosts[ghostCount - 1];
        WorldSpace.fromGroundPlane(
            frame.footX + lastGhost.dx,
            frame.drawY + lastGhost.dy - R3D_TRAIL.RING_LIFT_PX,
            baseGroundH + R3D_TRAIL.RING_LIFT_PX,
            pointScratch,
        );
        out.startRing.x = pointScratch.x;
        out.startRing.y = pointScratch.y;
        out.startRing.z = pointScratch.z;
        out.startRing.radius = ringRadius;
        out.startRing.alpha = R3D_TRAIL.START_RING_ALPHA * ringFade;

        WorldSpace.fromUnitFrame(frame, R3D_TRAIL.RING_LIFT_PX, pointScratch);
        out.endRing.x = pointScratch.x;
        out.endRing.y = pointScratch.y;
        out.endRing.z = pointScratch.z;
        out.endRing.radius = ringRadius;
        out.endRing.alpha = R3D_TRAIL.END_RING_ALPHA * ringFade;
    } else {
        out.hasRings = false;
        out.startRing.alpha = 0;
        out.endRing.alpha = 0;
    }

    return out;
}

/**
 * 衝刺拖曳光層：所有單位的光帶與起訖地面光環共用一個動態網格（一次繪製）。
 * 加法混合、深度測試開、深度寫入關；每幀原地重寫頂點緩衝，零每幀配置。
 */
export class UnitTrail {
    public readonly group = new Group();

    private readonly geometry = new BufferGeometry();
    private readonly material: ShaderMaterial;
    private readonly mesh: Mesh;

    private capacity = 0;
    private posArr = new Float32Array(0);
    private uvArr = new Float32Array(0);
    private colorArr = new Float32Array(0);
    private kindArr = new Float32Array(0);

    private posAttr: BufferAttribute | null = null;
    private uvAttr: BufferAttribute | null = null;
    private colorAttr: BufferAttribute | null = null;
    private kindAttr: BufferAttribute | null = null;

    private readonly trailScratch = createUnitTrailData();
    private readonly leftX = new Float32Array(MAX_RIBBON_POINTS);
    private readonly leftZ = new Float32Array(MAX_RIBBON_POINTS);
    private readonly rightX = new Float32Array(MAX_RIBBON_POINTS);
    private readonly rightZ = new Float32Array(MAX_RIBBON_POINTS);

    constructor() {
        this.material = new ShaderMaterial({
            vertexShader: TRAIL_VERTEX_SHADER,
            fragmentShader: TRAIL_FRAGMENT_SHADER,
            uniforms: {
                uGain: { value: R3D_TRAIL.HDR_GAIN },
                uCoreMix: { value: R3D_TRAIL.CORE_WHITE_MIX },
                uRingInner: { value: R3D_TRAIL.RING_INNER_RATIO },
                uBlade: { value: [R3D_TRAIL.BLADE.WHITE, R3D_TRAIL.BLADE.GAIN] },
            },
            transparent: true,
            depthTest: true,
            depthWrite: false,
            blending: AdditiveBlending,
            side: DoubleSide,
            toneMapped: false,
            fog: false,
        });
        this.ensureCapacity(R3D_TRAIL.CAPACITY_STEP, 0);
        this.mesh = new Mesh(this.geometry, this.material);
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = R3D_TRAIL.RENDER_ORDER;
        this.mesh.visible = false;
        this.geometry.setDrawRange(0, 0);
        this.group.add(this.mesh);
    }

    /** 著色器暖機用：建一個共用幾何與材質的可見暫時網格（不干擾 sync 的顯示狀態；幾何與材質由本類別擁有，暖機後勿釋放） */
    public createWarmupMesh(): Mesh {
        const mesh = new Mesh(this.geometry, this.material);
        mesh.frustumCulled = false;
        mesh.renderOrder = R3D_TRAIL.RENDER_ORDER;
        return mesh;
    }

    /** 照這一幀的 worldOps 重寫所有衝刺單位的光帶與起訖光環頂點；swings 是正在揮刀的單位 */
    public sync(frame: RenderOpsView, swings?: Pick<UnitLayer, 'forEachSwing'>): void {
        let quads = 0;
        swings?.forEachSwing((swing) => { quads = this.writeBlade(quads, swing); });

        for (let i = 0; i < frame.count; i++) {
            const op = frame.ops[i];
            if (op.type !== RenderOpType.UNIT) continue;
            const unitFrame = op.unitFrame;
            if (!unitFrame || unitFrame.ghostCount <= 0) continue;

            const trail = computeUnitTrail(unitFrame, this.trailScratch);
            const n = trail.pointCount;
            if (n < 2) continue;

            const needed = quads + (n - 1) + (trail.hasRings ? 2 : 0);
            if (needed > this.capacity) {
                this.ensureCapacity(needed, quads);
            }

            const rgb = TEAM_LINEAR_RGB[unitFrame.agent.team] ?? TEAM_LINEAR_RGB[Team.BLUE];
            const cr = rgb.r;
            const cg = rgb.g;
            const cb = rgb.b;
            const pts = trail.points;

            // 先算每一點在地面平面的左右邊界，讓相鄰光帶段無縫銜接
            for (let k = 0; k < n; k++) {
                let tx: number;
                let tz: number;
                if (k === 0) {
                    tx = pts[1].x - pts[0].x;
                    tz = pts[1].z - pts[0].z;
                } else if (k === n - 1) {
                    tx = pts[n - 1].x - pts[n - 2].x;
                    tz = pts[n - 1].z - pts[n - 2].z;
                } else {
                    tx = pts[k + 1].x - pts[k - 1].x;
                    tz = pts[k + 1].z - pts[k - 1].z;
                }
                const len = Math.hypot(tx, tz);
                const nx = len > TANGENT_EPS ? -tz / len : 0;
                const nz = len > TANGENT_EPS ? tx / len : 1;
                const halfW = pts[k].width * 0.5;
                this.leftX[k] = pts[k].x + nx * halfW;
                this.leftZ[k] = pts[k].z + nz * halfW;
                this.rightX[k] = pts[k].x - nx * halfW;
                this.rightZ[k] = pts[k].z - nz * halfW;
            }

            for (let k = 0; k < n - 1; k++) {
                const a0 = pts[k].alpha;
                const a1 = pts[k + 1].alpha;
                const y0 = pts[k].y;
                const y1 = pts[k + 1].y;
                this.writeQuad(
                    quads++,
                    this.leftX[k], y0, this.leftZ[k], -1, 0, cr, cg, cb, a0,
                    this.rightX[k], y0, this.rightZ[k], 1, 0, cr, cg, cb, a0,
                    this.rightX[k + 1], y1, this.rightZ[k + 1], 1, 0, cr, cg, cb, a1,
                    this.leftX[k + 1], y1, this.leftZ[k + 1], -1, 0, cr, cg, cb, a1,
                    KIND_RIBBON,
                );
            }

            if (trail.hasRings) {
                quads = this.writeRing(quads, trail.startRing, cr, cg, cb);
                quads = this.writeRing(quads, trail.endRing, cr, cg, cb);
            }
        }

        if (quads === 0) {
            this.geometry.setDrawRange(0, 0);
            this.mesh.visible = false;
            return;
        }

        if (this.posAttr) this.posAttr.needsUpdate = true;
        if (this.uvAttr) this.uvAttr.needsUpdate = true;
        if (this.colorAttr) this.colorAttr.needsUpdate = true;
        if (this.kindAttr) this.kindAttr.needsUpdate = true;
        this.geometry.setDrawRange(0, quads * INDICES_PER_QUAD);
        this.mesh.visible = true;
    }

    public dispose(): void {
        this.mesh.removeFromParent();
        this.geometry.dispose();
        this.material.dispose();
    }

    /** 刀剛掃過的那一片：從現在往回取 TAIL_S 秒，每一段的亮度看那時刀尖多快 */
    private writeBlade(quads: number, swing: UnitSwing): number {
        const B = R3D_TRAIL.BLADE, { clock, arc, matrix } = swing, rgb = TEAM_LINEAR_RGB[swing.agent.team] ?? TEAM_LINEAR_RGB[Team.BLUE], dt = B.TAIL_S / B.QUADS;
        if (quads + B.QUADS > this.capacity) this.ensureCapacity(quads + B.QUADS, quads);
        let bx = 0, by = 0, bz = 0, tx = 0, ty = 0, tz = 0, lit = 0;
        for (let k = 0; k <= B.QUADS; k++) {
            bladeAt(arc, swingProgress(clock.tau - k * dt, clock), bladeBase, bladeTip);
            // 速度用模型空間量：和單位在畫面上多大、站在哪無關
            const x = bladeTip.x, y = bladeTip.y, z = bladeTip.z;
            bladeAt(arc, swingProgress(clock.tau - (k + 1) * dt, clock), pointScratch, bladeTip);
            const speed = Math.hypot(x - bladeTip.x, y - bladeTip.y, z - bladeTip.z) / dt, g = Math.min(1, Math.max(0, (speed - B.SPEED[0]) / (B.SPEED[1] - B.SPEED[0])));
            const now = B.ALPHA * g * g * (3 - 2 * g) * Math.pow(1 - k / B.QUADS, B.POWER);
            bladeBase.applyMatrix4(matrix);
            bladeTip.set(x, y, z).applyMatrix4(matrix);
            if (k > 0 && lit + now > 0) {
                this.writeQuad(
                    quads++,
                    bx, by, bz, 0, 0, rgb.r, rgb.g, rgb.b, lit,
                    tx, ty, tz, 1, 0, rgb.r, rgb.g, rgb.b, lit,
                    bladeTip.x, bladeTip.y, bladeTip.z, 1, 0, rgb.r, rgb.g, rgb.b, now,
                    bladeBase.x, bladeBase.y, bladeBase.z, 0, 0, rgb.r, rgb.g, rgb.b, now,
                    KIND_BLADE,
                );
            }
            bx = bladeBase.x; by = bladeBase.y; bz = bladeBase.z;
            tx = bladeTip.x; ty = bladeTip.y; tz = bladeTip.z;
            lit = now;
        }
        return quads;
    }

    private writeRing(quadIndex: number, ring: TrailRing, cr: number, cg: number, cb: number): number {
        const r = ring.radius;
        const y = ring.y;
        const a = ring.alpha;
        this.writeQuad(
            quadIndex,
            ring.x - r, y, ring.z - r, -1, -1, cr, cg, cb, a,
            ring.x + r, y, ring.z - r, 1, -1, cr, cg, cb, a,
            ring.x + r, y, ring.z + r, 1, 1, cr, cg, cb, a,
            ring.x - r, y, ring.z + r, -1, 1, cr, cg, cb, a,
            KIND_RING,
        );
        return quadIndex + 1;
    }

    private writeQuad(
        quadIndex: number,
        x0: number, y0: number, z0: number, u0: number, v0: number, r0: number, g0: number, b0: number, a0: number,
        x1: number, y1: number, z1: number, u1: number, v1: number, r1: number, g1: number, b1: number, a1: number,
        x2: number, y2: number, z2: number, u2: number, v2: number, r2: number, g2: number, b2: number, a2: number,
        x3: number, y3: number, z3: number, u3: number, v3: number, r3: number, g3: number, b3: number, a3: number,
        kind: number,
    ): void {
        const baseVert = quadIndex * VERTS_PER_QUAD;
        let p = baseVert * POS_SIZE;
        this.posArr[p++] = x0; this.posArr[p++] = y0; this.posArr[p++] = z0;
        this.posArr[p++] = x1; this.posArr[p++] = y1; this.posArr[p++] = z1;
        this.posArr[p++] = x2; this.posArr[p++] = y2; this.posArr[p++] = z2;
        this.posArr[p++] = x3; this.posArr[p++] = y3; this.posArr[p++] = z3;

        let u = baseVert * UV_SIZE;
        this.uvArr[u++] = u0; this.uvArr[u++] = v0;
        this.uvArr[u++] = u1; this.uvArr[u++] = v1;
        this.uvArr[u++] = u2; this.uvArr[u++] = v2;
        this.uvArr[u++] = u3; this.uvArr[u++] = v3;

        let c = baseVert * COLOR_SIZE;
        this.colorArr[c++] = r0; this.colorArr[c++] = g0; this.colorArr[c++] = b0; this.colorArr[c++] = a0;
        this.colorArr[c++] = r1; this.colorArr[c++] = g1; this.colorArr[c++] = b1; this.colorArr[c++] = a1;
        this.colorArr[c++] = r2; this.colorArr[c++] = g2; this.colorArr[c++] = b2; this.colorArr[c++] = a2;
        this.colorArr[c++] = r3; this.colorArr[c++] = g3; this.colorArr[c++] = b3; this.colorArr[c++] = a3;

        let k = baseVert * KIND_SIZE;
        this.kindArr[k++] = kind;
        this.kindArr[k++] = kind;
        this.kindArr[k++] = kind;
        this.kindArr[k++] = kind;
    }

    private ensureCapacity(needed: number, writtenQuads: number): void {
        const nextCap = Math.ceil(needed / R3D_TRAIL.CAPACITY_STEP) * R3D_TRAIL.CAPACITY_STEP;
        const verts = nextCap * VERTS_PER_QUAD;

        const nextPos = new Float32Array(verts * POS_SIZE);
        const nextUv = new Float32Array(verts * UV_SIZE);
        const nextColor = new Float32Array(verts * COLOR_SIZE);
        const nextKind = new Float32Array(verts * KIND_SIZE);

        if (writtenQuads > 0) {
            const copyVerts = writtenQuads * VERTS_PER_QUAD;
            nextPos.set(this.posArr.subarray(0, copyVerts * POS_SIZE));
            nextUv.set(this.uvArr.subarray(0, copyVerts * UV_SIZE));
            nextColor.set(this.colorArr.subarray(0, copyVerts * COLOR_SIZE));
            nextKind.set(this.kindArr.subarray(0, copyVerts * KIND_SIZE));
        }

        this.capacity = nextCap;
        this.posArr = nextPos;
        this.uvArr = nextUv;
        this.colorArr = nextColor;
        this.kindArr = nextKind;

        this.posAttr = new BufferAttribute(this.posArr, POS_SIZE).setUsage(DynamicDrawUsage);
        this.uvAttr = new BufferAttribute(this.uvArr, UV_SIZE).setUsage(DynamicDrawUsage);
        this.colorAttr = new BufferAttribute(this.colorArr, COLOR_SIZE).setUsage(DynamicDrawUsage);
        this.kindAttr = new BufferAttribute(this.kindArr, KIND_SIZE).setUsage(DynamicDrawUsage);

        this.geometry.setAttribute('position', this.posAttr);
        this.geometry.setAttribute('uv', this.uvAttr);
        this.geometry.setAttribute('color', this.colorAttr);
        this.geometry.setAttribute('aKind', this.kindAttr);

        const indices = new Uint32Array(nextCap * INDICES_PER_QUAD);
        let off = 0;
        for (let q = 0; q < nextCap; q++) {
            const v = q * VERTS_PER_QUAD;
            indices[off++] = v;
            indices[off++] = v + 1;
            indices[off++] = v + 2;
            indices[off++] = v;
            indices[off++] = v + 2;
            indices[off++] = v + 3;
        }
        this.geometry.setIndex(new BufferAttribute(indices, 1));
    }
}
