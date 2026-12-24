// ╔══════════════════════════════════════════════════════════╗
// ║ EventLights — 把畫家橋的零件光聚成無影點光                ║
// ║ [ARCH] 錨點與平面只經 WorldSpace。固定點光數量；每幀重用 ║
// ║ 候選、聚團格及光槽，依距離續接並淡入淡出。               ║
// ║ [ARCH] 打光設計的步驟（LightDesign；第 0 步都是原值）：  ║
// ║ 照得到的距離乘 EVENT_DISTANCE、往暖色混的比例換成        ║
// ║ EVENT_WARM_MIX；EVENT_POWER_FULL > 0 時每個零件的強度再  ║
// ║ 乘「畫出來的半徑 × 不透明度 ÷ 它」（上限 1），又小又淡   ║
// ║ 的零件（天氣的孢子）不再靠強度下限各點一盞亮光；很淡的   ║
// ║ 零件（FAINT_ALPHA 以下，天氣的霧）不算光（faintGate）。   ║
// ╚══════════════════════════════════════════════════════════╝

import { Color, Group, PointLight, SRGBColorSpace, Vector3, type Scene } from 'three';
import { LIGHTING } from '../../../constants/lighting';
import { R3D_EVENT_LIGHT as L, R3D_LIGHT_LEVEL } from '../../../constants/render3d';
import { imulMix3 } from '../../math/hash';
import { EventLightCandidates } from '../../renderers/bridge/EventLightCandidates';
import { WorldSpace } from '../WorldSpace';
import { faintGate, lightDesign } from './LightDesign';

const separation = WorldSpace.groundLength(L.MIN_SEPARATION_PX);
const reachSq = separation ** 2;
const lift = WorldSpace.groundLength(L.HEIGHT_PX);
const distance = WorldSpace.groundLength(L.DISTANCE_PX * lightDesign.EVENT_DISTANCE);
const POWER_FULL = lightDesign.EVENT_POWER_FULL;
const FREE = -1;
const warm = new Color(...LIGHTING.UNIT_LIGHT.FALLBACK);

function cluster() {
    return { cellX: 0, cellZ: 0, weight: 0, position: new Vector3(), rgb: new Vector3() };
}
type Cluster = ReturnType<typeof cluster>;

function accumulate(to: Cluster, weight: number, x: number, y: number, z: number, r: number, g: number, b: number): void {
    const share = weight / (to.weight + weight);
    to.weight += weight;
    const p = to.position;
    p.set(p.x + (x - p.x) * share, p.y + (y - p.y) * share, p.z + (z - p.z) * share);
    const rgb = to.rgb;
    rgb.set(rgb.x + (r - rgb.x) * share, rgb.y + (g - rgb.y) * share, rgb.z + (b - rgb.z) * share);
}

