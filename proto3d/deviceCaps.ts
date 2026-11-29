// ╔══════════════════════════════════════════════════════════════════╗
// ║  proto3d/deviceCaps — 這台裝置的 WebGL 能力清單                  ║
// ║  職責：列出擴充、數值上限、著色器精度、畫面資訊，給              ║
// ║        tools/ui-e2e/ios-sim.mjs 當「裝置設定檔」：在實機上按一次 ║
// ║        「複製裝置能力」，之後桌機的模擬就照這份裁剪。            ║
// ║  [ARCH] 只讀、不改任何狀態；用完就丟掉自己建的 context。         ║
// ╚══════════════════════════════════════════════════════════════════╝

/** 要記下的數值上限（WebGL2 的 getParameter 列舉值） */
const PARAMETERS = [
    0x0D33, // MAX_TEXTURE_SIZE
    0x84E8, // MAX_RENDERBUFFER_SIZE
    0x851C, // MAX_CUBE_MAP_TEXTURE_SIZE
    0x8073, // MAX_3D_TEXTURE_SIZE
    0x88FF, // MAX_ARRAY_TEXTURE_LAYERS
    0x8D57, // MAX_SAMPLES
    0x8824, // MAX_DRAW_BUFFERS
    0x8CDF, // MAX_COLOR_ATTACHMENTS
    0x8872, // MAX_TEXTURE_IMAGE_UNITS
    0x8B4C, // MAX_VERTEX_TEXTURE_IMAGE_UNITS
    0x8B4D, // MAX_COMBINED_TEXTURE_IMAGE_UNITS
    0x8869, // MAX_VERTEX_ATTRIBS
    0x8DFB, // MAX_VERTEX_UNIFORM_VECTORS
    0x8DFD, // MAX_FRAGMENT_UNIFORM_VECTORS
    0x8DFC, // MAX_VARYING_VECTORS
    0x8A2F, // MAX_UNIFORM_BUFFER_BINDINGS
    0x8A30, // MAX_UNIFORM_BLOCK_SIZE
    0x84FF, // MAX_TEXTURE_MAX_ANISOTROPY_EXT
] as const;

const SHADER_TYPES = { vertex: 0x8B31, fragment: 0x8B30 } as const;
const PRECISIONS = { lowFloat: 0x8DF0, mediumFloat: 0x8DF1, highFloat: 0x8DF2, highInt: 0x8DF5 } as const;

export interface DeviceCaps {
    capturedAt: string;
    userAgent: string;
    devicePixelRatio: number;
    screen: { width: number; height: number };
    hardwareConcurrency: number;
    webgpu: boolean;
    webgl2: null | {
        renderer: string;
        extensions: string[];
        /** 鍵是 getParameter 的列舉值（十進位字串） */
        parameters: Record<string, number>;
        precision: Record<string, [number, number, number]>;
    };
}

export function collectDeviceCaps(): DeviceCaps {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    let webgl2: DeviceCaps['webgl2'] = null;
    if (gl) {
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        const parameters: Record<string, number> = {};
        for (const p of PARAMETERS) {
            const v: unknown = gl.getParameter(p);
            if (typeof v === 'number') parameters[String(p)] = v;
        }
        const precision: Record<string, [number, number, number]> = {};
        for (const [shaderName, shaderType] of Object.entries(SHADER_TYPES)) {
            for (const [precName, precType] of Object.entries(PRECISIONS)) {
                const f = gl.getShaderPrecisionFormat(shaderType, precType);
                if (f) precision[`${shaderName}.${precName}`] = [f.rangeMin, f.rangeMax, f.precision];
            }
        }
        webgl2 = {
            renderer: String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER)),
            extensions: [...(gl.getSupportedExtensions() ?? [])].sort(),
            parameters,
            precision,
        };
        gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
    return {
        capturedAt: new Date().toISOString(),
        userAgent: navigator.userAgent,
        devicePixelRatio: window.devicePixelRatio || 1,
        screen: { width: screen.width, height: screen.height },
        hardwareConcurrency: navigator.hardwareConcurrency || 0,
        webgpu: 'gpu' in navigator,
        webgl2,
    };
}
