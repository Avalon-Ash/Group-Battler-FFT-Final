/// <reference types="vitest/config" />
import path from 'path';
import { defineConfig } from 'vite';
import { configDefaults } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { execSync } from 'child_process';
import { createHash } from 'crypto';
import { readFileSync, realpathSync } from 'fs';

/** 回放檔記下產生它的程式版本（engine/core/Replay.ts 的 BUILD_ID）；拿不到 git 時是 'dev' */
function buildId(): string {
    try {
        return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || 'dev';
    } catch {
        return 'dev';
    }
}

/** 指紋基準檔：模擬規則一改就必須重錄的那份（docs/plans/play-leftovers.md §3），它的雜湊就是回放的「規則版本」 */
const RULES_SOURCE = path.resolve(__dirname, 'tools/balance/fingerprint.baseline.json');
/** 雜湊取前幾個十六進位字元：夠分辨不同版本，檔案裡不佔空間 */
const RULES_ID_LENGTH = 12;

/**
 * 規則版本（engine/core/Replay.ts 的 RULES_ID）：指紋基準檔內容的 sha1。
 * 先去掉 CR，免得 Windows（CRLF）與 CI（LF）的換行讓同一份內容算出不同的值。讀不到是 'unknown'。
 */
function rulesId(): string {
    try {
        const text = readFileSync(RULES_SOURCE, 'utf8').replace(/\r/g, '');
        return createHash('sha1').update(text).digest('hex').slice(0, RULES_ID_LENGTH);
    } catch {
        return 'unknown';
    }
}

/**
 * 第三方套件分兩包（U2）：react 與 UI 套件各自有穩定的檔名雜湊，部署程式碼時不必重抓。
 * 順序有意義：先判 react，避免 radix 之類內部引用 react 的路徑被吃進 UI 包。
 */
function manualChunks(id: string): string | undefined {
    if (!id.includes('node_modules')) return undefined;
    // three.js 與後製不指定分包：只有 M0 試作頁（proto3d.html）import 它們，讓 Rollup 照動態 import 自己切
    // （WebGPURenderer 與 TSL 只在選到那個渲染器時才載）；遊戲的進入點不會帶到。
    if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'vendor-react';
    // 圖示首屏就要；radix、tanstack 只有延後載入的元件在用，綁在同一包會讓啟動多等約 48 kB（gzip）
    if (/node_modules\/lucide-react\//.test(id)) return 'vendor-icons';
    if (/node_modules\/(radix-ui|@radix-ui|@floating-ui|@tanstack|aria-hidden|react-remove-scroll[^/]*|react-style-singleton|use-callback-ref|use-sidecar|get-nonce|tslib)\//.test(id)) return 'vendor-ui';
    return undefined;
}

/**
 * 工作階段的工作樹放在 .claude/worktrees/ 底下，每個都是整份專案的副本。相依掃描、檔案監看、測試都不能進去：
 * 否則開發伺服器冷啟動的時間隨工作樹數量增加（6 個時 e2e 第一次開頁就超過 8 秒逾時），測試也會把副本裡的一起跑。
 */
const AGENT_WORKTREES = '.claude/**';

/**
 * 開發伺服器不監看的資料夾（不是 app 原始碼：量測產物、建置與部署輸出、美術原檔）。照樣讀得到，但改了不通知：已載入過的 JS 模組要重開伺服器或換查詢字串才拿得到新內容。
 * 以專案根為起點：寫成 **／ 開頭時，在工作樹（路徑本身含 .claude）裡開伺服器會整份都不監看。
 */
const UNWATCHED = [AGENT_WORKTREES, '.agent/**', 'tools/ui-e2e/out/**', 'dist/**', 'deploy/**', 'art-source/**']
    .map((dir) => `${__dirname.replace(/\\/g, '/')}/${dir}`);

export default defineConfig({
    base: './',
    server: {
        port: 3000,
        host: '0.0.0.0',
        watch: { ignored: UNWATCHED },
        // 工作樹的 node_modules 是連結：放行它真正的位置，不然字型回 403
        fs: { allow: [__dirname, realpathSync(path.join(__dirname, 'node_modules'))] },
    },
    optimizeDeps: { entries: ['index.html'] },
    test: { exclude: [...configDefaults.exclude, AGENT_WORKTREES] },
    plugins: [react()],
    define: {
        __BUILD_ID__: JSON.stringify(buildId()),
        __RULES_ID__: JSON.stringify(rulesId()),
    },
    build: {
        rollupOptions: {
            // 兩頁：遊戲本體與 M0 iPhone 試作頁（docs/plans/render-arch.md §5）
            input: { main: path.resolve(__dirname, 'index.html'), proto3d: path.resolve(__dirname, 'proto3d.html') },
            output: { manualChunks },
        },
    },
    resolve: {
        alias: {
            '@': path.resolve(__dirname, '.'),
        }
    }
});
