// ╔══════════════════════════════════════════════════════════════════╗
// ║  proto3d/main — M0 iPhone 試作頁（開案書 §5）                    ║
// ║  職責：把戰場、單位、光、後端、HUD 接起來；控制面板改網址旗標    ║
// ║        後重新載入；統計面板顯示量測並可一鍵複製回報。            ║
// ║  [ARCH] 這一頁不 import engine/、constants/、components/；       ║
// ║  它只回答「這條渲染路線在實機上跑不跑得動、長什麼樣」。          ║
// ╚══════════════════════════════════════════════════════════════════╝

import * as THREE from 'three';
import { createBackend, type Backend, type FrameInfo } from './backend';
import { CAMERA, DPR, LIGHT_POOL, LOOKS, STATS, STRESS, UNITS, type LookName } from './config';
import { collectDeviceCaps } from './deviceCaps';
import { readFlags, reloadWith, type Flags, type RendererKind, type UnitMaterialKind } from './flags';
import { createHud, type Hud } from './hud';
import { createLighting, type Lighting } from './lighting';
import { FrameMeter, installUploadCounter } from './stats';
import { buildTerrain, type Terrain } from './terrain';
import { createUnits, type Units } from './units';

const flags = readFlags();
const look = LOOKS[flags.look];
const uploads = installUploadCounter();
const meter = new FrameMeter();

const stage = document.getElementById('stage') as HTMLDivElement;
const panel = document.getElementById('panel') as HTMLDivElement;
const readout = document.getElementById('readout') as HTMLPreElement;
let glCanvas = mountCanvas();

/** 建一張新的 GL 畫布放在最底層（復原時舊畫布的 context 已經不能用，要換新的） */
function mountCanvas(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.className = 'proto-gl';
    stage.prepend(canvas);
    canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        contextLost++;
    });
    canvas.addEventListener('webglcontextrestored', () => {
        contextRestored++;
        uploads.noteRestore();
        meter.reset();
    });
    return canvas;
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(look.background);
// 線性霧：戰場中心之後才開始，最遠處到 look.fogFar（把 far 往後推，讓戰場邊緣剛好是那個濃度）
if (flags.fog) {
    const near = CAMERA.DISTANCE + CAMERA.FOG_START;
    scene.fog = new THREE.Fog(look.fogColor, near, near + CAMERA.FOG_RANGE / look.fogFar);
}

const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, CAMERA.NEAR, CAMERA.FAR);
const elevation = THREE.MathUtils.degToRad(flags.el);
const focus = new THREE.Vector3(flags.fx, flags.fy, flags.fz);
let zoom = THREE.MathUtils.clamp(flags.zoom, CAMERA.ZOOM_MIN, CAMERA.ZOOM_MAX);

function placeCamera(): void {
    camera.position.set(focus.x, focus.y + Math.sin(elevation) * CAMERA.DISTANCE, focus.z + Math.cos(elevation) * CAMERA.DISTANCE);
    camera.lookAt(focus);
    const aspect = stage.clientWidth / Math.max(1, stage.clientHeight);
    // 高度與寬度都要容納整個戰場：直向螢幕由寬度決定視野
    const halfH = Math.max(CAMERA.VIEW_HEIGHT / 2, CAMERA.VIEW_WIDTH / 2 / aspect) / zoom;
    camera.top = halfH;
    camera.bottom = -halfH;
    camera.left = -halfH * aspect;
    camera.right = halfH * aspect;
    camera.updateProjectionMatrix();
}

interface World {
    terrain: Terrain;
    units: Units;
    lighting: Lighting;
}

let backend: Backend | null = null;
let hud: Hud | null = null;
let world: World | null = null;
let seed = 1;
let frame = 0;
let lastInfo: FrameInfo = { calls: 0, triangles: 0 };
let coldLoadMs = 0;
let contextLost = 0;
let contextRestored = 0;
let rebuildLog: number[] = [];
/** 頁面被切到背景的次數；回到前景後第一幀的間隔不算進統計 */
let hiddenCount = 0;
let skipNextSample = false;
/** 頁面看得見時仍出現的長停頓（真的卡住）：次數與最長的一次 */
let gapCount = 0;
let gapLongestMs = 0;
let lossNote = '';

async function buildWorld(worldSeed: number): Promise<World> {
    const terrain = buildTerrain(look, worldSeed, flags.lineup || flags.turn !== '');
    const lighting = createLighting(look, flags);
    const units = await createUnits(terrain, flags, worldSeed);
    scene.add(terrain.group, lighting.group, units.group);
    return { terrain, units, lighting };
}

function disposeWorld(w: World): void {
    w.units.dispose();
    w.lighting.dispose();
    w.terrain.group.removeFromParent();
    w.terrain.dispose();
}

