/**
 * ui-audit-static.mjs — UI 改版的靜態稽核（docs/DECISIONS.md「UI」）
 * 用法：
 *   npm run audit:ui -- L1      只查某條線的檔案（清單在 tools/ui-e2e/ui-lines.json）
 *   npm run audit:ui -- all     查 components 的 ts／tsx、data/ui/labels 與 App.tsx（整合後的全庫閘門）
 * 有違規就印出「檔案:行 規則 內容」並以退出碼 1 結束。
 *
 * 規則對應定義：設計值走 token、內部元件不模糊、互動元件走共用元件、components 不碰引擎內部。
 * 執行期算出來的 style 值（百分比寬度等）不算魔法數字，這裡不查。
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..', '..');
const LINES = JSON.parse(readFileSync(join(here, 'ui-lines.json'), 'utf8'));

const PRIMITIVES_DIR = 'components/ui/primitives';
/** 只有這個檔案可以碰 renderer（宿主）。 */
const ENGINE_HOST = 'components/GameCanvas.tsx';

const PALETTE = 'cyan|slate|red|blue|amber|emerald|green|purple|orange|rose|indigo|sky|pink|yellow|gray|zinc|neutral|teal|lime|violet|fuchsia|white|black';
const RULES = [
    { id: 'arbitrary-value', re: /(?:^|[\s"'`!:])-?[a-z][a-z-]*-\[[^\]\s]+\]/ },
    { id: 'palette-class', re: new RegExp(`(?:^|[\\s"'\`!:])(?:bg|text|border|ring|shadow|from|to|via|fill|stroke|divide|outline|accent|placeholder)-(?:${PALETTE})(?:-\\d{2,3})?(?:/\\d+)?(?=[\\s"'\`]|$)`) },
    { id: 'font-size-class', re: /(?:^|[\s"'`!:])text-(?:xs|sm|base|lg|xl|[2-9]xl)(?=[\s"'`]|$)/ },
    { id: 'radius-class', re: /(?:^|[\s"'`!:])rounded(?:-(?:none|sm|md|lg|xl|2xl|3xl|full))?(?=[\s"'`]|$)/ },
    { id: 'blur-class', re: /(?:^|[\s"'`!:])backdrop-(?:blur|saturate)(?:-[a-z0-9]+)?(?=[\s"'`]|$)/ },
    { id: 'legacy-class', re: /\b(?:liquid-[a-z-]+|custom-scrollbar|no-scrollbar|touch-target(?:-icon)?)\b/ },
    { id: 'literal-token', re: /--token-literal-/ },
    { id: 'color-literal', re: /#[0-9a-fA-F]{6}\b|\brgba?\(/ },
    { id: 'emoji-glyph', re: /[\u{1F300}-\u{1FAFF}⬀-⯿←-⇿■-◿☀-➿]/u },
];
const RAW_CONTROL = { id: 'raw-control', re: /<(?:button|select|input|textarea)\b/ };
const ENGINE_IMPORT = { id: 'engine-import', re: /from\s+['"][^'"]*\/engine\/(?!systems\/ui\/(?:selectors|views\/))[^'"]*['"]/ };

/** 具名例外：只放行「這個檔的這條規則、而且那一行含這個字串」。掃到該檔卻沒用到的例外算違規，清單只減不增。 */
const EXCEPTIONS = [
    // 純函式（字元雜湊），沒有引擎狀態
    { file: 'components/ui/showcase/useMatrixRain.ts', rule: 'engine-import', has: 'engine/math/hash' },
    // 裝置畫質預算；判斷只在 RenderQuality 一處，UI 不另抄一份
    { file: 'components/ui/showcase/useMatrixRain.ts', rule: 'engine-import', has: 'engine/renderers/RenderQuality' },
];
const usedExceptions = new Set();

const stripComments = (src) => src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

const listSources = (rel) => {
    const abs = join(ROOT, rel);
    if (!existsSync(abs)) return [];
    if (statSync(abs).isFile()) return [rel.replace(/\\/g, '/')];
    return readdirSync(abs, { withFileTypes: true }).flatMap((e) => {
        const child = `${rel}/${e.name}`;
        if (e.isDirectory()) return listSources(child);
        return /\.tsx?$/.test(e.name) ? [child] : [];
    });
};

const target = process.argv[2];
if (!target || (target !== 'all' && !LINES[target])) {
    console.error(`用法：npm run audit:ui -- <${Object.keys(LINES).join('|')}|all>`);
    process.exit(2);
}
const files = target === 'all'
    ? [...listSources('components'), ...listSources('data/ui/labels'), 'App.tsx']
    : LINES[target].flatMap(listSources);

let violations = 0;
// 操作列只放圖示按鈕（文字會撐寬面板）；要文字的放選單或視窗
const CONTROL_BAR_FILES = new Set(['components/ui/PlaybackHUD.tsx', 'components/ui/MapEditorToolbar.tsx', 'components/ui/play/PlayHUD.tsx']);
const CONTROL_BAR_TEXT_BUTTON = { id: 'control-bar-text-button', re: /<Button\b/ };
const perRule = {};
for (const file of files) {
    const inPrimitives = file.startsWith(PRIMITIVES_DIR);
    const rules = [...RULES];
    if (!inPrimitives) rules.push(RAW_CONTROL);
    if (file !== ENGINE_HOST) rules.push(ENGINE_IMPORT);
    if (CONTROL_BAR_FILES.has(file)) rules.push(CONTROL_BAR_TEXT_BUTTON);
    const lines = stripComments(readFileSync(join(ROOT, file), 'utf8')).split('\n');
    // 按鈕內建的對齊、高度、字級不能用 className 覆寫：cn 不解衝突，誰贏看 CSS 順序。改用 Button 的變體
    if (!inPrimitives) {
        const text = lines.join('\n');
        // className 三種寫法都要看："..."、{`...`}、{cn('...', ...)}（cn 裡只取字串字面值）；sm: 這類前綴一樣算覆寫
        for (const m of text.matchAll(/<(?:Button|IconButton)\b[\s\S]*?className=(?:"([^"]*)"|\{`([^`]*)`\}|\{cn\(([\s\S]*?)\)\})/g)) {
            if (m[0].includes('/>') || m[0].slice(1).includes('<')) continue;
            const classes = m[3] !== undefined ? [...m[3].matchAll(/'([^']*)'|"([^"]*)"/g)].map((q) => q[1] ?? q[2]).join(' ') : (m[1] ?? m[2]);
            const hit = classes.split(/\s+/).filter((t) => /^(?:justify-|items-|h-|text-ui-)/.test(t.replace(/^(?:[a-z0-9-]+:)+/, '')));
            if (hit.length === 0) continue;
            violations++;
            perRule['button-override'] = (perRule['button-override'] ?? 0) + 1;
            console.log(`${file}:${text.slice(0, m.index).split('\n').length} button-override ${hit.join(' ')}`);
        }
    }
    // 標題一律大寫英文（AGENTS §3a）。只查寫在標籤裡的字面文字，從資料表來的標題查不到
    const source = lines.join('\n');
    for (const m of source.matchAll(/(?:<(?:SectionHeading|h[1-6])\b[^>]*|<[A-Za-z][^<>]*\bui-heading\b[^<>]*)>[^<>{}]*\p{Script=Han}[^<>{}]*/gu)) {
        violations++;
        perRule['cjk-title'] = (perRule['cjk-title'] ?? 0) + 1;
        console.log(`${file}:${source.slice(0, m.index).split('\n').length} cjk-title ${m[0].slice(m[0].lastIndexOf('>') + 1).trim()}`);
    }
    lines.forEach((line, i) => {
        for (const rule of rules) {
            if (!rule.re.test(line)) continue;
            const exception = EXCEPTIONS.find((x) => x.file === file && x.rule === rule.id && line.includes(x.has));
            if (exception) { usedExceptions.add(exception); continue; }
            violations++;
            perRule[rule.id] = (perRule[rule.id] ?? 0) + 1;
            console.log(`${relative(ROOT, join(ROOT, file)).replace(/\\/g, '/')}:${i + 1} ${rule.id} ${line.trim().slice(0, 110)}`);
        }
    });
}
for (const x of EXCEPTIONS) {
    if (!files.includes(x.file) || usedExceptions.has(x)) continue;
    violations++;
    perRule['stale-exception'] = (perRule['stale-exception'] ?? 0) + 1;
    console.log(`${x.file} stale-exception ${x.rule} ${x.has}`);
}
console.log(`\n${target}: ${files.length} 檔，違規 ${violations}`, perRule);
process.exit(violations === 0 ? 0 : 1);
