import { describe, it, expect } from 'vitest';
import { PartPainter } from '../engine/presentation/vfx/renderers/painters/PartPainter';
import { VFXStateManager } from '../engine/presentation/vfx/state';
import type { PartSprite } from '../engine/renderers/vfxparts/VFXPartStore';
import { SKILL_SEQUENCES } from '../data/vfx/SkillSequences';
import { BEAM_STYLES } from '../data/vfx/beam_styles';
import { VFX_PARTS } from '../data/vfx/parts/partConfig';

const L = VFX_PARTS.LANCE;
const sprite = (w: number, h: number): PartSprite => ({
    frames: [{} as HTMLCanvasElement], fps: 0, width: w, height: h, anchorX: 0, anchorY: h / 2, blend: 'lighter',
} as unknown as PartSprite);

/** 一條 300 px 的水平光砲在出生後 age 秒的裁切範圍（沿光束的最小、最大 x）；沒畫就回 null */
function span(age: number, maxLife: number): [number, number] | null {
    const p = new VFXStateManager().getParticle();
    Object.assign(p, { type: 'BEAM', style: 'LANCE', size: 24, sx: 0, sy: 0, sz: 0, tx: 300, ty: 0, tz: 0, maxLife, life: maxLife - age });
    p.part = sprite(L.TILE_LEN, 80);
    const disc = sprite(50, 50);
    p.beamLance = { helix: sprite(L.TILE_LEN, 80), muzzle: disc, impact: disc, rays: disc };
    const xs: number[] = [];
    const ctx = new Proxy({ globalAlpha: 1, globalCompositeOperation: 'source-over' } as Record<string, unknown>, {
        get: (t, k: string) => k in t ? t[k] : (x: number) => { if (k === 'moveTo' || k === 'lineTo') xs.push(x); },
        set: (t, k: string, v) => { t[k] = v; return true; },
    }) as unknown as CanvasRenderingContext2D;
    PartPainter.drawBeam(ctx, p, 0, 0, age / maxLife, 0);
    return xs.length ? [Math.min(...xs), Math.max(...xs)] : null;
}

describe('光砲（lance）', () => {
    it('每一招用光砲的奧義，前緣都在命中那一刻打到目標', () => {
        const lances = Object.entries(SKILL_SEQUENCES).flatMap(([id, seq]) => seq.actions
            .filter((a) => a.type === 'BEAM' && BEAM_STYLES[a.style as keyof typeof BEAM_STYLES]?.lance)
            .map((a) => ({ id, arrive: (a.delay ?? 0) + L.REACH_S, hitAt: seq.hitAt })));
        expect(lances.map((l) => l.id)).toContain('mb_u5');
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
});
