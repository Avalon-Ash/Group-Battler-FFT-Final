// ╔══════════════════════════════════════════════════════════════════╗
// ║  proto3d/flags — 試作頁的網址旗標                                ║
// ║  職責：讀寫 ?r=…&units=… 這些開關；改任何一個就重新載入，        ║
// ║        讓每一組設定都是乾淨的冷啟動（量測才能互相比）。          ║
// ╚══════════════════════════════════════════════════════════════════╝

import { CAMERA, DPR, LIGHT_POOL, UNITS, type LookName } from './config';

/** webgl＝WebGLRenderer；webgpu＝WebGPURenderer 的 WebGPU 後端；webgpu-gl＝WebGPURenderer 強制 WebGL2 後端 */
export type RendererKind = 'webgl' | 'webgpu' | 'webgpu-gl';
export type UnitMaterialKind = 'toon' | 'pbr';

export interface Flags {
    renderer: RendererKind;
    units: number;
    lights: number;
    dpr: number;
    look: LookName;
    material: UnitMaterialKind;
    outline: boolean;
    shadows: boolean;
    /** 陰影每幾幀更新一次 */
    shadowEvery: number;
    bloom: boolean;
    /** 多重取樣反鋸齒（4 倍）；和泛光各自獨立，量成本時才不會混在一起 */
    aa: boolean;
    fog: boolean;
    hud: boolean;
    /** 單位子網格合併成一個（關掉可看合併省了多少） */
    merge: boolean;
    /** 用套了陣營皮膚的模型（還沒匯出的陣營職業退回原始 KayKit） */
    skin: boolean;
    /** 排排站：兩個陣營各五個職業面向鏡頭站兩排（看造型用，不是量效能用） */
    lineup: boolean;
    /** 轉一圈：只放一種單位（例 `BLUE:WARRIOR`），同一個姿勢轉四個方向站一排；空字串＝不用 */
    turn: string;
    /** 量測用：每幀畫完呼叫 gl.finish() 等顯示卡做完，幀間隔才等於真實的 GPU 時間（桌機解除幀率上限時用；只有 WebGL 路徑有效，平常不要開） */
    sync: boolean;
    /** 看造型用的鏡頭：起始縮放、焦點（世界座標）、仰角（度）。不給就是預設的等距鏡頭 */
    /** 排排站與轉一圈的起始面向（度，繞 Y 軸；45＝現役精靈的東南向） */
    yaw: number;
    zoom: number;
    fx: number;
    fy: number;
    fz: number;
    el: number;
}

const RENDERERS: readonly RendererKind[] = ['webgl', 'webgpu', 'webgpu-gl'];
const LOOK_NAMES: readonly LookName[] = ['bright', 'dusk', 'dark'];
const MATERIALS: readonly UnitMaterialKind[] = ['toon', 'pbr'];

function pick<T extends string>(value: string | null, allowed: readonly T[], fallback: T): T {
    return allowed.includes(value as T) ? (value as T) : fallback;
}

function num(value: string | null, fallback: number): number {
    const n = value === null ? NaN : Number(value);
    return Number.isFinite(n) ? n : fallback;
}

function bool(value: string | null, fallback: boolean): boolean {
    return value === null ? fallback : value !== '0';
}

export function readFlags(search: string = location.search): Flags {
    const q = new URLSearchParams(search);
    return {
        renderer: pick(q.get('r'), RENDERERS, 'webgl'),
        units: num(q.get('units'), UNITS.COUNT_DEFAULT),
        lights: num(q.get('lights'), LIGHT_POOL.DEFAULT),
        dpr: num(q.get('dpr'), DPR.DEFAULT_CAP),
        look: pick(q.get('look'), LOOK_NAMES, 'dusk'),
        material: pick(q.get('mat'), MATERIALS, 'toon'),
        outline: bool(q.get('outline'), false),
        shadows: bool(q.get('shadows'), true),
        shadowEvery: Math.max(1, num(q.get('shadowEvery'), 1)),
        bloom: bool(q.get('bloom'), true),
        aa: bool(q.get('aa'), false),
        fog: bool(q.get('fog'), true),
        hud: bool(q.get('hud'), true),
        merge: bool(q.get('merge'), true),
        skin: bool(q.get('skin'), true),
        lineup: bool(q.get('lineup'), false),
        turn: q.get('turn') ?? '',
        sync: bool(q.get('sync'), false),
        yaw: num(q.get('yaw'), UNITS.LINEUP_YAW_DEG),
        zoom: num(q.get('zoom'), 1),
        fx: num(q.get('fx'), 0),
        fy: num(q.get('fy'), CAMERA.FOCUS_Y),
        fz: num(q.get('fz'), 0),
        el: num(q.get('el'), CAMERA.ELEVATION_DEG),
    };
}

function flagsToQuery(f: Flags): string {
    const q = new URLSearchParams({
        r: f.renderer,
        units: String(f.units),
        lights: String(f.lights),
        dpr: String(f.dpr),
        look: f.look,
        mat: f.material,
        outline: f.outline ? '1' : '0',
        shadows: f.shadows ? '1' : '0',
        shadowEvery: String(f.shadowEvery),
        bloom: f.bloom ? '1' : '0',
        aa: f.aa ? '1' : '0',
        fog: f.fog ? '1' : '0',
        hud: f.hud ? '1' : '0',
        merge: f.merge ? '1' : '0',
        skin: f.skin ? '1' : '0',
        lineup: f.lineup ? '1' : '0',
        turn: f.turn,
        sync: f.sync ? '1' : '0',
        yaw: String(f.yaw),
        zoom: String(f.zoom),
        fx: String(f.fx),
        fy: String(f.fy),
        fz: String(f.fz),
        el: String(f.el),
    });
    return `?${q.toString()}`;
}

/** 改一個旗標並重新載入 */
export function reloadWith(current: Flags, patch: Partial<Flags>): void {
    location.search = flagsToQuery({ ...current, ...patch });
}
