import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MUSIC_CREDITS } from '../data/audio/musicCredits';

/** 素材帳裡要署名的 CC-BY 音樂，畫面上的署名表一首都不能漏，來源與授權要一致。 */
describe('音樂署名', () => {
    it('和 ASSET_LEDGER 的 CC-BY 音樂一一對應', () => {
        const ledger = readFileSync(resolve(__dirname, '../docs/ASSET_LEDGER.md'), 'utf8').split(/\r?\n/)
            .filter((l) => l.startsWith('| `assets/audio/music/') && l.includes('| CC-BY '))
            .map((l) => l.split('|').map((c) => c.trim()))
            .map((c) => ({ track: c[2], author: c[4], url: c[5], license: c[6] }));
        expect(ledger.length).toBeGreaterThan(0);
        expect(MUSIC_CREDITS.map(({ track, author, url, license }) => ({ track, author, url, license }))).toEqual(ledger);
    });
});
