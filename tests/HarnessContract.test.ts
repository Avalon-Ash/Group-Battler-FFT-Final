// ╔══════════════════════════════════════════════════════════════════╗
// ║  HarnessContract — 主代理合約（skill／子代理／hook）守門測試     ║
// ║  職責：① 每個 skill 有合法 frontmatter，且在 CLAUDE.md 有觸發句  ║
// ║        （沒被點名的 skill 不會被打開）                           ║
// ║    ② 子代理定義鎖定模型，且不是 Opus（Max 5x：Opus 要寫理由）    ║
// ║    ③ settings.json 掛的 hook 腳本存在                            ║
// ║    ④ agent-guardrails.mjs 以實際 payload 執行的判定              ║
// ║    ⑤ METHODOLOGY §6 環境事實的條數、日期與禁用詞                 ║
// ║    ⑥ Gemini 允許清單只放確切指令，不含 commit／push／刪除        ║
// ║  [ARCH] 能寫成測試的合約規則就寫成測試（DECISIONS §4）。         ║
// ╚══════════════════════════════════════════════════════════════════╝

import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { spawnSync } from 'child_process';
import { pathToFileURL } from 'url';

const ROOT = path.resolve(__dirname, '..');
const HOOK = path.join(ROOT, 'tools/hooks/agent-guardrails.mjs');

function frontmatter(file: string): Record<string, string> {
    const src = fs.readFileSync(file, 'utf8');
    const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    const out: Record<string, string> = {};
    if (!m) return out;
    for (const line of m[1].split(/\r?\n/)) {
        const kv = line.match(/^(\w+):\s*(.*)$/);
        if (kv) out[kv[1]] = kv[2].trim();
    }
    return out;
}

interface HookOutput { permissionDecision?: string; permissionDecisionReason?: string; additionalContext?: string }

function runHook(payload: object, args: string[] = []): HookOutput {
    const res = spawnSync(process.execPath, [HOOK, ...args], { input: JSON.stringify(payload), encoding: 'utf8' });
    expect(res.error).toBeUndefined();
    expect(res.status).toBe(0);
    if (!res.stdout.trim()) return {};
    return JSON.parse(res.stdout).hookSpecificOutput;
}

/**
 * npm 安裝規則的資料夾樣本，全部在系統暫存目錄。junction（POSIX 上是 symlink）只指向樣本裡的空資料夾，
 * 絕不指向真的 node_modules。路徑名刻意保留工作樹的樣子：決定擋不擋的是 node_modules 本身，不是路徑名。
 */
function npmFixture() {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'tactical-harness-npm-'));
    const shared = path.join(base, 'shared');
    fs.mkdirSync(shared);
    const project = (rel: string, modules: 'linked' | 'real' | 'none') => {
        const dir = path.join(base, rel);
        fs.mkdirSync(path.join(dir, 'tools'), { recursive: true });
        fs.writeFileSync(path.join(dir, 'package.json'), '{}');
        if (modules === 'linked') fs.symlinkSync(shared, path.join(dir, 'node_modules'), 'junction');
        if (modules === 'real') fs.mkdirSync(path.join(dir, 'node_modules'));
        return dir;
    };
    const linked = project('.claude/worktrees/linked', 'linked');
    const outside = project('_wt_linked', 'linked');
    const real = project('_wt_real', 'real');
    const bare = project('.claude/worktrees/bare', 'none');
    const cleanup = () => {
        // 先拆連結再刪樣本
        for (const dir of [linked, outside]) fs.unlinkSync(path.join(dir, 'node_modules'));
        fs.rmSync(base, { recursive: true, force: true });
    };
    return { base, linked, outside, real, bare, cleanup };
}

/** 指令裡的路徑：正斜線、加引號 */
const quoted = (dir: string) => `"${dir.replace(/\\/g, '/')}"`;

