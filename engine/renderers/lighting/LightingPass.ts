// ╔══════════════════════════════════════════════════════════╗
// ║  LightingPass — WebGL2 打光與後製通道（ADR 0029）          ║
// ║  職責：擁有「世界畫布」（Canvas 2D，透明底）與一個 WebGL2   ║
// ║        畫布。RenderPipeline 把世界畫進世界畫布，present     ║
// ║        把它和主畫布上的背景上傳成貼圖，打光、後製，再用     ║
// ║        drawImage 貼回主畫布（不透明，蓋掉原本的背景）。     ║
// ║  上游：RenderPipeline.draw（經 LightingGate 延後載入）      ║
// ║  [ARCH] 全專案唯一使用 WebGL 的目錄；只用瀏覽器 WebGL2 API。║
// ║  [ARCH] 不改任何座標：世界畫布與主畫布同尺寸、同變換，      ║
// ║         排序鍵與繪製點都不經過這裡（RenderSpec §1 尾段）。  ║
// ║  [ARCH] 位置只讀本幀的 op 與 UnitFrame（footX、floorY、     ║
// ║         hudAnchorY、transition）與障礙物精靈的錨點，不自己  ║
// ║         算高度；外觀數值只讀 constants/lighting.ts。        ║
// ║  [ARCH] 一個頁面只建一個 GL context（LightingGate 的模組    ║
// ║         單例）；context 遺失時 beginWorld 回 null，管線走   ║
// ║         原本的直接路徑。                                    ║
// ║  [ARCH] 遮罩（tag，半解析度，地塊不重畫）：                 ║
// ║   幾何遮罩＝直立物（單位、障礙物）的漸層章（離腳底的高度、  ║
// ║   是不是單位、橫向位置），由 GL 畫（GeoMaskGpu，ADR 0032）：║
// ║   tag 在 SpriteCapture 的擷取畫布上跑一次同一個 painter，    ║
// ║   取得貼圖與變換，present 一趟 instanced 畫進遮罩貼圖。      ║
// ║   特效遮罩＝遮罩串流的 r 通道（MaskStream，ADR 0034），依繪製║
// ║   順序由 GL 畫：特效、投射物、危害、光環在記錄畫布           ║
// ║   （MaskRecorder）上照原樣再跑一次，記下的貼圖進串流；貼地   ║
// ║   鋪設經 DrapeMaskSink（平面成員畫進暫存、逐格六角裁切）；   ║
// ║   直立物以 Canvas 2D 挖洞的起始狀態重跑同一個 painter，挖洞  ║
// ║   ＝串流裡的 destination-out。玩法標示遮罩仍是 Canvas 2D 畫布║
// ║   （直立物在上面挖洞）。                                    ║
// ║   同時收集點光（單位）與投影物（腳印）；活著的單位的  ║
// ║   棋座（陣營色框）進玩法標示遮罩（LIGHTING.PEDESTAL_INFO），之後畫的地塊柱  ║
// ║   在那裡把它挖掉（hidePedestalsBehind，和世界畫布的先後一致）。屍體照樣進  ║
// ║   幾何遮罩（UnitDeathPainter 的剪影，隨精靈淡出），光跟著倒  ║
// ║   下動畫熄掉（deathMotion.computeDeathFade），不當投影物。   ║
// ║   地塊 op 順帶畫的基礎疊層進玩法標示遮罩、貼地法陣進特效    ║
// ║   遮罩（串流；否則會被當成地面壓暗）。地塊 op 在幾何遮罩裡是遮擋  ║
// ║   物（GeoMaskGpu.addOccluder）：比它早畫的直立物被它蓋住的   ║
// ║   部分不算直立物（lit-shadow 12a，RenderSpec §1 尾段）。      ║
// ║  [ARCH] 仿光效零件的光（ADR 0031，PartLightSink）：drawPart  ║
// ║   在世界畫布上把柔邊加法 glow 登記成光（裝置像素），present  ║
// ║   用本幀相機變換換回世界座標；遮罩那一趟（tag 重畫同一個    ║
// ║   op）照世界那一趟登記的盞數一一對應，不重複登記。上限       ║
// ║   PART_LIGHT.MAX 和單位的光分開算。                          ║
// ║  每幀流程：幾何遮罩 → 投影物貼圖 → 點光（instance 矩形，加法，含投影） ║
// ║  → 零件的光（同一種矩形，PART_LIGHT.SHADOW_STEPS）          ║
// ║  → 著色（環境光、月光與投影、接觸暗部、邊光、單位的補光與   ║
// ║  方向主光 UNIT_KEY、自發光、背景調色）→ 泛光 → 特效餘光（泛光再抹開，留給下一幀當光源）    ║
// ║  → 合成（曝光、暗角、色調映射；特效亮部保色相，ADR 0033）。 ║
// ║  [ARCH] 通道不能用（render target 建不起來、context 遺失）  ║
// ║         時 present 把世界畫布原樣疊回主畫布；context 還原   ║
// ║         後重建資源、繼續打光。沒有主動釋放的路徑（ADR 0030）║
// ╚══════════════════════════════════════════════════════════╝

import { ISO_SCALE_Y, LIGHTING, RENDER_QUALITY, type LightingLook } from '../../../constants';
import type { HexLayout } from '../../../types';
import type { Agent } from '../../core/Agent';
import { computeDeathFade, type DeathFade } from '../../../data/units/appearance/deathMotion';
import type { UnitFrame } from '../frame/UnitFrame';
import type { UnitRenderSystem } from '../../presentation/unit';
import { SpriteManager } from '../../sprites';
import type { DrapeMaskSink, GroundDrapeLayer } from '../GroundDrape';
import { DRAPE_HEX_RADIUS } from '../DrapeHexMask';
import { HexGeometry } from '../../graphics/utils/HexGeometry';
import { GridOverlays } from '../grid/GridOverlays';
import { RenderDispatcher } from '../RenderDispatcher';
import { RenderOpType, type RenderOp } from '../RenderList';
import { setPartLightSink, type PartLightRole, type PartLightSink } from './PartLightSink';
import { SpriteCapture } from '../SpriteCapture';
import { columnShape, columnTopOf } from '../units/SilhouetteMask';
import { GeoMaskGpu, type GlProgram, type GlProgramFactory } from './GeoMaskGpu';
import { AlphaTextureCache } from './AlphaTextureCache';
import { convexPlanes, maskBlendOf, MaskRecorder, PLANE_FLOATS, type MaskRecorderStats } from './MaskRecorder';
import { HEX_PLANES, MaskChannel, MaskStream } from './MaskStream';
import {
    BLUR_FRAG, BRIGHT_FRAG, CASTER_FRAG, COMPOSITE_FRAG, FULLSCREEN_VERT, INSTANCE_VERT, lightFrag, shadeFrag,
} from './shaders';

/** 全螢幕四邊形（兩個三角形的 strip）；instance 矩形也用它 */
const QUAD = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
const QUAD_VERTS = 4;
/** 一個 instance（點光或投影物）的資料：xyz、w、rgb */
const INST_STRIDE = 7;
const INST_POS_SIZE = 4;
const INST_COL_SIZE = 3;
const FLOAT_BYTES = Float32Array.BYTES_PER_ELEMENT;
/** 地面深度相對螢幕 Y 的倍率（等距投影把地面 y 壓成 ISO_SCALE_Y 倍） */
const GROUND_PER_SCREEN_Y = 1 / ISO_SCALE_Y;

