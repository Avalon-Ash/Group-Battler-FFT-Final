// 座標協議守門測試（engine/renderers/RenderSpec.ts）。
// 高度、錨點、發射點、排序鍵、漂浮位移都有唯一的 SSOT 函式；各處自己重算就會「又」對不齊（2026-10 曾發生）。
// 靜態家族：「目前違規」必須與 coordinate-protocol.baseline.json 完全相同——新增違規直接失敗，
// 基準內已修好的項目也失敗（強迫同步刪除基準），所以基準只會縮小。另有 RenderSpec 與實作一致性、行為測試。
import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { RenderSpec } from '../engine/renderers/RenderSpec';
import { VisualMath } from '../engine/math/VisualMath';
import { RenderList, RenderOpType } from '../engine/renderers/RenderList';
import { UnitRenderSystem } from '../engine/presentation/unit/UnitSystem';
import { UnitFrameStore } from '../engine/renderers/frame/UnitFrame';
import { Agent } from '../engine/core/Agent';
import { HexUtils, type MapConfig } from '../engine/utils';
import { FLOAT_BOB, GROUND_DRAPE, ISO_SCALE_Y, UNIT_FRAME, VFX_GROUND_TYPES, VFX_RENDER } from '../constants';
import { hudBarHeight } from '../data/units/appearance/projection';
import { Team } from '../types';

const ROOT = path.resolve(__dirname, '..');
const BASELINE_PATH = path.join(ROOT, 'tests', 'coordinate-protocol.baseline.json');
const BASELINE: Record<string, string[]> = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8'));

function listSources(dir: string): string[] {
    const abs = path.join(ROOT, dir);
    if (!fs.existsSync(abs)) return [];
    if (fs.statSync(abs).isFile()) return [dir];
    const out: string[] = [];
    for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
        const rel = `${dir}/${entry.name}`;
        if (entry.isDirectory()) out.push(...listSources(rel));
        else if (/\.tsx?$/.test(entry.name)) out.push(rel);
    }
    return out;
}

