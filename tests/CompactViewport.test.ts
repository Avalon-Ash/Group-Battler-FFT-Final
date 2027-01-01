import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { UI_WINDOW } from '../constants';
import { COMPACT_QUERY } from '../hooks/useCompactViewport';

/** CSS 的 @media 讀不到常數：手機版面的條件寫在兩邊，一邊改了另一邊沒跟，底部面板就會蓋住操作列 */
describe('手機版面的條件', () => {
    it('index.css 每個用到這個寬度的 @media 都和 COMPACT_QUERY 同一個條件', () => {
        const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
        // 選主角是自己排版的整頁，不和底部面板共用條件（矮的桌機視窗也走它的手機排法）
        const queries = [...css.matchAll(/@media ([^{]+) \{\s*([^{]+)\{/g)].filter(([, , selector]) => !selector.startsWith('.play-setup'))
            .map((m) => m[1]).filter((q) => q.includes(`max-width: ${UI_WINDOW.SHEET_BREAKPOINT}px`));
        expect(queries.length).toBeGreaterThan(0);
        // 只在橫放時套用的那一段：同一個條件加上 orientation
        const landscapeOnly = COMPACT_QUERY.replace(',', ' and (orientation: landscape),');
        for (const q of queries) expect([COMPACT_QUERY, landscapeOnly]).toContain(q);
    });
});
