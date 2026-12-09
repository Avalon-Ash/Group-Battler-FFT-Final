// ╔══════════════════════════════════════════════════════════╗
// ║  coverShapes — 地被層的程序幾何（last-mile 4a 第二版）        ║
// ║  職責：R3dCoverShape 的每一種造形生成一個 BufferGeometry：   ║
// ║  位置、法線、頂點色（根暗尖亮）、發光遮罩 aCoverGlow（0～1）。║
// ║  高度正規化成 1、底在 0（石頭可以略埋進地面）。              ║
// ║  上游：colors 來自 R3D_GROUND_COVER 的種類（sRGB）。         ║
// ║  [ARCH] 薄片（草葉、蕨葉、花瓣）正反兩面各推一次、法線朝上： ║
// ║  受光和地面一樣，背面不會因法線翻轉而發黑；實心的（菇、石）  ║
// ║  用面法線。同一個種子每次生成同一個形。                      ║
// ╚══════════════════════════════════════════════════════════╝

import { BufferGeometry, Color, Float32BufferAttribute, IcosahedronGeometry } from 'three';
import type { R3dCoverShape } from '../../../../constants/render3d';
import { floatXorHash2 } from '../../../math/hash';

export const COVER_GLOW_ATTR = 'aCoverGlow';

type V3 = readonly [number, number, number];
const UP: V3 = [0, 1, 0];
const TWO_PI = Math.PI * 2;

/** 草叢：葉片數、葉基散開半徑、葉基半寬、葉高範圍、葉尖外傾（× 葉高）範圍 */
const GRASS = { BLADES: 9, SPREAD: 0.2, HALF_WIDTH: 0.085, HEIGHT: [0.6, 1], LEAN: [0.2, 0.55], ANGLE_JITTER: 0.35 } as const;
/** 蕨：葉數、每片分段、水平長度（× 高）、最寬處半寬、末端高度（拱起後垂下，峰值 1）、長度抖動 */
const FERN = { FRONDS: 7, SEGMENTS: 5, LENGTH: 1.25, HALF_WIDTH: 0.2, ARCH: 0.85, LENGTH_JITTER: 0.3, ANGLE_JITTER: 0.25 } as const;
/** 花簇：花莖數、散開半徑、莖半寬、莖高範圍、莖外傾、花瓣數與半徑、花瓣張角半寬（弧度）、花心半徑、底葉 */
const FLOWERS = {
    STEMS: 5, SPREAD: 0.28, STEM_HALF: 0.03, HEIGHT: [0.55, 1], LEAN: 0.18,
    PETALS: 5, PETAL_R: 0.17, PETAL_HALF_ANGLE: 0.42, PETAL_LIFT: 0.05, HEART_R: 0.06, HEART_LIFT: 0.03,
    LEAVES: 4, LEAF_HEIGHT: 0.4, LEAF_HALF: 0.07, LEAF_JITTER: 0.2,
} as const;
/** 菇：每簇幾朵的大小、散開半徑、柄半徑與高（× 大小）、傘的邊數、傘頂、傘緣半徑與高度 */
const MUSHROOMS = {
    SIZES: [1, 0.7, 0.5], SPREAD: 0.3, SPREAD_MIN: 0.6, STEM_R: 0.07, STEM_H: 0.6, SIDES: 7,
    CAP_TOP: 0.85, CAP_R: 0.3, CAP_RIM_Y: 0.5, CAP_LIP_R: 0.24, CAP_LIP_Y: 0.44,
} as const;
/** 石：每簇幾顆的大小、散開半徑、壓扁比例（y、z）、埋進地面（× 大小）、每面明度抖動、頂面加亮 */
const STONE = { SIZES: [1, 0.6], SPREAD: 0.35, SQUASH_Y: 0.6, SQUASH_Z: 0.8, SINK: 0.2, FACE_JITTER: 0.12, TOP_LIGHT: 0.15 } as const;
/** 根暗尖亮以外，花莖等薄片的根部再壓暗多少 */
const ROOT_SHADE = 0.75;

class ShapeBuilder {
    private readonly pos: number[] = [];
    private readonly nrm: number[] = [];
    private readonly col: number[] = [];
    private readonly glow: number[] = [];
    private draw = 0;

    constructor(private readonly seed: number) {}

    /** 0～1 的固定序列 */
    public rand(): number {
        return floatXorHash2(this.draw++, 0, this.seed);
    }

    public range([lo, hi]: readonly [number, number]): number {
        return lo + (hi - lo) * this.rand();
    }

    private vertex(p: V3, n: V3, c: Color, g: number): void {
        this.pos.push(p[0], p[1], p[2]);
        this.nrm.push(n[0], n[1], n[2]);
        this.col.push(c.r, c.g, c.b);
        this.glow.push(g);
    }

    /** 薄片三角：正反各一次，法線朝上 */
    public leaf(a: V3, b: V3, c: V3, ca: Color, cb: Color, cc: Color, g = 0): void {
        this.vertex(a, UP, ca, g);
        this.vertex(b, UP, cb, g);
        this.vertex(c, UP, cc, g);
        this.vertex(a, UP, ca, g);
        this.vertex(c, UP, cc, g);
        this.vertex(b, UP, cb, g);
    }