function stripComments(src: string): string {
    return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

const read = (f: string) => fs.readFileSync(path.join(ROOT, f), 'utf8');

/** 繪製端：畫面、特效、HUD、UI。模擬端（物理、AI、戰鬥）用邏輯格高度是對的，不在此列。 */
const VISUAL_SCOPE = [
    'engine/renderers', 'engine/presentation/vfx', 'engine/presentation/visuals', 'engine/presentation/unit',
    'engine/presentation/hud.ts', 'engine/presentation/VisualSystem.ts', 'engine/graphics', 'components',
    'engine/render3d',
];
/** 規格本身（字串裡會寫到函式名）與 SSOT 定義檔不掃 */
const SSOT_FILES = new Set(['engine/renderers/RenderSpec.ts', 'engine/math/VisualMath.ts', 'constants.ts', ...listSources('constants')]);
const ALL_SCOPE = ['engine', 'data', 'components', 'hooks'];

const sources = (dirs: string[]): [string, string][] => [...new Set(dirs.flatMap(listSources))]
    .filter(f => !SSOT_FILES.has(f))
    .map(f => [f, stripComments(read(f))]);
const VISUAL_SOURCES = sources(VISUAL_SCOPE);
const ALL_SOURCES = sources(ALL_SCOPE);

function scan(src: [string, string][], re: RegExp): string[] {
    const hits: string[] = [];
    for (const [file, text] of src) for (const m of text.matchAll(re)) hits.push(`${file}: ${m[0].replace(/\s+/g, ' ')}`);
    return [...new Set(hits)].sort();
}

/** 單位核心的繪製端：實體寶石（投影未成形）懸在棋座上的高度讀 CORE_VISUAL.hoverHeight；投影成形後的位置走 VisualMath.getProjectionCenterY */
const CORE_PAINTER = 'engine/renderers/units/painters/UnitCorePainter.ts';
/** 漂浮位移的呼叫端（RenderSpec §5）。新增呼叫端＝新增一條浮動路徑：先改 RenderSpec，再改這裡。 */
const FLOAT_CALLERS = ['engine/renderers/RenderPipeline.ts', 'engine/renderers/grid/GridRenderStrategy.ts'];
/** 繪製端唯一可以呼叫 getUnitGroundHeight 的檔案（RenderSpec §4）：其餘繪製端讀 UnitFrame，拿不到地形高度函式 */
const UNIT_GROUND_CALLERS = ['engine/renderers/frame/UnitFrame.ts'];

const FAMILIES: Record<string, () => string[]> = {
    /** 繪製端直接用單位的邏輯格查高度（應改 VisualMath.getUnitGroundHeight：含移動過渡、所在格較高者） */
    'height.directAgent': () => scan(VISUAL_SOURCES,
        /getTerrainHeight\(\s*(agent|a|source|target|unit|caster|highlight|owner|u)\.q\s*,\s*\1\.r\s*[,)]/g),
    /** engine/renderers 內呼叫 getUnitGroundHeight 的檔案（只允許 UNIT_GROUND_CALLERS；基準永遠是空的） */
    'height.unitGroundCallers': () => [...new Set(listSources('engine/renderers'))]
        .filter(f => !SSOT_FILES.has(f) && !UNIT_GROUND_CALLERS.includes(f))
        .filter(f => /getUnitGroundHeight\s*\(/.test(stripComments(read(f))))
        .sort(),
    /** 自己重算身體中心或核心高度（應改 getUnitAnchor／getVisualBodyCenterY／projectionCenterAt） */
    'anchor.recompute': () => scan(ALL_SOURCES.filter(([f]) => f !== CORE_PAINTER),
        /UNIT_BODY_OFFSET\s*\+\s*UNIT_HOVER_OFFSET|CORE_VISUAL\.hoverHeight/g),
    /** 漂浮位移在 SSOT 之外重算（FLOAT_BOB 參數、地形種類判斷） */
    'float.outsideSSOT': () => scan(ALL_SOURCES,
        /FLOAT_BOB\b|['"](?:VOID|MAGMA)['"]\s*\|\|\s*\w+\s*===\s*['"](?:VOID|MAGMA)['"]|\w+\s*===\s*['"](?:VOID|MAGMA)['"]\s*\|\|\s*\w+\s*===\s*['"](?:VOID|MAGMA)['"]/g),
    /** 事件發射端手寫 pos 物件字面量（應改 engine/events/EventPos.ts 的 unitEventPos／hexEventPos／pointEventPos；RenderSpec §3） */
    'event.inlinePos': () => scan(ALL_SOURCES.filter(([f]) => f.startsWith('engine/')),
        /events\.push\(\{(?:(?!\}\);)[\s\S])*?\bpos:\s*\{|pushEvent\([^,]+,\s*\{|EventPool\.get\([^,]+,\s*\{/g),
    /** 提交 RenderOp 的檔案必須有方框檔頭並指向 RenderSpec（規則改了要同步更新檔頭） */
    'submitter.header': () => ALL_SOURCES
        .filter(([, text]) => /renderList\.next\(\)/.test(text))
        .map(([f]) => f)
        .filter(f => { const raw = read(f); return !(raw.includes('╔') && raw.includes('RenderSpec')); })
        .sort(),
};

describe('coordinate protocol ratchet', () => {
    it('baseline lists exactly the known families', () => {
        expect(Object.keys(BASELINE).sort()).toEqual(Object.keys(FAMILIES).sort());
    });

    for (const [family, fn] of Object.entries(FAMILIES)) {
        const current = fn();
        const baseline = BASELINE[family] ?? [];
        it(`${family}: no new violations`, () => {
            expect(current.filter(v => !baseline.includes(v)), `${family} not in baseline`).toEqual([]);
        });
        it(`${family}: baseline only shrinks (remove fixed entries)`, () => {
            expect(baseline.filter(v => !current.includes(v)), `${family} baseline entries that no longer occur`).toEqual([]);
        });
    }

    it('floating bob is only called from the documented paths', () => {
        const callers = ALL_SOURCES.filter(([, t]) => /VisualMath\.(floatBobAt|isFloatingBiome)\(/.test(t)).map(([f]) => f).sort();
        expect(callers).toEqual([...FLOAT_CALLERS].sort());
    });
});

describe('RenderSpec matches the implementation', () => {
    const spec = RenderSpec.generateSpec();
    const renderList = read('engine/renderers/RenderList.ts');

    it('layer table lists every SUB_LAYER with its value', () => {
        const block = /const SUB_LAYER = \{([\s\S]*?)\}/.exec(renderList);
        expect(block).not.toBeNull();
        const LABEL: Record<string, string> = { GROUND_VFX: 'VFX (isGround)', AIR_VFX: 'VFX (air)' };
        const entries = [...block![1].matchAll(/^\s*(\w+):\s*(\d+)/gm)].map(m => [m[1], m[2]] as const);
        expect(entries.length).toBeGreaterThan(8);
        const missing = entries.filter(([name, value]) => {
            const label = (LABEL[name] ?? name).replace(/[()]/g, '\\$&');
            return !new RegExp(`^\\| ${label}\\s*\\| ${value}\\s*\\|`, 'm').test(spec);
        }).map(([n, v]) => `${n}=${v}`);
        expect(missing, 'RenderSpec §1 rows out of date').toEqual([]);
    });

    it('tiebreaks and sort constants named in the spec match RenderList', () => {
        const corpse = /const CORPSE_TIEBREAK = ([\d.]+)/.exec(renderList)![1];
        const vfx = /const VFX_TIEBREAK = ([\d.]+)/.exec(renderList)![1];
        expect(spec).toContain(`CORPSE +${corpse}`);
        expect(spec).toContain(`PROJECTILE +${vfx}`);
        for (const k of ['GROUND_SORT_BIAS', 'GROUND_Z_BIAS', 'GROUND_VISUAL_BIAS'] as const) {
            expect(VFX_RENDER[k], k).toBeTypeOf('number');
            expect(spec).toContain(k);
        }
    });

    it('ground drape: spec names the constants, every drape type is a ground type, no decal lift remains', () => {
        for (const k of ['GROUND_DRAPE.MODE', 'GROUND_DRAPE.MIN_HALF_H', 'UNIT_FRAME.HEX_HYSTERESIS_PX']) expect(spec, k).toContain(k);
        expect(GROUND_DRAPE.MIN_HALF_H).toBeTypeOf('number');
        expect(UNIT_FRAME.HEX_HYSTERESIS_PX).toBeTypeOf('number');
        for (const [type, mode] of Object.entries(GROUND_DRAPE.MODE)) {
            expect(VFX_GROUND_TYPES.has(type), type).toBe(true);
            expect(['DIRECT', 'OFFSCREEN']).toContain(mode);
            expect(spec, type).toContain(type);
        }
        // 直立或有高度的地面錨定特效不得鋪設（會被裁切到頂面而斷頭）
        for (const upright of ['PILLAR', 'HEX_BEAM', 'DOMAIN', 'GIANT_HEX', 'BLACK_HOLE']) {
            expect(GROUND_DRAPE.MODE[upright], upright).toBeUndefined();
        }
        expect(renderList).not.toMatch(/DECAL_LIFT|decalView|MIN_HALF_H/);
    });

    it('air sort rule: spec names the constants, RenderList has no height term in the key', () => {
        for (const k of ['VFX_RENDER.AIR_SORT_BIAS', 'UNIT_FRAME.SORT_DEADBAND_PX']) expect(spec, k).toContain(k.split('.')[1]);
        expect(VFX_RENDER.AIR_SORT_BIAS).toBeGreaterThan(0);
        expect(UNIT_FRAME.SORT_DEADBAND_PX).toBeGreaterThan(0);
        expect(stripComments(renderList)).not.toMatch(/op\.z\s*\*\s*20|sortKey\s*\+=\s*60/);
        const constantsFiles = ['constants.ts', ...listSources('constants')];
        for (const f of constantsFiles) {
            expect(read(f), `${f} must not contain TERRAIN_SORT_SCALE`).not.toMatch(/TERRAIN_SORT_SCALE/);
        }
    });

    it('an air effect keeps the same sort key for its whole fall (height is not part of the key)', () => {
        const list = new RenderList();
        const keys: number[] = [];
        for (const z of [140, 90, 40, 12, 0]) {
            list.reset();
            const op = list.next();
            op.type = RenderOpType.VFX;
            op.y = 100;
            op.z = z;
            op.sortBias = VFX_RENDER.AIR_SORT_BIAS;
            list.sort();
            keys.push(op.sortKey);
        }
        expect(new Set(keys).size).toBe(1);
    });

    it('every SSOT helper the spec names exists on VisualMath', () => {
        const named = ['getUnitGroundHeight', 'getUnitAnchor', 'getCoreAnchor', 'projectionCenterAt', 'getProjectionCenterY', 'resolveTargetPoint', 'floatBobAt', 'isFloatingBiome'];
        for (const fn of named) {
            expect(spec, fn).toContain(fn);
            expect(typeof (VisualMath as unknown as Record<string, unknown>)[fn], fn).toBe('function');
        }
    });
});

describe('floating bob', () => {
    it('is integer pixels within the amplitude, and zero-free only on floating biomes', () => {
        for (let t = 0; t < 5; t += 0.37) {
            for (const [x, y] of [[0, 0], [130, -40], [-260, 95]]) {
                const b = VisualMath.floatBobAt(x, y, t);
                expect(Number.isInteger(b)).toBe(true);
                expect(Math.abs(b)).toBeLessThanOrEqual(FLOAT_BOB.AMPLITUDE);
            }
        }
        expect(FLOAT_BOB.BIOMES.every(b => VisualMath.isFloatingBiome(b))).toBe(true);
        expect(VisualMath.isFloatingBiome('FOREST')).toBe(false);
    });
});

describe('unit render op follows the protocol', () => {
    const MAP: MapConfig = { w: 10, h: 10, offsetX: 0, offsetY: 0, layout: 'FLAT' };
    const HEIGHTS: Record<string, number> = { '0,0': 24, '0,1': 72 };
    const heightAt = (q: number, r: number) => HEIGHTS[`${q},${r}`] ?? 0;

    function buildFrames(agents: Agent[], h = heightAt, hasGround?: (q: number, r: number) => boolean) {
        const frames = new UnitFrameStore();
        frames.build(agents, h, MAP, 0, 'IDLE', hasGround);
        return frames;
    }

    function submit(agent: Agent, h = heightAt, type = RenderOpType.UNIT) {
        const list = new RenderList();
        new UnitRenderSystem().submitRenderables(list, buildFrames([agent], h), 0, null);
        return list.ops.slice(0, list.count).find(o => o.type === type)!;
    }

    it('sort Y includes the draw-time physics offset and lifts to the hex under the foot', () => {
        const a = new Agent('P', Team.BLUE, 0, 0, MAP);
        const below = HexUtils.toPx(0, 1, MAP);
        a.physics.y = (below.y - a.py) * 0.6; // 被擊退到前方鄰格內，邏輯格仍是 0,0
        const op = submit(a);
        expect(op.y).toBeCloseTo(a.py + a.physics.y, 6);
        const foot = HexUtils.fromPx(op.tx, op.y, MAP);
        const center = HexUtils.toPx(foot.q, foot.r, MAP).y;
        expect(op.y + op.sortBias).toBeGreaterThanOrEqual(center - 1e-6);
        // 腳下高度取精靈所在的較高格（getUnitGroundHeight），不是邏輯格
        expect(op.ty).toBeCloseTo(op.y - 72, 6);
    });

    it('draw Y uses the render height callback (which carries the floating bob)', () => {
        const a = new Agent('F', Team.BLUE, 0, 0, MAP);
        const flat = submit(a);
        const bobbed = submit(a, (q, r) => heightAt(q, r) - 3);
        expect(bobbed.ty - flat.ty).toBeCloseTo(3, 6);
        expect(bobbed.y).toBe(flat.y); // 排序鍵不含漂浮位移
    });
});

describe('UnitFrame is the single source of unit render coordinates', () => {
    const MAP: MapConfig = { w: 10, h: 10, offsetX: 0, offsetY: 0, layout: 'FLAT' };
    const HEIGHTS: Record<string, number> = { '0,0': 24, '0,1': 72 };
    const heightAt = (q: number, r: number) => HEIGHTS[`${q},${r}`] ?? 0;
    const build = (agents: Agent[], hasGround?: (q: number, r: number) => boolean) => {
        const store = new UnitFrameStore();
        store.build(agents, heightAt, MAP, 0, 'IDLE', hasGround);
        return store;
    };

    it('UNIT op coordinates are the frame (op.ty, op.y, op.sortBias)', () => {
        const a = new Agent('P', Team.BLUE, 0, 0, MAP);
        a.physics.y = 9;
        const store = build([a]);
        const list = new RenderList();
        new UnitRenderSystem().submitRenderables(list, store, 0, null);
        const op = list.ops.slice(0, list.count).find(o => o.type === RenderOpType.UNIT)!;
        const f = store.get(a)!;
        expect(op.tx).toBe(f.footX);
        expect(op.y).toBe(f.sortY);
        expect(op.ty).toBe(f.drawY);
        expect(op.sortBias).toBe(f.sortBias);
        expect(op.th).toBe(f.groundH);
    });

    it('HUD anchor and body center hang off the same foot as the body', () => {
        const a = new Agent('P', Team.BLUE, 0, 0, MAP);
        a.physics.z = 30;
        const f = build([a]).get(a)!;
        expect(f.groundH).toBe(24);
        expect(f.hudAnchorY).toBeCloseTo(f.drawY - a.physics.z - hudBarHeight('MALE'), 9);
        expect(f.bodyCenterY).toBeCloseTo(VisualMath.getVisualBodyCenterY(f.drawY, a.physics.z), 9);
    });

    it('drag preview moves body, HUD anchor and status with the cursor hex', () => {
        const a = new Agent('P', Team.BLUE, 0, 0, MAP);
        const rest = build([a]).get(a)!;
        a.dragOverQ = 0;
        a.dragOverR = 1;
        const f = build([a]).get(a)!;
        expect(f.groundH).toBe(72);
        expect(f.hudAnchorY).toBeCloseTo(rest.hudAnchorY - (72 - 24), 9);
        expect(f.bodyCenterY).toBeCloseTo(rest.bodyCenterY - (72 - 24), 9);
        expect(f.drawY).toBeCloseTo(rest.drawY - (72 - 24), 9);
    });

    it('a corpse over a collapsed tile uses the death-ground height, and CORPSE op follows its frame', () => {
        const a = new Agent('C', Team.BLUE, 0, 0, MAP);
        a.hp = 0;
        a.deathTimer = 1;
        const store = build([a], () => false);
        const f = store.get(a)!;
        expect(f.isCorpse).toBe(true);
        expect(f.groundH).toBe(0);
        const list = new RenderList();
        new UnitRenderSystem().submitRenderables(list, store, 0, null);
        const op = list.ops.slice(0, list.count).find(o => o.type === RenderOpType.CORPSE)!;
        expect(op.ty).toBe(f.drawY);
        expect(op.y).toBe(f.sortY);
    });

    describe('sort foot deadband', () => {
        it('a 1-2 px hit-recoil wobble leaves the sort key untouched; a real move follows within the deadband', () => {
            const a = new Agent('W', Team.BLUE, 0, 0, MAP);
            const store = new UnitFrameStore();
            const keyAfter = (physY: number) => {
                a.physics.y = physY;
                store.build([a], heightAt, MAP, 0, 'IDLE');
                const f = store.get(a)!;
                return f.sortY + f.sortBias;
            };
            const center = HexUtils.toPx(0, 0, MAP).y;
            const base = keyAfter(8);
            for (const wobble of [9, 8.2, 9.9, 7.1, 8.8]) expect(keyAfter(wobble)).toBe(base);
            // 真的走遠：鍵跟著腳點，落後不超過死區，且從不低於腳下格格心
            const far = keyAfter(14);
            expect(far).toBeCloseTo(a.py + 14 - UNIT_FRAME.SORT_DEADBAND_PX, 6);
            expect(far).toBeGreaterThanOrEqual(center - 1e-6);
            expect(keyAfter(-20)).toBeGreaterThanOrEqual(center - 1e-6);
        });
    });

    describe('sort hex hysteresis', () => {
        const hexAt = (a: Agent, store: UnitFrameStore) => { const h = store.get(a)!.hexUnderFoot; return `${h.q},${h.r}`; };
        const run = (a: Agent, store: UnitFrameStore) => store.build([a], heightAt, MAP, 0, 'IDLE');
        /** 沿著 (0,0)→(0,1) 兩格心連線，腳 Y 從 t=0（0,0 格心）走到 t=1（0,1 格心） */
        const footAt = (a: Agent, t: number) => {
            const c0 = HexUtils.toPx(0, 0, MAP);
            const c1 = HexUtils.toPx(0, 1, MAP);
            a.physics.x = (c0.x + (c1.x - c0.x) * t) - a.px;
            a.physics.y = (c0.y + (c1.y - c0.y) * t) - a.py;
        };

        it('enters the front hex at the border, but sits on it when walking back until clearly inside the back hex', () => {
            const a = new Agent('H', Team.BLUE, 0, 0, MAP);
            const store = new UnitFrameStore();
            const c0 = HexUtils.toPx(0, 0, MAP), c1 = HexUtils.toPx(0, 1, MAP);
            expect(c1.y).toBeGreaterThan(c0.y); // (0,1) 在前方
            // 往前走：fromPx 一判到 (0,1) 就切換，不等滯後（排在後格會被腳下地塊蓋住）
            footAt(a, 0.2); run(a, store);
            expect(hexAt(a, store)).toBe('0,0');
            footAt(a, 0.502); run(a, store);
            expect(hexAt(a, store)).toBe('0,1');
            // 往回走：原始格已回到 (0,0)，但距離差小於滯後 → 排序格停在前格
            const total = Math.hypot(c1.x - c0.x, (c1.y - c0.y) / ISO_SCALE_Y);
            let t = 0.8, switchedAt = -1;
            for (; t >= 0; t -= 0.005) {
                footAt(a, t); run(a, store);
                if (hexAt(a, store) === '0,0') { switchedAt = t; break; }
            }
            expect(switchedAt).toBeLessThan(0.5);
            // 切換時後格比前格近至少 HEX_HYSTERESIS_PX（未壓扁平面距離）
            const foot = { x: a.px + a.physics.x, y: a.py + a.physics.y };
            const dFront = Math.hypot(foot.x - c1.x, (foot.y - c1.y) / ISO_SCALE_Y);
            const dBack = Math.hypot(foot.x - c0.x, (foot.y - c0.y) / ISO_SCALE_Y);
            expect(dBack + UNIT_FRAME.HEX_HYSTERESIS_PX).toBeLessThan(dFront);
            expect(total).toBeGreaterThan(UNIT_FRAME.HEX_HYSTERESIS_PX * 2);
        });

        it('settles on the front hex when the foot jitters across the border (no A-B-A flip)', () => {
            const a = new Agent('J', Team.BLUE, 0, 0, MAP);
            const store = new UnitFrameStore();
            footAt(a, 0.2); run(a, store);
            const seen: string[] = [];
            for (let i = 0; i < 40; i++) {
                footAt(a, i % 2 ? 0.499 : 0.501); run(a, store);
                seen.push(hexAt(a, store));
            }
            // 第一次跨到前格後就停在前格
            expect(seen.slice(seen.indexOf('0,1'))).toEqual(Array(40 - seen.indexOf('0,1')).fill('0,1'));
        });

        it('releases the hysteresis once the foot stays put just past the border into the back hex (corpse slid to rest)', () => {
            const a = new Agent('S', Team.BLUE, 0, 0, MAP);
            const store = new UnitFrameStore();
            footAt(a, 0.8); run(a, store);
            expect(hexAt(a, store)).toBe('0,1');
            // 停在剛退過格界的地方：原始格已是後格 (0,0)，但距離差（未壓扁平面距離）小於滯後
            footAt(a, 0.492); run(a, store);
            expect(hexAt(a, store)).toBe('0,1');
            for (let i = 0; i < UNIT_FRAME.HEX_RELEASE_FRAMES; i++) run(a, store);
            expect(hexAt(a, store)).toBe('0,0');
            // 鍵不低於自己腳下那格的格心
            const f = store.get(a)!;
            expect(f.sortY + f.sortBias).toBeGreaterThanOrEqual(HexUtils.toPx(0, 0, MAP).y - 1e-6);
        });

        it('keeps the hysteresis for same-row neighbours (POINTY sideways move)', () => {
            const cfg: MapConfig = { w: 10, h: 10, offsetX: 0, offsetY: 0, layout: 'POINTY' };
            const a = new Agent('L', Team.BLUE, 0, 0, cfg);
            const store = new UnitFrameStore();
            const c0 = HexUtils.toPx(0, 0, cfg), c1 = HexUtils.toPx(1, 0, cfg);
            expect(c1.y).toBe(c0.y);
            const at = (t: number) => { a.px = c0.x + (c1.x - c0.x) * t; a.py = c0.y; store.build([a], heightAt, cfg, 0, 'IDLE'); return hexAt(a, store); };
            expect(at(0.2)).toBe('0,0');
            expect(at(0.505)).toBe('0,0');
            expect(at(0.6)).toBe('1,0');
            expect(at(0.495)).toBe('1,0');
        });

        it('switches immediately when the previous hex is more than one ring away', () => {
            const a = new Agent('T', Team.BLUE, 0, 0, MAP);
            const store = new UnitFrameStore();
            run(a, store);
            expect(hexAt(a, store)).toBe('0,0');
            const far = HexUtils.toPx(0, 3, MAP);
            a.physics.x = far.x - a.px; a.physics.y = far.y - a.py;
            run(a, store);
            expect(hexAt(a, store)).toBe('0,3');
        });

        it('holds released hex on subtle border movement in both FLAT and POINTY with non-zero offset', () => {
            for (const layout of ['FLAT', 'POINTY'] as const) {
                const cfg: MapConfig = { w: 20, h: 20, offsetX: 173, offsetY: -91, layout };
                const a = new Agent('metric-' + layout, Team.BLUE, 2, 1, cfg);
                const store = new UnitFrameStore();
                const old = HexUtils.toPx(2, 1, cfg);
                const next = HexUtils.toPx(1, 2, cfg);
                const dx = next.x - old.x;
                const dy = (next.y - old.y) / ISO_SCALE_Y;
                const length = Math.hypot(dx, dy);
                const mid = {
                    x: (old.x + next.x) / 2 + dy * 0.25,
                    y: (old.y + next.y) / 2 - dx * 0.25 * ISO_SCALE_Y,
                };
                const pOld = {
                    x: mid.x - (dx / length) * 0.005,
                    y: mid.y - (dy / length) * 0.005 * ISO_SCALE_Y,
                };
                const pNew = {
                    x: mid.x + (dx / length) * 0.005,
                    y: mid.y + (dy / length) * 0.005 * ISO_SCALE_Y,
                };

                // Confirm fromPx raw values are A=(2,1) and B=(1,2)
                const rawOld = HexUtils.fromPx(pOld.x, pOld.y, cfg);
                const rawNew = HexUtils.fromPx(pNew.x, pNew.y, cfg);
                expect(rawOld).toEqual({ q: 2, r: 1 });
                expect(rawNew).toEqual({ q: 1, r: 2 });

                const sample = (p: { x: number; y: number }) => {
                    a.px = p.x; a.py = p.y;
                    store.build([a], () => 0, cfg, 0, 'IDLE');
                    const f = store.get(a)!;
                    return { ...f.hexUnderFoot };
                };

                // 1. Establish memory at A=(2,1) center
                const initHex = sample(old);
                expect(initHex).toEqual({ q: 2, r: 1 });

                // 2. Move to A-side border point pOld and stay at least HEX_RELEASE_FRAMES frames
                sample(pOld);
                for (let i = 0; i < UNIT_FRAME.HEX_RELEASE_FRAMES; i++) {
                    sample(pOld);
                }

                // 3. Move slightly across border to B-side pNew (triggers release)
                const released = sample(pNew);
                expect(released).toEqual({ q: 1, r: 2 });

                // 4. Return to pOld (A-side boundary). Under unflattened metric, hysteresis holds B!
                const returned = sample(pOld);
                expect(returned).toEqual({ q: 1, r: 2 });

                // 5. Truly returning to A center returns to A
                const returnedCenter = sample(old);
                expect(returnedCenter).toEqual({ q: 2, r: 1 });

                // 6. Teleport to (5,5) switches immediately
                const teleported = sample(HexUtils.toPx(5, 5, cfg));
                expect(teleported).toEqual({ q: 5, r: 5 });
            }
        });

        it('slow cumulative movement leaves stationary anchor and resets still count', () => {
            const a = new Agent('slow-move', Team.BLUE, 0, 0, MAP);
            const store = new UnitFrameStore();
            // 從前格 (0,1) 出發：退回後格才有滯後（進入前格是立即切換）
            const c1 = HexUtils.toPx(0, 1, MAP);
            a.px = c1.x; a.py = c1.y;
            store.build([a], () => 0, MAP, 0, 'IDLE');

            // Move by 0.1 px per frame for 10 frames (> STILL_PX = 0.5)
            // Even though per-frame delta is < STILL_PX, cumulative distance from anchor exceeds STILL_PX
            for (let i = 1; i <= 10; i++) {
                a.px = c1.x + i * 0.1;
                store.build([a], () => 0, MAP, 0, 'IDLE');
            }
            const back = HexUtils.toPx(0, 0, MAP);
            a.px = c1.x;
            a.py = (back.y + c1.y) / 2 - 0.5;
            store.build([a], () => 0, MAP, 0, 'IDLE');
            expect(store.get(a)!.hexUnderFoot).toEqual({ q: 0, r: 1 });
        });

        it('clears memory of agents removed from the build list', () => {
            const a1 = new Agent('A1', Team.BLUE, 0, 0, MAP);
            const a2 = new Agent('A2', Team.RED, 1, 1, MAP);
            const store = new UnitFrameStore();
            store.build([a1, a2], () => 0, MAP, 0, 'IDLE');
            expect(store.list.length).toBe(2);

            store.build([a1], () => 0, MAP, 0, 'IDLE');
            expect(store.list.length).toBe(1);
            expect(store.get(a2)).toBeUndefined();
        });
    });

    it('reuses pooled frames across builds', () => {
        const a = new Agent('P', Team.BLUE, 0, 0, MAP);
        const store = build([a]);
        const first = store.get(a);
        store.build([a], heightAt, MAP, 0, 'IDLE');
        expect(store.get(a)).toBe(first);
        expect(store.list.length).toBe(1);
    });
});
