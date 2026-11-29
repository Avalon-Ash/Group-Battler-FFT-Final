// ╔══════════════════════════════════════════════════════════╗
// ║  ConstantsBarrel — constants.ts 轉發門面的守門測試         ║
// ║  職責：① constants.ts 只有 export * from './constants/…'   ║
// ║        ② 各領域檔之間沒有重名匯出（export * 遇到重名會     ║
// ║          把兩邊都悄悄丟掉）                                ║
// ║        ③ constants/ 底下每個檔要嘛被轉發、要嘛列在         ║
// ║          NOT_FORWARDED 並寫明理由                          ║
// ║  [ARCH] 不鎖匯出清單與值：改常數不用同步改測試。           ║
// ╚══════════════════════════════════════════════════════════╝

import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import ts from 'typescript';

const ROOT = path.resolve(__dirname, '..');
const DOMAIN_DIR = path.join(ROOT, 'constants');

/** 刻意不經 constants.ts 轉發的領域檔（相對 constants/）→ 理由 */
const NOT_FORWARDED: Readonly<Record<string, string>> = {
    'render3d.ts': '只有延後載入的 engine/render3d/** 直接 import（理由在它的檔頭）',
};

const domainFiles = (fs.readdirSync(DOMAIN_DIR, { recursive: true }) as string[])
    .map((f) => f.replace(/\\/g, '/'))
    .filter((f) => /\.tsx?$/.test(f))
    .sort();

const barrel = ts.createSourceFile('constants.ts', fs.readFileSync(path.join(ROOT, 'constants.ts'), 'utf8'), ts.ScriptTarget.Latest, true);

/** `export * from './constants/<領域>'` 的 <領域>；其他寫法回傳 null */
function forwardedDomain(node: ts.Statement): string | null {
    if (!ts.isExportDeclaration(node) || node.exportClause || node.isTypeOnly) return null;
    const from = node.moduleSpecifier;
    return from && ts.isStringLiteral(from) ? from.text.match(/^\.\/constants\/(.+)$/)?.[1] ?? null : null;
}

const forwarded = barrel.statements.map(forwardedDomain).filter((d): d is string => d !== null).map((d) => `${d}.ts`);

describe('Constants Barrel Contract', () => {
    it("constants.ts 只有 export * from './constants/<領域>'", () => {
        const others = barrel.statements.filter((s) => forwardedDomain(s) === null).map((s) => s.getText(barrel));
        expect(others).toEqual([]);
        expect(forwarded.length).toBeGreaterThan(0);
    });

    it('各領域檔之間沒有重名匯出（值與型別，含沒轉發的檔）', () => {
        const paths = domainFiles.map((f) => path.join(DOMAIN_DIR, f));
        // noResolve：只解析領域檔本身（彼此的轉匯出仍接得起來），不順著 import 讀整個型別樹
        const program = ts.createProgram(paths, { target: ts.ScriptTarget.Latest, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, noLib: true, noResolve: true, types: [] });
        const checker = program.getTypeChecker();
        const owners = new Map<string, string[]>();
        domainFiles.forEach((file, i) => {
            const source = program.getSourceFile(paths[i]);
            const symbol = source && checker.getSymbolAtLocation(source);
            expect(symbol, `${file} 讀不到匯出`).toBeDefined();
            for (const exported of checker.getExportsOfModule(symbol!)) {
                owners.set(exported.name, [...(owners.get(exported.name) ?? []), file]);
            }
        });
        expect(owners.size).toBeGreaterThan(0);
        const duplicated = [...owners].filter(([, files]) => files.length > 1).map(([name, files]) => `${name}: ${files.join(', ')}`);
        expect(duplicated).toEqual([]);
    });

    it('constants/ 底下每個檔要嘛被轉發、要嘛列在不轉發清單', () => {
        const unlisted = domainFiles.filter((f) => !forwarded.includes(f) && !(f in NOT_FORWARDED));
        expect(unlisted, '加進 constants.ts，或加進 NOT_FORWARDED 並寫明理由').toEqual([]);
        // 清單本身不得過時：列到的檔要存在、沒有同時被轉發、有理由
        const stale = Object.entries(NOT_FORWARDED)
            .filter(([f, reason]) => !domainFiles.includes(f) || forwarded.includes(f) || !reason.trim())
            .map(([f]) => f);
        expect(stale).toEqual([]);
        // 轉發的目標都存在
        expect(forwarded.filter((f) => !domainFiles.includes(f))).toEqual([]);
    });
});
