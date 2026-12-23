import { describe, it, expect, vi } from 'vitest';
import type { DrawPartOptions } from '../engine/renderers/vfxparts/VFXPartStore';
import { Agent } from '../engine/core/Agent';
import { VisualMath } from '../engine/math/VisualMath';
import { SHIELD_VISUAL } from '../constants';
import { Team } from '../types';

const draws = vi.hoisted(() => [] as { x: number; y: number; opts: DrawPartOptions }[]);
vi.mock('../engine/renderers/vfxparts/VFXPartStore', () => ({
    vfxPartStore: { get: () => ({}) },
    drawPartLoop: (_ctx: unknown, _sprite: unknown, x: number, y: number, _t: number, opts: DrawPartOptions) => { draws.push({ x, y, opts: { ...opts } }); },
}));

import { ShieldPainter } from '../engine/renderers/status/painters/ShieldPainter';

describe('ShieldPainter', () => {
    const ctx = {} as CanvasRenderingContext2D;
    const unit = (shield: number, maxShield: number) => {
        const a = new Agent('s', Team.BLUE, 0, 0, { w: 10, h: 10, offsetX: 0, offsetY: 0, layout: 'FLAT' });
        a.shield = shield;
        a.maxShield = maxShield;
        return a;
    };

    it('anchors the sphere at the feet at its baked size, wherever the body center is', () => {
        for (const [feetY, z] of [[240, 0], [240, 40]]) {
            draws.length = 0;
            ShieldPainter.draw(ctx, unit(50, 100), 12, VisualMath.getVisualBodyCenterY(feetY, z), 0);
            expect(draws).toHaveLength(1);
            expect(draws[0].x).toBe(12);
            expect(draws[0].y).toBeCloseTo(feetY - z, 9);
            expect(draws[0].opts.scale).toBe(1);
        }
    });

    it('fades with the remaining shield and draws nothing without one', () => {
        draws.length = 0;
        ShieldPainter.draw(ctx, unit(0, 100), 0, 0, 0);
        expect(draws).toHaveLength(0);
        ShieldPainter.draw(ctx, unit(25, 100), 0, 0, 0);
        ShieldPainter.draw(ctx, unit(100, 100), 0, 0, 0);
        expect(draws[0].opts.alpha).toBeCloseTo(SHIELD_VISUAL.BASE_ALPHA + 0.25 * SHIELD_VISUAL.STRENGTH_ALPHA, 9);
        expect(draws[1].opts.alpha).toBeCloseTo(SHIELD_VISUAL.BASE_ALPHA + SHIELD_VISUAL.STRENGTH_ALPHA, 9);
    });
});
