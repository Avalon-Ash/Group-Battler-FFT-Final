// ╔══════════════════════════════════════════════════════════╗
// ║  LiveUlts — 奧義主體在 3D 場景裡即時運算（ADR 0059）       ║
// ║  職責：把連續圖粒子（零件 kind 'film' 的奧義）換成參考包的 ║
// ║        原始特效，每幀重算，不受連續圖 24 格的限制。        ║
// ║  上游：Render3D 每幀在橋記錄之前呼叫 sync；位置、縮放、    ║
// ║        淡入淡出、進度全讀粒子與 VFX op，暫停、慢動作、      ║
// ║        回放因此和其他特效一致。                            ║
// ║  [ARCH] 參數（時間、大小、要藏的貼地網格）由               ║
// ║        tools/assets/vfx-film/bake.mjs 算進 ults.json，和   ║
// ║        2.5D 的連續圖同一份配方。                           ║
// ║  [ARCH] 一顆粒子第一次出現時決定走即時或連續圖，播完前     ║
// ║        不換；還沒編好、同時超過上限的走連續圖（handles 回   ║
// ║        false，畫家橋照舊記錄）。                           ║
// ║  [ARCH] 材質只寫顏色，不寫 HDR 緩衝的 alpha（那是特效權重，║
// ║        FxToneMapping 讀）。畫序在橋與疊光扣除之後、單位    ║
// ║        剪影之前。                                          ║
// ╚══════════════════════════════════════════════════════════╝

import { AddEquation, AdditiveBlending, CustomBlending, Group, OneFactor, OneMinusSrcAlphaFactor, OneMinusSrcColorFactor, SrcAlphaFactor, Vector3, ZeroFactor, type Camera, type Object3D, type Scene, type ShaderMaterial } from 'three';
import { R3D_LIVE_ULT } from '../../../constants/render3d';
import { VFX_FILMS, type VFXFilmId } from '../../../data/vfx/parts/filmManifest';
import type { Agent } from '../../../types';
import type { Particle } from '../../presentation/vfx/state';
import { partEnvelope, PartPainter } from '../../presentation/vfx/renderers/painters/PartPainter';
import { RenderOpType } from '../../renderers/RenderList';
import type { RenderOpsView } from '../../renderers/RenderList';
import { isMemoryConstrainedDevice } from '../../renderers/RenderQuality';
import type { EteruEffect } from './eteru-ults';
import type { Backend } from '../backend/Backend';
import { WorldSpace } from '../WorldSpace';

interface UltRecipe { cfg: object; from: number; hit: number; to: number; px: number; hidden: number[] }
interface Slot { id: VFXFilmId; fx: EteruEffect; root: Group; fade: { value: number }; ready: boolean; owner: Particle | null; seen: number }
interface Claim { slot: Slot | null; film: string; progress: number; seen: number }
type Vendor = { createVFX: typeof import('./eteru-ults').createVFX; ults: Record<string, UltRecipe> };

/** 命中前後各自線性對應到原特效的時間（和烘連續圖時取格的公式相同） */
export function liveUltSeconds(id: VFXFilmId, r: Pick<UltRecipe, 'from' | 'hit' | 'to'>, progress: number): number {
    const { pre, post } = VFX_FILMS[id];
    const t = progress * (pre + post);
    return t < pre ? r.from + (r.hit - r.from) * t / pre : r.hit + (r.to - r.hit) * (t - pre) / post;
}

/**
 * 參考包的亮部靠 ACES 把過亮的單色推向白（火柱的黃白芯）；我們的後製對特效保色相，不會推。
 * 所以先在片段裡套一次，和連續圖烘圖時的順序相同（three 的 ACESFilmicToneMapping，曝光 1）。
 */
const FILMIC = /* glsl */ `
#define SRGB_GAMMA 2.2
vec3 liveFilmic(vec3 c) {
    const mat3 inM = mat3(0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
    const mat3 outM = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
    c = inM * (max(c, 0.0) / 0.6);
    c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
    return clamp(outM * c, 0.0, 1.0);
}`;

