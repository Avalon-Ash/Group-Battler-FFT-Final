import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(__dirname, '..');
const PUBLIC = resolve(ROOT, 'public');
const APPLE_TOUCH_SIZE = 180;

interface ManifestIcon { src: string; sizes: string; purpose: string }

/** PNG 的 IHDR 固定在檔頭：寬在第 16 位元組、高在第 20、顏色型別在第 25（4 與 6 帶透明） */
function png(file: string): { sizes: string; hasAlpha: boolean } {
    const bytes = readFileSync(resolve(PUBLIC, file));
    return { sizes: `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`, hasAlpha: [4, 6].includes(bytes[25]) };
}

describe('分頁與手機主畫面的圖示', () => {
    const html = readFileSync(resolve(ROOT, 'index.html'), 'utf8');
    const linked = [...html.matchAll(/<link rel="(icon|apple-touch-icon|manifest)" href="\/([^"]+)"/g)];

    it('網頁指到的圖示檔都在', () => {
        expect(linked.map(([, rel]) => rel)).toEqual(['icon', 'icon', 'apple-touch-icon', 'manifest']);
        expect(linked.filter(([, , file]) => !existsSync(resolve(PUBLIC, file)))).toEqual([]);
    });

    it('manifest 的圖示路徑是相對的（GitHub Pages 在子路徑），尺寸和檔案一致', () => {
        const manifest: { start_url: string; icons: ManifestIcon[] } = JSON.parse(readFileSync(resolve(PUBLIC, 'manifest.json'), 'utf8'));
        expect([manifest.start_url, ...manifest.icons.map((icon) => icon.src)].filter((url) => /^(\/|https?:)/.test(url))).toEqual([]);
        expect(manifest.icons.map((icon) => png(icon.src).sizes)).toEqual(manifest.icons.map((icon) => icon.sizes));
        expect(manifest.icons.map((icon) => icon.purpose)).toContain('maskable');
    });

    it('iPhone 主畫面圖不透明（透明處 iOS 會變黑）', () => {
        expect(png('apple-touch-icon.png')).toEqual({ sizes: `${APPLE_TOUCH_SIZE}x${APPLE_TOUCH_SIZE}`, hasAlpha: false });
    });
});