function resize(): void {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    backend?.setSize(w, h, Math.min(window.devicePixelRatio || 1, flags.dpr));
    hud?.resize(w, h);
    placeCamera();
}

function fmt(n: number, digits = 1): string {
    return n.toFixed(digits);
}

function reportText(full = true): string {
    const s = meter.read();
    const up = uploads.read();
    const lines = [
        `proto3d M0 | ${new Date().toISOString()}`,
        `UA: ${navigator.userAgent}`,
        `renderer: ${backend?.describe() ?? '-'} | hdr=${backend?.hdr ?? '-'}`,
        `flags: ${location.search}`,
        `canvas: ${glCanvas.width}x${glCanvas.height} (css ${stage.clientWidth}x${stage.clientHeight}, dpr ${fmt(window.devicePixelRatio || 1, 2)} cap ${flags.dpr})`,
        s
            ? `fps median ${fmt(s.medianFps)} | p95 ${fmt(s.p95Ms)} ms | 1% low ${fmt(s.low1Fps)} | max ${fmt(s.maxMs)} ms | frames ${s.frames} / ${STATS.WINDOW_S}s`
            : 'fps: (collecting)',
        s ? `cpu ms (median): anim ${fmt(s.animMs, 2)} | render submit ${fmt(s.renderMs, 2)} | hud ${fmt(s.hudMs, 2)}` : '',
        `draw calls ${lastInfo.calls} | triangles ${lastInfo.triangles}`,
        world
            ? `units ${world.units.info.count} | meshes/unit ${fmt(world.units.info.meshesPerUnit, 2)} | tris/unit ${world.units.info.trianglesPerUnit} | unmerged parts ${world.units.info.keptParts} | skinned ${world.units.info.skinned} (raw fallback ${world.units.info.rawFallback})`
            : '',
        `texture uploads from canvas/ImageBitmap: loading ${up.loading} | steady ${up.steady} (canvas ${up.steadyCanvas}) | re-upload after restore ${up.restore}`,
        `page hidden ${hiddenCount} times | gaps > ${STATS.GAP_MS} ms while visible ${gapCount}${gapCount ? ` (longest ${fmt(gapLongestMs, 0)} ms)` : ''}`,
        `cold load to first frame: ${fmt(coldLoadMs, 0)} ms`,
        `context lost ${contextLost} / restored ${contextRestored}${lossNote ? ` | ${lossNote}` : ''}`,
        rebuildLog.length ? `rebuild x${rebuildLog.length}: max ${fmt(Math.max(...rebuildLog), 0)} ms | ${rebuildLog.map((v) => fmt(v, 0)).join(', ')}` : '',
        meter.log.length ? `long run (every ${STATS.LOG_INTERVAL_S}s: t | median fps | p95 ms | 1% low | max ms):` : '',
        ...(full ? meter.log : meter.log.slice(-LOG_ON_SCREEN)).map((e) => `  ${e.atS}s | ${fmt(e.medianFps)} | ${fmt(e.p95Ms)} | ${fmt(e.low1Fps)} | ${fmt(e.maxMs, 0)}`),
    ];
    return lines.filter(Boolean).join('\n');
}

/** 畫面上只顯示長跑紀錄的最後幾筆；「複製回報」給全部 */
const LOG_ON_SCREEN = 4;

let lastTime = performance.now();
let lastRefresh = 0;
const startTime = lastTime;

function tick(now: number): void {
    requestAnimationFrame(tick);
    const dtMs = now - lastTime;
    lastTime = now;
    if (!backend || !world) return;
    const timeS = (now - startTime) / STATS.MS_PER_S;
    world.lighting.update(timeS);
    const animMs = world.units.update(Math.min(dtMs, 100) / STATS.MS_PER_S);
    if (flags.shadows && frame % flags.shadowEvery === 0) backend.setShadowNeedsUpdate(world.lighting.sun);
    const r0 = performance.now();
    lastInfo = backend.render(scene, camera);
    const renderMs = performance.now() - r0;
    const hudMs = hud ? hud.draw(world.units.anchors, camera, timeS) : 0;
    frame++;
    if (skipNextSample) {
        // 剛從背景回來：這一幀的間隔是暫停的時間，不是畫面卡住
        skipNextSample = false;
    } else if (dtMs > STATS.GAP_MS) {
        gapCount++;
        gapLongestMs = Math.max(gapLongestMs, dtMs);
    } else if (frame > 1) {
        meter.add(now, dtMs, animMs, renderMs, hudMs);
    }
    if (now - lastRefresh > STATS.REFRESH_MS) {
        lastRefresh = now;
        readout.textContent = reportText(false);
    }
}

// ── 控制面板 ───────────────────────────────────────────────────────

