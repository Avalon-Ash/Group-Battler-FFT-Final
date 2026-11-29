// ╔══════════════════════════════════════════════════════════════════╗
// ║  proto3d/terrain — 六角戰場與障礙物                              ║
// ║  職責：169 格有高低差的六角柱（一個 InstancedMesh）、障礙物      ║
// ║        （兩個 InstancedMesh）；回傳每格的頂面位置給單位與光用。  ║
// ║  [ARCH] 這裡的格座標與高度是試作頁自己的，和遊戲的 HexUtils      ║
// ║  無關；正式的座標轉接是 M1 的 WorldSpace（開案書 §4.2）。        ║
// ╚══════════════════════════════════════════════════════════════════╝

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BOARD, type Look } from './config';

interface Cell {
    q: number;
    r: number;
    /** 頂面中心的世界座標 */
    top: THREE.Vector3;
    steps: number;
}

export interface Terrain {
    group: THREE.Group;
    cells: Cell[];
    /** 沒被障礙物佔用的格 */
    freeCells: Cell[];
    dispose(): void;
}

const SQRT3 = Math.sqrt(3);
const HEX_SIDES = 6;

/** 決定性的雜湊雜訊（不依賴外部函式庫；同一個種子同一張地圖） */
function hash2(x: number, y: number, seed: number): number {
    const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
    return s - Math.floor(s);
}

