/** 一場的結果在結算畫面上的標題與顏色：PLAY 的結算與手動模式的平手共用。單獨一檔，因為手動的結算在進入點裡，不能把 play.ts 整張表拉進去。 */
export const OUTCOME_TITLE = { WIN: 'VICTORY', LOSE: 'DEFEAT', DRAW: 'DRAW' } as const;

export const OUTCOME_TONE = { WIN: 'text-accent', LOSE: 'text-danger', DRAW: 'text-fg-primary' } as const;