describe('HarnessContract', () => {
    it('Gemini 允許清單（tools/agent/gemini-allow.json）：只有確切的 command(...)，沒有萬用字元、commit、push、合併、刪除', () => {
        // agy 無頭模式只放行字串完全相同的指令；主代理審查 diff 後才代為 commit（agent-prompt skill）
        const allow: string[] = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/agent/gemini-allow.json'), 'utf8')).permissions.allow;
        expect(allow.length).toBeGreaterThan(0);
        const bad = allow.filter(r => !/^command\([^*?]+\)$/.test(r)
            || /\bgit\s+(commit|push|merge|rebase|reset|checkout|switch|branch|tag|clean|stash)\b|\brm\b|Remove-Item|\bdel\b|npm\s+(i|install|ci|uninstall)\b/i.test(r));
        expect(bad).toEqual([]);
    });

    it('每個 skill 的 name 與目錄一致、有 description，並在 CLAUDE.md 有觸發句', () => {
        const skillsDir = path.join(ROOT, '.claude/skills');
        const claudeMd = fs.readFileSync(path.join(ROOT, 'CLAUDE.md'), 'utf8');
        const bad: string[] = [];
        for (const name of fs.readdirSync(skillsDir)) {
            const file = path.join(skillsDir, name, 'SKILL.md');
            if (!fs.existsSync(file)) { bad.push(`${name}: 缺 SKILL.md`); continue; }
            const fm = frontmatter(file);
            if (fm.name !== name) bad.push(`${name}: frontmatter name=${fm.name}`);
            if (!fm.description) bad.push(`${name}: 缺 description`);
            if (!claudeMd.includes(`\`${name}\``)) bad.push(`${name}: CLAUDE.md 沒有觸發句`);
        }
        expect(bad).toEqual([]);
    });

    it('METHODOLOGY §6 環境事實：≤12 條、每條有確認日期、只寫事實不寫「可略過／已完成」', () => {
        const doc = fs.readFileSync(path.join(ROOT, 'docs/METHODOLOGY.md'), 'utf8');
        const block = doc.match(/<!-- env-facts:start -->([\s\S]*?)<!-- env-facts:end -->/);
        expect(block, '缺 env-facts 區塊標記').not.toBeNull();
        // Windows checkout（autocrlf）是 CRLF：只切 '\n' 會留下 '\r'，日期檢查的 $ 就對不上
        const facts = block![1].split(/\r?\n/).filter(l => l.startsWith('- '));
        expect(facts.length).toBeGreaterThan(0);
        expect(facts.length).toBeLessThanOrEqual(12);
        // 借自 TokenEconomizer 的 fact lint：事實一旦帶上結論，就成了跳過驗證的藉口
        const verdict = /略過|跳過|不必|不用(?:跑|測|驗)|免(?:驗|測|跑)|已完成|已修好|\bskip\b|\bno need\b|\bdone\b/i;
        const bad = facts.filter(l => !/（確認 \d{4}-\d{2}-\d{2}）$/.test(l) || verdict.test(l));
        expect(bad).toEqual([]);
    });

    it('Codex 版合約副本（.agents/skills、.codex/agents）與 .claude 來源同步', () => {
        const res = spawnSync(process.execPath, [path.join(ROOT, 'tools/agent/sync-codex-contracts.mjs'), '--check'], { encoding: 'utf8' });
        expect(res.stderr).toBe('');
        expect(res.status).toBe(0);
        // 沒有來源的多餘 skill 副本
        expect(fs.readdirSync(path.join(ROOT, '.agents/skills')).sort()).toEqual(fs.readdirSync(path.join(ROOT, '.claude/skills')).sort());
    });

    it('外派模型的型號只寫在全域 dispatch：CLAUDE.md、方法論與專案 skill 不寫死（使用者 2026-12-23）', () => {
        const skills = path.join(ROOT, '.claude/skills');
        const files = ['CLAUDE.md', 'docs/METHODOLOGY.md', ...fs.readdirSync(skills).map(n => `.claude/skills/${n}/SKILL.md`)];
        const bad = files.flatMap(f => (fs.readFileSync(path.join(ROOT, f), 'utf8').match(/\b(?:gpt-\d[\w.-]*|gemini-[\w.-]*\d[\w.-]*|gemini-helium[\w-]*)/g) ?? []).map(m => `${f}: ${m}`));
        expect(bad).toEqual([]);
        // Codex 要有預設檔位，內容由主代理照 dispatch 填
        const config = fs.readFileSync(path.join(ROOT, '.codex/config.toml'), 'utf8');
        for (const key of ['model', 'model_reasoning_effort']) expect(config).toMatch(new RegExp(`^${key}\\s*=\\s*"[^"]+"`, 'm'));
    });

    it('子代理定義鎖定模型，且不是 Opus', () => {
        const dir = path.join(ROOT, '.claude/agents');
        const bad = fs.readdirSync(dir)
            .filter(f => f.endsWith('.md'))
            .map(f => [f, frontmatter(path.join(dir, f)).model ?? ''] as const)
            .filter(([, model]) => !model || /opus/i.test(model))
            .map(([f, model]) => `${f}: model=${model}`);
        expect(bad).toEqual([]);
    });

    it('settings.json 掛的 hook 腳本存在', () => {
        const settings = JSON.parse(fs.readFileSync(path.join(ROOT, '.claude/settings.json'), 'utf8'));
        const commands: string[] = [];
        for (const entries of Object.values(settings.hooks ?? {}) as { hooks: { command: string }[] }[][]) {
            for (const entry of entries) for (const h of entry.hooks) commands.push(h.command);
        }
        expect(commands.length).toBeGreaterThan(0);
        for (const cmd of commands) {
            const rel = cmd.match(/\$CLAUDE_PROJECT_DIR\/([^"\s]+)/)?.[1];
            expect(rel && fs.existsSync(path.join(ROOT, rel))).toBeTruthy();
        }
    });

    describe('agent-guardrails hook', () => {
        const codex = (payload: object) => runHook(payload, ['--codex']);

        it('Codex Bash payload blocks npm on a linked node_modules and destructive push without unsupported ask', () => {
            const shell = (command: string, cwd = ROOT) => codex({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command }, cwd });
            const fx = npmFixture();
            try {
                expect(shell('cd .claude/worktrees/linked && npm install', fx.base).permissionDecision).toBe('deny');
                expect(shell('npm ci', fx.outside).permissionDecision).toBe('deny');
            } finally {
                fx.cleanup();
            }
            expect(shell('git push --force origin main').permissionDecision).toBe('deny');
            expect(shell('git push origin main').permissionDecision).toBeUndefined();
            expect(shell('codex exec "fix"').permissionDecision).toBe('deny');
            expect(shell('codex exec -m gpt-6-luna -c model_reasoning_effort=low "fix"').permissionDecision).toBeUndefined();
        });

        it('Codex spawn_agent maps message and agent_type without blocking rendering prompts', () => {
            const spawn = (agent_type: string, message: string) => codex({ hook_event_name: 'PreToolUse', tool_name: 'spawn_agent', tool_input: { agent_type, message } });
            expect(spawn('worker', 'Fix engine/renderers sorting').permissionDecision).toBeUndefined();
            expect(spawn('explorer', 'Find sortKey writers').permissionDecision).toBeUndefined();
            expect(spawn('codex:codex-rescue', 'Investigate root cause').permissionDecision).toBe('deny');
            expect(spawn('codex:codex-rescue', '--model gpt-6.1-sol --effort medium Investigate root cause').permissionDecision).toBeUndefined();
        });

        it('Codex apply_patch paths trigger one render reminder, including move destinations', () => {
            const session = `codex-test-${process.pid}-${Date.now()}`;
            const patch = (command: string) => codex({ hook_event_name: 'PostToolUse', session_id: session, tool_name: 'apply_patch', tool_input: { command } });
            try {
                expect(patch('*** Begin Patch\n*** Update File: data/skills/red.ts\n*** End Patch').additionalContext).toBeUndefined();
                expect(patch('*** Begin Patch\r\n*** Update File: scratch.ts\r\n*** Move to: engine/math/VisualMath.ts\r\n*** End Patch').additionalContext).toMatch(/render-verify/);
                expect(patch('*** Begin Patch\n*** Add File: data/vfx/example.ts\n*** End Patch').additionalContext).toBeUndefined();
            } finally {
                fs.rmSync(path.join(os.tmpdir(), `tactical-render-reminder-${session}`), { force: true });
            }
        });

        it('Codex PostToolUse Bash retains baseline evidence reminders', () => {
            expect(codex({ hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command: 'npm run r3d:fidelity:record' } }).additionalContext).toMatch(/rebaseline-fidelity/);
        });

        const bash = (command: string, cwd = ROOT) => runHook({ tool_name: 'Bash', tool_input: { command }, cwd });

        it('一般 push／merge 不擋（自動長鏈）；只有破壞性 push 詢問', () => {
            expect(bash('git push origin main').permissionDecision).toBeUndefined();
            expect(bash('cd /c/Git/x && git push origin main 2>&1 | tail -1').permissionDecision).toBeUndefined();
            expect(bash('git push -u origin claude/some-branch').permissionDecision).toBeUndefined();
            expect(bash('git merge --no-ff -q feat/x -m "Merge"').permissionDecision).toBeUndefined();
            expect(bash('git merge-tree --write-tree main feat/x').permissionDecision).toBeUndefined();
            expect(bash('git push --force origin main').permissionDecision).toBe('ask');
            for (const c of ['git.exe push --force origin main', 'git -c core.x=1 push -f origin main', 'git -C "C:/Git/my repo" push --force', 'git push origin "+main"']) expect(bash(c).permissionDecision, c).toBe('ask');
            expect(bash('git push -f origin main').permissionDecision).toBe('ask');
            expect(bash('git push origin +main').permissionDecision).toBe('ask');
            expect(bash('git push --tags').permissionDecision).toBe('ask');
            expect(bash('git push origin --delete feat/x').permissionDecision).toBe('ask');
            expect(bash('git push origin :feat/x').permissionDecision).toBe('ask');
            expect(bash('echo "later: git push --force"').permissionDecision).toBeUndefined();
        });

        it('重錄基準不擋，跑完後提醒取證流程', () => {
            const post = (command: string) => runHook({ hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command } });
            expect(bash('npm run r3d:fidelity:record').permissionDecision).toBeUndefined();
            expect(post('npm run r3d:fidelity:record').additionalContext).toMatch(/rebaseline-fidelity/);
            expect(post('node tools/ui-e2e/r3d-fidelity.mjs --record').additionalContext).toMatch(/差異圖/);
            expect(post('E2E_UPDATE_STYLE=1 npm run e2e:ui').additionalContext).toMatch(/獨立一個 commit/);
            expect(post('npm run r3d:fidelity').additionalContext).toBeUndefined();
            // 只提到腳本名稱、沒有執行，不算重錄
            expect(post(`node -e "console.log(require('./package.json').scripts['r3d:fidelity:record'])"`).additionalContext).toBeUndefined();
            expect(post('grep -n "r3d:fidelity:record" package.json').additionalContext).toBeUndefined();
        });

        it('改到渲染檔案時，每個工作階段提醒一次實跑驗證', () => {
            const session = `test-${process.pid}-${Date.now()}`;
            const edit = (file_path: string) => runHook({ hook_event_name: 'PostToolUse', session_id: session, tool_name: 'Edit', tool_input: { file_path } });
            expect(edit('/repo/data/skills/red.ts').additionalContext).toBeUndefined();
            expect(edit('C:\\Git\\repo\\engine\\renderers\\RenderList.ts').additionalContext).toMatch(/render-verify/);
            expect(edit('/repo/engine/renderers/RenderList.ts').additionalContext).toBeUndefined();
            fs.rmSync(path.join(os.tmpdir(), `tactical-render-reminder-${session}`), { force: true });
        });

        it('Codex 呼叫必須寫模型／強度；通關標記已取消（2026-12-14）', () => {
            const cc = 'node "C:/x/codex/scripts/codex-companion.mjs"';
            expect(bash(`${cc} task --write --model gpt-6.1-sol --effort medium --prompt-file p.md`).permissionDecision).toBeUndefined();
            expect(bash(`${cc} task --model gpt-6-luna --effort high "讀清冊"`).permissionDecision).toBeUndefined();
            expect(bash(`${cc} task --write "修 bug"`).permissionDecision).toBe('deny');
            expect(bash(`${cc} task --model gpt-6.1-sol "修 bug"`).permissionDecision).toBe('deny');
            expect(bash(`${cc} task --model gpt-6.3-astra --effort high "定調"`).permissionDecision).toBeUndefined();
            expect(bash(`${cc} task --model gpt-6.2-sol --effort xhigh "x"`).permissionDecision).toBeUndefined();
            expect(bash(`${cc} task --model gpt-6-luna "x"`).permissionDecision).toBe('deny');
            expect(bash(`${cc} adversarial-review --background --base main`).permissionDecision).toBe('deny');
            expect(bash(`${cc} review --wait --model gpt-6.1-sol --base main`).permissionDecision).toBeUndefined();
            expect(bash(`${cc} status --all`).permissionDecision).toBeUndefined();
            expect(bash('codex exec "fix"').permissionDecision).toBe('deny');
            expect(bash('codex exec -m gpt-6-luna -c model_reasoning_effort=medium "sum"').permissionDecision).toBeUndefined();
            expect(bash('git commit -m "docs: codex-companion.mjs task 規則"').permissionDecision).toBeUndefined();
            const rescue = (prompt: string) => runHook({ tool_name: 'Agent', tool_input: { subagent_type: 'codex:codex-rescue', prompt } }).permissionDecision;
            expect(rescue('查 X 的根因')).toBe('deny');
            expect(rescue('--model gpt-6.1-sol --effort medium 查 X 的根因')).toBeUndefined();
            expect(runHook({ tool_name: 'Skill', tool_input: { skill: 'codex:rescue', args: '修 X' } }).permissionDecision).toBe('deny');
        });

        it('Codex 每次呼叫各自檢查，前綴與完整路徑不能繞過', () => {
            const cc = 'node "C:/x/codex/scripts/codex-companion.mjs"';
            const cheap = `${cc} task --model gpt-6-luna --effort medium "a"`;
            // 一段的旗標不能借給另一段沒寫旗標的呼叫
            expect(bash(`${cheap} && ${cc} task --model gpt-6.3-astra --effort high "b"`).permissionDecision).toBeUndefined();
            expect(bash(`${cheap} ; ${cc} task --write "b"`).permissionDecision).toBe('deny');
            expect(bash(`echo "--model gpt-6-luna --effort low" ; ${cc} task "b"`).permissionDecision).toBe('deny');
            expect(bash(`${cheap} && ${cc} review --model gpt-6.1-sol --base main`).permissionDecision).toBeUndefined();
            // 開頭空白、環境變數、env、完整路徑、PowerShell 呼叫運算子
            expect(bash('  codex exec "fix"').permissionDecision).toBe('deny');
            expect(bash(`FOO=1 ${cc} task "x"`).permissionDecision).toBe('deny');
            expect(bash(`env FOO=1 ${cc} task "x"`).permissionDecision).toBe('deny');
            expect(bash('"C:/Program Files/nodejs/node.exe" C:/x/codex-companion.mjs task "x"').permissionDecision).toBe('deny');
            expect(bash('& "C:\\Program Files\\nodejs\\node.exe" "C:/x/codex-companion.mjs" task "x"').permissionDecision).toBe('deny');
            expect(bash('C:/tools/codex.exe exec "x"').permissionDecision).toBe('deny');
            expect(bash('codex exec --help').permissionDecision).toBeUndefined();
        });

        it('npm 安裝類指令只在作用資料夾的 node_modules 真的是 junction 時拒絕', () => {
            const fx = npmFixture();
            try {
                const denied = (command: string, cwd: string) => expect(bash(command, cwd).permissionDecision, `${cwd} :: ${command}`).toBe('deny');
                const allowed = (command: string, cwd: string) => expect(bash(command, cwd).permissionDecision, `${cwd} :: ${command}`).toBeUndefined();
                // 兩種工作樹位置都擋；子資料夾裡跑 npm 改的是上層那一份
                denied('npm install', fx.outside);
                denied('npm i left-pad', fx.linked);
                denied('npm ci', path.join(fx.linked, 'tools'));
                // cd（相對、絕對、PowerShell）與 --prefix 決定作用資料夾
                denied('cd _wt_linked && npm ci', fx.base);
                denied(`cd ${quoted(fx.linked)} && npm uninstall left-pad`, fx.real);
                denied(`Set-Location -Path ${quoted(fx.linked)}; npm.cmd update`, fx.real);
                denied(`npm --prefix ${quoted(fx.linked)} ci`, fx.real);
                denied(`npm install --prefix=${quoted(fx.outside)}`, fx.real);
                // cd 目標解不出來（變數、不存在）時停在原資料夾
                denied('cd "$WT"; npm ci', fx.linked);
                // Windows 的 Git Bash 路徑寫法
                if (process.platform === 'win32') {
                    denied(`cd ${quoted(fx.linked.replace(/^([A-Za-z]):/, '/$1'))} && npm ci`, fx.real);
                }
                // 真目錄、沒有 node_modules、cd 到別處、非安裝指令、只是字串：放行
                allowed('npm install', fx.real);
                allowed('npm ci', fx.bare);
                allowed(`cd ${quoted(fx.real)} && npm ci`, fx.linked);
                allowed(`npm ci --prefix ${quoted(fx.real)}`, fx.linked);
                allowed('npm run test', fx.outside);
                allowed('git commit -m "npm ci notes"', fx.linked);
                // 檢查本身不得動到樣本
                expect(fs.lstatSync(path.join(fx.linked, 'node_modules')).isSymbolicLink()).toBe(true);
            } finally {
                fx.cleanup();
            }
        });

        it('start_session 要指定 model（Opus 不再需要標記，2026-12-14）；提案卡與 offer 卡放行', () => {
            const start = (tool_input: object) => runHook({ tool_name: 'mcp__ccd_session__start_session', tool_input });
            const brief = { title: 't', prompt: '整理文件' };
            expect(start(brief).permissionDecision).toBe('deny');
            expect(start({ ...brief, model: 'claude-sonnet-5-5' }).permissionDecision).toBeUndefined();
            expect(start({ ...brief, model: 'claude-opus-5-5' }).permissionDecision).toBeUndefined();
            expect(start(brief).permissionDecisionReason).toMatch(/必須指定 model/);
            expect(start({ proposal_id: 'task_x' }).permissionDecision).toBeUndefined();
            expect(start({ initiation: 'offer', title: 't' }).permissionDecision).toBeUndefined();
            // offer 一旦帶了 brief 就照一般規則
            expect(start({ initiation: 'offer', ...brief }).permissionDecision).toBe('deny');
            expect(start({ title: 't', prompt: '修 engine/renderers 的排序鍵', model: 'claude-sonnet-5-5' }).permissionDecision).toBeUndefined();
        });

        it('改到渲染器時提醒實跑、逐像素比對、手機模擬與座標正本，每個工作階段一次', () => {
            const session = `test-r3d-${process.pid}-${Date.now()}`;
            const edit = (file_path: string) => runHook({ hook_event_name: 'PostToolUse', session_id: session, tool_name: 'Edit', tool_input: { file_path } }).additionalContext;
            try {
                const first = edit('C:\\Git\\repo\\engine\\render3d\\scene\\terrain\\TerrainMesh.ts');
                for (const need of [/runtime-smoke\.mjs/, /perf:guard/, /npm run ios:sim/, /RenderSpec\.ts/, /engine\/render3d\/WorldSpace\.ts/]) expect(first).toMatch(need);
                expect(edit('/repo/engine/renderers/RenderList.ts')).toBeUndefined();
            } finally {
                fs.rmSync(path.join(os.tmpdir(), `tactical-render-reminder-${session}`), { force: true });
            }
        });

        it('不准 git worktree remove --force（會順著 node_modules junction 刪主資料夾套件）', () => {
            expect(bash('git worktree remove --force .claude/worktrees/agent-x').permissionDecision).toBe('deny');
            expect(bash('git worktree remove -f C:/Git/_wt_x').permissionDecision).toBe('deny');
            expect(bash('git worktree remove -ff C:/Git/_wt_x').permissionDecision).toBe('deny');
            expect(bash('git.exe -C C:/Git/x worktree remove --force ../wt').permissionDecision).toBe('deny');
            expect(bash('git worktree remove .claude/worktrees/agent-x').permissionDecision).toBeUndefined();
            expect(bash('git commit -m "deny git worktree remove --force"').permissionDecision).toBeUndefined();
        });

        it('不加 --force 也不准移除 node_modules 是 junction 的工作樹；真目錄或沒有的放行', () => {
            const fx = npmFixture();
            try {
                expect(bash(`git worktree remove ${quoted(fx.outside)}`, fx.base).permissionDecision).toBe('deny');
                expect(bash('cd _wt_real && git worktree remove ../_wt_linked', fx.base).permissionDecision).toBe('deny');
                expect(bash(`git worktree remove ${quoted(fx.real)}`, fx.base).permissionDecision).toBeUndefined();
                expect(bash('git worktree remove .claude/worktrees/bare', fx.base).permissionDecision).toBeUndefined();
            } finally {
                fx.cleanup();
            }
        });

        // Codex 與雲端只有 repo 這份；全域檔只在使用者的機器上，讀不到就略過
        const GLOBAL_GUARD = path.join(os.homedir(), '.claude/hooks/one-way-guard.mjs');
        it.skipIf(!fs.existsSync(GLOBAL_GUARD))('退不回來的指令：repo 這份和全域守衛判斷相同', async () => {
            const load = (file: string) => import(/* @vite-ignore */ pathToFileURL(file).href);
            const [ours, theirs] = [await load(path.join(ROOT, 'tools/hooks/one-way-door.mjs')), await load(GLOBAL_GUARD)];
            const fx = npmFixture();
            const commands = [
                'git push', 'git push origin main', 'git push --force', 'git push -ff', 'git push --tags', 'git push --all', 'git push --mirror',
                'git push origin :old', 'git push origin "+main"', 'git push --delete origin old', 'git push --prune origin',
                'git.exe -c "user.name=a b" push -f', '& "C:\\Program Files\\Git\\cmd\\git.exe" push --force', 'git -C "C:/a b" push --force', 'echo "git push --force"',
                'git worktree remove --force x', 'git -c k="a b" worktree remove -f x', 'git worktree remove _wt_linked', 'git worktree remove _wt_real', 'git -C _wt_real worktree remove ../_wt_linked',
                'cd _wt_linked && npm ci', 'cd _wt_real && npm ci', 'npm --prefix _wt_linked install', 'cd _wt_linked; "C:/Program Files/nodejs/npm.cmd" ci', 'cd _wt_linked && cmd /c pnpm i', 'cd _wt_linked && npm run test',
            ];
            try {
                const judge = (guard: typeof ours) => commands.map((c) => [c, ...[guard.destructivePushReason(c), guard.worktreeForceReason(c), guard.worktreeLinkedReason(c, fx.base), guard.npmOnLinkedModules(c, fx.base)].map(Boolean)]);
                expect(judge(ours)).toEqual(judge(theirs));
                // 例子表本身有擋的也有放行的，不然兩份都壞掉也會相等
                const stopped = judge(ours).filter((row) => row.slice(1).some(Boolean)).length;
                expect(stopped).toBeGreaterThan(commands.length / 2);
                expect(stopped).toBeLessThan(commands.length);
            } finally {
                fx.cleanup();
            }
        });

        it('迴圈守衛：同一個失敗第 3 次換假設、第 5 次回頭檢查前提；不同錯誤分開算；同指令成功就清掉', () => {
            const session = `test-loop-${process.pid}-${Date.now()}`;
            const state = path.join(os.tmpdir(), `tactical-loopguard-${session}.log`);
            const fail = (command: string, error: string) => runHook({ hook_event_name: 'PostToolUseFailure', session_id: session, tool_name: 'Bash', tool_input: { command }, error });
            const ok = (command: string) => runHook({ hook_event_name: 'PostToolUse', session_id: session, tool_name: 'Bash', tool_input: { command }, tool_response: { stdout: '' } });
            try {
                // 行號、耗時不同仍算同一個失敗；cd 前綴與路徑不影響指令頭
                expect(fail('npm test', 'Exit code 1\nFAIL tests/A.test.ts:12 expected 3').additionalContext).toBeUndefined();
                expect(fail('cd /repo && npm test', 'Exit code 1\nFAIL tests/A.test.ts:40 expected 7').additionalContext).toBeUndefined();
                expect(fail('npm run lint', 'Exit code 1\nFAIL tests/A.test.ts:12 expected 3').additionalContext).toBeUndefined();
                const third = fail('npm test', 'Exit code 2\nFAIL tests/A.test.ts:99 expected 1');
                expect(third.additionalContext).toMatch(/3 次.*實質不同的假設/);
                expect(fail('npm test', 'Exit code 1\nFAIL tests/A.test.ts:1 expected 1').additionalContext).toBeUndefined();
                expect(fail('npm test', 'Exit code 1\nFAIL tests/A.test.ts:1 expected 1').additionalContext).toMatch(/5 次.*回頭檢查需求、架構、工具和驗收/);
                // 暫存日誌只存雜湊，不留指令與錯誤明文
                const logText = fs.readFileSync(state, 'utf8');
                expect(logText).not.toMatch(/npm|FAIL|expected/);
                expect(logText).toMatch(/^\{"(fail|ok)":"[0-9a-f]{16}"\}$/m);
                // 成功後重新計數
                expect(ok('npm test').additionalContext).toBeUndefined();
                fail('npm test', 'FAIL tests/A.test.ts:1 expected 1');
                expect(fail('npm test', 'FAIL tests/A.test.ts:1 expected 1').additionalContext).toBeUndefined();
                // 非 shell 工具不計
                expect(runHook({ hook_event_name: 'PostToolUseFailure', session_id: session, tool_name: 'Edit', tool_input: {}, error: 'x' }).additionalContext).toBeUndefined();
                // Codex：PostToolUse 帶非零 exit_code 也算失敗
                const cx = (n: number) => runHook({ hook_event_name: 'PostToolUse', session_id: `${session}-cx`, tool_name: 'Bash', tool_input: { command: 'npm run build' }, tool_response: { exit_code: n, stderr: 'error TS2322 at line 4' } }, ['--codex']);
                cx(1); cx(1);
                // 提醒文字遮掉金鑰樣式
                const sk = (c: string) => runHook({ hook_event_name: 'PostToolUseFailure', session_id: `${session}-sk`, tool_name: 'Bash', tool_input: { command: c }, error: 'auth failed token=abcSECRETvalue' });
                sk('curl x'); sk('curl x');
                const skText = sk('curl x').additionalContext;
                expect(skText).toMatch(/token=\*\*\*/);
                expect(skText).not.toMatch(/SECRET/);
                expect(cx(1).additionalContext).toMatch(/3 次/);
            } finally {
                for (const f of [state, path.join(os.tmpdir(), `tactical-loopguard-${session}-cx.log`), path.join(os.tmpdir(), `tactical-loopguard-${session}-sk.log`)]) fs.rmSync(f, { force: true });
            }
        });
    });
});
