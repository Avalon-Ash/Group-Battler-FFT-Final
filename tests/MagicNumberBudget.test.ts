import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import * as path from 'node:path';
import ts from 'typescript';

const ROOT = path.resolve(__dirname, '..');
// 與 tools/ui-e2e/out/magic-scan.mjs 相同的常見值排除集合。
const TRIVIAL = new Set([0, 1, 2, -1, 0.5, 10, 100, 1000, 3, 4, 255, 360, 180, 90, 60, 16, 1e-6, 1e-3, 0.001]);

function isNamedConstant(node: ts.Node): boolean {
    let parent: ts.Node | undefined = node.parent;
    while (parent && (
        ts.isPrefixUnaryExpression(parent) || ts.isArrayLiteralExpression(parent) ||
        ts.isObjectLiteralExpression(parent) || ts.isPropertyAssignment(parent) ||
        ts.isAsExpression(parent) || ts.isParenthesizedExpression(parent) ||
        ts.isSatisfiesExpression(parent)
    )) {
        parent = parent.parent;
    }
    return !!parent && (
        (ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name) && /^[A-Z][A-Z0-9_]+$/.test(parent.name.text)) ||
        ts.isEnumMember(parent)
    );
}

function countMagicNumbers(file: string): number {
    const source = readFileSync(path.join(ROOT, file), 'utf8');
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true,
        file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    let count = 0;
    function visit(node: ts.Node): void {
        if (ts.isNumericLiteral(node)) {
            const parent = node.parent;
            const negative = ts.isPrefixUnaryExpression(parent) && parent.operator === ts.SyntaxKind.MinusToken;
            const value = (negative ? -1 : 1) * Number(node.text);
            const inType = ts.isLiteralTypeNode(parent);
            const isIndex = ts.isElementAccessExpression(parent) && parent.argumentExpression === node;
            if (!TRIVIAL.has(value) && !inType && !isIndex && !isNamedConstant(node)) count++;
        }
        ts.forEachChild(node, visit);
    }
    visit(tree);
    return count;
}

function countColorLiterals(file: string): number {
    const source = readFileSync(path.join(ROOT, file), 'utf8');
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true,
        file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const colorStart = /^(?:#[\da-fA-F]{3,8}|rgba?\(|hsla?\()/;
    let count = 0;
    function visit(node: ts.Node): void {
        let value: string | undefined;
        if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) value = node.text;
        else if (ts.isTemplateExpression(node)) value = node.head.text;
        if (value !== undefined && colorStart.test(value) && !isNamedConstant(node)) count++;
        ts.forEachChild(node, visit);
    }
    visit(tree);
    return count;
}

/** 掃描範圍：含還沒 git add 的新檔（不含 .gitignore 掉的），免得提交前才發現超出預算 */
function sourceFiles(): string[] {
    return execFileSync('git', ['-c', `safe.directory=${ROOT.replace(/\\/g, '/')}`, 'ls-files', '--cached', '--others', '--exclude-standard', '--', 'engine/', 'components/', 'hooks/'], { cwd: ROOT, encoding: 'utf8' })
        .split(/\r?\n/).filter(file => /\.(ts|tsx)$/.test(file)).sort();
}

/**
 * 預算是只減不增、而且要貼著實際值的棘輪，回傳三種違規：超出基準（沒列的檔基準是 0）、
 * 實際值低於基準（沒收緊，會讓之後偷塞回來）、鍵指向不存在或不在掃描範圍的檔。
 */
function checkBudget(budgetFile: string, count: (file: string) => number) {
    const budget: Record<string, number> = JSON.parse(readFileSync(path.join(__dirname, budgetFile), 'utf8'));
    // 已刪除但還沒 git rm 的檔仍在 ls-files 裡：不算存在
    const files = sourceFiles().filter(file => existsSync(path.join(ROOT, file)));
    const exceeded: string[] = [];
    const loose: string[] = [];
    for (const file of files) {
        const current = count(file);
        const baseline = budget[file] ?? 0;
        const line = `${file}: current=${current}, baseline=${baseline}`;
        if (current > baseline) exceeded.push(line);
        if (current < baseline) loose.push(line);
    }
    const missing = Object.keys(budget).filter(file => !files.includes(file));
    return { exceeded, loose, missing };
}

describe.each([
    { name: 'Magic number budget', budgetFile: 'magic-number-budget.json', count: countMagicNumbers },
    { name: 'Color literal budget', budgetFile: 'color-literal-budget.json', count: countColorLiterals },
])('$name', ({ name, budgetFile, count }) => {
    const result = checkBudget(budgetFile, count);

    it('rejects per-file increases and unbudgeted literals', () => {
        expect(result.exceeded, `${name} exceeded:\n${result.exceeded.join('\n')}`).toEqual([]);
    });

    it('keeps the baseline tight: lower the number (or delete the key at 0) when literals are removed', () => {
        expect(result.loose, `${budgetFile} 沒收緊:\n${result.loose.join('\n')}`).toEqual([]);
    });

    it('has no keys for missing or unscanned files', () => {
        expect(result.missing, `${budgetFile} 的鍵指向不存在或不在掃描範圍的檔`).toEqual([]);
    });
});
