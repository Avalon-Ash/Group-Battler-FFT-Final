// ╔══════════════════════════════════════════════════════════╗
// ║  LiveUlts — 奧義主體在 3D 場景裡即時運算（ADR 0059）       ║
// ║  職責：把連續圖粒子（零件 kind 'film' 的奧義）換成參考包的 ║
// ║        原始特效，每幀重算，不受連續圖 24 格的限制。        ║
// ║  上游：Render3D 每幀在橋記錄之前呼叫 sync；位置、縮放、    ║
// ║        淡入淡出、進度全讀粒子與 VFX op，暫停、慢動作、      ║
// ║        回放因此和其他特效一致。                            ║
// ║  [ARCH] 參數（時間、大小、要藏的貼地網格）由               ║
// ║        tools/assets/vfx-film/bake.mjs 算進 ults.json，和   ║
// ║        當備援的連續圖同一份配方。                          ║
// ║  [ARCH] 一顆粒子第一次出現時決定走即時或連續圖，播完前     ║
// ║        不換；還沒編好或載入失敗的走連續圖（handles 回 false， ║
// ║        畫家橋照舊記錄）。編好的那招不再載連續圖            ║
// ║        （FilmSheets.setFilmReplaced），省記憶體。          ║
// ║  [ARCH] 全部奧義在世界閘門開門前編好，開戰後不編譯。    ║
// ║  [ARCH] 材質只寫顏色，不寫 HDR 緩衝的 alpha（那是特效權重，║
// ║        FxToneMapping 讀）。畫序在橋與疊光扣除之後、單位    ║
// ║        剪影之前。                                          ║
// ╚══════════════════════════════════════════════════════════╝

import { AddEquation, AdditiveBlending, BoxGeometry, Color, CustomBlending, Group, OneFactor, OneMinusSrcAlphaFactor, SrcAlphaFactor, Vector3, ZeroFactor, type Camera, type Mesh, type Object3D, type Scene, type ShaderMaterial } from 'three';
import { R3D_LIVE_ULT } from '../../../constants/render3d';
import { VFX_FILMS, type VFXFilmId } from '../../../data/vfx/parts/filmManifest';
import type { Particle } from '../../presentation/vfx/state';
import { partEnvelope, PartPainter } from '../../presentation/vfx/renderers/painters/PartPainter';
import { RenderOpType } from '../../renderers/RenderList';
import type { RenderOpsView } from '../../renderers/RenderList';
import type { EventLightCandidates } from '../../renderers/bridge/EventLightCandidates';
import type { PartLight } from '../../renderers/vfxparts/PartSpec';
import { isMemoryConstrainedDevice } from '../../renderers/RenderQuality';
import { setFilmReplaced } from '../../renderers/vfxparts/FilmSheets';
import type { EteruEffect } from './eteru-ults';
import type { Backend } from '../backend/Backend';
import type { LoadLedger } from '../loading/LoadLedger';
import { WorldSpace } from '../WorldSpace';
import { VolumePass } from './VolumePass';

const LEDGER_OWNER = 'live-ults';

