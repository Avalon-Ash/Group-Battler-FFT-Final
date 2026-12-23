import { describe, expect, it } from 'vitest';
import { BUILD_ID } from '../engine/core/Replay';
import { assetUrl, resolveAssetUrl } from '../engine/renderers/assetUrl';

describe('resolveAssetUrl', () => {
    it('resolves relative paths with the base prefix', () => {
        expect(resolveAssetUrl('assets/obstacles/manifest.json')).toBe(`${import.meta.env.BASE_URL}assets/obstacles/manifest.json`);
    });

    it('a leading slash does not double up', () => {
        expect(resolveAssetUrl('/assets/obstacles/manifest.json')).toBe(resolveAssetUrl('assets/obstacles/manifest.json'));
    });
});

it('assetUrl carries the build version, so a redeploy never pairs new code with a cached old file', () => {
    expect(assetUrl('assets/vfx/st_burn.webp')).toBe(`${resolveAssetUrl('assets/vfx/st_burn.webp')}?v=${BUILD_ID}`);
});
