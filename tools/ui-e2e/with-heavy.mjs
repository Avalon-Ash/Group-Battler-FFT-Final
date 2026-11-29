// 在 HEAVY 鎖裡跑一個指令（npm run perf:heavy）：占鎖、跑、放鎖，指令跑超過上限就結束它自己的行程樹。
// 用法：node tools/ui-e2e/with-heavy.mjs [--who=B] [--what=<在跑什麼>] [--max-min=10] [--wait-min=25] [--heavy=<HEAVY 路徑>] -- <指令> [參數...]
// 例：node tools/ui-e2e/with-heavy.mjs --what=perf-mem -- node tools/ui-e2e/mem-probe.mjs 300
// 鎖的規則與單一實作在 lib/heavy-lock.mjs。只結束自己啟動的那個子行程（記下 PID，taskkill /PID <pid> /T，不用名稱）。
import { spawn, execFileSync } from 'node:child_process';
import { acquireHeavy, defaultHeavyPath, MAX_HOLD_MIN } from './lib/heavy-lock.mjs';

const argv = process.argv.slice(2);
const sep = argv.indexOf('--');
if (sep < 0 || sep === argv.length - 1) { console.error('用法：node tools/ui-e2e/with-heavy.mjs [--what=..] [--max-min=10] -- <指令> [參數...]'); process.exit(64); }
const opts = argv.slice(0, sep);
const cmd = argv.slice(sep + 1);
const opt = (name, def) => { const hit = opts.find((a) => a.startsWith(`--${name}=`)); return hit ? hit.slice(name.length + 3) : def; };
const who = opt('who', 'B');
const what = opt('what', 'run').replace(/\s+/g, '-');
const maxMin = Math.min(Number(opt('max-min', MAX_HOLD_MIN)), MAX_HOLD_MIN);
const heavyPath = opt('heavy', defaultHeavyPath());

const lock = await acquireHeavy({ heavyPath, who, what, waitMin: Number(opt('wait-min', 25)) });
let child = null;
let code = 1;
try {
    // Windows 上 npm／npx 是 .cmd 批次檔，Node 不經 shell 會 spawn ENOENT（11-29 A 線踩到，鎖沒放）
    const viaShell = process.platform === 'win32' && /^(npm|npx)$/i.test(cmd[0]);
    child = spawn(cmd[0], cmd.slice(1), { stdio: 'inherit', shell: viaShell });
    console.log(`[with-heavy] 子行程 pid=${child.pid}，上限 ${maxMin} 分鐘`);
    const done = new Promise((res) => {
        child.on('exit', (c, sig) => res(c ?? (sig ? 1 : 0)));
        child.on('error', (e) => { console.error(`[with-heavy] 啟動失敗：${e.message}`); res(127); });
    });
    let timer;
    const cap = new Promise((res) => { timer = setTimeout(() => res('cap'), maxMin * 60000); });
    const first = await Promise.race([done, cap]);
    clearTimeout(timer);
    if (first === 'cap') {
        console.error(`[with-heavy] 超過 ${maxMin} 分鐘，結束子行程樹 pid=${child.pid}`);
        try { execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* 已經結束 */ }
        code = 124;
    } else code = first;
} finally {
    lock.release();
}
process.exit(code);