interface UltRecipe { source?: keyof typeof ULT_BUNDLES; cfg: object; from: number; hit: number; to: number; px: number; hidden: number[]; /** 特效水平位移（特效單位）：連續圖把畫面中線對在亮部中心的招才有 */ ox?: number }
interface Slot { id: VFXFilmId; recipe: UltRecipe; createVFX: CreateVFX; fx: EteruEffect; root: Group; volumes: VolumePass[]; fade: { value: number }; hot: { value: number }; light: PartLight; glow: number; lightRadius: number; at: Vector3; ready: boolean; owner: Particle | null }
interface Claim { slot: Slot | null; film: VFXFilmId; seen: number }
type CreateVFX = typeof import('./eteru-ults').createVFX;
const ULT_BUNDLES = {
    legacy: () => import('./eteru-ults'),
    atlas: () => import('./eteru-ults/atlas'),
};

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
function adapt(root: Object3D, hidden: readonly number[], fade: { value: number }, hot: { value: number }): void {
    let index = 0;
    root.traverse((o) => {
        if (hidden.includes(index++)) o.layers.disableAll();
        o.renderOrder = R3D_LIVE_ULT.RENDER_ORDER + o.renderOrder * R3D_LIVE_ULT.INNER_ORDER_STEP;
        const material = (o as { material?: ShaderMaterial | ShaderMaterial[] }).material;
        for (const m of material ? [material].flat() : []) {
            // 配方只挑材質全是 ShaderMaterial 的特效（bake.mjs 會警告）；萬一混進別的，整個物件藏起來，不讓它不淡出、不受後製地留在場上
            if (!m.uniforms) { o.visible = false; continue; }
            if (m.uniforms.uLiveFade) continue;
            m.uniforms = { ...m.uniforms, uLiveFade: fade, uLiveHot: hot };
            const additive = m.blending === AdditiveBlending;
            // 加法改成「越亮越蓋住後面」：來源的 alpha 填自己的亮度當遮蓋量（不寫進緩衝的 alpha），多層疊起來會收斂不會爆掉，
            // 核心又可以超過 1 讓泛光亮起來（uLiveHot：命中那一刻最高）。逐色頻的濾色做不到，來源超過 1 會把底扣成負的
            // 原特效在 sRGB 畫布上疊光，不透明度 a 的光換回線性是 a^2.2；照線性直接乘，柔邊會糊成實心的一片
            const premultiplied = additive || m.premultipliedAlpha;
            const scaled = additive && !m.premultipliedAlpha ? 'gl_FragColor.rgb *= pow(clamp(gl_FragColor.a, 0.0, 1.0) * uLiveFade, SRGB_GAMMA);' : premultiplied ? 'gl_FragColor *= uLiveFade;' : 'gl_FragColor.a *= uLiveFade;';
            // 原特效沒做色調映射的材質只截在 1（烘圖的 8 位元畫布也是這樣）
            const tone = m.toneMapped && m.fragmentShader.includes('<tonemapping_fragment>') ? 'liveFilmic(gl_FragColor.rgb)' : 'clamp(gl_FragColor.rgb, 0.0, 1.0)';
            m.fragmentShader = `uniform float uLiveFade;\nuniform float uLiveHot;\n${FILMIC}\n${m.fragmentShader.replace(/void\s+main\s*\(\s*(?:void)?\s*\)/, 'void renderLive()')}\nvoid main(){ renderLive(); gl_FragColor.rgb = ${tone}; ${scaled} float peak = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b)); ${additive ? 'gl_FragColor.a = clamp(dot(gl_FragColor.rgb, vec3(0.34)), 0.0, 1.0);' : ''} gl_FragColor.rgb *= 1.0 + uLiveHot * smoothstep(0.45, 1.0, peak); }`;
            m.blending = CustomBlending;
            m.blendEquation = AddEquation;
            m.blendSrc = premultiplied ? OneFactor : SrcAlphaFactor;
            m.blendDst = OneMinusSrcAlphaFactor;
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
    private readonly enabled: boolean;
    private ledgerBytes = 0;
    private tick = 0;
    /** 累計幾次施放走即時、幾次退回連續圖（量測讀） */
    private readonly casts = { live: 0, film: 0 };
    private disposed = false;

    constructor(private readonly scene: Scene, private readonly camera: Camera, private readonly backend: Backend, private readonly ledger: LoadLedger, search: string) {
        this.enabled = new URLSearchParams(search).get(R3D_LIVE_ULT.QUERY_KEY) !== '0';
        scene.add(this.group);
    }

    /** 畫家橋略過這顆粒子（即時特效已經在畫） */
    public readonly handles = (p: Particle): boolean => !!this.claims.get(p)?.slot;

    public stats(): { ready: number; names: string[]; active: number; fallback: number; casts: { live: number; film: number } } {
        const claims = [...this.claims.values()];
        const ready = this.slots.filter((s) => s.ready);
        return { ready: ready.length, names: ready.map((s) => s.id), active: claims.filter((c) => c.slot).length, fallback: claims.filter((c) => !c.slot).length, casts: { ...this.casts } };
    }

    public sync(ops: RenderOpsView): void {
        this.tick++;
        for (let i = 0; i < ops.count; i++) {
            const op = ops.ops[i];
            const p = op.type === RenderOpType.VFX ? op.particle : null;
            const film = p?.part?.filmId;
            if (!p || !film || p.part!.film === undefined) continue;
            const progress = Math.max(0, Math.min(1, op.vProgress));
            const claim = this.claim(p, film);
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

    /** 粒子物件會重複使用：換了招就當成新的一顆（同一招接著用沒關係，畫面只由進度決定） */
    private claim(p: Particle, film: VFXFilmId): Claim {
        let claim = this.claims.get(p);
        if (claim && claim.film === film) return claim;
        if (claim?.slot) this.release(claim.slot);
        const same = this.slots.filter((s) => s.id === film && s.ready);
        // 同一招同時有第二個：再建一份（著色器和第一份共用，不編譯），之後重複使用
        // shortcut: 同時數量不設上限，20 人混戰量到最多 8 招；要支援更大的場面時再加上限與退路
        const first = same[0];
        const free = same.find((s) => !s.owner) ?? (first ? this.show(this.build(film, first.recipe, first.createVFX)) : null);
        if (free) {
            free.owner = p;
            this.group.add(free.root);
        }
        this.casts[free ? 'live' : 'film']++;
        claim = { slot: free, film, seen: this.tick };
        this.claims.set(p, claim);
        return claim;
    }

    private place(slot: Slot, p: Particle, progress: number, x: number, groundY: number, drawnY: number): void {
        const { recipe } = slot;
        slot.fade.value = partEnvelope(p.partAnim, progress);
        const { pre, post, width } = VFX_FILMS[slot.id];
        const since = progress * (pre + post) - pre, H = R3D_LIVE_ULT.HOT, G = R3D_LIVE_ULT.LIGHT;
        const flash = since < 0 ? 0 : Math.exp(-since / H.FALL_S);
        slot.hot.value = since < 0 ? H.WINDUP : H.REST + H.PEAK * flash;
        slot.glow = slot.fade.value * (since < 0 ? G.WINDUP[0] + (G.WINDUP[1] - G.WINDUP[0]) * (1 + since / pre) : G.REST + G.PEAK * flash);
        slot.lightRadius = width * G.RADIUS_OF_WIDTH * PartPainter.scaleAt(p, progress);
        slot.at.set(x, drawnY, groundY);
        slot.fx.update(liveUltSeconds(slot.id, recipe, progress));
        slot.root.visible = slot.fade.value > 0;
        slot.root.position.copy(WorldSpace.fromDrawn(x, groundY, drawnY, this.pos));
        slot.root.scale.setScalar(WorldSpace.groundLength(recipe.px * PartPainter.scaleAt(p, progress)));
    }

    /** 主畫面之前：在播的火焰體積先畫進小圖（VolumePass） */
    public drawVolumes(width: number, height: number): void {
        for (const s of this.slots) {
            if (s.owner || s.root.parent) for (const v of s.volumes) v.draw(this.backend, this.camera, width, height);
        }
    }

    /** 畫不畫（量測用，Render3D.setLayerVisible）：計算照跑 */
    public setDrawn(drawn: boolean): void {
        this.group.visible = drawn;
    }

    /** 正在播的特效把光打在地面、單位與岩壁上（顏色＝配方的主色；命中那一刻最亮）。畫家橋收完零件光之後呼叫 */
    public emitLights(candidates: EventLightCandidates): void {
        for (const s of this.slots) {
            if (!s.owner || !s.root.visible || s.glow <= 0) continue;
            candidates.add(s.at.x, s.at.y - R3D_LIVE_ULT.LIGHT.HEIGHT_PX, s.at.z, false, s.light, s.lightRadius, s.glow);
        }
    }

    /** 沒在播的不留在場景樹：three 每幀會更新整棵樹的世界矩陣，看不見的也算 */
    private release(slot: Slot): void {
        slot.owner = null;
        slot.root.visible = false;
        slot.root.removeFromParent();
    }

    /**
     * 世界閘門開門前（Render3D.preload）：下載參考包，全部奧義一次平行編好。
     * 單位是開門後才上場的，等名單出來再編就會在開戰後編譯（r3d:load-check 不准）。載不到就一直播連續圖。
     */
    public async preload(): Promise<void> {
        if (!this.enabled) return;
        try {
            const { default: data } = await import('./eteru-ults/ults.json');
            const recipes = Object.entries(data as Record<string, UltRecipe>);
            await Promise.all(Object.entries(ULT_BUNDLES).map(async ([key, load]) => {
                const entries = recipes.filter(([, recipe]) => (recipe.source ?? 'legacy') === key);
                if (!entries.length || this.disposed) return;
                try {
                    const { createVFX } = await load();
                    if (this.disposed) return;
                    await Promise.all(entries.map(([id, recipe]) => this.prepare(id as VFXFilmId, recipe, createVFX)));
                } catch (e) {
                    console.error(`[LiveUlts] ${key} 載入失敗，改播連續圖`, e);
                }
            }));
        } catch (e) {
            console.error('[LiveUlts] 即時奧義載入失敗，改播連續圖', e);
        }
    }

    private build(id: VFXFilmId, recipe: UltRecipe, createVFX: CreateVFX): Slot {
        const fx = createVFX({ ...recipe.cfg, lod: this.constrained ? R3D_LIVE_ULT.LOD_CONSTRAINED : R3D_LIVE_ULT.LOD });
        const root = new Group();
        root.add(fx.group);
        fx.group.position.x = recipe.ox ?? 0;
        const main = new Color((recipe.cfg as { colors: string[] }).colors[1]).convertLinearToSRGB();
        const slot: Slot = { id, recipe, createVFX, fx, root, volumes: [], fade: { value: 1 }, hot: { value: 0 }, light: { radius: 1, color: [main.r, main.g, main.b] }, glow: 0, lightRadius: 0, at: new Vector3(), ready: false, owner: null };
        adapt(fx.group, recipe.hidden, slot.fade, slot.hot);
        // 參考包的火焰體積（inferno.js）：一個方盒，片段沿視線取樣 flowTex
        fx.group.traverse((o) => {
            const mesh = o as Mesh;
            if (mesh.isMesh && mesh.geometry instanceof BoxGeometry && (mesh.material as ShaderMaterial).uniforms?.flowTex) slot.volumes.push(new VolumePass(mesh));
        });
        return slot;
    }

    /** 記帳，從此可以用（播的時候才掛進場景，claim） */
    private show(slot: Slot): Slot {
        slot.root.visible = false;
        const bytes = slot.fx.estimateBytes();
        this.ledger.add(LEDGER_OWNER, bytes);
        this.ledgerBytes += bytes;
        slot.ready = true;
        this.slots.push(slot);
        return slot;
    }

    private async prepare(id: VFXFilmId, recipe: UltRecipe, createVFX: CreateVFX): Promise<void> {
        let slot: Slot | undefined;
        try {
            slot = this.build(id, recipe, createVFX);
            await Promise.all([this.backend.compileAsync(this.scene, this.camera, slot.root), ...slot.volumes.map((v) => v.compile(this.backend, this.scene, this.camera))]);
            if (this.disposed) return this.drop(slot);
            this.show(slot);
            setFilmReplaced(id, true);
        } catch (e) {
            if (slot) this.drop(slot);
            console.error(`[LiveUlts] ${id} 編譯失敗，改播連續圖`, e);
        }
    }

    /**
     * 暖機：每招的根節點打開、完全透明地畫一次，讓驅動程式先準備好。
     * 舊包沿用初始畫面，Atlas 取落地後的畫面。回傳還原函式。
     */
    public prepareWarmup(): () => void {
        const idle = this.slots.filter((s) => !s.root.visible);
        for (const s of idle) {
            // Atlas 在第 0 秒的實例數為 0，取落地後一格，把岩塊、火線與煙體積都送進實際繪製。
            if (s.recipe.source === 'atlas') s.fx.update((s.recipe.hit + s.recipe.to) / 2);
            this.group.add(s.root);
            s.root.visible = true;
            s.fade.value = 0;
        }
        this.drawVolumes(1, 1);
        return () => { for (const s of idle) { s.root.visible = false; s.root.removeFromParent(); } };
    }

    private drop(slot: Slot): void {
        slot.fx.dispose();
        for (const v of slot.volumes) v.dispose();
        slot.root.removeFromParent();
    }

    public dispose(): void {
        this.disposed = true;
        for (const s of this.slots) {
            setFilmReplaced(s.id, false);
            this.drop(s);
        }
        this.ledger.remove(LEDGER_OWNER, this.ledgerBytes);
        this.ledgerBytes = 0;
        this.slots.length = 0;
        this.claims.clear();
        this.group.removeFromParent();
    }
}
