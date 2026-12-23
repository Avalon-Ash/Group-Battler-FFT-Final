import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(__dirname, '..', path), 'utf8');

/** 隨網站出貨的套件，授權全文都要跟著出貨。紅了就跑 npm run gen:licenses。 */
describe('第三方授權', () => {
    it('執行期套件（含間接相依）與字型的授權都在 THIRD_PARTY.txt', () => {
        const shipped = read('public/licenses/THIRD_PARTY.txt');
        const lock: { packages: Record<string, { version: string; dev?: boolean; devOptional?: boolean }> } = JSON.parse(read('package-lock.json'));
        const runtime = Object.entries(lock.packages)
            .filter(([dir, pkg]) => dir && !pkg.dev && !pkg.devOptional)
            .map(([dir, pkg]) => `${dir.split('node_modules/').pop()} ${pkg.version} (`);
        const direct = Object.keys(JSON.parse(read('package.json')).dependencies);
        expect(direct.filter((name) => !runtime.some((r) => r.startsWith(`${name} `)))).toEqual([]);
        expect(runtime.filter((r) => !shipped.includes(`\n${r}`))).toEqual([]);
        expect(shipped).toContain('SIL OPEN FONT LICENSE');
    });
});
