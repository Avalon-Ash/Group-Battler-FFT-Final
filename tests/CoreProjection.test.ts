import { describe, it, expect } from 'vitest';
import { Agent } from '../engine/core/Agent';
import { VisualMath } from '../engine/math/VisualMath';
import { UnitFrameStore } from '../engine/renderers/frame/UnitFrame';
import { hudBarHeight, hudTextHeight, projectionCenterHeight, projectionHeadHeight } from '../data/units/appearance/projection';
import { resolveBodyType, BODY_TYPE_PROFILE } from '../data/units/appearance/bodyTypes';
import { HUD_ANCHOR, UNIT_SPRITE } from '../constants';
import { Team } from '../types';
import type { MapConfig } from '../engine/utils';

// 投影中心／頭頂／血條高度都從 UNIT_SPRITE 的角色高度推導（data/units/appearance/projection.ts）。

const MAP: MapConfig = { w: 10, h: 10, offsetX: 0, offsetY: 0, layout: 'FLAT' };

describe('projection heights derive from the unit height', () => {
    const body = resolveBodyType(undefined);

    it('head = unit height × body heightScale; center = foot hover + head × centerFraction', () => {
        expect(projectionHeadHeight(body)).toBeCloseTo(UNIT_SPRITE.targetHeightCanvasUnits * BODY_TYPE_PROFILE[body].heightScale);
        expect(projectionCenterHeight(body)).toBeCloseTo(UNIT_SPRITE.footHover + projectionHeadHeight(body) * UNIT_SPRITE.centerFraction);
    });
});

describe('HUD anchor hangs a fixed margin above the projection head', () => {
    const body = resolveBodyType(undefined);

    it('bar height = head + barHeadMargin; text height = bar + textGap', () => {
        expect(hudBarHeight(body) - UNIT_SPRITE.footHover - projectionHeadHeight(body)).toBeCloseTo(HUD_ANCHOR.barHeadMargin);
        expect(hudTextHeight(body) - hudBarHeight(body)).toBeCloseTo(HUD_ANCHOR.textGap);
    });

    it('UnitFrame.hudAnchorY sits hudBarHeight above the foot, rising with physics.z', () => {
        const a = new Agent('hud', Team.BLUE, 0, 0, MAP);
        const store = new UnitFrameStore();
        store.build([a], () => 0, MAP, 0, 'IDLE');
        const rest = store.get(a)!;
        expect(rest.floorY - rest.hudAnchorY).toBeCloseTo(hudBarHeight(body));
        a.physics.z = 40;
        store.build([a], () => 0, MAP, 0, 'IDLE');
        expect(store.get(a)!.floorY - store.get(a)!.hudAnchorY).toBeCloseTo(hudBarHeight(body) + 40);
    });

    it('projection center is below the head and the bar anchor is above it', () => {
        expect(VisualMath.getProjectionCenterY(0, 0, body)).toBeGreaterThan(-projectionHeadHeight(body));
        expect(-VisualMath.getProjectionCenterY(0, 0, body)).toBeLessThan(hudBarHeight(body));
    });
});
