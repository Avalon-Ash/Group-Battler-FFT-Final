// ╔══════════════════════════════════════════════════════════╗
// ║  Backend — three 的渲染器與後製鏈                          ║
// ║  職責：engine/render3d/ 裡唯一知道「用的是哪一個 three     ║
// ║        渲染器」的地方（開案書 §4.3）；場景圖不依賴它。     ║
// ║        現在只有 WebGLRenderer ＋ pmndrs/postprocessing     ║
// ║        （泛光、ACES 色調映射、多重取樣）。色調映射是自訂的 ║
// ║        FxToneMapping：ACES，另依 HDR 緩衝 alpha 裡的特效    ║
// ║        權重讓亮部保色相（setFxTone 開關）。提供著色器暖機   ║
// ║        （compileAsync、warmupRender）、program 計數探針，  ║
// ║        以及換頁釋放用的 dispose（釋放合成器、渲染器並主動  ║
// ║        丟棄 WebGL context）。                              ║
// ║  WebGPURenderer 要過開案書 §4.3 的五個條件才加進來。       ║
// ║  [ARCH] 移軸景深、網點（畫面選項，setPostExtras）：        ║
// ║  postprocessing 內建的 TiltShiftEffect 與自寫的             ║
// ║  HalftoneEffect，和泛光、色調映射併在同一個 EffectPass      ║
// ║  （網點在色調映射之後）。                                   ║
// ║  [ARCH] 不設 powerPreference（WebKit bug 276959）。        ║
// ║  [ARCH] 緩衝尺寸由呼叫端直接給實體像素（setBufferSize），  ║
// ║  pixelRatio 固定 1：和主畫布同一組整數，不各自取整。       ║
// ║  [ARCH] HDR 緩衝用半浮點；拿不到附件就退 8 位元            ║
// ║  （使用者的 iPhone 沒有 EXT_float_blend，不能用 32 位元）。║
// ║  [ARCH] 透明排序讓橋的三份幾何共用同一個畫序。           ║
// ║  [ARCH] context 遺失由 WebGLRenderer 自己復原，這裡只計數；║
// ║  dispose 時移除監聽並經 WEBGL_lose_context 主動還回系統。  ║
// ╚══════════════════════════════════════════════════════════╝

import { BufferGeometry, Float32BufferAttribute, HalfFloatType, Mesh, NoToneMapping, PCFShadowMap, REVISION, Scene, SRGBColorSpace, UnsignedByteType, WebGLRenderer, type Camera, type Color, type DirectionalLight, type Material, type OrthographicCamera, type Object3D, type Texture, type WebGLRenderTarget } from 'three';
import { BloomEffect, EffectAttribute, EffectComposer, EffectPass, KernelSize, RenderPass, TiltShiftEffect, type Effect, type Pass } from 'postprocessing';
import { R3D_ATMOSPHERE, R3D_POST, R3D_POST_PROPOSALS, type R3dGrade } from '../../../constants/render3d';
import { isMemoryConstrainedDevice } from '../../renderers/RenderQuality';
import { bridgeTransparentSort } from '../bridge/BridgeLayer';
import { AdditiveOverlap } from './AdditiveOverlap';
import type { BackendKnobs } from './BackendKnobs';
import { FxToneMapping } from './FxToneMapping';
import { HalftoneEffect } from './HalftoneEffect';
import { ShockwaveEffect } from './ShockwaveEffect';
import { AtmosphereEffect } from './AtmosphereEffect';
import { GradeEffect } from './GradeEffect';
import type { ScreenWave } from '../fx/ImpactFx';

/** program 沒有名字時（自訂著色器），量測清單改印編譯鍵的前這麼多字 */
const PROGRAM_KEY_CHARS = 160;
/** 等顯示卡做完時隔多久問一次 */
const GPU_POLL_MS = 10;

/** 後製的加料（R3D_POST_PROPOSALS） */
interface PostExtras {
    tiltShift: boolean;
    halftone: boolean;
}

export interface FrameInfo {
    /** 這一幀的 draw call（含陰影與後製） */
    calls: number;
    triangles: number;
}