function addSelect<T extends string | number>(label: string, value: T, options: readonly (readonly [T, string])[], onPick: (v: T) => void): void {
    const wrap = document.createElement('label');
    wrap.textContent = label;
    const sel = document.createElement('select');
    for (const [v, text] of options) {
        const opt = document.createElement('option');
        opt.value = String(v);
        opt.textContent = text;
        opt.selected = v === value;
        sel.appendChild(opt);
    }
    sel.addEventListener('change', () => {
        const picked = options.find(([v]) => String(v) === sel.value);
        if (picked) onPick(picked[0]);
    });
    wrap.appendChild(sel);
    panel.appendChild(wrap);
}

function addToggle(label: string, value: boolean, onChange: (v: boolean) => void): void {
    const wrap = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = value;
    box.addEventListener('change', () => onChange(box.checked));
    wrap.append(box, label);
    panel.appendChild(wrap);
}

function addButton(label: string, onClick: () => void): void {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    btn.addEventListener('click', onClick);
    panel.appendChild(btn);
}

function buildPanel(f: Flags): void {
    const set = (patch: Partial<Flags>) => reloadWith(f, patch);
    addSelect<RendererKind>('渲染器', f.renderer, [['webgl', 'WebGLRenderer'], ['webgpu-gl', 'WebGPURenderer（WebGL2 後端）'], ['webgpu', 'WebGPURenderer（WebGPU 後端）']], (v) => set({ renderer: v }));
    addSelect<number>('單位', f.units, [[UNITS.COUNT_DEFAULT, `${UNITS.COUNT_DEFAULT} 隻`], [UNITS.COUNT_STRESS, `${UNITS.COUNT_STRESS} 隻`]], (v) => set({ units: v }));
    addSelect<number>('點光', f.lights, LIGHT_POOL.CHOICES.map((n) => [n, `${n} 盞`] as const), (v) => set({ lights: v }));
    addSelect<number>('DPR 上限', f.dpr, DPR.CHOICES.map((n) => [n, String(n)] as const), (v) => set({ dpr: v }));
    addSelect<LookName>('明暗', f.look, (Object.keys(LOOKS) as LookName[]).map((k) => [k, LOOKS[k].label] as const), (v) => set({ look: v }));
    addSelect<UnitMaterialKind>('單位材質', f.material, [['toon', '卡通色帶'], ['pbr', '風格化 PBR']], (v) => set({ material: v }));
    addSelect<number>('陰影更新', f.shadowEvery, [[1, '每幀'], [2, '隔幀']], (v) => set({ shadowEvery: v }));
    addToggle('陰影', f.shadows, (v) => set({ shadows: v }));
    addToggle('描邊', f.outline, (v) => set({ outline: v }));
    addToggle('泛光', f.bloom, (v) => set({ bloom: v }));
    addToggle('反鋸齒', f.aa, (v) => set({ aa: v }));
    addToggle('霧', f.fog, (v) => set({ fog: v }));
    addToggle('HUD 疊層', f.hud, (v) => set({ hud: v }));
    addToggle('合併子網格', f.merge, (v) => set({ merge: v }));
    addToggle('套皮膚', f.skin, (v) => set({ skin: v }));
    addToggle('排排站', f.lineup, (v) => set({ lineup: v }));
    addButton(`換場 ×${STRESS.REBUILDS}`, () => void stressRebuild());
    addButton('模擬 context 遺失', () => {
        const ok = backend?.simulateLoss(STRESS.RESTORE_DELAY_MS) ?? false;
        lossNote = ok ? 'loss simulated' : 'loss not supported on this backend';
    });
    addButton('重設統計', () => meter.reset());
    // 收起面板與統計，只看畫面（再按一次右上角的鈕展開）
    document.getElementById('toggle')?.addEventListener('click', () => document.body.classList.toggle('bare'));
    // 在實機上按一次，把結果存成 tools/ui-e2e/ios-profile.json，桌機的模擬就照這份裁剪（tools/ui-e2e/ios-sim.mjs）
    addButton('複製裝置能力', () => {
        const text = JSON.stringify(collectDeviceCaps(), null, 2);
        void navigator.clipboard?.writeText(text).catch(() => undefined);
        readout.textContent = `${text}
(已複製)`;
    });
    addButton('複製回報', () => {
        const text = reportText();
        void navigator.clipboard?.writeText(text).catch(() => undefined);
        readout.textContent = `${text}\n(已複製)`;
    });
}

async function stressRebuild(): Promise<void> {
    rebuildLog = [];
    for (let i = 0; i < STRESS.REBUILDS; i++) {
        const t0 = performance.now();
        if (world) disposeWorld(world);
        world = null;
        seed++;
        world = await buildWorld(seed);
        // 等新場景真的畫出第一幀（含著色器編譯）
        await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        rebuildLog.push(performance.now() - t0);
    }
    meter.reset();
}