const ATTR_QUAD = 0;
const ATTR_INST_POS = 1;
const ATTR_INST_COL = 2;
/** 貼圖單元 */
const TEX_WORLD = 0;
const TEX_BACK = 1;
const TEX_LIGHT = 2;
const TEX_INFO = 4;
const TEX_GEO = 5;
const TEX_CASTER = 6;
const TEX_GLOW_LIGHT = 7;
const TEX_STREAM = 8;
/** 鋪設暫存的記錄起點（GroundDrape 自己設平面畫布像素的變換） */
const IDENTITY: DOMMatrixReadOnly = new DOMMatrix();
/** 矩形裁切的頂點數 */
const RECT_CORNERS = 4;

type Program = GlProgram;
/** LightingPass 自己的 program 用的頂點屬性（instance 矩形） */
const PASS_ATTRIBS: readonly string[] = ['aPos', 'iPos', 'iCol'];

interface Target {
    readonly tex: WebGLTexture | null;
    readonly fbo: WebGLFramebuffer | null;
    readonly w: number;
    readonly h: number;
}

type Vec3 = readonly [number, number, number];

function makeCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas2d');
    return { canvas, ctx };
}

/** 零件光 instance 暫存的 z 欄：present 換算前先記「是不是貼地零件」 */
const PART_GROUND_FLAG = 1;

/** 遮罩串流的健康數字（累計；vfx-strip 與量測工具讀）：記不下來的、來源不能上傳的都要是 0 */
export interface MaskHealth extends MaskRecorderStats {
    unsupported: number;
    /** 暫存貼圖開不了（尺寸超過 GL 上限、FBO 建不起來）的次數 */
    tempFailed: number;
    /** 特效 op 記下的貼圖數、鋪設貼了幾格：打光開著時要大於 0（掃描不是空的） */
    fxBlits: number;
    drapeTiles: number;
}

/** 診斷（量測工具讀）：零件光的累計數字；mismatch＝世界那一趟與遮罩那一趟的合格零件數不同的 op 數 */
interface PartLightStats {
    frames: number;
    lights: number;
    rejected: number;
    maxPerFrame: number;
    framesAtCap: number;
    mismatch: number;
}

export class LightingPass implements PartLightSink, GlProgramFactory, DrapeMaskSink {
    private readonly world: HTMLCanvasElement;
    private readonly worldCtx: CanvasRenderingContext2D;
    /** 玩法標示遮罩畫布（LIGHTING.MASK_SCALE 倍解析度，和世界畫布同一個相機變換）；幾何遮罩、特效遮罩由 GL 畫（geo、stream） */
    private readonly infoCtx: CanvasRenderingContext2D;
    private readonly glCanvas: HTMLCanvasElement;
    private readonly gl: WebGL2RenderingContext;
    private lost = false;
    /** 遮罩畫布的變換要不要重設（每幀第一次 tag 時照世界畫布此刻的相機變換設一次） */
    private maskStale = true;
    /** WEBGL_debug_renderer_info 的顯示卡字串；量測工具把它寫進證據 */
    public readonly gpu: string;
    /** 幾何遮罩（ADR 0032）；context 還原時重建 */
    private geo: GeoMaskGpu | null = null;
    /** 遮罩串流（ADR 0034）與它和幾何遮罩共用的來源貼圖快取；context 還原時重建。記錄畫布不用 GL，只建一次 */
    private cache: AlphaTextureCache | null = null;
    private stream: MaskStream | null = null;
    private readonly recorder = new MaskRecorder();
    private streamTex: WebGLTexture | null = null;
    /** 記錄畫布在零件光眼中是哪一種畫布：特效 op 與挖洞＝mask（同以前的遮罩畫布），鋪設成員＝null（同世界那一趟的平面畫布） */
    private recorderRole: PartLightRole | null = null;
    /** 健康數字的累計（maskHealth） */
    private streamUnsupported = 0;
    private streamTempFailed = 0;
    private fxBlits = 0;
    private drapeTiles = 0;
    /** 本幀鋪設六角的半平面（裝置像素，相對格中心）；第一次貼格時依相機變換與 layout 算 */
    private readonly hexPlanes = new Float32Array(HEX_PLANES * PLANE_FLOATS);
    private readonly hexPts = new Float64Array(HEX_PLANES * 2);
    private hexLayout: HexLayout | null = null;
    private hexOn = false;
    /** 本幀 tag 的 layout（鋪設六角用） */
    private tagLayout: HexLayout = 'FLAT';
    private readonly rectPts = new Float64Array(RECT_CORNERS * 2);
    private readonly rectPlanes = new Float32Array(RECT_CORNERS * PLANE_FLOATS);
    /** 本幀世界畫布的相機變換（tag 第一次呼叫時讀；SpriteCapture 的基準） */
    private cam: DOMMatrix = new DOMMatrix();

    private quadVao: WebGLVertexArrayObject | null = null;
    private instVao: WebGLVertexArrayObject | null = null;
    private instBuffer: WebGLBuffer | null = null;
    private readonly lightData = new Float32Array(LIGHTING.MAX_LIGHTS * INST_STRIDE);
    private lightCount = 0;
    private readonly casterData = new Float32Array(LIGHTING.MAX_CASTERS * INST_STRIDE);
    private casterCount = 0;
    /** 仿光效零件的光：drawPart 登記時是裝置像素，present 換成地面座標（ADR 0031） */
    private readonly partData = new Float32Array(Math.min(LIGHTING.PART_LIGHT.MAX, LIGHTING.MAX_CASTERS) * INST_STRIDE);
    private partCount = 0;
    /** 上一次 tag 之後世界那一趟登記成光的盞數；tag 一開頭交給 maskQuota，遮罩重畫同一個 op 時照順序消耗 */
    private partSinceTag = 0;
    private maskQuota = 0;
    /** 診斷：這個 op 世界那一趟、遮罩那一趟各有幾個合格零件（含排不進上限的）；opRedrawn＝這個 op 會照原樣重畫進遮罩 */
    private partWorldCalls = 0;
    private opWorldCalls = 0;
    private partMaskCalls = 0;
    private opRedrawn = false;
    private partRejectedFrame = 0;
    public readonly partStats: PartLightStats = { frames: 0, lights: 0, rejected: 0, maxPerFrame: 0, framesAtCap: 0, mismatch: 0 };
    private worldTex: WebGLTexture | null = null;
    private backTex: WebGLTexture | null = null;
    /** 本幀 GL 畫好的幾何遮罩（GeoMaskGpu.render 的結果） */
    private geoTex: WebGLTexture | null = null;
    private infoTex: WebGLTexture | null = null;
    private pCaster: Program | null = null;
    private pLight: Program | null = null;
    private pPartLight: Program | null = null;
    private pShade: Program | null = null;
    private pBright: Program | null = null;
    private pBlur: Program | null = null;
    private pComposite: Program | null = null;
    private tCaster: Target | null = null;
    private tLight: Target | null = null;
    private tHdr: Target | null = null;
    private tBloomA: Target | null = null;
    private tBloomB: Target | null = null;
    /** 特效餘光（GLOW_LIGHT）：A 留到下一幀給著色讀，B 是模糊的暫存 */
    private tGlowA: Target | null = null;
    private tGlowB: Target | null = null;
    /** 屍體光的暫存（corpseLight，每幀不配置） */
    private readonly fade: DeathFade = { fall: 0, alpha: 1, sink: 0 };
    /** 地塊柱頂面中心的暫存（tag 的遮擋物，每幀不配置） */
    private readonly columnTop = { x: 0, y: 0 };
    /** 本幀已畫進玩法標示遮罩的棋座矩形（x0, y0, x1, y1 一組；hidePedestalsBehind 讀，beginWorld 清空） */
    private pedestalRects: number[] = [];
    private pedestalCount = 0;
    private readonly pedRect = { x0: 0, y0: 0, x1: 0, y1: 0 };
    /** 地塊柱外形（columnShape）的外框，依 layout 快取 */
    private colBoundsLayout: HexLayout | null = null;
    private readonly colBounds = { x0: 0, y0: 0, x1: 0, y1: 0 };
    /** 群系外觀（BASE 疊上 BIOME 覆寫）；每個群系合併一次 */
    private readonly looks = new Map<string, LightingLook>();

