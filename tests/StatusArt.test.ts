import { describe, expect, it } from 'vitest';
import { Agent } from '../engine/core/Agent';
import { Team } from '../types';
import { StatusArtPainter } from '../engine/renderers/status/painters/StatusArtPainter';

describe('stun sway', () => {
    it('derives stun/interrupt visuals without writing simulation and suppresses frozen/sheep sway', () => {
        const a = new Agent('art', Team.BLUE, 0, 0, { w: 10, h: 10, offsetX: 0, offsetY: 0, layout: 'FLAT' });
        expect(StatusArtPainter.stunned(a)).toBe(false);
        a.effects.STUN.remaining = 2;
        const before = JSON.stringify(a.effects);
        expect(StatusArtPainter.stunned(a)).toBe(true);
        a.view.visualStatus = 'FROZEN'; expect(StatusArtPainter.stunned(a)).toBe(false);
        a.view.visualStatus = 'POLYMORPH'; expect(StatusArtPainter.stunned(a)).toBe(false);
        expect(JSON.stringify(a.effects)).toBe(before);
    });
});