// ── 鏡頭：拖曳平移、滾輪或兩指縮放 ─────────────────────────────────

function installCameraInput(): void {
    const pointers = new Map<number, { x: number; y: number }>();
    let pinchDist = 0;
    const worldPerPixel = () => (camera.top - camera.bottom) / Math.max(1, stage.clientHeight);
    stage.addEventListener('pointerdown', (e) => {
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener('pointermove', (e) => {
        const p = pointers.get(e.pointerId);
        if (!p) return;
        const dx = e.clientX - p.x;
        const dy = e.clientY - p.y;
        p.x = e.clientX;
        p.y = e.clientY;
        if (pointers.size === 1) {
            const k = worldPerPixel();
            focus.x -= dx * k;
            // 螢幕上下對應地面的前後：除以 sin(仰角) 還原被壓扁的那一軸
            focus.z -= (dy * k) / Math.sin(elevation);
            placeCamera();
        } else if (pointers.size === 2) {
            const [a, b] = [...pointers.values()];
            const dist = Math.hypot(a.x - b.x, a.y - b.y);
            if (pinchDist > 0) {
                zoom = THREE.MathUtils.clamp(zoom * (dist / pinchDist), CAMERA.ZOOM_MIN, CAMERA.ZOOM_MAX);
                placeCamera();
            }
            pinchDist = dist;
        }
    });
    const release = (e: PointerEvent) => {
        pointers.delete(e.pointerId);
        pinchDist = 0;
    };
    stage.addEventListener('pointerup', release);
    stage.addEventListener('pointercancel', release);
    stage.addEventListener('wheel', (e) => {
        e.preventDefault();
        zoom = THREE.MathUtils.clamp(zoom * (e.deltaY < 0 ? CAMERA.ZOOM_STEP : 1 / CAMERA.ZOOM_STEP), CAMERA.ZOOM_MIN, CAMERA.ZOOM_MAX);
        placeCamera();
    }, { passive: false });
}

// ── 復原 ───────────────────────────────────────────────────────────

/**
 * WebGPURenderer 的裝置或 context 遺失：丟掉舊後端與舊畫布，用新畫布重建後端；場景物件留著，
 * 幾何與貼圖由新的渲染器重新上傳（開案書 §4.9）。
 */
function onBackendLost(): void {
    // WebGL2 後端的遺失已經由畫布的 webglcontextlost 事件計過一次
    if (flags.renderer === 'webgpu') contextLost++;
    const dead = backend;
    backend = null;
    setTimeout(() => {
        void (async () => {
            try {
                dead?.dispose();
            } catch {
                // 已經遺失的裝置釋放時可能丟錯，不影響重建
            }
            glCanvas.remove();
            glCanvas = mountCanvas();
            try {
                uploads.noteRestore();
                backend = await createBackend(glCanvas, look, flags, onBackendLost);
                resize();
                contextRestored++;
                lossNote = 'backend rebuilt on a new canvas';
            } catch (err) {
                lossNote = `rebuild failed: ${String(err)}`;
            }
            meter.reset();
        })();
    }, STRESS.RESTORE_DELAY_MS);
}

// ── 啟動 ───────────────────────────────────────────────────────────

async function start(): Promise<void> {
    buildPanel(flags);
    installCameraInput();
    try {
        backend = await createBackend(glCanvas, look, flags, onBackendLost);
    } catch (err) {
        readout.textContent = `渲染器建立失敗（${flags.renderer}）：${String(err)}\n改用別的渲染器再試。`;
        return;
    }
    if (flags.hud) hud = createHud(stage);
    resize();
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') hiddenCount++;
        else skipNextSample = true;
    });
    world = await buildWorld(seed);
    requestAnimationFrame((t) => {
        tick(t);
        // 第一幀畫完才算載入完成；之後的貼圖上傳都算穩態
        requestAnimationFrame(() => {
            coldLoadMs = performance.now();
            uploads.markSteady();
            meter.reset();
        });
    });
}

// 桌機探針讀這個物件（tools/ui-e2e 的無頭瀏覽器）
(window as unknown as { __PROTO3D__: unknown }).__PROTO3D__ = {
    flags,
    report: reportText,
    stats: () => meter.read(),
    info: () => ({ ...lastInfo, units: world?.units.info ?? null, uploads: uploads.read(), coldLoadMs, contextLost, contextRestored, renderer: backend?.describe() ?? null }),
    stressRebuild,
    caps: collectDeviceCaps,
    simulateLoss: () => backend?.simulateLoss(STRESS.RESTORE_DELAY_MS) ?? false,
};

void start();
