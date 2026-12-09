// ╔══════════════════════════════════════════════════════════╗
// ║  RendererChoice — 這一頁用 3D 還是 2.5D（ADR 0049）        ║
// ║  職責：純函式；由畫面選項、這個分頁記下的退回原因、WebGL2 ║
// ║        能力決定，並說明為什麼退回。                        ║
// ║  上游：Render3DGate（模組載入時呼叫一次）。                ║
// ║  [ARCH] 能力檢查是延後呼叫的函式：不要 3D 或已退回時不建  ║
// ║         試用的 WebGL context。                             ║
// ╚══════════════════════════════════════════════════════════╝

/** 退回 2.5D 的原因：沒有 WebGL2、建立失敗、context 遺失沒還原 */
export type R3dFallbackReason = 'no-webgl2' | 'init-failed' | 'context-lost';

const REASONS: readonly R3dFallbackReason[] = ['no-webgl2', 'init-failed', 'context-lost'];

export interface RendererChoiceInput {
    /** 畫面選項 renderer3d */
    readonly wants3d: boolean;
    /** 這個分頁先前記下的退回原因（sessionStorage 原值；沒有是 null） */
    readonly sessionFallback: string | null;
    /** WebGL2 能不能用（只在需要時呼叫） */
    readonly webgl2: () => boolean;
}

export interface RendererChoiceResult {
    readonly use3d: boolean;
    /** 要 3D 卻退回時的原因；不要 3D 或用了 3D 是 null */
    readonly fallback: R3dFallbackReason | null;
}

export function decideRenderer(input: RendererChoiceInput): RendererChoiceResult {
    if (!input.wants3d) return { use3d: false, fallback: null };
    const prior = REASONS.find((r) => r === input.sessionFallback);
    if (prior) return { use3d: false, fallback: prior };
    if (!input.webgl2()) return { use3d: false, fallback: 'no-webgl2' };
    return { use3d: true, fallback: null };
}
