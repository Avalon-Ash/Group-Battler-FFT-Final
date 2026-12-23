import { describe, expect, it } from 'vitest';
import { resolveAssetUrl } from '../engine/renderers/assetUrl';

describe('resolveAssetUrl', () => {
    it('resolves relative paths with the base prefix', () => {
        expect(resolveAssetUrl('assets/obstacles/manifest.json')).toBe(`${import.meta.env.BASE_URL}assets/obstacles/manifest.json`);
    });

    it('a leading slash does not double up', () => {
        expect(resolveAssetUrl('/assets/obstacles/manifest.json')).toBe(resolveAssetUrl('assets/obstacles/manifest.json'));
    });
});
