import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type ViteDevServer } from 'vite';
import { chromium, type Browser, type Page } from 'playwright-core';

let server: ViteDevServer;
let browser: Browser;
let page: Page;
declare global {
    interface Window {
        __statusTestModules: {
            getStatusIconUrl: typeof import('../hooks/adapters/statusIcon').getStatusIconUrl;
            StatusStripPainter: typeof import('../engine/renderers/hud/StatusStripPainter').StatusStripPainter;
            Agent: typeof import('../engine/core/Agent').Agent;
            Team: typeof import('../types').Team;
        };
    }
}
beforeAll(async () => {
    server = await createServer({ cacheDir: 'tools/ui-e2e/out/status_ui/test-vite', server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
    await server.listen();
    browser = await chromium.launch({ channel: 'msedge', headless: true });
    page = await browser.newPage();
    // 只要同源的空白頁：開整個遊戲首頁再等網路靜下來要十幾秒，完整測試滿載時會超過 30 秒
    const blank = `${server.resolvedUrls!.local[0]}status-resume-blank`;
    await page.route(blank, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
    await page.goto(blank);
    await page.addScriptTag({ type: 'module', content: `
        import {getStatusIconUrl} from '/hooks/adapters/statusIcon.ts';
        import {statusIconsReady} from '/engine/renderers/hud/StatusIconSheet.ts'; await statusIconsReady;
        import {StatusStripPainter} from '/engine/renderers/hud/StatusStripPainter.ts';
        import {Agent} from '/engine/core/Agent.ts';
        import {Team} from '/types.ts';
        window.__statusTestModules = {getStatusIconUrl,StatusStripPainter,Agent,Team};
    ` });
    await page.waitForFunction(() => Boolean(window.__statusTestModules));
}, 30000);
afterAll(async () => { await browser?.close(); await server?.close(); });

describe('combat status resources in real Canvas2D', () => {
    it('bakes every status glyph for Inspector and leaves strip pixels identical', async () => {
        const result = await page.evaluate(async () => {
            const { getStatusIconUrl, StatusStripPainter, Agent, Team } = window.__statusTestModules;
            const agent = new Agent('icons', Team.BLUE, 0, 0, { w: 8, h: 8, offsetX: 0, offsetY: 0, layout: 'FLAT' });
            Object.assign(agent.effects.DOT, { remaining: 2, max: 5, value: 5, tag: 'POISON' });
            const strip = document.createElement('canvas'); strip.width = strip.height = 120;
            const g = strip.getContext('2d')!;
            StatusStripPainter.draw(g, agent, 60, 70, 1);
            const before = strip.toDataURL(), icons: { key: string; ink: number }[] = [];
            for (const key of ['DOT', 'POISON', 'BURN', 'ROOT', 'REGEN', 'SHIELD'] as const) {
                const image = new Image(); image.src = getStatusIconUrl(key); await image.decode();
                const c = document.createElement('canvas'); c.width = image.width; c.height = image.height;
                const ctx = c.getContext('2d')!; ctx.drawImage(image, 0, 0);
                const data = ctx.getImageData(0, 0, c.width, c.height).data;
                let ink = 0;
                for (let y = 10; y < c.height - 10; y++) for (let x = 10; x < c.width - 10; x++) {
                    const i = (y * c.width + x) * 4;
                    if (Math.max(data[i], data[i + 1], data[i + 2]) > 55) ink++;
                }
                icons.push({ key, ink });
            }
            g.clearRect(0, 0, 120, 120); StatusStripPainter.draw(g, agent, 60, 70, 1);
            return { icons, unchanged: before === strip.toDataURL() };
        });
        expect(result.unchanged).toBe(true);
        expect(result.icons.map(icon => icon.key)).toEqual(['DOT', 'POISON', 'BURN', 'ROOT', 'REGEN', 'SHIELD']);
        for (const icon of result.icons) expect(icon.ink, icon.key).toBeGreaterThan(20);
    });
});
