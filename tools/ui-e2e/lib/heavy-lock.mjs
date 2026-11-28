// HEAVY 互斥鎖（輪班 PROTOCOL）：任何會吃顯示卡或吃滿 CPU 的工具開跑前先占、跑完放。主資料夾 .agent/shift/HEAVY，一行：
//   <線> <在跑什麼> pid=<PID> <ISO 時間>
// 規則（PROTOCOL 2026-11-28）：存在而且 30 分鐘內＝別人的，等；超過 30 分鐘視為殘留；占用後 2 秒讀回逐字比對；
// 一次占用 ≤10 分鐘、兩次占用之間至少隔 2 分鐘；放鎖前再讀一次，內容和自己寫的一字不差才刪，不同就不動（那是別條線的）。
// 這是專案裡的單一份實作（soak.mjs 的 --heavy、soak-raw.mjs 各有自己的一份舊的，不要再抄第三份；用 with-heavy.mjs 包起來）。
import { execFileSync } from 'node:child_process';
import { mkdirSync, openSync, closeSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** 別人的占用超過這麼久視為殘留（PROTOCOL） */
export const STALE_MIN = 30;
/** 一次占用上限（分鐘） */
export const MAX_HOLD_MIN = 10;
/** 兩次占用之間至少隔幾分鐘 */
export const MIN_GAP_MIN = 2;
/** 占用後讀回前等幾毫秒 */
export const READBACK_MS = 2000;

/** 主資料夾的 HEAVY 路徑：工作樹裡 git 的共用目錄在主資料夾的 .git，往上一層就是主資料夾 */
export function defaultHeavyPath(cwd = process.cwd()) {
    const common = execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd, encoding: 'utf8' }).trim();
    return join(dirname(common), '.agent', 'shift', 'HEAVY');
}

/** 自己上一次放鎖的時間記在工作樹的 tools/ui-e2e/out/（不進版控；主資料夾 .agent/shift/ 裡 B 線只准寫自己的鎖、紀錄與 HEAVY） */
const lastReleasePath = (who) => join(process.cwd(), 'tools', 'ui-e2e', 'out', `heavy-last-release-${who}`);

/**
 * 占 HEAVY。回傳 { line, release() }。等別人最久 waitMin 分鐘，逾時丟錯（不硬占）。
 * @param {{heavyPath: string, who: string, what: string, waitMin?: number, log?: (s: string) => void}} o
 */
export async function acquireHeavy({ heavyPath, who, what, waitMin = 25, log = console.log }) {
    mkdirSync(dirname(heavyPath), { recursive: true });
    const read = () => { try { return readFileSync(heavyPath, 'utf8').trim(); } catch { return null; } };
    const deadline = Date.now() + waitMin * 60000;
    // 兩次占用之間至少隔 MIN_GAP_MIN 分鐘
    try {
        const last = Number(readFileSync(lastReleasePath(who), 'utf8'));
        const wait = last + MIN_GAP_MIN * 60000 - Date.now();
        if (wait > 0) { log(`[heavy] 離上次放鎖不到 ${MIN_GAP_MIN} 分鐘，等 ${(wait / 1000).toFixed(0)} 秒`); await sleep(wait); }
    } catch { /* 沒有紀錄 */ }
    for (;;) {
        const cur = read();
        const line = `${who} ${what} pid=${process.pid} ${new Date().toISOString()}`;
        if (cur === null) {
            try {
                // 'wx'：檔案不存在才建立（兩邊同時搶，只有一邊建得起來）
                const fd = openSync(heavyPath, 'wx');
                closeSync(fd);
                writeFileSync(heavyPath, `${line}\n`);
                await sleep(READBACK_MS);
                if (read() === line) {
                    log(`[heavy] 占用：${line}`);
                    return { line, release: () => releaseHeavy(heavyPath, line, who, log) };
                }
                log('[heavy] 讀回不一樣，別條線搶到了，不動它的');
            } catch { /* 剛好被別人建了 */ }
        } else {
            const iso = cur.split(/\s+/).pop();
            const ageMin = (Date.now() - Date.parse(iso)) / 60000;
            if (ageMin >= STALE_MIN) {
                // 殘留：只有確認超過 30 分鐘才覆寫（PROTOCOL）
                writeFileSync(heavyPath, `${line}\n`);
                await sleep(READBACK_MS);
                if (read() === line) { log(`[heavy] 占用（接手 ${ageMin.toFixed(0)} 分鐘前的殘留：${cur}）：${line}`); return { line, release: () => releaseHeavy(heavyPath, line, who, log) }; }
            } else {
                log(`[heavy] 被占著（${cur}，${ageMin.toFixed(1)} 分鐘前），60 秒後再看`);
            }
        }
        if (Date.now() > deadline) throw new Error(`HEAVY 等了 ${waitMin} 分鐘還是被占著：${read()}`);
        await sleep(60000);
    }
}

/** 放鎖：內容和自己寫的一字不差才刪；不同就不動。回傳 true＝刪了 */
export function releaseHeavy(heavyPath, line, who, log = console.log) {
    let cur = null;
    try { cur = readFileSync(heavyPath, 'utf8').trim(); } catch { /* 已經不在 */ }
    let released = false;
    if (cur === line) {
        try { unlinkSync(heavyPath); released = true; log(`[heavy] 放掉：${line}`); } catch { /* 剛好沒了 */ }
    } else {
        log(`[heavy] 放鎖時內容不是自己的，不動：${cur === null ? '（檔案不存在）' : cur}`);
    }
    try { mkdirSync(dirname(lastReleasePath(who)), { recursive: true }); writeFileSync(lastReleasePath(who), String(Date.now())); } catch { /* 無妨 */ }
    return released;
}