    /** 實心三角：面法線（逆時針為正面） */
    public solid(a: V3, b: V3, c: V3, color: Color, g = 0): void {
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
        const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const len = Math.hypot(nx, ny, nz) || 1;
        const n: V3 = [nx / len, ny / len, nz / len];
        this.vertex(a, n, color, g);
        this.vertex(b, n, color, g);
        this.vertex(c, n, color, g);
    }

    /** 高度正規化成 1 */
    public build(): BufferGeometry {
        let top = 0;
        for (let i = 1; i < this.pos.length; i += 3) top = Math.max(top, this.pos[i]);
        const k = top > 0 ? 1 / top : 1;
        const g = new BufferGeometry();
        g.setAttribute('position', new Float32BufferAttribute(this.pos.map((v) => v * k), 3));
        g.setAttribute('normal', new Float32BufferAttribute(this.nrm, 3));
        g.setAttribute('color', new Float32BufferAttribute(this.col, 3));
        g.setAttribute(COVER_GLOW_ATTR, new Float32BufferAttribute(this.glow, 1));
        return g;
    }
}

const mixColor = (a: Color, b: Color, t: number): Color => a.clone().lerp(b, t);
const scaled = (c: Color, k: number): Color => c.clone().multiplyScalar(k);

/** 一片窄三角葉：從 base 往 dir（水平單位向量）外傾 lean、立高 h */
function blade(b: ShapeBuilder, base: V3, dirX: number, dirZ: number, half: number, h: number, lean: number, root: Color, tip: Color): void {
    const px = -dirZ * half, pz = dirX * half;
    b.leaf(
        [base[0] - px, base[1], base[2] - pz],
        [base[0] + px, base[1], base[2] + pz],
        [base[0] + dirX * lean * h, base[1] + h, base[2] + dirZ * lean * h],
        root, root, tip,
    );
}

function grass(b: ShapeBuilder, [root, tip]: Color[]): void {
    for (let i = 0; i < GRASS.BLADES; i++) {
        const a = (i / GRASS.BLADES + (b.rand() - 0.5) * GRASS.ANGLE_JITTER) * TWO_PI;
        const r = b.rand() * GRASS.SPREAD;
        const h = b.range(GRASS.HEIGHT);
        blade(b, [Math.cos(a) * r, 0, Math.sin(a) * r], Math.cos(a), Math.sin(a), GRASS.HALF_WIDTH, h, b.range(GRASS.LEAN), root, mixColor(root, tip, h));
    }
}

function fern(b: ShapeBuilder, [root, tip]: Color[]): void {
    for (let i = 0; i < FERN.FRONDS; i++) {
        const a = (i / FERN.FRONDS + (b.rand() - 0.5) * FERN.ANGLE_JITTER) * TWO_PI;
        const dx = Math.cos(a), dz = Math.sin(a);
        const len = FERN.LENGTH * (1 - b.rand() * FERN.LENGTH_JITTER);
        const at = (t: number, side: number): V3 => {
            const w = FERN.HALF_WIDTH * Math.sin(Math.PI * t) * side;
            const r = len * t;
            return [dx * r - dz * w, Math.sin(Math.PI * t * FERN.ARCH), dz * r + dx * w];
        };
        for (let k = 0; k < FERN.SEGMENTS; k++) {
            const t0 = k / FERN.SEGMENTS, t1 = (k + 1) / FERN.SEGMENTS;
            const c0 = mixColor(root, tip, t0), c1 = mixColor(root, tip, t1);
            b.leaf(at(t0, -1), at(t0, 1), at(t1, 1), c0, c0, c1);
            b.leaf(at(t0, -1), at(t1, 1), at(t1, -1), c0, c1, c1);
        }
    }
}

