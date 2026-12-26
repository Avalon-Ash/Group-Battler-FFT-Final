// 渲染器（engine/render3d/，ADR 0037）一路要守的四條，事後補不回來，所以用靜態檢查擋：
//   1. three.js 與後製函式庫只准在 engine/render3d/ 與建置工具 import。
//   2. 座標換算只在 WorldSpace：engine/render3d/ 其他檔案不得自己碰投影常數、格心換算、2D 的高度公式。
//   3. 不得以 2D 畫布（或由畫布產生的 ImageBitmap）當貼圖來源；唯一的例外是畫家橋的貼圖快取（ADR 0039：
//      來源圖只在宣告的載入窗、由這一個檔上傳）。地形手繪素材另由 TerrainTextures 從圖片建貼圖（ADR 0053），
//      它也不准拿畫布。
//   4. 不自己查地形高度（engine.getTerrainHeight 是模擬高度，不含漂浮、轉場、崩塌）：地塊讀 TERRAIN op，單位讀 UnitFrame。
// 基準都是空的：有違反就紅，沒有豁免清單。
import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import * as path from 'node:path';

const ROOT = path.resolve(__dirname, '..');
const R3D_DIR = 'engine/render3d/';
const WORLD_SPACE = `${R3D_DIR}WorldSpace.ts`;
/** 可以 import three 的地方：渲染器、建置與量測工具 */
const THREE_ALLOWED = [R3D_DIR, 'tools/'];
/** 會帶進 three.js 的套件名（import 來源的開頭） */
const THREE_PACKAGES = /from\s+['"](three|postprocessing)(\/[^'"]*)?['"]|import\(\s*['"](three|postprocessing)(\/[^'"]*)?['"]\s*\)/;
/** 座標換算的原料：出現在 WorldSpace 以外就是自己換算 */
const SPACE_INGREDIENTS = /\b(ISO_SCALE_Y|ELEVATION_RAD|PX_PER_UNIT|getIsoVisualY)\b|\btoPx\s*\(|\bfromPx\s*\(/;
/** 上傳計數器本身：它的工作就是辨認這些來源型別，不建立也不上傳 */
const UPLOAD_DETECTOR = `${R3D_DIR}backend/UploadCounter.ts`;
/** 畫家橋的貼圖快取：engine/render3d 唯一可以拿圖片或畫布建貼圖的檔（ADR 0039） */
const BRIDGE_TEXTURES = `${R3D_DIR}bridge/BridgeTextures.ts`;
/** 地形手繪貼圖入口（ADR 0053）：載入窗與帳本規則照畫家橋；只拿素材圖（Image），不拿畫布 */
const TERRAIN_TEXTURES = `${R3D_DIR}scene/terrain/TerrainTextures.ts`;
/** 以畫布當貼圖來源的寫法 */
const CANVAS_TEXTURE = /\b(CanvasTexture|createImageBitmap|OffscreenCanvas|getContext\(\s*['"]2d['"])/;
/** 直接拿影像物件建貼圖（DataTexture 不算：它的來源是型別陣列） */
const IMAGE_TEXTURE = /\bnew\s+(Canvas)?Texture\s*\(/;

const tracked = execFileSync('git', ['-c', `safe.directory=${ROOT.replace(/\\/g, '/')}`, 'ls-files', '--cached', '--others', '--exclude-standard', '--', '*.ts', '*.tsx', '*.mjs'], { cwd: ROOT, encoding: 'utf8' })
    .split(/\r?\n/).filter(Boolean)
    // 工作樹刪除的檔在暫存前仍列於 --cached；現存與未追蹤的程式照常接受檢查。
    .filter((f) => existsSync(path.join(ROOT, f)))
    .filter((f) => !f.startsWith('tests/') && !f.startsWith('.claude/') && !f.startsWith('.agent/'));

const stripComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const read = (f: string) => stripComments(readFileSync(path.join(ROOT, f), 'utf8'));
const r3dFiles = tracked.filter((f) => f.startsWith(R3D_DIR));

describe('渲染器的架構契約（engine/render3d/）', () => {
    it('掃得到渲染器的檔案（檢查不是空過）', () => {
        expect(r3dFiles).toContain(WORLD_SPACE);
        expect(r3dFiles.length).toBeGreaterThan(3);
    });

    it('three.js 與後製函式庫只在允許的目錄 import', () => {
        const offenders = tracked
            .filter((f) => !THREE_ALLOWED.some((dir) => f.startsWith(dir)))
            .filter((f) => THREE_PACKAGES.test(read(f)));
        expect(offenders).toEqual([]);
    });

    it('座標換算只在 WorldSpace', () => {
        const offenders = r3dFiles
            .filter((f) => f !== WORLD_SPACE)
            .filter((f) => SPACE_INGREDIENTS.test(read(f)));
        expect(offenders).toEqual([]);
    });

    it('不自己查地形高度：地塊讀 TERRAIN op、單位讀 UnitFrame（RenderSpec §15）', () => {
        const offenders = r3dFiles.filter((f) => /\bgetTerrainHeight\b/.test(read(f)));
        expect(offenders).toEqual([]);
    });

    it('不以 2D 畫布或 ImageBitmap 當貼圖來源', () => {
        // 例外：上傳計數（要認得畫布來源）與畫家橋的貼圖快取（ADR 0039：來源圖在宣告的載入窗裡上傳，大張的先縮到世界解析度）
        const offenders = r3dFiles.filter((f) => f !== UPLOAD_DETECTOR && f !== BRIDGE_TEXTURES).filter((f) => CANVAS_TEXTURE.test(read(f)));
        expect(offenders).toEqual([]);
    });

    it('拿影像物件建貼圖的只有畫家橋的貼圖快取與地形貼圖入口（ADR 0053）', () => {
        expect(r3dFiles).toContain(TERRAIN_TEXTURES);
        const offenders = r3dFiles.filter((f) => f !== BRIDGE_TEXTURES && f !== TERRAIN_TEXTURES).filter((f) => IMAGE_TEXTURE.test(read(f)));
        expect(offenders).toEqual([]);
        // 規則本身有在看：對一段會違規的程式要抓得到
        expect(IMAGE_TEXTURE.test('const t = new Texture(canvas);')).toBe(true);
        expect(IMAGE_TEXTURE.test('const t = new DataTexture(bytes, 3, 1);')).toBe(false);
    });

    it('進入點那一側（開關）不 import three：它要延後載入', () => {
        const gate = read(`${R3D_DIR}Render3DGate.ts`);
        expect(THREE_PACKAGES.test(gate)).toBe(false);
        // 對 Render3D 只能是型別 import 與動態 import
        expect(/import\s+\{[^}]*\}\s+from\s+['"]\.\/Render3D['"]/.test(gate)).toBe(false);
    });
});
