// ╔══════════════════════════════════════════════════════════════════╗
// ║  proto3d/backend — 三種渲染器組合與各自的後製                    ║
// ║  職責：這一頁唯一知道「用的是 WebGLRenderer 還是                 ║
// ║        WebGPURenderer」的地方（開案書 §4.3）。場景圖不依賴它。   ║
// ║    webgl     ＝ WebGLRenderer ＋ pmndrs/postprocessing           ║
// ║    webgpu    ＝ WebGPURenderer（WebGPU 後端）＋ TSL 後製         ║
// ║    webgpu-gl ＝ WebGPURenderer（強制 WebGL2 後端）＋ TSL 後製    ║
// ║  [ARCH] 不設 powerPreference（WebKit bug 276959 的保守做法）；   ║
// ║  WebGPURenderer 用動態 import，WebGL 路徑不載它。                ║
// ╚══════════════════════════════════════════════════════════════════╝

import * as THREE from 'three';
import { BloomEffect, EffectComposer, EffectPass, RenderPass, ToneMappingEffect, ToneMappingMode } from 'postprocessing';
import { POST, type Look } from './config';
import type { Flags, RendererKind } from './flags';

export interface FrameInfo {
    calls: number;
    triangles: number;
}

export interface Backend {
    kind: RendererKind;
    canvas: HTMLCanvasElement;
    /** 實際後端與顯示卡字串（寫進回報） */
    describe(): string;
    /** HDR 場景緩衝是不是半浮點（拿不到時退 8 位元） */
    hdr: boolean;
    setSize(width: number, height: number, pixelRatio: number): void;
    /** 畫一幀；回傳這一幀的 draw call 與三角形（含陰影與後製） */
    render(scene: THREE.Scene, camera: THREE.Camera): FrameInfo;
    /** 陰影這一幀要不要更新 */
    setShadowNeedsUpdate(sun: THREE.DirectionalLight): void;
    /** 模擬 context／裝置遺失；回傳能不能模擬 */
    simulateLoss(restoreDelayMs: number): boolean;
    dispose(): void;
}

/** three 的 info.render 在兩個渲染器的欄位名相同 */
interface RenderInfoLike {
    autoReset: boolean;
    reset(): void;
    render: { calls: number; triangles: number; drawCalls?: number };
}

function readInfo(info: RenderInfoLike): FrameInfo {
    return { calls: info.render.drawCalls ?? info.render.calls, triangles: info.render.triangles };
}

function gpuString(gl: WebGLRenderingContext | WebGL2RenderingContext | null): string {
    if (!gl) return 'no-gl';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
}

function createWebGL(canvas: HTMLCanvasElement, look: Look, flags: Flags): Backend {
    // 沒有後製時反鋸齒由畫布的多重取樣做；有後製時由合成器的多重取樣緩衝做（下面的 multisampling）
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: flags.aa && !flags.bloom, alpha: false, stencil: false });
    renderer.shadowMap.enabled = flags.shadows;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.info.autoReset = false;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const gl = renderer.getContext();
    // 半浮點要能當附件才用（開案書 §4.5）；拿不到就走 8 位元
    const hdr = !!gl.getExtension('EXT_color_buffer_half_float') || !!gl.getExtension('EXT_color_buffer_float');

    let composer: EffectComposer | null = null;
    let renderPass: RenderPass | null = null;
    if (flags.bloom) {
        // 後製路徑：渲染器自己不做色調映射，交給合成那一步
        renderer.toneMapping = THREE.NoToneMapping;
        composer = new EffectComposer(renderer, { frameBufferType: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, multisampling: flags.aa ? POST.MSAA_SAMPLES : 0 });
    } else {
        renderer.toneMapping = THREE.AgXToneMapping;
        renderer.toneMappingExposure = look.exposure;
    }

    const ensurePasses = (scene: THREE.Scene, camera: THREE.Camera) => {
        if (!composer || renderPass) return;
        renderPass = new RenderPass(scene, camera);
        composer.addPass(renderPass);
        const bloom = new BloomEffect({
            luminanceThreshold: POST.BLOOM_THRESHOLD,
            luminanceSmoothing: POST.BLOOM_SMOOTHING,
            intensity: POST.BLOOM_INTENSITY,
            radius: POST.BLOOM_RADIUS,
            mipmapBlur: true,
        });
        const tone = new ToneMappingEffect({ mode: ToneMappingMode.AGX });
        // 曝光：這個合成器讀渲染器的 toneMappingExposure
        renderer.toneMappingExposure = look.exposure;
        composer.addPass(new EffectPass(camera, bloom, tone));
    };

    let lossExt: WEBGL_lose_context | null = null;
    return {
        kind: 'webgl',
        canvas,
        hdr,
        describe: () => `WebGLRenderer r${THREE.REVISION} | ${gpuString(gl)}`,
        setSize(width, height, pixelRatio) {
            renderer.setPixelRatio(pixelRatio);
            renderer.setSize(width, height, false);
            composer?.setSize(width, height, false);
        },
        render(scene, camera) {
            renderer.info.reset();
            if (composer) {
                ensurePasses(scene, camera);
                composer.render();
            } else {
                renderer.render(scene, camera);
            }
            // 量測模式：等顯示卡把這一幀做完再回來（否則繪製指令只是排隊，幀間隔量不到 GPU 時間）
            if (flags.sync) gl.finish();
            return readInfo(renderer.info as unknown as RenderInfoLike);
        },
        setShadowNeedsUpdate(sun) {
            sun.shadow.needsUpdate = true;
            renderer.shadowMap.needsUpdate = true;
        },
        simulateLoss(restoreDelayMs) {
            lossExt ??= gl.getExtension('WEBGL_lose_context');
            if (!lossExt) return false;
            lossExt.loseContext();
            setTimeout(() => lossExt?.restoreContext(), restoreDelayMs);
            return true;
        },
        dispose() {
            composer?.dispose();
            renderer.dispose();
        },
    };
}