/** 參考包的材質全是 ShaderMaterial：整體淡入淡出乘在片段不透明度上，混合改成不碰目的 alpha */
function adapt(root: Object3D, hidden: readonly number[], fade: { value: number }): void {
    let index = 0;
    root.traverse((o) => {
        if (hidden.includes(index++)) o.layers.disableAll();
        o.renderOrder = R3D_LIVE_ULT.RENDER_ORDER + o.renderOrder * R3D_LIVE_ULT.INNER_ORDER_STEP;
        const material = (o as { material?: ShaderMaterial | ShaderMaterial[] }).material;
        for (const m of material ? [material].flat() : []) {
            if (m.uniforms.uLiveFade) continue;
            m.uniforms = { ...m.uniforms, uLiveFade: fade };
            const additive = m.blending === AdditiveBlending;
            // 加法改成濾色（1 − (1−來源)(1−底)）：淡的時候和加法相同，多層疊起來停在 1，不會在 HDR 緩衝衝過頭又觸發泛光
            // 原特效在 sRGB 畫布上疊光，不透明度 a 的光換回線性是 a^2.2；照線性直接乘，柔邊會糊成實心的一片
            const premultiplied = additive || m.premultipliedAlpha;
            const scaled = additive && !m.premultipliedAlpha ? 'gl_FragColor.rgb *= pow(clamp(gl_FragColor.a, 0.0, 1.0) * uLiveFade, SRGB_GAMMA);' : premultiplied ? 'gl_FragColor *= uLiveFade;' : 'gl_FragColor.a *= uLiveFade;';
            // 原特效沒做色調映射的材質只截在 1（烘圖的 8 位元畫布也是這樣）
            const tone = m.toneMapped && m.fragmentShader.includes('<tonemapping_fragment>') ? 'liveFilmic(gl_FragColor.rgb)' : 'clamp(gl_FragColor.rgb, 0.0, 1.0)';
            m.fragmentShader = `uniform float uLiveFade;\n${FILMIC}\n${m.fragmentShader.replace(/void\s+main\s*\(\s*(?:void)?\s*\)/, 'void renderLive()')}\nvoid main(){ renderLive(); gl_FragColor.rgb = ${tone}; ${scaled} }`;
            m.blending = CustomBlending;
            m.blendEquation = AddEquation;
            m.blendSrc = premultiplied ? OneFactor : SrcAlphaFactor;
            m.blendDst = additive ? OneMinusSrcColorFactor : OneMinusSrcAlphaFactor;
            m.blendSrcAlpha = ZeroFactor;
            m.blendDstAlpha = OneFactor;
            m.needsUpdate = true;
        }
    });
}

export class LiveUlts {
    private readonly group = new Group();
    private readonly slots: Slot[] = [];
    private readonly claims = new Map<Particle, Claim>();
    private readonly pos = new Vector3();
    private readonly constrained = isMemoryConstrainedDevice();
    private vendor: Vendor | null = null;
    private loading = false;
    private preparing = false;
    private tick = 0;
    private disposed = false;

    constructor(private readonly scene: Scene, private readonly camera: Camera, private readonly backend: Backend) {
        scene.add(this.group);
    }

    /** 畫家橋略過這顆粒子（即時特效已經在畫） */
    public readonly handles = (p: Particle): boolean => !!this.claims.get(p)?.slot;

    public stats(): { ready: number; names: string[]; active: number; fallback: number } {
        const claims = [...this.claims.values()];
        const ready = this.slots.filter((s) => s.ready);
        return { ready: ready.length, names: ready.map((s) => s.id), active: claims.filter((c) => c.slot).length, fallback: claims.filter((c) => !c.slot).length };
    }

    public sync(ops: RenderOpsView, agents: readonly Agent[]): void {
        this.tick++;
        this.prepareRoster(agents);
        for (let i = 0; i < ops.count; i++) {
            const op = ops.ops[i];
            const p = op.type === RenderOpType.VFX ? op.particle : null;
            const film = p?.part?.filmId;
            if (!p || !film || p.part!.film === undefined) continue;
            const progress = Math.max(0, Math.min(1, op.vProgress));
            const claim = this.claim(p, film, progress);
            claim.progress = progress;
            claim.seen = this.tick;
            if (!claim.slot) continue;
            // 地面線用含 sortBias 的前緣（和連續圖的直立面相同）：沿視線往鏡頭移，螢幕位置不變，外圈不會被旁邊的高地切掉
            this.place(claim.slot, p, progress, op.tx, op.y + op.sortBias, op.ty);
        }
        for (const [p, claim] of this.claims) {
            if (claim.seen === this.tick) continue;
            if (claim.slot) this.release(claim.slot);
            this.claims.delete(p);
        }
    }