function groundDistanceSq(a: Vector3, b: Vector3): number {
    return (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
}

export function createEventLights(scene: Scene, search: string): EventLights | null {
    return new URLSearchParams(search).get(L.QUERY_KEY) === '0' ? null : new EventLights(scene);
}

class EventLights {
    public readonly candidates = new EventLightCandidates(L.CANDIDATES_MAX, L.STRENGTH_FLOOR);
    private readonly group = new Group();
    private readonly slots = Array.from({ length: L.MAX }, () => ({
        light: new PointLight(undefined, 0, distance, L.DECAY),
        position: new Vector3(),
        color: new Color(),
        target: 0,
    }));
    private readonly cells = Array.from({ length: L.CANDIDATES_MAX }, cluster);
    private readonly indices = new Int32Array(this.cells.length * 2);
    private readonly picked = Array.from({ length: L.MAX }, cluster);
    private readonly assigned = new Int8Array(L.MAX);
    private readonly claimed = new Uint8Array(L.MAX);
    private readonly point = new Vector3();
    private cellsUsed = 0;
    private pickedCount = 0;

    constructor(scene: Scene) {
        for (const { light } of this.slots) this.group.add(light);
        scene.add(this.group);
    }

    public update(candidates: EventLightCandidates | null, dt: number): void {
        this.gather(candidates);
        this.pick();
        this.assign();
        const step = Math.max(0, dt);
        const fade = 1 - Math.exp(-L.FADE_PER_S * step), rise = 1 - Math.exp(-L.RISE_PER_S * step);
        for (const slot of this.slots) {
            const { light } = slot;
            const blend = slot.target > light.intensity ? rise : fade;
            light.intensity += (slot.target - light.intensity) * blend;
            if (slot.target === 0 && light.intensity < L.DARK_EPSILON) light.intensity = 0;
            light.position.lerp(slot.position, blend);
            light.color.lerp(slot.color, blend);
        }
    }

    /** 探針：每個槽的強度與位置（場景單位） */
    public info(): { intensity: number; x: number; y: number; z: number }[] {
        return this.slots.map(({ light: { intensity, position: p } }) => ({ intensity, x: p.x, y: p.y, z: p.z }));
    }

    public reset(): void {
        this.candidates.reset();
        for (const slot of this.slots) {
            slot.target = slot.light.intensity = 0;
        }
    }

    public dispose(): void {
        this.reset();
        this.group.removeFromParent();
        for (const { light } of this.slots) light.dispose();
        this.group.clear();
    }

    private gather(candidates: EventLightCandidates | null): void {
        this.cellsUsed = 0;
        if (!candidates?.count) return;
        this.indices.fill(FREE);
        const pt = this.point;
        for (let i = 0; i < candidates.count; i++) {
            const { x, y, planeY, ground, strength, color, radius, alpha } = candidates.points[i];
            const weight = (POWER_FULL > 0 ? strength * Math.min(1, (radius * alpha) / POWER_FULL) : strength) * faintGate(alpha);
            if (!(weight > 0)) continue;
            if (ground) WorldSpace.fromGroundPlane(x, y, planeY, pt);
            else WorldSpace.fromUprightPlane(x, y, planeY, 0, pt);
            const bin = this.cellAt(Math.floor(pt.x / separation), Math.floor(pt.z / separation));
            accumulate(bin, weight, pt.x, pt.y, pt.z, color[0], color[1], color[2]);
        }
    }

    private cellAt(x: number, z: number): Cluster {
        const indices = this.indices;
        let index = Math.floor(imulMix3(x, z, 0) * indices.length);
        while (indices[index] !== FREE) {
            const cell = this.cells[indices[index]];
            if (cell.cellX === x && cell.cellZ === z) return cell;
            index = (index + 1) % indices.length;
        }
        const cell = this.cells[this.cellsUsed];
        indices[index] = this.cellsUsed++;
        cell.cellX = x;
        cell.cellZ = z;
        cell.weight = 0;
        return cell;
    }

    private pick(): void {
        this.pickedCount = 0;
        for (const target of this.picked) {
            let best: Cluster | null = null;
            for (let i = 0; i < this.cellsUsed; i++) {
                const cell = this.cells[i];
                if (cell.weight > (best?.weight ?? 0)) best = cell;
            }
            if (!best) break;
            target.weight = 0;
            for (let i = 0; i < this.cellsUsed; i++) {
                const cell = this.cells[i];
                if (cell.weight === 0 || groundDistanceSq(best.position, cell.position) > reachSq) continue;
                const { position: p, rgb } = cell;
                accumulate(target, cell.weight, p.x, p.y, p.z, rgb.x, rgb.y, rgb.z);
                cell.weight = 0;
            }
            this.pickedCount++;
        }
    }

    private assign(): void {
        this.assigned.fill(FREE);
        this.claimed.fill(0);
        for (const slot of this.slots) slot.target = 0;
        // 先續接所有近的舊光，避免新團先搶到下一團的槽。
        for (let i = 0; i < this.pickedCount; i++) {
            const target = this.picked[i];
            let nearest = FREE;
            let best = reachSq;
            for (let j = 0; j < this.slots.length; j++) {
                const slot = this.slots[j];
                if (this.claimed[j] || slot.light.intensity === 0) continue;
                const distanceSq = groundDistanceSq(slot.position, target.position);
                if (distanceSq <= best) {
                    best = distanceSq;
                    nearest = j;
                }
            }
            if (nearest !== FREE) this.setTarget(nearest, i, false);
        }
        for (let i = 0; i < this.pickedCount; i++) {
            if (this.assigned[i] !== FREE) continue;
            for (let j = 0; j < this.slots.length; j++) {
                if (this.claimed[j] || this.slots[j].light.intensity > 0) continue;
                this.setTarget(j, i, true);
                break;
            }
        }
    }

    private setTarget(slotIndex: number, pickedIndex: number, fresh: boolean): void {
        const slot = this.slots[slotIndex];
        const { weight, position, rgb } = this.picked[pickedIndex];
        this.assigned[pickedIndex] = slotIndex;
        this.claimed[slotIndex] = 1;
        slot.position.copy(position);
        slot.position.y += lift;
        slot.color.setRGB(rgb.x, rgb.y, rgb.z, SRGBColorSpace).lerp(warm, lightDesign.EVENT_WARM_MIX);
        slot.target = Math.min(L.INTENSITY_MAX, weight * L.INTENSITY_PER_STRENGTH) * R3D_LIGHT_LEVEL;
        // 遠處新光只接已熄滅的槽，舊光在原地淡出。
        if (fresh) {
            slot.light.position.copy(slot.position);
            slot.light.color.copy(slot.color);
        }
    }
}