    /** 拿不到 WebGL2 或需要的擴充時丟出錯誤，由 LightingGate 記成不支援 */
    constructor() {
        const world = makeCanvas();
        this.world = world.canvas;
        this.worldCtx = world.ctx;
        this.infoCtx = makeCanvas().ctx;
        this.glCanvas = document.createElement('canvas');
        // failIfMajorPerformanceCaveat：只有軟體算圖（沒有顯示卡加速）可用時不建 context，走原本的 Canvas 2D 路徑；
        // 軟體 WebGL 跑全螢幕打光會把幀率拖到個位數
        const gl = this.glCanvas.getContext('webgl2', {
            alpha: false, antialias: false, depth: false, stencil: false, failIfMajorPerformanceCaveat: true,
        });
        if (!gl) throw new Error('webgl2');
        this.gl = gl;
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        this.gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : 'unknown';
        this.glCanvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
        this.glCanvas.addEventListener('webglcontextrestored', () => { this.createResources(); this.lost = false; });
        this.createResources();
        setPartLightSink(this);
    }

    public roleOf(canvas: HTMLCanvasElement): PartLightRole | null {
        if (canvas === this.world) return 'world';
        if (canvas === this.infoCtx.canvas) return 'mask';
        if (canvas === this.recorder.canvas) return this.recorderRole;
        return null;
    }

    public addPartLight(devX: number, devY: number, devRadius: number, ground: boolean, color: readonly [number, number, number], strength: number): number {
        const P = LIGHTING.PART_LIGHT;
        this.partWorldCalls++;
        // 上限每次讀現值（量測與對照板會在頁面裡改 MAX），夾在緩衝容量內
        if (this.partCount >= Math.min(P.MAX, this.partData.length / INST_STRIDE)) {
            this.partRejectedFrame++;
            return -1;
        }
        this.pushInstance(this.partData, this.partCount++, devX, devY, ground ? PART_GROUND_FLAG : 0, devRadius, color, strength * P.INTENSITY);
        this.partSinceTag++;
        return P.CORE_SCALE;
    }

    public takeMaskLight(): number {
        this.partMaskCalls++;
        if (this.maskQuota <= 0) return -1;
        this.maskQuota--;
        return LIGHTING.PART_LIGHT.CORE_SCALE;
    }

    /** 上一個 op 若照原樣重畫進遮罩，兩趟的合格零件數要相同（不同就是遮罩對不上，記進 partStats.mismatch） */
    private checkPartRedraw(): void {
        if (this.opRedrawn && this.partMaskCalls !== this.opWorldCalls) this.partStats.mismatch++;
        this.opRedrawn = false;
    }

    private compile(type: number, src: string): WebGLShader {
        const gl = this.gl;
        const s = gl.createShader(type);
        if (!s) throw new Error('shader');
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
        return s;
    }

    /** attribs[i] 綁在頂點屬性位置 i（預設是這個檔的 instance 矩形：aPos、iPos、iCol） */
    public program(vert: string, frag: string, attribs: readonly string[] = PASS_ATTRIBS): Program {
        const gl = this.gl;
        const id = gl.createProgram();
        if (!id) throw new Error('program');
        gl.attachShader(id, this.compile(gl.VERTEX_SHADER, vert));
        gl.attachShader(id, this.compile(gl.FRAGMENT_SHADER, frag));
        attribs.forEach((name, i) => gl.bindAttribLocation(id, i, name));
        gl.linkProgram(id);
        if (!gl.getProgramParameter(id, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(id) ?? 'link');
        return { id, uniforms: new Map() };
    }

    public loc(p: Program, name: string): WebGLUniformLocation | null {
        let l = p.uniforms.get(name);
        if (l === undefined) {
            l = this.gl.getUniformLocation(p.id, name);
            p.uniforms.set(name, l);
        }
        return l;
    }

    private f1(p: Program, name: string, v: number): void {
        this.gl.uniform1f(this.loc(p, name), v);
    }

    private f3(p: Program, name: string, v: Vec3, k: number): void {
        this.gl.uniform3f(this.loc(p, name), v[0] * k, v[1] * k, v[2] * k);
    }

    /** 8 位元貼圖（Canvas 2D 畫布的上傳目的地） */
    private canvasTexture(filter: number): WebGLTexture | null {
        const gl = this.gl;
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return t;
    }

    private upload(tex: WebGLTexture | null, source: HTMLCanvasElement): void {
        const gl = this.gl;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    }

    /** 線性 HDR 的 render target；尺寸沒變就沿用 */
    private target(prev: Target | null, w: number, h: number): Target {
        if (prev && prev.w === w && prev.h === h) return prev;
        const gl = this.gl;
        if (prev) { gl.deleteTexture(prev.tex); gl.deleteFramebuffer(prev.fbo); }
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        const fbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        // 驅動不接受這個格式當 render target：整個通道停用，之後每幀走原本的直接路徑
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) this.lost = true;
        return { tex, fbo, w, h };
    }

    /** 建立（或 context 還原後重建）所有 GL 資源；render target 在 present 依畫布尺寸建立 */
    private createResources(): void {
        const gl = this.gl;
        // HDR 中間貼圖（RGBA16F）要能當 render target。擴充在 context 還原後會失效，所以每次重建都重新啟用；
        // 少了這一步，還原後 render target 建不起來，通道會永久停用（2026-11-28 用 WEBGL_lose_context 實測到）
        if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('EXT_color_buffer_float');
        this.tCaster = this.tLight = this.tHdr = this.tBloomA = this.tBloomB = this.tGlowA = this.tGlowB = null;

        const quad = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, quad);
        gl.bufferData(gl.ARRAY_BUFFER, QUAD, gl.STATIC_DRAW);

        this.quadVao = gl.createVertexArray();
        gl.bindVertexArray(this.quadVao);
        gl.enableVertexAttribArray(ATTR_QUAD);
        gl.vertexAttribPointer(ATTR_QUAD, 2, gl.FLOAT, false, 0, 0);