    /** 粒子物件會重複使用：換了招或進度倒退到開頭就當成新的一顆 */
    private claim(p: Particle, film: VFXFilmId, progress: number): Claim {
        let claim = this.claims.get(p);
        if (claim && claim.film === film) return claim;
        if (claim?.slot) this.release(claim.slot);
        const limit = this.constrained ? R3D_LIVE_ULT.MAX_ACTIVE_CONSTRAINED : R3D_LIVE_ULT.MAX_ACTIVE;
        const free = this.slots.filter((s) => s.owner).length < limit ? this.slots.find((s) => s.id === film && s.ready && !s.owner) ?? null : null;
        if (free) free.owner = p;
        claim = { slot: free, film, progress, seen: this.tick };
        this.claims.set(p, claim);
        return claim;
    }

    private place(slot: Slot, p: Particle, progress: number, x: number, groundY: number, drawnY: number): void {
        const recipe = this.vendor!.ults[slot.id];
        slot.fade.value = partEnvelope(p.partAnim, progress);
        slot.fx.update(liveUltSeconds(slot.id, recipe, progress));
        slot.root.visible = slot.fade.value > 0;
        slot.root.position.copy(WorldSpace.fromDrawn(x, groundY, drawnY, this.pos));
        slot.root.scale.setScalar(WorldSpace.groundLength(recipe.px * PartPainter.scaleAt(p, progress)));
    }

    private release(slot: Slot): void {
        slot.owner = null;
        slot.root.visible = false;
    }

    /** 場上單位帶的奧義逐招建立並非同步編譯；離場且沒在播的釋放 */
    private prepareRoster(agents: readonly Agent[]): void {
        const wanted = new Set<string>();
        for (const a of agents) for (const id of a.skillIds) if (id && id in VFX_FILMS) wanted.add(id);
        if (wanted.size === 0) return;
        if (!this.vendor) return this.load();
        for (let i = this.slots.length - 1; i >= 0; i--) {
            const s = this.slots[i];
            if (s.ready && !s.owner && !wanted.has(s.id) && this.slots.length > R3D_LIVE_ULT.KEEP) {
                this.drop(s);
                this.slots.splice(i, 1);
            }
        }
        if (this.preparing) return;
        for (const id of wanted) {
            if (id in this.vendor.ults && !this.slots.some((s) => s.id === id)) return void this.prepare(id as VFXFilmId);
        }
    }

    private load(): void {
        if (this.loading) return;
        this.loading = true;
        Promise.all([import('./eteru-ults'), import('./eteru-ults/ults.json')]).then(
            ([code, data]) => { this.vendor = { createVFX: code.createVFX, ults: data.default as unknown as Record<string, UltRecipe> }; },
            (e) => console.error('[LiveUlts] 即時奧義載入失敗，改播連續圖', e),
        );
    }

    private async prepare(id: VFXFilmId): Promise<void> {
        this.preparing = true;
        const recipe = this.vendor!.ults[id];
        const fx = this.vendor!.createVFX({ ...recipe.cfg, lod: this.constrained ? R3D_LIVE_ULT.LOD_CONSTRAINED : R3D_LIVE_ULT.LOD });
        const root = new Group();
        root.add(fx.group);
        const slot: Slot = { id, fx, root, fade: { value: 1 }, ready: false, owner: null, seen: 0 };
        adapt(fx.group, recipe.hidden, slot.fade);
        this.slots.push(slot);
        try {
            await this.backend.compileAsync(this.scene, this.camera, root);
            root.visible = false;
            if (this.disposed) return this.drop(slot);
            this.group.add(root);
            slot.ready = true;
        } catch (e) {
            console.error(`[LiveUlts] ${id} 編譯失敗，改播連續圖`, e);
        } finally {
            this.preparing = false;
        }
    }

    private drop(slot: Slot): void {
        slot.fx.dispose();
        slot.root.removeFromParent();
    }

    public dispose(): void {
        this.disposed = true;
        for (const s of this.slots) if (s.ready) this.drop(s);
        this.slots.length = 0;
        this.claims.clear();
        this.group.removeFromParent();
    }
}