async function createWebGPU(canvas: HTMLCanvasElement, look: Look, flags: Flags, forceWebGL: boolean, onLost: () => void): Promise<Backend> {
    const GPU = await import('three/webgpu');
    const TSL = await import('three/tsl');
    const renderer = new GPU.WebGPURenderer({ canvas, antialias: flags.aa, forceWebGL });
    await renderer.init();
    renderer.shadowMap.enabled = flags.shadows;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.AgXToneMapping;
    renderer.toneMappingExposure = look.exposure;
    renderer.info.autoReset = false;
    // WebGPURenderer 不會自己從裝置或 context 遺失復原（r187 桌機實測）：通知外面重建整個後端
    let lostReported = false;
    const reportLost = () => {
        if (lostReported) return;
        lostReported = true;
        onLost();
    };
    renderer.onDeviceLost = reportLost;

    let pipeline: InstanceType<typeof GPU.RenderPipeline> | null = null;
    const ensurePipeline = async (scene: THREE.Scene, camera: THREE.Camera) => {
        if (!flags.bloom || pipeline) return;
        const { bloom } = await import('three/addons/tsl/display/BloomNode.js');
        const scenePass = TSL.pass(scene, camera);
        const color = scenePass.getTextureNode('output');
        const glow = bloom(color, POST.BLOOM_INTENSITY, POST.BLOOM_RADIUS, POST.BLOOM_THRESHOLD);
        pipeline = new GPU.RenderPipeline(renderer);
        pipeline.outputNode = color.add(glow);
    };
    let pipelineRequested = false;

    const backend = renderer.backend as { isWebGPUBackend?: boolean; gl?: WebGL2RenderingContext; device?: { destroy(): void } };
    const actual = backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2';

    return {
        kind: forceWebGL ? 'webgpu-gl' : 'webgpu',
        canvas,
        hdr: true,
        describe: () => `WebGPURenderer r${THREE.REVISION} [${actual} backend] | ${backend.gl ? gpuString(backend.gl) : 'gpu adapter'}`,
        setSize(width, height, pixelRatio) {
            renderer.setPixelRatio(pixelRatio);
            renderer.setSize(width, height, false);
        },
        render(scene, camera) {
            renderer.info.reset();
            if (flags.bloom && !pipelineRequested) {
                pipelineRequested = true;
                void ensurePipeline(scene, camera);
            }
            if (pipeline) pipeline.render();
            else renderer.render(scene, camera);
            return readInfo(renderer.info as unknown as RenderInfoLike);
        },
        setShadowNeedsUpdate(sun) {
            sun.shadow.needsUpdate = true;
        },
        simulateLoss(restoreDelayMs) {
            if (backend.gl) {
                const ext = backend.gl.getExtension('WEBGL_lose_context');
                if (!ext) return false;
                ext.loseContext();
                reportLost();
                return true;
            }
            if (backend.device) {
                backend.device.destroy();
                reportLost();
                return true;
            }
            return false;
        },
        dispose() {
            pipeline?.dispose();
            renderer.dispose();
        },
    };
}

/**
 * @param onLost 後端沒辦法自己復原時呼叫（WebGPURenderer 的兩種後端）；WebGLRenderer 靠 webglcontextrestored 自己復原，不呼叫
 */
export async function createBackend(canvas: HTMLCanvasElement, look: Look, flags: Flags, onLost: () => void): Promise<Backend> {
    if (flags.renderer === 'webgl') return createWebGL(canvas, look, flags);
    return createWebGPU(canvas, look, flags, flags.renderer === 'webgpu-gl', onLost);
}
