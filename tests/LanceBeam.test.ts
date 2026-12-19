import { describe, it, expect } from 'vitest';
import { PartPainter } from '../engine/presentation/vfx/renderers/painters/PartPainter';
import { VFXStateManager } from '../engine/presentation/vfx/state';
import type { PartSprite } from '../engine/renderers/vfxparts/VFXPartStore';
import { SKILL_SEQUENCES } from '../data/vfx/SkillSequences';
import { BEAM_STYLES, type BeamStyleId } from '../data/vfx/beam_styles';
import { ULT_VISUALS } from '../data/vfx/ult_visuals';
import { VFX_PARTS } from '../data/vfx/parts/partConfig';

const L = VFX_PARTS.LANCE;
const sprite = (w: number, h: number): PartSprite => ({
    frames: [{} as HTMLCanvasElement], fps: 0, width: w, height: h, anchorX: 0, anchorY: h / 2, blend: 'lighter',
} as unknown as PartSprite);

/** 一條 300 px 的水平光砲在出生後 age 秒的裁切外形；沒畫就是空的 */
function outline(age: number, maxLife: number, style: BeamStyleId = 'LANCE'): [number, number][] {
    const p = new VFXStateManager().getParticle();
    Object.assign(p, { type: 'BEAM', style, size: 24, sx: 0, sy: 0, sz: 0, tx: 300, ty: 0, tz: 0, maxLife, life: maxLife - age });
    p.part = sprite(L.TILE_LEN, 80);
    const disc = sprite(50, 50);
    p.beamLance = { helix: sprite(L.TILE_LEN, 80), muzzle: disc, impact: disc, rays: disc };
    const pts: [number, number][] = [];
    const ctx = new Proxy({ globalAlpha: 1, globalCompositeOperation: 'source-over' } as Record<string, unknown>, {
        get: (t, k: string) => k in t ? t[k] : (x: number, y: number) => { if (k === 'moveTo' || k === 'lineTo') pts.push([x, y]); },
        set: (t, k: string, v) => { t[k] = v; return true; },
    }) as unknown as CanvasRenderingContext2D;
    PartPainter.drawBeam(ctx, p, 0, 0, age / maxLife, 0);
    return pts;
}

/** 外形沿光束的最小、最大 x */
function span(age: number, maxLife: number, style?: BeamStyleId): [number, number] | null {
    const xs = outline(age, maxLife, style).map(([x]) => x);
    return xs.length ? [Math.min(...xs), Math.max(...xs)] : null;
}

describe('光砲（lance）', () => {
    it('每一招用光砲的奧義，前緣都在命中那一刻打到目標', () => {
        const lances = Object.entries(SKILL_SEQUENCES).flatMap(([id, seq]) => seq.actions
            .filter((a) => a.type === 'BEAM' && BEAM_STYLES[a.style as keyof typeof BEAM_STYLES]?.lance)
            .map((a) => ({ id, arrive: (a.delay ?? 0) + L.REACH_S, hitAt: seq.hitAt })));
        const beamUlts = Object.keys(ULT_VISUALS).filter((id) => ULT_VISUALS[id].archetype === 'BEAM_SNIPE');
        expect(lances.map((l) => l.id).sort()).toEqual(beamUlts.sort());
        for (const l of lances) expect(l.arrive, l.id).toBeCloseTo(l.hitAt!, 6);
    });

    it('先往目標衝、到了撐滿整條、最後尾端流向目標', () => {
        const life = 0.9;
        const half = span(L.REACH_S / 2, life)!;
        expect(half[0]).toBe(0);
        expect(half[1]).toBeCloseTo(150, 6);
        expect(span(life / 2, life)).toEqual([0, 300]);
        const closing = span(life - L.CLOSE_S / 2, life)!;
        expect(closing[0]).toBeGreaterThan(0);
        expect(closing[1]).toBe(300);
        expect(span(life, life)).toBeNull();
    });

    it('貫穿的招打到之後再往目標身後衝', () => {
        const pierce = BEAM_STYLES.PIERCE.lance!.pierce!;
        expect(span(L.REACH_S, 0.65, 'PIERCE')![1]).toBeCloseTo(300, 6);
        expect(span(L.REACH_S * 2, 0.65, 'PIERCE')![1]).toBeCloseTo(300 + pierce, 6);
    });

    // 3D 的畫家橋只收凸外形，邊退化成一個點就整個不裁切：刀光的尖頭曾在收尾時突然變成方的（2026-12-19）
    it('每一種光砲從出現到收掉，裁切外形都是凸的、沒有退化的邊', () => {
        for (const [id, def] of Object.entries(BEAM_STYLES)) {
            if (!def.lance) continue;
            const life = L.REACH_S + def.lance.hold;
            for (let age = 1 / 120; age < life; age += 1 / 120) {
                const pts = outline(age, life, id as BeamStyleId);
                const n = pts.length;
                if (!n) continue;
                const edges = pts.map(([x, y], i) => [pts[(i + 1) % n][0] - x, pts[(i + 1) % n][1] - y]);
                const turns = edges.map(([x, y], i) => Math.sign(x * edges[(i + 1) % n][1] - y * edges[(i + 1) % n][0]));
                expect(Math.min(...edges.map(([x, y]) => Math.hypot(x, y))), `${id} ${age.toFixed(3)}`).toBeGreaterThan(1e-3);
                expect(new Set(turns).size, `${id} ${age.toFixed(3)}`).toBe(1);
            }
        }
    });
});
