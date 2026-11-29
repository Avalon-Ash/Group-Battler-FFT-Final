// C2.13：天降奧義的傷害延遲是模擬行為，資料只能在模擬端；畫面讀同一張表。
import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import * as C from '../constants';
import { ULT_VISUALS, ultImpactDelay } from '../data/vfx/ult_visuals';
import { DEFAULT_SKILL_DB } from '../skillDatabase';

const ROOT = path.resolve(__dirname, '..');

/** 模擬層目前還讀 data/vfx 的檔案（讀的是文字、顏色、彈道外觀，不影響結算）。只減不增。 */
const PRESENTATION_DATA_BASELINE: readonly string[] = [
    'engine/systems/VFXValidator.ts',
    'engine/systems/agentManager.ts',
    'engine/systems/combat/CCManager.ts',
    'engine/systems/combat/ProjectileSystem.ts',
    'engine/systems/combat/SkillExecutor.ts',
];

const SIM_DIRS = ['engine/systems', 'engine/ai', 'engine/physics', 'engine/core', 'engine/events', 'engine/math'];

function listTs(rel: string): string[] {
    return fs.readdirSync(path.join(ROOT, rel), { withFileTypes: true }).flatMap((e) => {
        const child = `${rel}/${e.name}`;
        if (e.isDirectory()) return child === 'engine/systems/audio' ? [] : listTs(child);
        return e.name.endsWith('.ts') ? [child] : [];
    });
}

const importsVfxData = (file: string): boolean =>
    /from\s+['"][./]*\/data\/vfx\//.test(fs.readFileSync(path.join(ROOT, file), 'utf8'));

describe('C2.13 模擬不從 data/vfx 取結算資料', () => {
    it('模擬層 import data/vfx 的檔案只減不增', () => {
        expect(SIM_DIRS.flatMap(listTs).filter(importsVfxData).sort()).toEqual([...PRESENTATION_DATA_BASELINE]);
    });

    it('天降與否、落下高度、等待時間只有 constants 的 ULT_FALL 一份', () => {
        const table = (C as Record<string, unknown>).ULT_FALL as Record<string, unknown> | undefined;
        expect(table, 'constants.ULT_FALL').toBeDefined();
        const falling = Object.keys(ULT_VISUALS).filter((id) => ULT_VISUALS[id].archetype === 'HEAVEN_FALL').sort();
        expect(falling).toEqual(Object.keys(table!).sort());
        const source = fs.readFileSync(path.join(ROOT, 'data/vfx/ult_visuals.ts'), 'utf8');
        expect(source).not.toMatch(/\b(height|timing):\s*\d/);
    });

    it('延遲值和搬移前逐位元相同', () => {
        const fall = (height: number): number => Math.sqrt((2 * height) / C.PHYSICS.GRAVITY);
        const expected: Record<string, number> = {
            tb_u3: fall(1200), wb_u1: fall(1000), rb_u1: fall(1200), rb_u3: fall(1000), sb_u2: fall(1000),
            tr_u1: fall(300), rr_u2: fall(1000), mr_u1: fall(1000), sr_u4: fall(300),
        };
        for (const s of DEFAULT_SKILL_DB) expect(ultImpactDelay(s.id), s.id).toBe(expected[s.id] ?? 0);
    });
});
