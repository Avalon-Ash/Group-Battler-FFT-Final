// ╔══════════════════════════════════════════════════════════╗
// ║ 奧義直傷重音。時間為戰鬥秒，縮放以腳底為支點。             ║
// ║ [ARCH] 兩條管線共用，不調整模擬時間或地面座標。            ║
// ╚══════════════════════════════════════════════════════════╝
export const CONTACT = {
    heavyPower: 600,
    // hold 是本體保持壓縮的時間。中段不定格，不重啟主特效的淡出。
    heavy:   { hold: 0.050, squash: 0.33, roll: 0.24, shake: 0.67 },
    normal:  { hold: 0.033, squash: 0.23, roll: 0.18, shake: 0.54 },
    crush:   { hold: 0.050, squash: 0.42, roll: 0.09, shake: 0.70 },
    cleave:  { hold: 0.033, squash: 0.26, roll: 0.36, shake: 0.59 },
    middle:  { hold: 0,     squash: 0.11, roll: 0.13, shake: 0 },
    finish:  { hold: 0.050, squash: 0.34, roll: 0.34, shake: 0.69 },
    rebound: 0.085, settle: 0.105, overshoot: 0.25,
    // 縮小每位受擊者身上既有的陣營爆點。多段間隔比白芯壽命短，不能原尺寸疊放。
    spark: 0.56, flurrySpark: 0.32, flash: 0.35,
    // 相鄰重音間留出回復時間，避免群攻持續定格或搖鏡。
    bodyGap: 0.15, cameraGap: 0.18,
    outline: 0.135, filmMin: 0.085, filmHold: 0.067, filmReturn: 0.20,
} as const;
