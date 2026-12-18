import type { TrackId } from './music';

/** 一首要署名的曲子（CC-BY）。adapted＝檔案調過響度，授權要求註明改動。 */
export interface MusicCredit {
    readonly track: TrackId;
    readonly title: string;
    readonly author: string;
    readonly url: string;
    readonly license: 'CC-BY 3.0' | 'CC-BY 4.0';
    readonly adapted?: true;
}

/** 畫面上的音樂署名（音訊設定視窗）。正本是 docs/ASSET_LEDGER.md §2；tests/MusicCredits.test.ts 檢查一首不漏。 */
export const MUSIC_CREDITS: readonly MusicCredit[] = [
    { track: 'SHOWCASE_AMBIENT', title: 'Soliloquy', author: 'Matthew Pablo', url: 'https://opengameart.org/content/soliloquy', license: 'CC-BY 3.0' },
    { track: 'BATTLE_NORMAL', title: 'Battle Music', author: 'Alexandr Zhelanov', url: 'https://opengameart.org/content/battle-music', license: 'CC-BY 3.0' },
    { track: 'BATTLE_TENSE', title: 'Tiny Swords Duel', author: 'Alexandr Zhelanov', url: 'https://opengameart.org/content/tiny-swords-duel', license: 'CC-BY 4.0' },
    { track: 'BATTLE_MAGMA', title: 'Lava Area Theme', author: 'Wolfgang_', url: 'https://opengameart.org/content/lava-area-theme', license: 'CC-BY 4.0', adapted: true },
    { track: 'BATTLE_DESERT', title: 'The Eternal Sands', author: 'Hitctrl', url: 'https://opengameart.org/node/139616', license: 'CC-BY 3.0', adapted: true },
    { track: 'DEFEAT_STING', title: 'Game Over - Repeating Dream', author: 'Devlin Bataric', url: 'https://opengameart.org/content/69-game-over-jingles-pack', license: 'CC-BY 4.0' },
];

/** 授權條款頁 */
export const LICENSE_URL: Readonly<Record<MusicCredit['license'], string>> = {
    'CC-BY 3.0': 'https://creativecommons.org/licenses/by/3.0/',
    'CC-BY 4.0': 'https://creativecommons.org/licenses/by/4.0/',
};