export interface Backend {
    /** 實際後端與顯示卡字串（寫進量測回報） */
    describe(): string;
    /** HDR 場景緩衝是不是半浮點（拿不到時是 8 位元） */
    readonly hdr: boolean;
    readonly additiveOverlap: AdditiveOverlap | null;
    /** 多重取樣樣本數（量測旋鈕 BackendKnobs 可改；預設 R3D_POST.MSAA_SAMPLES，受限裝置 MSAA_SAMPLES_CONSTRAINED） */
    readonly msaa: number;
    /** 後製有沒有泛光（量測旋鈕 BackendKnobs 可關；預設開） */
    readonly bloom: boolean;
    /** 緩衝尺寸，實體像素；和主畫布的 width、height 同值 */
    setBufferSize(width: number, height: number): void;
    setExposure(exposure: number): void;
    /** 特效亮部保色相開不開（畫面選項 fxTone）：關＝色調映射不看特效權重，每個像素都走原本的 ACES */
    setFxTone(on: boolean): void;
    /** 整幀保色相曲線開不開（畫面選項 hueCurve，last-mile 提案 P1） */
    setHueCurve(on: boolean): void;
    /** 移軸景深、網點開不開；有變才重建後製鏈 */
    setPostExtras(extras: PostExtras): void;
    /** 移軸清楚帶（P5）：中心與半寬（畫面高的一半＝1，向上為正）、模糊倍率（緩衝像素 ÷ CSS 像素）；沒開移軸時不做事 */
    setTiltBand(center: number, half: number, blurScale: number): void;
    /** 這一幀的命中衝擊波（折射）；空陣列＝沒有 */
    setWaves(waves: readonly ScreenWave[]): void;
    /** 這個地形的調色與霧色 */
    setLook(grade: R3dGrade, mist: Color, deep: Color): void;
    render(scene: Scene, camera: Camera): FrameInfo;
    /** 在 render 之前把一個小場景畫進 target（先清成透明） */
    renderInto(target: WebGLRenderTarget, scene: Scene, camera: Camera): void;
    /** 著色器暖機（ADR 0041 第 7 條）：以合成器場景緩衝的色彩空間平行編譯 target（省略＝整個 scene）的材質 */
    compileAsync(scene: Scene, camera: Camera, target?: Object3D): Promise<void>;
    /** 暖機用單幀提交（走陰影圖與完整後製鏈，確保陰影與泛光／色調映射 program 在開門前都已編譯） */
    warmupRender(scene: Scene, camera: Camera): void;
    /** 等顯示卡把送出去的工作做完，最多 timeoutMs。開門前用：不等的話，暖機的工作會排在開戰頭幾秒的畫面前面 */
    gpuIdle(timeoutMs: number): Promise<void>;
    /** three 目前已編譯的 WebGL program 數（renderer.info.programs.length） */
    programCount(): number;
    /** 目前已編譯的 program：id 與名字（量測用：找出開門後才編的是哪一支） */
    programList(): { id: number; name: string; key: string }[];
    /**
     * 現在就把這張貼圖上傳（不等第一次畫到）。載入時用：呼叫端在 UploadCounter 的載入窗裡呼叫，
     * 這次上傳才算載入、不算穩態。
     */
    uploadTexture(texture: Texture): void;
    /** 主光陰影這一幀要更新 */
    requestShadowUpdate(sun: DirectionalLight): void;
    /** 模擬 context 遺失、隔一段時間還原；回傳這個後端能不能模擬 */
    simulateLoss(restoreDelayMs: number): boolean;
    lossCounts(): { lost: number; restored: number };
    /** 釋放合成器、渲染器並主動丟棄 GL context（換頁卸載用，可重複呼叫） */
    dispose(): void;
}

/**
 * EffectPass 會把讀深度的效果排到最前面。移軸也標成讀深度，才會留在大氣前面：
 * 它換掉整個顏色，排在大氣後面的話模糊的地方就沒有霧與遮蔽。
 */
class TiltFirst extends TiltShiftEffect {
    constructor(options: ConstructorParameters<typeof TiltShiftEffect>[0]) {
        super(options);
        this.setAttributes(this.getAttributes() | EffectAttribute.DEPTH);
    }
}

function gpuString(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
}

/**
 * @param onRestored context 還原時呼叫（上傳計數要把接下來的重傳另外算）
 * @throws 拿不到 WebGL2 時（three 的 WebGLRenderer 建構失敗）
 */