function smoothNoise(x: number, y: number, seed: number): number {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const a = hash2(xi, yi, seed);
    const b = hash2(xi + 1, yi, seed);
    const c = hash2(xi, yi + 1, seed);
    const d = hash2(xi + 1, yi + 1, seed);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** 尖頂六角的格心（世界 XZ 平面） */
function hexCenter(q: number, r: number): { x: number; z: number } {
    return { x: BOARD.HEX_SIZE * SQRT3 * (q + r / 2), z: BOARD.HEX_SIZE * 1.5 * r };
}

/**
 * 單位六角柱：頂面在 y=0，底在 y=-1（用 instance 的 Y 縮放決定柱高）。
 * 頂點色：頂面 1.0，側面由上到下從 SIDE_TOP_SHADE 降到 SIDE_BOTTOM_SHADE（烘進頂點的接觸遮蔽）。
 */
function buildPrismGeometry(): THREE.BufferGeometry {
    const positions: number[] = [];
    const normals: number[] = [];
    const colors: number[] = [];
    const corner = (i: number, scale: number) => {
        const a = (Math.PI / 3) * i + Math.PI / 6;
        return [Math.cos(a) * BOARD.HEX_SIZE * scale, Math.sin(a) * BOARD.HEX_SIZE * scale] as const;
    };
    const push = (x: number, y: number, z: number, nx: number, ny: number, nz: number, shade: number) => {
        positions.push(x, y, z);
        normals.push(nx, ny, nz);
        colors.push(shade, shade, shade);
    };
    // 頂面（內縮一點，露出格縫）
    for (let i = 0; i < HEX_SIDES; i++) {
        const [x0, z0] = corner(i, BOARD.TOP_INSET);
        const [x1, z1] = corner(i + 1, BOARD.TOP_INSET);
        push(0, 0, 0, 0, 1, 0, 1);
        push(x1, 0, z1, 0, 1, 0, 1);
        push(x0, 0, z0, 0, 1, 0, 1);
    }
    // 側面
    for (let i = 0; i < HEX_SIDES; i++) {
        const [x0, z0] = corner(i, 1);
        const [x1, z1] = corner(i + 1, 1);
        const nx = (x0 + x1) / 2;
        const nz = (z0 + z1) / 2;
        const len = Math.hypot(nx, nz);
        const n = [nx / len, 0, nz / len] as const;
        const top = BOARD.SIDE_TOP_SHADE;
        const bottom = BOARD.SIDE_BOTTOM_SHADE;
        push(x0, 0, z0, n[0], n[1], n[2], top);
        push(x1, 0, z1, n[0], n[1], n[2], top);
        push(x1, -1, z1, n[0], n[1], n[2], bottom);
        push(x0, 0, z0, n[0], n[1], n[2], top);
        push(x1, -1, z1, n[0], n[1], n[2], bottom);
        push(x0, -1, z0, n[0], n[1], n[2], bottom);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    return geo;
}

/** 障礙物：圓錐樹冠加樹幹，各一個 instanced 批次 */
function buildObstacleGeometries(): { crown: THREE.BufferGeometry; trunk: THREE.BufferGeometry } {
    const lower = new THREE.ConeGeometry(0.62, 1.1, 7);
    lower.translate(0, 1.0, 0);
    const upper = new THREE.ConeGeometry(0.44, 0.9, 7);
    upper.translate(0, 1.65, 0);
    const crown = mergeGeometries([lower, upper]);
    lower.dispose();
    upper.dispose();
    const trunk = new THREE.CylinderGeometry(0.12, 0.16, 0.6, 6);
    trunk.translate(0, 0.3, 0);
    return { crown, trunk };
}

/**
 * @param flat 看造型用的平地：沒有高低差、沒有障礙物（排排站、轉一圈）
 */
export function buildTerrain(look: Look, seed: number, flat = false): Terrain {
    const group = new THREE.Group();
    const cells: Cell[] = [];
    const R = BOARD.RADIUS;
    for (let q = -R; q <= R; q++) {
        for (let r = Math.max(-R, -q - R); r <= Math.min(R, -q + R); r++) {
            const { x, z } = hexCenter(q, r);
            const n = smoothNoise(x * BOARD.NOISE_SCALE, z * BOARD.NOISE_SCALE, seed);
            const steps = flat ? 0 : Math.min(BOARD.MAX_STEPS, Math.floor(n * (BOARD.MAX_STEPS + 1)));
            cells.push({ q, r, steps, top: new THREE.Vector3(x, steps * BOARD.STEP_HEIGHT, z) });
        }
    }

    const prism = buildPrismGeometry();
    const tileMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const tiles = new THREE.InstancedMesh(prism, tileMat, cells.length);
    tiles.castShadow = true;
    tiles.receiveShadow = true;
    const m = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    const top = new THREE.Color(look.tileTop);
    const color = new THREE.Color();
    cells.forEach((cell, i) => {
        pos.copy(cell.top);
        scale.set(1, cell.top.y + BOARD.BASE_DEPTH, 1);
        m.compose(pos, quat, scale);
        tiles.setMatrixAt(i, m);
        const jitter = 1 + (hash2(cell.q, cell.r, seed + 1) - 0.5) * 2 * BOARD.TOP_JITTER;
        color.copy(top).multiplyScalar(jitter);
        tiles.setColorAt(i, color);
    });
    tiles.instanceMatrix.needsUpdate = true;
    if (tiles.instanceColor) tiles.instanceColor.needsUpdate = true;
    group.add(tiles);

    // 障礙物：挑分散的格
    const order = cells
        .map((cell) => ({ cell, key: hash2(cell.q, cell.r, seed + 2) }))
        .sort((a, b) => a.key - b.key)
        .map((e) => e.cell);
    const blocked = new Set(order.slice(0, flat ? 0 : BOARD.OBSTACLES));
    const { crown, trunk } = buildObstacleGeometries();
    const crownMat = new THREE.MeshLambertMaterial({ color: look.obstacle, flatShading: true });
    const trunkMat = new THREE.MeshLambertMaterial({ color: look.tileSide });
    const crowns = new THREE.InstancedMesh(crown, crownMat, blocked.size);
    const trunks = new THREE.InstancedMesh(trunk, trunkMat, blocked.size);
    crowns.castShadow = trunks.castShadow = true;
    crowns.receiveShadow = trunks.receiveShadow = true;
    let k = 0;
    const one = new THREE.Vector3(1, 1, 1);
    for (const cell of blocked) {
        const s = 0.85 + hash2(cell.q, cell.r, seed + 3) * 0.4;
        m.compose(cell.top, quat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, hash2(cell.r, cell.q, seed) * Math.PI * 2), one.set(s, s, s));
        crowns.setMatrixAt(k, m);
        trunks.setMatrixAt(k, m);
        k++;
    }
    crowns.instanceMatrix.needsUpdate = trunks.instanceMatrix.needsUpdate = true;
    group.add(crowns, trunks);

    return {
        group,
        cells,
        freeCells: cells.filter((c) => !blocked.has(c)),
        dispose() {
            prism.dispose();
            crown.dispose();
            trunk.dispose();
            tileMat.dispose();
            crownMat.dispose();
            trunkMat.dispose();
            tiles.dispose();
            crowns.dispose();
            trunks.dispose();
        },
    };
}