        this.instVao = gl.createVertexArray();
        gl.bindVertexArray(this.instVao);
        gl.enableVertexAttribArray(ATTR_QUAD);
        gl.vertexAttribPointer(ATTR_QUAD, 2, gl.FLOAT, false, 0, 0);
        this.instBuffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, Math.max(this.lightData.byteLength, this.casterData.byteLength, this.partData.byteLength), gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(ATTR_INST_POS);
        gl.vertexAttribPointer(ATTR_INST_POS, INST_POS_SIZE, gl.FLOAT, false, INST_STRIDE * FLOAT_BYTES, 0);
        gl.vertexAttribDivisor(ATTR_INST_POS, 1);
        gl.enableVertexAttribArray(ATTR_INST_COL);
        gl.vertexAttribPointer(ATTR_INST_COL, INST_COL_SIZE, gl.FLOAT, false, INST_STRIDE * FLOAT_BYTES, INST_POS_SIZE * FLOAT_BYTES);
        gl.vertexAttribDivisor(ATTR_INST_COL, 1);
        gl.bindVertexArray(null);

        gl.disable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.clearColor(0, 0, 0, 0);
        // Canvas 2D 的像素本來就是預乘 alpha：照原樣上傳，著色器自己解乘
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

        this.worldTex = this.canvasTexture(gl.NEAREST);
        this.backTex = this.canvasTexture(gl.NEAREST);
        this.infoTex = this.canvasTexture(gl.LINEAR);
        const steps = LIGHTING.SHADOW.STEPS;
        this.pCaster = this.program(INSTANCE_VERT, CASTER_FRAG);
        this.pLight = this.program(INSTANCE_VERT, lightFrag(steps));
        this.pPartLight = this.program(INSTANCE_VERT, lightFrag(LIGHTING.PART_LIGHT.SHADOW_STEPS));
        this.pShade = this.program(FULLSCREEN_VERT, shadeFrag(steps));
        this.pBright = this.program(FULLSCREEN_VERT, BRIGHT_FRAG);
        this.pBlur = this.program(FULLSCREEN_VERT, BLUR_FRAG);
        this.pComposite = this.program(FULLSCREEN_VERT, COMPOSITE_FRAG);
        // 舊的圖集貼圖跟著遺失的 context 失效：整個重建
        this.cache = new AlphaTextureCache(gl);
        this.geo = new GeoMaskGpu(gl, this, quad, this.cache);
        this.stream = new MaskStream(gl, this, quad, this.cache);
    }

    private lookFor(biome: string): LightingLook {
        let look = this.looks.get(biome);
        if (!look) {
            look = { ...LIGHTING.BASE, ...LIGHTING.BIOME[biome] };
            this.looks.set(biome, look);
        }
        return look;
    }

    /**
     * 開始一幀的世界繪製：回傳世界畫布的 context（已清空、已套 dpr 縮放、取樣品質同主畫布）。
     * context 遺失時回 null，呼叫端改畫主畫布。
     */
    public beginWorld(pW: number, pH: number, dpr: number): CanvasRenderingContext2D | null {
        if (this.lost) return null;
        const { world, worldCtx: ctx } = this;
        if (world.width !== pW || world.height !== pH) {
            world.width = pW;
            world.height = pH;
        } else {
            ctx.resetTransform();
            ctx.clearRect(0, 0, pW, pH);
        }
        // 畫布改尺寸會重設 context 狀態，所以和主畫布一樣每幀設定
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = RENDER_QUALITY.IMAGE_SMOOTHING;
        ctx.scale(dpr, dpr);

        const mW = Math.max(1, Math.round(pW * LIGHTING.MASK_SCALE)), mH = Math.max(1, Math.round(pH * LIGHTING.MASK_SCALE));
        const info = this.infoCtx, mask = info.canvas;
        if (mask.width !== mW || mask.height !== mH) { mask.width = mW; mask.height = mH; }
        info.resetTransform();
        info.clearRect(0, 0, mW, mH);
        this.maskStale = true;
        this.hexLayout = null;
        this.hexOn = false;
        this.pedestalCount = 0;
        this.lightCount = 0;
        this.casterCount = 0;
        this.partCount = this.partSinceTag = this.maskQuota = 0;
        this.partWorldCalls = this.opWorldCalls = this.partMaskCalls = this.partRejectedFrame = 0;
        this.opRedrawn = false;
        this.cache?.begin();
        this.geo?.begin();
        this.stream?.begin();
        return ctx;
    }

    private pushInstance(data: Float32Array, n: number, x: number, y: number, z: number, w: number, col: Vec3 | null, k: number): void {
        let i = n * INST_STRIDE;
        data[i++] = x; data[i++] = y; data[i++] = z; data[i++] = w;
        data[i++] = col ? col[0] * k : 0; data[i++] = col ? col[1] * k : 0; data[i] = col ? col[2] * k : 0;
    }

    /** 投影物：腳底在地面座標的位置、腳印半徑（由精靈寬推）、高度 */
    private pushCaster(footX: number, footScreenY: number, spriteWidth: number, height: number): void {
        if (this.casterCount >= LIGHTING.MAX_CASTERS) return;
        const R = LIGHTING.SHADOW.CASTER_RADIUS;
        const radius = Math.min(R.MAX, Math.max(R.MIN, spriteWidth * R.RATIO));
        this.pushInstance(this.casterData, this.casterCount++, footX, footScreenY * GROUND_PER_SCREEN_Y, height, radius, null, 0);
    }

    /** 記下本幀畫進玩法標示遮罩的一個棋座矩形 */
    private pushPedestal(r: { x0: number; y0: number; x1: number; y1: number }): void {
        const i = this.pedestalCount++ * 4, a = this.pedestalRects;
        a[i] = r.x0; a[i + 1] = r.y0; a[i + 2] = r.x1; a[i + 3] = r.y1;
    }

    /**
     * 地塊柱（頂面中心 cx, cy）比本幀已畫的棋座晚畫：世界畫布裡它蓋在棋座上，玩法標示遮罩卻不受地塊擋，
     * 不挖的話棋座的形狀會透出前方較高的地塊（照原色、不打光）。在玩法標示遮罩挖掉這根柱子（columnShape，
     * 和幾何遮罩的遮擋物同一個外形），只限和它重疊的棋座矩形內，矩形外的玩法標示不動。
     */
    private hidePedestalsBehind(cx: number, cy: number, layout: HexLayout): void {
        const shape = columnShape(layout);
        const b = this.colBounds;
        if (this.colBoundsLayout !== layout) {
            b.x0 = Math.min(...shape.map(p => p.x)); b.x1 = Math.max(...shape.map(p => p.x));
            b.y0 = Math.min(...shape.map(p => p.y)); b.y1 = Math.max(...shape.map(p => p.y));
            this.colBoundsLayout = layout;
        }
        const r = this.pedestalRects, ctx = this.infoCtx;
        for (let i = 0; i < this.pedestalCount * 4; i += 4) {
            if (r[i + 2] <= cx + b.x0 || r[i] >= cx + b.x1 || r[i + 3] <= cy + b.y0 || r[i + 1] >= cy + b.y1) continue;
            ctx.save();
            ctx.beginPath();
            ctx.rect(r[i], r[i + 1], r[i + 2] - r[i], r[i + 3] - r[i + 1]);
            ctx.clip();
            ctx.globalCompositeOperation = 'destination-out';
            ctx.beginPath();
            ctx.moveTo(cx + shape[0].x, cy + shape[0].y);
            for (let k = 1; k < shape.length; k++) ctx.lineTo(cx + shape[k].x, cy + shape[k].y);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        }
    }

    /**
     * RenderPipeline 每畫完一個 op 呼叫一次：把「這個 op 是哪一類」另外記在遮罩畫布上，並收集光源與投影物。
     * - 單位 → 幾何遮罩（剪影 drawSilhouette 在 SpriteCapture 擷取畫布上跑一次，貼圖交給 GeoMaskGpu，覆蓋率 GEO.UNIT_COVERAGE）
     *   ＋一盞點光＋一個投影物；棋座（陣營色框，drawPedestal）以 PEDESTAL_INFO 的權重進玩法標示遮罩；
     *   並從特效、玩法標示遮罩挖掉自己的身體（比它早畫的特效被它擋住）。
     * - 屍體 → 同上（剪影 drawCorpseSilhouette），光乘上 corpseLight，沒有投影物。
     * - 障礙物 → 幾何遮罩（同上，RenderDispatcher.dispatch）＋一個投影物；並從特效、玩法標示遮罩挖掉自己。
     * - 特效、投射物、施法圈、危害（熔岩、毒沼）→ 特效遮罩：照原樣再分發一次。
     * - 射程、預警、縮圈格（OVERLAY）→ 玩法標示遮罩：照原樣再分發一次。
     * - 地塊本體不重畫（最多、最貴），只在幾何遮罩記一個遮擋物（地塊柱，RenderSpec §13 的外形）：比它早畫的直立物
     *   被它蓋住的部分不進幾何遮罩（以前那裡會被當成直立物打光，岩柱、冰晶腳下出現方塊暗影，lit-shadow 12a）。
     *   掉落中的地塊（op.z < 0）在淡出，不當遮擋物。特效、玩法標示遮罩的挖洞仍不受地塊擋（開案書 §6）；
     *   例外是棋座：之後畫的地塊柱在世界畫布裡蓋住它，所以也從玩法標示遮罩挖掉它（hidePedestalsBehind，限棋座矩形內）。
     *   地塊 op 順帶畫的兩樣要進遮罩，否則會被當成地面壓暗：基礎疊層（狀態底色、區域、地塊光）→ 玩法標示遮罩；
     *   貼地鋪設特效（法陣）→ 特效遮罩。繪製點和 RenderDispatcher 用同一個 snap。
     */
    public tag(op: RenderOp, layout: HexLayout, t: number, units: UnitRenderSystem, drape: GroundDrapeLayer): void {
        // 零件光的交接在所有提早 return 之前：這個 op 世界那一趟登記的盞數，只給這個 op 的遮罩重畫用
        this.checkPartRedraw();
        this.maskQuota = this.partSinceTag;
        this.partSinceTag = 0;
        this.opWorldCalls = this.partWorldCalls;
        this.partWorldCalls = this.partMaskCalls = 0;
        const type = op.type;
        this.geo?.nextOp();
        if (this.maskStale) {
            this.maskStale = false;
            const m = this.cam = this.worldCtx.getTransform();
            const k = LIGHTING.MASK_SCALE;
            this.infoCtx.setTransform(m.a * k, m.b * k, m.c * k, m.d * k, m.e * k, m.f * k);
        }
        if (type === RenderOpType.TERRAIN) {
            const snapX = RenderDispatcher.snap(op.tx, 0), snapY = RenderDispatcher.snap(op.ty, 1);
            if (op.z >= 0) {
                const top = columnTopOf(op, this.columnTop);
                this.geo?.addOccluder(top.x, top.y, layout);
                if (this.pedestalCount > 0) this.hidePedestalsBehind(top.x, top.y, layout);
            }
            if (op.oStatus || op.oDanger || op.oHasUnit || (op.oLightCol && op.oLightInt > 0)) {
                GridOverlays.drawOverlays(this.infoCtx, snapX, snapY, op.th, op.tsize, op.oStatus, op.oDanger, op.oLightCol, op.oLightInt,
                    false, '', false, false, false, op.oHasUnit, op.tq, op.tr, op.time, layout);
            }
            this.tagLayout = layout;
            drape.maskOnTile(this, op, snapX, snapY, layout, t);
            return;
        }
        const G = LIGHTING.GEO;
        if (type === RenderOpType.UNIT || type === RenderOpType.CORPSE) {
            const f = op.unitFrame;
            if (!f) return;
            // 屍體照樣是直立物（剪影隨精靈淡出，不透明度在擷取時就含在內），腳下的光跟著死亡動畫減弱
            const life = f.isCorpse ? this.corpseLight(f.agent) : 1;
            const height = f.floorY - f.hudAnchorY;
            const halfW = height * G.UNIT_HALF_WIDTH;
            const x0 = f.footX - halfW, y0 = f.floorY - G.MAX_HEIGHT;
            this.unitShape(SpriteCapture.begin(this.cam), f, t, layout, units);
            this.addCaptured(SpriteCapture.end(), x0, y0, halfW * 2, true, G.UNIT_COVERAGE);
            // 棋座（陣營色框）進玩法標示遮罩：權重 PEDESTAL_INFO（遮罩會再乘 INFO_COVERAGE，這裡先除掉）；身體接著把它挖掉
            if (LIGHTING.PEDESTAL_INFO > 0 && !f.isCorpse) {
                this.infoCtx.globalAlpha = Math.min(1, LIGHTING.PEDESTAL_INFO / LIGHTING.INFO_COVERAGE);
                if (units.drawPedestal(this.infoCtx, f, layout)) this.pushPedestal(units.pedestalRect(f, this.pedRect));
                this.infoCtx.globalAlpha = 1;
            }
            this.unitShape(this.record(this.cam, G.UNIT_COVERAGE, 'destination-out', 'mask'), f, t, layout, units);
            this.flushRecorded();
            const info = this.infoCtx;
            info.globalCompositeOperation = 'destination-out';
            info.globalAlpha = G.UNIT_COVERAGE;
            this.unitShape(info, f, t, layout, units);
            info.globalAlpha = 1;
            info.globalCompositeOperation = 'source-over';

            // 屍體倒在地上，不當投影物
            if (!f.isCorpse) this.pushCaster(f.footX, f.floorY, halfW * 2, height);
            if (life > 0 && this.lightCount < LIGHTING.MAX_LIGHTS) {
                const U = LIGHTING.UNIT_LIGHT;
                this.pushInstance(this.lightData, this.lightCount++,
                    f.footX, (f.floorY + f.transition) * GROUND_PER_SCREEN_Y + U.FRONT, U.HEIGHT + f.agent.physics.z, U.RANGE,
                    U.COLOR[f.agent.team] ?? U.FALLBACK, U.INTENSITY * life);
            }
        } else if (type === RenderOpType.OBSTACLE) {
            const ob = SpriteManager.getObstacleSprite(op.ttype, layout, op.tq, op.tr, t);
            const halfW = Math.max(ob.anchorX, ob.width - ob.anchorX);
            const x0 = op.tx - halfW, y0 = op.ty - G.MAX_HEIGHT;
            RenderDispatcher.dispatch(SpriteCapture.begin(this.cam), op, layout, t, units);
            this.addCaptured(SpriteCapture.end(), x0, y0, halfW * 2, false, 1);
            RenderDispatcher.dispatch(this.record(this.cam, 1, 'destination-out', 'mask'), op, layout, t, units);
            this.flushRecorded();
            this.infoCtx.globalCompositeOperation = 'destination-out';
            RenderDispatcher.dispatch(this.infoCtx, op, layout, t, units);
            this.infoCtx.globalCompositeOperation = 'source-over';
            this.pushCaster(op.tx, op.ty, ob.width, Math.min(G.MAX_HEIGHT, ob.anchorY));
        } else {
            this.opRedrawn = true;
            if (type === RenderOpType.OVERLAY) RenderDispatcher.dispatch(this.infoCtx, op, layout, t, units);
            else {
                RenderDispatcher.dispatch(this.record(this.cam, 1, 'source-over', 'mask'), op, layout, t, units);
                this.fxBlits += this.flushRecorded();
            }
        }
    }

    /** 單位的形狀（活著＝drawSilhouette；屍體＝drawCorpseSilhouette，同一個死亡 painter） */
    private unitShape(ctx: CanvasRenderingContext2D, f: UnitFrame, t: number, layout: HexLayout, units: UnitRenderSystem): void {
        if (f.isCorpse) units.drawCorpseSilhouette(ctx, f, t);
        else units.drawSilhouette(ctx, f, t, layout);
    }

    /**
     * 屍體腳下的光還剩多少（0～1）：跟著倒下動畫熄掉（computeDeathFade.fall，和精靈同一個出處）。
     * 不跟精靈淡出（alpha）：那要到死後約 4.3 秒才開始，屍體會頂著和活人一樣亮的光池躺著，分不出誰還活著（WORKLOG §2 DZ 4a 對照板）。
     */
    private corpseLight(agent: Agent): number {
        return 1 - computeDeathFade(agent.deathTimer, agent.DEATH_ANIM_DURATION, this.fade).fall;
    }

    /** 開始在記錄畫布上記一個 painter（起始狀態：變換 base、不透明度、混合；role＝零件光把它當哪一種畫布） */
    private record(base: DOMMatrixReadOnly, alpha: number, blend: GlobalCompositeOperation, role: PartLightRole | null): CanvasRenderingContext2D {
        this.recorderRole = role;
        return this.recorder.begin(base, alpha, blend);
    }

    /**
     * 記錄畫布剛記下的交給遮罩串流（開著暫存時進暫存），回記了幾筆。全部進特效通道：挖洞（直立物以 destination-out 起始）
     * 與照原樣疊上去的（特效本身、障礙物的加法疊層）都照 Canvas 2D 特效遮罩上的結果。
     */
    private flushRecorded(): number {
        const n = this.recorder.end();
        this.recorderRole = null;
        this.stream?.addRecorded(this.recorder, n, MaskChannel.FX, MaskChannel.FX);
        return n;
    }

    /** 累計的健康數字（vfx-strip、量測工具讀） */
    public maskHealth(): MaskHealth {
        return { ...this.recorder.stats, unsupported: this.streamUnsupported, tempFailed: this.streamTempFailed, fxBlits: this.fxBlits, drapeTiles: this.drapeTiles };
    }

    // ── DrapeMaskSink（GroundDrape.maskOnTile，特效遮罩那一趟的貼地鋪設） ──

    public hasPlane(key: object): boolean {
        return this.stream?.hasTemp(key) ?? false;
    }

    public beginPlane(key: object, w: number, h: number): CanvasRenderingContext2D | null {
        if (!this.stream?.beginTemp(key, w, h)) return null;
        return this.record(IDENTITY, 1, 'source-over', null);
    }

    public endPlane(): void {
        this.flushRecorded();
        this.stream?.endTemp();
    }

    public tile(key: object, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number,
        blend: GlobalCompositeOperation, hx: number, hy: number, rx: number, ry: number, rw: number, rh: number): void {
        const stream = this.stream;
        if (!stream) return;
        const kind = maskBlendOf(blend);
        if (kind === null) { this.recorder.stats.badBlend++; return; }
        if (this.hexLayout !== this.tagLayout) this.buildHex(this.tagLayout);
        if (!this.hexOn) { this.recorder.stats.badClip++; return; }
        let clip: Float32Array | null = null, clipCount = 0;
        if (rw > 0) {
            const m = this.cam, p = this.rectPts;
            for (let i = 0; i < RECT_CORNERS; i++) {
                // 角的順序：左上、右上、右下、左下
                const x = i === 1 || i === 2 ? rx + rw : rx, y = i >= 2 ? ry + rh : ry;
                p[i * 2] = m.a * x + m.c * y + m.e;
                p[i * 2 + 1] = m.b * x + m.d * y + m.f;
            }
            clipCount = convexPlanes(p, RECT_CORNERS, this.rectPlanes, 0);
            // 退化的矩形（高 0）在 Canvas 2D 是空的裁切：什麼都不畫
            if (clipCount <= 0) return;
            clip = this.rectPlanes;
        }
        stream.addTemp(key, sx, sy, sw, sh, dx, dy, dw, dh, this.cam, kind, MaskChannel.FX, hx, hy, clip, clipCount);
        this.drapeTiles++;
    }

    /** 本幀鋪設六角的半平面：DRAPE_HEX_RADIUS 的六角（和三色層烘遮罩同一個形狀）經相機變換的線性部分 */
    private buildHex(layout: HexLayout): void {
        this.hexLayout = layout;
        const m = this.cam;
        const verts = HexGeometry.getVertices(DRAPE_HEX_RADIUS, true, layout);
        const pts = this.hexPts;
        this.hexOn = verts.length === HEX_PLANES;
        if (!this.hexOn) return;
        verts.forEach((v, i) => { pts[i * 2] = m.a * v.x + m.c * v.y; pts[i * 2 + 1] = m.b * v.x + m.d * v.y; });
        this.hexOn = convexPlanes(pts, HEX_PLANES, this.hexPlanes, 0) === HEX_PLANES;
    }

    /** SpriteCapture 剛擷取到的 n 張貼圖交給 GL 幾何遮罩（章的世界矩形 x0, y0, w） */
    private addCaptured(n: number, x0: number, y0: number, w: number, isUnit: boolean, coverage: number): void {
        const geo = this.geo;
        if (!geo) return;
        for (let i = 0; i < n; i++) {
            const b = SpriteCapture.at(i);
            geo.add(b, SpriteCapture.isWhole(b), x0, y0, w, isUnit, coverage);
        }
    }

    /**
     * 零件光從裝置像素換成地面座標（和 shaders.ts 檔頭同一套換算）：w＝(px − 平移) ÷ 縮放；
     * 空中零件的畫點往下 HEIGHT_AIR 當腳底，貼地零件的畫點就是腳底；範圍＝畫出來的半徑 × RANGE_PER_RADIUS。
     * 順便結算這一幀的診斷數字。
     */
    private finishPartLights(cam: DOMMatrix): void {
        this.checkPartRedraw();
        const P = LIGHTING.PART_LIGHT, d = this.partData, st = this.partStats;
        for (let i = 0; i < this.partCount; i++) {
            const o = i * INST_STRIDE;
            const ground = d[o + 2] === PART_GROUND_FLAG;
            const z = ground ? P.HEIGHT_GROUND : P.HEIGHT_AIR;
            const wy = (d[o + 1] - cam.f) / cam.d;
            d[o] = (d[o] - cam.e) / cam.a;
            d[o + 1] = (wy + (ground ? 0 : z)) * GROUND_PER_SCREEN_Y;
            d[o + 2] = z;
            d[o + 3] = d[o + 3] / cam.a * P.RANGE_PER_RADIUS;
        }
        st.frames++;
        st.lights += this.partCount;
        st.rejected += this.partRejectedFrame;
        st.maxPerFrame = Math.max(st.maxPerFrame, this.partCount);
        if (this.partRejectedFrame > 0) st.framesAtCap++;
    }

    private bindTexture(p: Program, unit: number, name: string, tex: WebGLTexture | null): void {
        const gl = this.gl;
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform1i(this.loc(p, name), unit);
    }

    /** 像素 → 世界的換算（k＝這個 render target 相對主畫布的解析度） */
    private viewUniforms(p: Program, cam: DOMMatrix, w: number, h: number, k: number): void {
        const gl = this.gl;
        gl.uniform2f(this.loc(p, 'uRes'), w, h);
        gl.uniform2f(this.loc(p, 'uOrigin'), cam.e * k, cam.f * k);
        this.f1(p, 'uScale', cam.a * k);
        this.f1(p, 'uGroundPerY', GROUND_PER_SCREEN_Y);
    }

    /** shaders.ts surfaceChunk 的 uniform：幾何遮罩、投影物貼圖、投影參數 */
    private surfaceUniforms(p: Program, cam: DOMMatrix, w: number, h: number): void {
        const S = LIGHTING.SHADOW;
        this.viewUniforms(p, cam, w, h, 1);
        this.bindTexture(p, TEX_GEO, 'tGeo', this.geoTex);
        this.bindTexture(p, TEX_CASTER, 'tCaster', this.tCaster ? this.tCaster.tex : null);
        this.f1(p, 'uMaxH', LIGHTING.GEO.MAX_HEIGHT);
        this.f1(p, 'uBevel', LIGHTING.GEO.BEVEL);
        this.f1(p, 'uShadowStrength', S.STRENGTH);
        this.f1(p, 'uShadowSoft', S.SOFT);
        this.f1(p, 'uSkipGround', S.SKIP_GROUND);
        this.f1(p, 'uSkipUpright', S.SKIP_UPRIGHT);
    }

    private drawInstances(data: Float32Array, count: number): void {
        const gl = this.gl;
        gl.bindVertexArray(this.instVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * INST_STRIDE);
        gl.enable(gl.BLEND);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, QUAD_VERTS, count);
        gl.disable(gl.BLEND);
        gl.bindVertexArray(this.quadVao);
    }

    private drawTo(t: Target | null, w: number, h: number): void {
        const gl = this.gl;
        gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null);
        gl.viewport(0, 0, w, h);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, QUAD_VERTS);
    }

    /** 這一幀的世界已經畫在世界畫布上、通道卻不能用（context 遺失、render target 建不起來）：不打光，原樣疊回主畫布 */
    private blitUnlit(main: CanvasRenderingContext2D): void {
        main.save();
        main.resetTransform();
        main.drawImage(this.world, 0, 0);
        main.restore();
    }

    /**
     * 世界畫完後、世界畫布的相機變換還沒 restore 時呼叫（要讀這個變換把像素換回世界座標）。
     * main＝主畫布（此時只有背景）；biome＝SceneTheme.textureType。
     */
    public present(main: CanvasRenderingContext2D, biome: string): void {
        const { gl, glCanvas, world } = this;
        const { pCaster, pLight, pPartLight, pShade, pBright, pBlur, pComposite } = this;
        const pW = world.width, pH = world.height;
        if (this.lost || !pCaster || !pLight || !pPartLight || !pShade || !pBright || !pBlur || !pComposite) { this.blitUnlit(main); return; }
        if (glCanvas.width !== pW || glCanvas.height !== pH) {
            glCanvas.width = pW;
            glCanvas.height = pH;
        }
        const B = LIGHTING.BLOOM, S = LIGHTING.SHADOW;
        const bW = Math.max(1, Math.floor(pW / B.DOWNSCALE)), bH = Math.max(1, Math.floor(pH / B.DOWNSCALE));
        const cW = Math.max(1, Math.round(pW * S.CASTER_SCALE)), cH = Math.max(1, Math.round(pH * S.CASTER_SCALE));
        const tCaster = this.tCaster = this.target(this.tCaster, cW, cH);
        const tLight = this.tLight = this.target(this.tLight, pW, pH);
        const tHdr = this.tHdr = this.target(this.tHdr, pW, pH);
        const tBloomA = this.tBloomA = this.target(this.tBloomA, bW, bH);
        const tBloomB = this.tBloomB = this.target(this.tBloomB, bW, bH);
        const GL = LIGHTING.GLOW_LIGHT;
        const gW = Math.max(1, Math.floor(pW / GL.DOWNSCALE)), gH = Math.max(1, Math.floor(pH / GL.DOWNSCALE));
        const tGlowA = this.tGlowA = this.target(this.tGlowA, gW, gH);
        const tGlowB = this.tGlowB = this.target(this.tGlowB, gW, gH);

        if (this.lost) { this.blitUnlit(main); return; }

        const cam = this.worldCtx.getTransform();
        const look = this.lookFor(biome);
        this.finishPartLights(cam);

        // 0. 幾何遮罩：直立物的貼圖一趟 instanced 畫進遮罩貼圖（和其他遮罩同解析度）；建不起來時整個通道停用，同 render target
        const mW = this.infoCtx.canvas.width, mH = this.infoCtx.canvas.height;
        this.geoTex = this.geo ? this.geo.render(cam, mW, mH) : null;
        if (!this.geoTex) { this.lost = true; this.blitUnlit(main); return; }
        // 0b. 遮罩串流（特效遮罩）：同一個解析度，依繪製順序；鋪設暫存先畫
        this.streamTex = this.stream ? this.stream.render(mW, mH, LIGHTING.MASK_SCALE, this.hexOn ? this.hexPlanes : null) : null;
        if (!this.streamTex) { this.lost = true; this.blitUnlit(main); return; }
        if (this.stream) {
            this.streamUnsupported += this.stream.stats.unsupported;
            this.streamTempFailed += this.stream.stats.tempFailed;
        }
        gl.activeTexture(gl.TEXTURE0);
        this.upload(this.worldTex, world);
        this.upload(this.backTex, main.canvas);
        this.upload(this.infoTex, this.infoCtx.canvas);
        gl.bindVertexArray(this.quadVao);

        // 1. 投影物貼圖：每個投影物在腳底畫一個橢圓，取最大值
        gl.bindFramebuffer(gl.FRAMEBUFFER, tCaster.fbo);
        gl.viewport(0, 0, cW, cH);
        gl.clear(gl.COLOR_BUFFER_BIT);
        if (this.casterCount > 0) {
            gl.useProgram(pCaster.id);
            this.viewUniforms(pCaster, cam, cW, cH, S.CASTER_SCALE);
            this.f1(pCaster, 'uReach', S.CONTACT_REACH);
            this.f1(pCaster, 'uLift', 0);
            gl.blendEquation(gl.MAX);
            this.drawInstances(this.casterData, this.casterCount);
            gl.blendEquation(gl.FUNC_ADD);
        }

        // 2. 點光：每盞一個矩形，加法疊進光照貼圖；矩形往上多蓋 MAX_HEIGHT（直立物的像素在腳底上方）
        gl.bindFramebuffer(gl.FRAMEBUFFER, tLight.fbo);
        gl.viewport(0, 0, pW, pH);
        gl.clear(gl.COLOR_BUFFER_BIT);
        if (this.lightCount > 0) {
            gl.useProgram(pLight.id);
            this.surfaceUniforms(pLight, cam, pW, pH);
            this.f1(pLight, 'uReach', 1);
            this.f1(pLight, 'uLift', LIGHTING.GEO.MAX_HEIGHT);
            this.f1(pLight, 'uKnee', LIGHTING.UNIT_LIGHT.KNEE);
            this.f1(pLight, 'uObstacleLight', LIGHTING.UNIT_LIGHT.ON_OBSTACLE);
            this.f1(pLight, 'uUnitLight', LIGHTING.UNIT_LIGHT.ON_UNIT);
            this.drawInstances(this.lightData, this.lightCount);
        }
        // 2b. 仿光效零件的光：同一種矩形，加法疊在單位光之後（取樣步數 PART_LIGHT.SHADOW_STEPS，0＝不帶投影）
        if (this.partCount > 0) {
            const P = LIGHTING.PART_LIGHT;
            gl.useProgram(pPartLight.id);
            this.surfaceUniforms(pPartLight, cam, pW, pH);
            this.f1(pPartLight, 'uReach', 1);
            this.f1(pPartLight, 'uLift', LIGHTING.GEO.MAX_HEIGHT);
            this.f1(pPartLight, 'uKnee', P.KNEE);
            this.f1(pPartLight, 'uObstacleLight', P.ON_OBSTACLE);
            this.f1(pPartLight, 'uUnitLight', P.ON_UNIT);
            this.drawInstances(this.partData, this.partCount);
        }

        // 3. 著色
        const moonLen = Math.hypot(look.moonDir[0], look.moonDir[1], look.moonDir[2]);
        gl.useProgram(pShade.id);
        this.surfaceUniforms(pShade, cam, pW, pH);
        this.bindTexture(pShade, TEX_WORLD, 'tWorld', this.worldTex);
        this.bindTexture(pShade, TEX_BACK, 'tBack', this.backTex);
        this.bindTexture(pShade, TEX_LIGHT, 'tLight', tLight.tex);
        this.bindTexture(pShade, TEX_INFO, 'tInfo', this.infoTex);
        this.bindTexture(pShade, TEX_STREAM, 'tStream', this.streamTex);
        // 上一幀留下的特效餘光（這一幀的在步驟 4 之後才更新）
        this.bindTexture(pShade, TEX_GLOW_LIGHT, 'tGlowLight', tGlowA.tex);
        this.f3(pShade, 'uUnitFill', look.unitFill, 1);
        const K = LIGHTING.UNIT_KEY;
        this.f3(pShade, 'uKeyCol', look.unitKey, look.unitKeyIntensity);
        this.f3(pShade, 'uKeyDir', K.DIR, 1 / Math.hypot(K.DIR[0], K.DIR[1], K.DIR[2]));
        this.f1(pShade, 'uKeyWrap', K.WRAP);
        this.f1(pShade, 'uKeyBevel', K.BEVEL_GAIN);
        this.f1(pShade, 'uFootShade', K.FOOT_SHADE);
        this.f1(pShade, 'uFootReach', K.FOOT_REACH);
        this.f1(pShade, 'uGlowCoverage', LIGHTING.GLOW_COVERAGE);
        this.f1(pShade, 'uInfoCoverage', LIGHTING.INFO_COVERAGE);
        this.f1(pShade, 'uGlowLight', GL.STRENGTH);
        this.f3(pShade, 'uAmbient', look.ambient, 1);
        this.f3(pShade, 'uMoonCol', look.moonColor, look.moonIntensity);
        this.f3(pShade, 'uMoonDir', look.moonDir, 1 / moonLen);
        gl.uniform3f(this.loc(pShade, 'uSkyTint'),
            look.ambient[0] * look.skyAmbient + look.moonColor[0] * look.skyMoon,
            look.ambient[1] * look.skyAmbient + look.moonColor[1] * look.skyMoon,
            look.ambient[2] * look.skyAmbient + look.moonColor[2] * look.skyMoon);
        this.f1(pShade, 'uEmissiveGain', LIGHTING.EMISSIVE_GAIN);
        this.f1(pShade, 'uInfoGain', LIGHTING.INFO_GAIN);
        this.f1(pShade, 'uEnvChroma', look.envChroma);
        this.f1(pShade, 'uMoonShadowLen', S.MOON_LENGTH);
        this.f1(pShade, 'uContact', S.CONTACT);
        this.f1(pShade, 'uRim', LIGHTING.MOON_RIM);
        this.drawTo(tHdr, pW, pH);

        // 4. 泛光：擷取亮部到縮小的貼圖，橫直來回模糊
        gl.useProgram(pBright.id);
        this.bindTexture(pBright, 0, 'tColor', tHdr.tex);
        this.f1(pBright, 'uThreshold', B.THRESHOLD);
        this.drawTo(tBloomA, bW, bH);
        gl.useProgram(pBlur.id);
        for (let i = 0; i < B.PASSES; i++) {
            const step = 1 + i * B.STEP_GROW;
            this.bindTexture(pBlur, 0, 'tColor', tBloomA.tex);
            gl.uniform2f(this.loc(pBlur, 'uDir'), step / bW, 0);
            this.drawTo(tBloomB, bW, bH);
            this.bindTexture(pBlur, 0, 'tColor', tBloomB.tex);
            gl.uniform2f(this.loc(pBlur, 'uDir'), 0, step / bH);
            this.drawTo(tBloomA, bW, bH);
        }

        // 4b. 特效餘光：泛光再縮小、抹開，留給下一幀的著色當光源
        for (let i = 0; i < GL.PASSES; i++) {
            const step = 1 + i * GL.STEP_GROW;
            this.bindTexture(pBlur, 0, 'tColor', i === 0 ? tBloomA.tex : tGlowA.tex);
            gl.uniform2f(this.loc(pBlur, 'uDir'), step / gW, 0);
            this.drawTo(tGlowB, gW, gH);
            this.bindTexture(pBlur, 0, 'tColor', tGlowB.tex);
            gl.uniform2f(this.loc(pBlur, 'uDir'), 0, step / gH);
            this.drawTo(tGlowA, gW, gH);
        }

        // 5. 合成到 GL 畫布：泛光、曝光、暗角、色調映射
        gl.useProgram(pComposite.id);
        this.bindTexture(pComposite, 0, 'tColor', tHdr.tex);
        this.bindTexture(pComposite, 1, 'tBloom', tBloomA.tex);
        this.f1(pComposite, 'uBloom', B.STRENGTH);
        this.f1(pComposite, 'uExposure', look.exposure);
        this.f1(pComposite, 'uSplit', LIGHTING.SPLIT_TONE);
        this.f1(pComposite, 'uVignette', LIGHTING.VIGNETTE);
        // 特效的色調映射（ADR 0033）：先除掉著色時的 EMISSIVE_GAIN 與這裡的曝光、再乘 FX_TONE.EXPOSURE；亮部在 HUE_FROM～HUE_TO 換成保色相
        this.f1(pComposite, 'uFxNorm', LIGHTING.FX_TONE.EXPOSURE / (LIGHTING.EMISSIVE_GAIN * look.exposure));
        this.f1(pComposite, 'uHueFrom', LIGHTING.FX_TONE.HUE_FROM);
        this.f1(pComposite, 'uHueTo', LIGHTING.FX_TONE.HUE_TO);
        this.drawTo(null, pW, pH);

        main.save();
        main.resetTransform();
        main.drawImage(glCanvas, 0, 0);
        main.restore();
    }
}
