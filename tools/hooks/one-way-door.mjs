/**
 * 退不回來的指令判斷：破壞性 push、移除工作樹時順著 junction 刪到主資料夾的套件、在 junction 上跑 npm 安裝。
 * 判斷與全域 `~/.claude/hooks/one-way-guard.mjs` 相同；這份給讀不到全域檔的 Codex 與雲端工作階段用。
 * 兩份的一致由 tests/HarnessContract.test.ts 檢查（這台有全域檔時）：先改全域那份，再把這幾個函式搬過來。
 */
import { existsSync, lstatSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

// 只認「指令位置」上的指令（開頭或 ; & | ( 換行之後），避免把字串、文件內容裡的字樣誤判
const AT_CMD = '(^\\s*|[;&|(\\n]\\s*)';

// git 與子指令之間的全域旗標：-C <路徑，可加引號>、-c <設定>、--xxx（2026-12-14 Neon 審查：git.exe、-c、加引號的 -C 會漏判）
// 可帶引號、含空白的路徑前綴（PowerShell 的 & "C:\Program Files\...\git.exe" 寫法；& 本身由 AT_CMD 認）；QEND 是執行檔名後的收尾引號。git、npm、gemini-api 的比對式都讀這兩個。
const PFX = String.raw`(?:"(?:[^"\n]*[\\/])?|'(?:[^'\n]*[\\/])?|(?:[^\s"';&|]*[\\/])?)`;
const QEND = String.raw`["']?`;
// 旗標的值：整個加引號（"a b"）、值裡加引號（k="a b"）、或無空白
const FLAG_VAL = String.raw`(?:[^\s"']|"[^"]*"|'[^']*')+`;
const GIT_HEAD = String.raw`${PFX}git(?:\.exe)?${QEND}(?:\s+(?:-C\s+${FLAG_VAL}|-c\s+${FLAG_VAL}|--[\w-]+(?:=\S+)?))*\s+`;
const unquote = a => a.replace(/^["']+|["']+$/g, '');

export function destructivePushReason(cmd) {
    const re = new RegExp(`${AT_CMD}${GIT_HEAD}push(?![\\w-])([^;&|\\n]*)`, 'gi');
    for (const m of cmd.matchAll(re)) {
        const args = m[2].trim().split(/\s+/).filter(Boolean).map(unquote);
        const destructive = args.some(a =>
            /^--(force|force-with-lease|force-if-includes|all|mirror|tags|delete|prune)(=.*)?$/.test(a)
            || /^-[a-zA-Z]*[fd]$/.test(a)
            || a.startsWith('+') || a.startsWith(':'));
        if (destructive) {
            const widenOnly = args.every(a => !/^-/.test(a) || /^--(all|tags)$/.test(a)) && !args.some(a => a.startsWith('+') || a.startsWith(':'));
            return widenOnly
                ? '擴大推送範圍的 git push（--all／--tags）需要授權明確涵蓋：一般 push 的同意不延伸到整批推分支或 tag。'
                : '破壞性 git push（強推、--mirror、刪除或修剪遠端分支）需要使用者明確同意；遠端是使用者的作品，回退成本由他承擔。';
        }
    }
    return null;
}

export function worktreeForceReason(cmd) {
    if (new RegExp(`${AT_CMD}${GIT_HEAD}worktree\\s+remove\\b[^;&|\\n]*(\\s--force\\b|\\s-f+\\b)`, 'i').test(cmd)) {
        return '不可 git worktree remove --force：工作樹的 node_modules 常是指向主資料夾的 junction，--force 會順著刪掉共用套件。'
            + '先在 PowerShell 跑 cmd /c rmdir <工作樹>\\node_modules 只拆連結，Test-Path 確認不在了，再不加 --force 移除（worktree-cleanup skill）。';
    }
    return null;
}

// ── npm 在 junction 上 ──
const NPM_PREFIX_ARG = String.raw`--prefix(?:=|\s+)(?:"([^"]*)"|'([^']*)'|([^\s"']+))`;
// 2026-12-14 Neon 審查：npm 前面的 cmd /c、npm 與子指令之間的旗標、pnpm／yarn 都要認。
const NPM_MUTATING = new RegExp(String.raw`^\s*(?:cmd(?:\.exe)?\s+\/c\s+)?${PFX}(?:npm|pnpm|yarn)(?:\.cmd)?${QEND}(?:\s+(?:${NPM_PREFIX_ARG}|-[\w-]+(?:=\S+)?))*\s+(?:install|i|ci|add|uninstall|remove|rm|update|up|upgrade|prune|dedupe)\b`, 'i');
const CHANGE_DIR = /^\s*(?:cd|chdir|pushd|sl|Set-Location|Push-Location)(?![\w-])\s+(?:\/d\s+)?(?:-(?:LiteralPath|Path)\s+)?(?:"([^"]*)"|'([^']*)'|([^\s"'<>)]+))/i;

function resolveDir(base, target) {
    const t = process.platform === 'win32' ? target.replace(/^\/([a-zA-Z])(?=\/|$)/, '$1:/') : target;
    return resolve(base, t);
}
function isDirectory(dir) {
    try { return statSync(dir).isDirectory(); } catch { return false; }
}
function npmPrefix(dir) {
    for (let d = dir; ; d = dirname(d)) {
        if (existsSync(join(d, 'package.json')) || existsSync(join(d, 'node_modules'))) return d;
        if (dirname(d) === d) return dir;
    }
}

/** npm 安裝類呼叫的作用資料夾 node_modules 是 junction（POSIX 是 symlink）就回傳該路徑，否則 null；依序追蹤 cd */
export function npmOnLinkedModules(cmd, cwd) {
    let dir = resolveDir(process.cwd(), cwd || '.');
    for (const seg of cmd.split(/[;&|(\n]/)) {
        const cd = seg.match(CHANGE_DIR);
        if (cd) {
            const next = resolveDir(dir, cd[1] ?? cd[2] ?? cd[3]);
            if (isDirectory(next)) dir = next;
            continue;
        }
        if (!NPM_MUTATING.test(seg)) continue;
        const prefix = seg.match(new RegExp(String.raw`\s${NPM_PREFIX_ARG}`));
        const modules = join(prefix ? resolveDir(dir, prefix[1] ?? prefix[2] ?? prefix[3]) : npmPrefix(dir), 'node_modules');
        try { if (lstatSync(modules).isSymbolicLink()) return modules; } catch { /* 沒有 node_modules */ }
    }
    return null;
}

/** git worktree remove（不加 --force 也一樣）目標的 node_modules 是連結就回傳理由：git 會順著連結刪掉內容（2026-12-23 git 2.43 實測） */
export function worktreeLinkedReason(cmd, cwd) {
    let dir = resolveDir(process.cwd(), cwd || '.');
    for (const seg of cmd.split(/[;&|(\n]/)) {
        const cd = seg.match(CHANGE_DIR);
        if (cd) {
            const next = resolveDir(dir, cd[1] ?? cd[2] ?? cd[3]);
            if (isDirectory(next)) dir = next;
            continue;
        }
        const m = seg.match(new RegExp(String.raw`^\s*(${GIT_HEAD})worktree\s+remove\s+([^<>]*)`, 'i'));
        if (!m) continue;
        const target = (m[2].match(new RegExp(FLAG_VAL, 'g')) || []).map(unquote).find(a => !a.startsWith('-') && !/^\d+$/.test(a));
        if (!target) continue;
        const c = m[1].match(/\s-C\s+("[^"]*"|'[^']*'|\S+)/);
        const modules = join(resolveDir(c ? resolveDir(dir, unquote(c[1])) : dir, target), 'node_modules');
        try {
            if (lstatSync(modules).isSymbolicLink()) return `不可直接移除這個工作樹：${modules} 是 junction，git worktree remove 會順著刪掉主資料夾的套件。先在 PowerShell 跑 cmd /c rmdir <工作樹>\\node_modules 只拆連結，再移除（worktree-cleanup skill）。`;
        } catch { /* 沒有 node_modules */ }
    }
    return null;
}