function flowers(b: ShapeBuilder, [stem, petal, heart]: Color[]): void {
    const stemRoot = scaled(stem, ROOT_SHADE);
    for (let i = 0; i < FLOWERS.LEAVES; i++) {
        const a = (i / FLOWERS.LEAVES + b.rand() * FLOWERS.LEAF_JITTER) * TWO_PI;
        blade(b, [0, 0, 0], Math.cos(a), Math.sin(a), FLOWERS.LEAF_HALF, FLOWERS.LEAF_HEIGHT, b.range(GRASS.LEAN) * 2, stemRoot, stem);
    }
    for (let i = 0; i < FLOWERS.STEMS; i++) {
        const a = b.rand() * TWO_PI;
        const r = Math.sqrt(b.rand()) * FLOWERS.SPREAD;
        const base: V3 = [Math.cos(a) * r, 0, Math.sin(a) * r];
        const h = b.range(FLOWERS.HEIGHT);
        const lean = FLOWERS.LEAN * b.rand();
        blade(b, base, Math.cos(a), Math.sin(a), FLOWERS.STEM_HALF, h, lean, stemRoot, stem);
        const top: V3 = [base[0] + Math.cos(a) * lean * h, h, base[2] + Math.sin(a) * lean * h];
        const spin = b.rand() * TWO_PI;
        for (let p = 0; p < FLOWERS.PETALS; p++) {
            const pa = spin + (p / FLOWERS.PETALS) * TWO_PI;
            const edge = (d: number): V3 => [top[0] + Math.cos(pa + d) * FLOWERS.PETAL_R, top[1] + FLOWERS.PETAL_LIFT, top[2] + Math.sin(pa + d) * FLOWERS.PETAL_R];
            b.leaf(top, edge(-FLOWERS.PETAL_HALF_ANGLE), edge(FLOWERS.PETAL_HALF_ANGLE), petal, petal, petal, 1);
        }
        for (let p = 0; p < 3; p++) {
            const pa = spin + (p / 3) * TWO_PI;
            const hp = (d: number): V3 => [top[0] + Math.cos(pa + d) * FLOWERS.HEART_R, top[1] + FLOWERS.HEART_LIFT, top[2] + Math.sin(pa + d) * FLOWERS.HEART_R];
            b.leaf([top[0], top[1] + FLOWERS.HEART_LIFT, top[2]], hp(0), hp(TWO_PI / 3), heart, heart, heart, 1);
        }
    }
}

function mushrooms(b: ShapeBuilder, [stemColor, cap]: Color[]): void {
    const M = MUSHROOMS;
    M.SIZES.forEach((s, i) => {
        const a = b.rand() * TWO_PI;
        const r = i === 0 ? 0 : M.SPREAD * (M.SPREAD_MIN + (1 - M.SPREAD_MIN) * b.rand());
        const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
        const ring = (radius: number, y: number, k: number): V3 => {
            const t = (k / M.SIDES) * TWO_PI;
            return [cx + Math.cos(t) * radius * s, y * s, cz + Math.sin(t) * radius * s];
        };
        const capShade = scaled(cap, ROOT_SHADE);
        for (let k = 0; k < M.SIDES; k++) {
            // 柄（側面）
            b.solid(ring(M.STEM_R, 0, k), ring(M.STEM_R, M.STEM_H, k + 1), ring(M.STEM_R, 0, k + 1), stemColor);
            b.solid(ring(M.STEM_R, 0, k), ring(M.STEM_R, M.STEM_H, k), ring(M.STEM_R, M.STEM_H, k + 1), stemColor);
            // 傘頂（錐）、傘緣、傘底
            b.solid([cx, M.CAP_TOP * s, cz], ring(M.CAP_R, M.CAP_RIM_Y, k + 1), ring(M.CAP_R, M.CAP_RIM_Y, k), cap, 1);
            b.solid(ring(M.CAP_R, M.CAP_RIM_Y, k), ring(M.CAP_R, M.CAP_RIM_Y, k + 1), ring(M.CAP_LIP_R, M.CAP_LIP_Y, k + 1), capShade, 1);
            b.solid(ring(M.CAP_R, M.CAP_RIM_Y, k), ring(M.CAP_LIP_R, M.CAP_LIP_Y, k + 1), ring(M.CAP_LIP_R, M.CAP_LIP_Y, k), capShade, 1);
            b.solid([cx, M.CAP_LIP_Y * s, cz], ring(M.CAP_LIP_R, M.CAP_LIP_Y, k), ring(M.CAP_LIP_R, M.CAP_LIP_Y, k + 1), stemColor);
        }
    });
}

function stones(b: ShapeBuilder, [rock]: Color[]): void {
    const base = new IcosahedronGeometry(1, 0).toNonIndexed();
    const p = base.getAttribute('position');
    STONE.SIZES.forEach((s, i) => {
        const a = b.rand() * TWO_PI;
        const r = i === 0 ? 0 : STONE.SPREAD;
        const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
        const v = (k: number): V3 => [cx + p.getX(k) * s, (p.getY(k) * STONE.SQUASH_Y - STONE.SINK) * s, cz + p.getZ(k) * s * STONE.SQUASH_Z];
        for (let k = 0; k < p.count; k += 3) {
            const top = (p.getY(k) + p.getY(k + 1) + p.getY(k + 2)) / 3;
            const shade = 1 + (b.rand() * 2 - 1) * STONE.FACE_JITTER + Math.max(0, top) * STONE.TOP_LIGHT;
            b.solid(v(k), v(k + 1), v(k + 2), scaled(rock, shade));
        }
    });
    base.dispose();
}

const BUILDERS: Record<R3dCoverShape, (b: ShapeBuilder, colors: Color[]) => void> = {
    GRASS: grass,
    FERN: fern,
    FLOWERS: flowers,
    MUSHROOMS: mushrooms,
    STONE: stones,
};

/** 一種造形的幾何；colors 是 sRGB（轉成線性的頂點色） */
export function buildCoverShape(shape: R3dCoverShape, colors: readonly number[], seed: number): BufferGeometry {
    const b = new ShapeBuilder(seed);
    BUILDERS[shape](b, colors.map((hex) => new Color(hex)));
    return b.build();
}
