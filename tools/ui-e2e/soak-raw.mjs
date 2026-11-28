// 不經 Playwright 的長跑（npm run perf:soak-raw；docs/plans/soak-hang.md §4）：不經 Playwright、一般設定檔、展示模式 1×，跑到 20～30 分鐘，看 renderer 行程記憶體持平、被回收還是當掉。
// 中間讓一次 HEAVY：前景開一個空白分頁，遊戲分頁進背景（等於使用者切走分頁）；讀兩次 battleTime 確認模擬真的停了才放 HEAVY；
// 停不下來就不放（照樣占著、記下來）。讓的期間照樣量記憶體（看進背景時會不會被回收）。
// 用法：node tools/ui-e2e/soak-raw.mjs <HEAVY 檔> [每段分鐘=11] [讓出秒數=130] [lit=1] [HEAVY 那行的開頭=soak]
// 每 SAMPLE_S 秒印一列 browser／renderer／GPU 行程私有記憶體；結尾印場數（MatchFlowSystem.rosterRound）與 UNMASKED_RENDERER_WEBGL。
import { spawn } from 'node:child_process';
import { mkdtempSync, existsSync, rmSync, mkdirSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { procMemory } from './lib/lifecycle-probe.mjs';

const HEAVY = process.argv[2];
const SEG_MIN = Number(process.argv[3] || 11);
const YIELD_S = Number(process.argv[4] || 130);
const LIT = process.argv[5] || '1';
const WHO = process.argv[6] || 'soak';
const SAMPLE_S = 30;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const line = `${WHO} soak-raw pid${process.pid} ${new Date().toISOString()}`;
const heavyNow = () => { try { return readFileSync(HEAVY, 'utf8').trim(); } catch { return null; } };
async function acquire() {
    for (;;) {
        const cur = heavyNow();
        const stale = cur && (Date.now() - Date.parse(cur.split(/\s+/).pop())) / 60000 >= 30;
        if (cur === null || stale) {
            writeFileSync(HEAVY, `${line}\n`);
            await sleep(2000);
            if (heavyNow() === line) return;
        }
        console.log(`[long] HEAVY 被占著（${cur}），60 秒後再看`);
        await sleep(60000);
    }
}
const release = () => { if (heavyNow() === line) unlinkSync(HEAVY); };
process.on('exit', release);

await acquire();
const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find((p) => existsSync(p));
const PORT = 9334;
const server = await createServer({ server: { port: 3239, strictPort: false, host: '127.0.0.1', watch: { ignored: ['**/out/soak/profiles/**'] } }, logLevel: 'error' });
await server.listen();
const url = `${server.resolvedUrls.local[0]}?mute&lit=${LIT}`;
const profRoot = join(dirname(fileURLToPath(import.meta.url)), 'out', 'soak', 'profiles');
mkdirSync(profRoot, { recursive: true });
const profile = mkdtempSync(join(profRoot, 'long-'));
const child = spawn(EDGE, ['--headless', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-sync',
    '--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--mute-audio', '--window-size=1600,900', url], { stdio: 'ignore' });
console.log(`[long] pid=${child.pid} url=${url} seg=${SEG_MIN}min yield=${YIELD_S}s`);
let wsUrl = null;
for (let i = 0; i < 50 && !wsUrl; i++) {
    await sleep(200);
    try { wsUrl = (await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()).webSocketDebuggerUrl; } catch { /* 還沒起來 */ }
}
const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0;
const pending = new Map();
ws.addEventListener('message', (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const raw = (method, params = {}, sessionId) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) })); });
const bcdp = { send: async (method, params) => { const m = await raw(method, params); if (m.error) throw new Error(m.error.message); return m.result; } };
const t0 = Date.now();
const sample = async (tag) => {
    const p = await procMemory(bcdp);
    console.log(`${tag} t=${String(((Date.now() - t0) / 1000).toFixed(0)).padStart(5)}s browser=${p.browser_privMB} renderer=${p.renderer_privMB} gpu=${p.GPU_privMB}`);
};
const gameTarget = async () => (await bcdp.send('Target.getTargets')).targetInfos.find((t) => t.type === 'page' && t.url.startsWith(server.resolvedUrls.local[0]));
// 讀一次頁面狀態：attach 一下、只用 Runtime.evaluate、馬上 detach（不開 Network 等網域）
const peek = async () => {
    const t = await gameTarget();
    const { sessionId } = await bcdp.send('Target.attachToTarget', { targetId: t.targetId, flatten: true });
    const r = await raw('Runtime.evaluate', { expression: '(() => { const e = window.__TACTICAL_ENGINE__; const gl = document.createElement("canvas").getContext("webgl"); const x = gl && gl.getExtension("WEBGL_debug_renderer_info"); return { vis: document.visibilityState, bt: e ? +e.state.time.battleTime.toFixed(2) : null, round: e ? e.matchFlow.rosterRound : null, gpu: x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : null }; })()', returnByValue: true }, sessionId);
    await bcdp.send('Target.detachFromTarget', { sessionId });
    return r.result?.result?.value ?? null;
};
const run = async (tag, minutes) => { const s0 = Date.now(); while ((Date.now() - s0) / 60000 < minutes) { await sample(tag); await sleep(SAMPLE_S * 1000); } };

await run('seg1 ', SEG_MIN);
console.log(`[long] seg1 end ${JSON.stringify(await peek())}`);
// 讓出：前景開空白分頁，遊戲分頁進背景
const { targetId: blank } = await bcdp.send('Target.createTarget', { url: 'about:blank', background: false });
await sleep(3000);
const a = await peek();
await sleep(5000);
const b = await peek();
const stopped = a && b && a.bt === b.bt;
console.log(`[long] background check ${JSON.stringify(a)} -> ${JSON.stringify(b)} stopped=${stopped}`);
if (stopped) {
    release();
    console.log(`[long] HEAVY released for yield ${new Date().toISOString()}`);
    const y0 = Date.now();
    while ((Date.now() - y0) / 1000 < YIELD_S) { await sample('yield'); await sleep(SAMPLE_S * 1000); }
    await acquire();
    console.log(`[long] HEAVY reacquired ${new Date().toISOString()}`);
} else {
    console.log('[long] 背景分頁沒有停下來：不放 HEAVY，直接接著跑');
}
await bcdp.send('Target.closeTarget', { targetId: blank });
const g = await gameTarget();
await bcdp.send('Target.activateTarget', { targetId: g.targetId });
await sleep(3000);
console.log(`[long] resumed ${JSON.stringify(await peek())}`);
await run('seg2 ', SEG_MIN);
console.log(`[long] seg2 end ${JSON.stringify(await peek())}`);
await raw('Browser.close');
await sleep(2000);
ws.close();
await server.close();
release();
console.log(`[long] closed child exit=${child.exitCode}`);
try { rmSync(profile, { recursive: true, force: true }); } catch { /* 檔案還沒放掉 */ }
process.exit(0);
