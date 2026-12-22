import type { PartKind, PartSpec } from '../../../engine/renderers/vfxparts/PartSpec';

/**
 * 每種零件一個代表規格：載入時各烘一次（engine/render3d/loading/CanvasWarmup），瀏覽器先準備好 2D 畫布那一類畫法的管線。
 * 規格本身不重要，走得到那一種畫法就好；新增零件種類時型別會要求補一筆。連續圖是解碼出來的，不在此列。
 */
export const PART_SAMPLES: Readonly<Record<Exclude<PartKind, 'film'>, PartSpec>> = {
    glow: { kind: 'glow', radius: 32, ramp: 'LION_HOLY' },
    ring: { kind: 'ring', radius: 32, thickness: 5, ramp: 'LION_ARCANE' },
    wave: { kind: 'wave', radius: 36, ramp: 'LION_ARCANE' },
    burst: { kind: 'burst', radius: 40, ramp: 'LION_HOLY' },
    crack: { kind: 'crack', radius: 40, ramp: 'ASH_FIRE' },
    slashArc: { kind: 'slashArc', radius: 36, arcDeg: 140, thickness: 10, ramp: 'ASH_BLOOD' },
    rays: { kind: 'rays', radius: 34, count: 10, ramp: 'LION_HOLY' },
    bolt: { kind: 'bolt', length: 64, branches: 2, ramp: 'LION_LIGHTNING' },
    flame: { kind: 'flame', height: 56, ramp: 'ASH_FIRE' },
    smoke: { kind: 'smoke', radius: 28, color: 'ASH', roughness: 0.6 },
    shard: { kind: 'shard', size: 18, shape: 'crystal', ramp: 'LION_ICE' },
    sigil: { kind: 'sigil', radius: 36, emblem: 'sun', ramp: 'LION_HOLY' },
    magicCircle: { kind: 'magicCircle', radius: 40, ramp: 'LION_ARCANE', layer: 'outer', style: 'LION', seed: 1 },
    pillar: { kind: 'pillar', width: 18, height: 72, ramp: 'LION_HOLY' },
    spark: { kind: 'spark', length: 24, ramp: 'ASH_FIRE' },
    droplet: { kind: 'droplet', size: 14, ramp: 'ASH_BLOOD' },
    beam: { kind: 'beam', width: 16, ramp: 'LION_ARCANE', edge: 'clean' },
    missile: { kind: 'missile', shape: 'orb', length: 28, ramp: 'ASH_VOID' },
    prism: { kind: 'prism', radius: 26, height: 40, ramp: 'LION_ARCANE', style: 'glass' },
    dome: { kind: 'dome', radius: 48, ramp: 'LION_HOLY' },
    spiral: { kind: 'spiral', radius: 40, arms: 3, turns: 0.75, thickness: 10, ramp: 'LION_VOID' },
};