export function createBackend(canvas: HTMLCanvasElement, onRestored: () => void, knobs: BackendKnobs = {}): Backend {
    // 反鋸齒由合成器的多重取樣緩衝做，畫布本身不開
    const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false });
    renderer.setTransparentSort(bridgeTransparentSort);
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = knobs.shadows !== false;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.info.autoReset = false;
    // 正式版不查著色器編譯紀錄：每支第一次用時都要等驅動程式回話（three 的建議）；開發與測試照查
    renderer.debug.checkShaderErrors = import.meta.env.DEV;
    renderer.outputColorSpace = SRGBColorSpace;
    // 色調映射交給合成的最後一步，渲染器自己不做
    renderer.toneMapping = NoToneMapping;
    const gl = renderer.getContext();
    // knobs：量測用的旋鈕（預設空＝不作用）；hdr 只能關、不能在裝置不支援時硬開
    const hdrSupported = !!gl.getExtension('EXT_color_buffer_half_float') || !!gl.getExtension('EXT_color_buffer_float');
    const hdr = hdrSupported && knobs.hdr !== false;
    const msaa = knobs.msaa ?? (isMemoryConstrainedDevice() ? R3D_POST.MSAA_SAMPLES_CONSTRAINED : R3D_POST.MSAA_SAMPLES);
    const bloomOn = knobs.bloom !== false;
    // 8-bit 不存帶符號的疊光矩；隱式 resolve 不拆附件，維持原合成與多重取樣。
    const additiveOverlap = hdr && (msaa === 0 || !gl.getExtension('WEBGL_multisampled_render_to_texture'))
        ? new AdditiveOverlap(renderer) : null;
    const composer = new EffectComposer(renderer, {
        frameBufferType: hdr ? HalfFloatType : UnsignedByteType,
        multisampling: msaa,
        // 模板緩衝：被擋住的單位的剪影只畫單位以外的像素（UnitXray、R3D_STENCIL）
        stencilBuffer: true,
    });
    // 模板只在畫場景時測試，resolve 之後沒人讀：不拷出去（D3D 上這一步每幀多十幾毫秒，three 的 #27799）
    composer.inputBuffer.resolveStencilBuffer = composer.outputBuffer.resolveStencilBuffer = false;
    // 色調映射只建一個：開關是它的 uniform，重建後製鏈也沿用同一個
    const toneMapping = new FxToneMapping(additiveOverlap);
    const shockwave = new ShockwaveEffect();
    const grade = new GradeEffect();
    let atmosphere: AtmosphereEffect | null = null;
    let look: { mist: Color; deep: Color } | null = null;
    let passesFor: Scene | null = null;
    let extras: PostExtras = { tiltShift: false, halftone: false };
    let tilt: TiltShiftEffect | null = null;
    /** 拆掉後製鏈並釋放它的緩衝。合成器的 removeAllPasses 不釋放；EffectPass.dispose 會連共用的效果一起釋放，所以先把它們拆下來 */
    const dropPasses = (): void => {
        const old = composer.passes;
        composer.removeAllPasses();
        const shared: Effect[] = [shockwave, toneMapping, grade];
        for (const pass of old) {
            if (pass instanceof EffectPass) {
                const own = pass as unknown as { effects: Effect[]; setEffects(effects: Effect[]): void };
                own.setEffects(own.effects.filter((e) => !shared.includes(e)));
            }
            pass.dispose();
        }
    };
    const ensurePasses = (scene: Scene, camera: Camera) => {
        // context 遺失時合成器加不了 pass（讀不到 context 的屬性），還原後下一次再建
        if (passesFor === scene || gl.isContextLost()) return;
        passesFor = scene;
        dropPasses();
        tilt = null;
        const scenePass = new RenderPass(scene, camera);
        // 場景有底色（BiomeLook 的 scene.background），three 畫場景前自己會整張清一次：合成器那次是白做的，陰影圖夾在中間還會多開一個 pass
        scenePass.clear = false;
        composer.addPass(scenePass);
        atmosphere = new AtmosphereEffect(camera as OrthographicCamera, isMemoryConstrainedDevice() ? R3D_ATMOSPHERE.AO_SAMPLES_CONSTRAINED : R3D_ATMOSPHERE.AO_SAMPLES);
        if (look) atmosphere.setMist(look.mist, look.deep);
        const effects: Effect[] = [shockwave];
        if (bloomOn) {
            effects.push(new BloomEffect({
                luminanceThreshold: R3D_POST.BLOOM_THRESHOLD,
                luminanceSmoothing: R3D_POST.BLOOM_SMOOTHING,
                intensity: R3D_POST.BLOOM_INTENSITY,
                radius: R3D_POST.BLOOM_RADIUS,
                mipmapBlur: true,
            }));
        }
        if (extras.tiltShift) {
            const T = R3D_POST_PROPOSALS.TILT;
            tilt = new TiltFirst({ offset: 0, rotation: T.ROTATION, focusArea: 1 + T.FEATHER, feather: T.FEATHER, kernelSize: KernelSize.SMALL });
            effects.push(tilt);
        }
        // 大氣排在移軸景深後面：景深會換掉整個顏色，排前面的話模糊的地方就沒有霧（另開一步在內顯上多 11 ms）
        if (knobs.atmosphere !== false) effects.push(atmosphere);
        effects.push(toneMapping, grade);
        if (extras.halftone) {
            const D = R3D_POST_PROPOSALS.DOTS;
            effects.push(new HalftoneEffect(D.CELL_PX, D.ANGLE, D.STRENGTH, D.MAX_RADIUS, D.SOFT));
        }
        const effectPass = new EffectPass(camera, ...effects);
        composer.addPass(effectPass);
        // 後製只讀深度、直接畫到螢幕，不會寫回場景緩衝：讀場景自己的那張，不用每幀整張複製一份（ADR 0076）
        const depth = composer.inputBuffer.depthTexture;
        if (depth && composer.passes.length === 2) {
            effectPass.setDepthTexture(depth);
            scenePass.needsDepthBlit = false;
        }
    };

    /** 後製鏈的著色器不在場景裡，另外送編：中間步驟寫線性的緩衝，最後一步寫螢幕，色彩空間不同就是不同的 program */
    const compilePost = (camera: Camera): Promise<unknown> => {
        // 後製的全螢幕三角形有位置、沒有法線，照樣才會編到同一支
        const triangle = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(3, 3));
        const mesh = (material: Material): Mesh => new Mesh(triangle, material);
        const inner = new Scene();
        const screen = new Scene();
        const add = (pass: Pass | undefined): void => { if (pass?.fullscreenMaterial) inner.add(mesh(pass.fullscreenMaterial)); };
        for (const pass of composer.passes) {
            if (!(pass instanceof EffectPass)) continue;
            screen.add(mesh(pass.fullscreenMaterial));
            for (const effect of (pass as unknown as { effects: Effect[] }).effects) {
                if (effect instanceof BloomEffect) {
                    add(effect.luminancePass);
                    const blur = effect.mipmapBlurPass as unknown as { downsamplingMaterial: Material; upsamplingMaterial: Material };
                    inner.add(mesh(blur.downsamplingMaterial), mesh(blur.upsamplingMaterial));
                } else if (effect instanceof TiltShiftEffect) add(effect.blurPass);
            }
        }
        const prev = renderer.getRenderTarget();
        renderer.setRenderTarget(composer.inputBuffer);
        const a = renderer.compileAsync(inner, camera);
        renderer.setRenderTarget(null);
        const b = renderer.compileAsync(screen, camera);
        renderer.setRenderTarget(prev);
        return Promise.all([a, b]);
    };

    let lost = 0;
    let restored = 0;
    let disposed = false;
    const onContextLost = (e: Event): void => {
        e.preventDefault();
        lost++;
    };
    const onContextRestored = (): void => {
        if (disposed) return;
        restored++;
        additiveOverlap?.invalidate();
        onRestored();
    };
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);
    let lossExt: WEBGL_lose_context | null = null;
    const gpu = gpuString(gl);

    return {
        hdr,
        additiveOverlap,
        msaa,
        bloom: bloomOn,
        describe: () => `WebGLRenderer r${REVISION} | ${gpu}`,
        setBufferSize(width, height) {
            if (disposed) return;
            renderer.setSize(width, height, false);
            composer.setSize(width, height, false);
        },
        setExposure(exposure) {
            if (disposed) return;
            // 合成器的色調映射讀渲染器的 toneMappingExposure
            renderer.toneMappingExposure = exposure;
        },
        setFxTone(on) {
            toneMapping.setFxTone(on);
        },
        setHueCurve(on) {
            toneMapping.setHueCurve(on);
        },
        setTiltBand(center, half, blurScale) {
            if (!tilt) return;
            tilt.offset = center;
            tilt.focusArea = half + R3D_POST_PROPOSALS.TILT.FEATHER;
            tilt.blurPass.blurMaterial.scale = blurScale;
        },
        setWaves(waves) {
            shockwave.set(waves);
        },
        setLook(next, mist, deep) {
            look = { mist, deep };
            grade.set(next);
            atmosphere?.setMist(mist, deep);
        },
        setPostExtras(next) {
            if (next.tiltShift === extras.tiltShift && next.halftone === extras.halftone) return;
            extras = { ...next };
            passesFor = null;
        },
        render(scene, camera) {
            if (disposed) return { calls: 0, triangles: 0 };
            renderer.info.reset();
            ensurePasses(scene, camera);
            if (additiveOverlap) additiveOverlap.uniforms.overlapReady.value = 0;
            composer.render();
            return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
        },
        renderInto(target, scene, camera) {
            if (disposed) return;
            const prev = renderer.getRenderTarget(), alpha = renderer.getClearAlpha();
            renderer.setRenderTarget(target);
            renderer.setClearAlpha(0);
            renderer.clear(true, false, false);
            renderer.render(scene, camera);
            renderer.setClearAlpha(alpha);
            renderer.setRenderTarget(prev);
        },
        async compileAsync(scene, camera, target) {
            if (disposed) return;
            ensurePasses(scene, camera);
            // 場景實際由 RenderPass 畫進 composer.inputBuffer（線性色彩空間），在相同 renderTarget 下啟動編譯才不會多編一組 sRGB 變體
            const prev = renderer.getRenderTarget();
            renderer.setRenderTarget(composer.inputBuffer);
            const pending = renderer.compileAsync(target ?? scene, camera, target ? scene : undefined);
            renderer.setRenderTarget(prev);
            await Promise.all(target ? [pending] : [pending, compilePost(camera)]);
        },
        warmupRender(scene, camera) {
            if (disposed) return;
            ensurePasses(scene, camera);
            if (additiveOverlap) additiveOverlap.uniforms.overlapReady.value = 0;
            composer.render();
        },
        async gpuIdle(timeoutMs) {
            const context = gl as WebGL2RenderingContext;
            const fence = disposed ? null : context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0);
            if (!fence) return;
            gl.flush();
            const deadline = performance.now() + timeoutMs;
            while (!gl.isContextLost() && context.getSyncParameter(fence, context.SYNC_STATUS) !== context.SIGNALED && performance.now() < deadline) {
                await new Promise((resolve) => setTimeout(resolve, GPU_POLL_MS));
            }
            context.deleteSync(fence);
        },
        programCount: () => (disposed ? 0 : (renderer.info.programs?.length ?? 0)),
        programList: () => (disposed ? [] : (renderer.info.programs ?? []).map((p) => ({ id: p.id, name: p.name || p.cacheKey.slice(0, PROGRAM_KEY_CHARS), key: p.cacheKey }))),
        uploadTexture(texture) {
            if (disposed) return;
            renderer.initTexture(texture);
        },
        requestShadowUpdate(sun) {
            if (disposed) return;
            sun.shadow.needsUpdate = true;
            renderer.shadowMap.needsUpdate = true;
        },
        simulateLoss(restoreDelayMs) {
            if (disposed) return false;
            lossExt ??= gl.getExtension('WEBGL_lose_context');
            if (!lossExt) return false;
            lossExt.loseContext();
            setTimeout(() => {
                if (!disposed) lossExt?.restoreContext();
            }, restoreDelayMs);
            return true;
        },
        lossCounts: () => ({ lost, restored }),
        dispose() {
            if (disposed) return;
            disposed = true;
            canvas.removeEventListener('webglcontextlost', onContextLost);
            canvas.removeEventListener('webglcontextrestored', onContextRestored);
            additiveOverlap?.dispose();
            composer.dispose();
            toneMapping.dispose();
            shockwave.dispose();
            grade.dispose();
            renderer.dispose();
            lossExt ??= gl.getExtension('WEBGL_lose_context');
            if (lossExt && !gl.isContextLost()) {
                lossExt.loseContext();
            }
        },
    };
}
