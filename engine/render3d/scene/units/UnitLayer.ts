// ╔══════════════════════════════════════════════════════════╗
// ║  UnitLayer — 單位場景層（開案書 §5.1 第 3 步）             ║
// ║  職責：每個看得到的 UNIT／CORPSE op 一隻模型：照           ║
// ║        computeUnitPose 擺位置、面向、動作、不透明度與      ║
// ║        受擊閃白；單位不在這一幀的 op 裡就從場景拿掉。      ║
// ║  上游：RenderPipeline.worldOps（排好的這一幀 op，          ║
// ║        op.unitFrame 是這一幀的 UnitFrame、op.time 是戰鬥   ║
// ║        時間）；模型來源是 UnitModelSource。                ║
// ║  [ARCH] 位置只經 WorldSpace.fromUnitFrame（RenderSpec §15  ║
// ║  「單位」），本檔不換算座標、不查地形高度。                ║
// ║  [ARCH] 模型、縮放和換色讀型錄。縮放為 null 時按頭頂高度。   ║
// ║  換模型重建本體，剪影、輪廓與合批跟著使用新的骨架。         ║
// ║  [ARCH] 動作每幀照 pose 求值。缺 clip 時用待機循環時間。    ║
// ║  mixer 不累加 dt。換動作時舊姿勢停在那一格，在              ║
// ║  R3D_UNIT.BLEND_S 秒（戰鬥時間）內讓完；時間倒回就直接換，  ║
// ║  暫停、倍速、回放因此對得上（ADR 0068）。                  ║
// ║  [ARCH] 前搖與放出去之後是同一個 clip 的前後兩半，各用一個 ║
// ║  action（releases）：打到那一刻直接接手、不過渡；收刀途中  ║
// ║  又起手才有東西可以過渡（ADR 0070）。                      ║
// ║  [ARCH] 正在揮刀的單位由 forEachSwing 交給 UnitTrail 畫刀光。║
// ║  [ARCH] sync 帶 RevealInput 時，每隻 isOcclusionVisible 的     ║
// ║  單位把頭肩橢圓與腳下地面線收進 RevealZones（障礙物淡出）。    ║
// ║  [ARCH] 被擋住的剪影（UnitXray）每隻一個網格，共用主網格的   ║
// ║  幾何與骨架；顯示與否只看 Agent 的活著、出界。              ║
// ║  [ARCH] 主角和受擊者依 outlineKindOf 掛輪廓到 outlineGroup；各網格 ║
// ║  共用本體骨架，在剪影後畫，外擴用畫布 CSS 尺寸（§15）。    ║
// ║  [ARCH] 繪製由 UnitBatches 合批（ADR 0043）：本檔只擺骨架，  ║
// ║  forEachBatchable 交出可以合批的；沒交出的照舊逐隻畫。       ║
// ║  [ARCH] 只讀不寫 Agent 與 UnitFrame。                      ║
// ║  [ARCH] 每隻自己的東西（材質、複製出來的骨架）在移除時     ║
// ║  釋放；幾何、貼圖、原型的材質屬於來源。這一幀不畫的單位    ║
// ║  （放逐中、模型沒載好）直接拿掉，回來時重新複製。          ║
// ╚══════════════════════════════════════════════════════════╝

import {
    AnimationAction,
    AnimationClip,
    AnimationMixer,
    Group,
    type Mesh,
    type MeshBasicMaterial,
    type MeshToonMaterial,
    Matrix4,
    type Object3D,
    Quaternion,
    type SkinnedMesh,
    Vector3,
} from 'three';
import { R3D_UNIT } from '../../../../constants/render3d';
import { resolveBodyType } from '../../../../data/units/appearance/bodyTypes';
import { projectionHeadHeight } from '../../../../data/units/appearance/projection';
import type { UnitAnimName } from '../../../../data/units/appearance/unitAnim';
import type { SwingClock } from '../../../../data/units/appearance/swing';
import { BLADE_FROM, createUnitModelChoice, resolveUnitModel, type UnitModelChoice } from '../../../../data/units/appearance/unitModels';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import type { Agent } from '../../../game';
import { RenderOpType, type RenderOpsView } from '../../../renderers/RenderList';
import { outlineKindOf } from '../../../renderers/units/outlineKind';
import { WorldSpace } from '../../WorldSpace';
import { bladePathOf } from './BladePath';
import { HEAD_BONE, headTopOf } from './HeadPoint';
import { UNIT_NO_HUE, cloneUnitMaterial, setUnitHue } from './UnitMaterial';
import type { UnitModelSource, UnitPrototype } from './UnitModelSource';
import type { UnitBatchItem, UnitBatchSource } from './UnitBatches';
import { UnitOutline } from './UnitOutline';
import { computeUnitPose, createUnitPose } from './UnitPose';
import type { RevealInput } from './RevealZones';
import { addXrayMeshes, createXrayMaterial, isOcclusionVisible, xrayCssColor } from './UnitXray';

/** 探針（window.__R3D__.info().units）與測試讀的統計；每次 sync 重算 */
export interface UnitLayerInfo {
    /** 這一幀的 UNIT＋CORPSE op 數 */
    ops: number;
    /** 場景裡畫了幾隻 */
    drawn: number;
    /** 模型還沒載好、這一幀沒畫的隻數 */
    pending: number;
    /** pose.visible 是 false、不畫的隻數（放逐中、拖曳預覽、屍體淡完） */
    hidden: number;
    /** 要的體型沒有匯出檔、退回別的體型的隻數（畫了的才算） */
    bodyFallback: number;
    /** 換了色相的隻數（三個以上陣營；畫了的才算） */
    recolored: number;
    /** 每隻的網格數（畫了的平均；合併成功是 1；沒有單位時是 0） */
    meshesPerUnit: number;
    /** 合併時沒併成功的零件總數（畫了的加總；0 才是每隻一個 draw call） */
    keptParts: number;
}

/** 一隻這一幀在揮刀（物件重用，不要留著） */
export interface UnitSwing {
    readonly agent: Agent;
    /** 刀在這個動作裡走過的路，模型空間（BladePath） */
    arc: Float32Array;
    /** 模型空間 → 場景 */
    readonly matrix: Matrix4;
    readonly clock: SwingClock;
}

interface UnitInstance {
    /** 揮動會留下光弧的職業才有（arcs 是每個出手動作的路）；swinging 是這一幀有沒有在揮 */
    readonly swing: UnitSwing | null;
    readonly arcs: Partial<Record<UnitAnimName, Float32Array | null>>;
    swinging: boolean;
    readonly file: string;
    readonly prototype: UnitPrototype;
    readonly root: Group;
    readonly body: Object3D;
    readonly material: MeshToonMaterial;
    readonly mixer: AnimationMixer;
    readonly actions: Partial<Record<UnitAnimName, AnimationAction>>;
    /** 攻擊與施法放出去之後用的 action（共用同一份軌） */
    readonly releases: Partial<Record<UnitAnimName, AnimationAction>>;
    readonly meshCount: number;
    /** 頭骨與頭頂在它座標裡的高度（HeadPoint）；沒有頭骨是 null */
    readonly head: { bone: Object3D; top: number } | null;
    /** 併成一個網格的單位交給 UnitBatches 的資料（物件重用）；沒併成就是 null，逐隻畫 */
    readonly batch: UnitBatchItem | null;
    /** 被擋住時畫的剪影網格（UnitXray）；開關由 UnitLayer 依「活著」與全場開關設 */
    readonly xray: readonly Mesh[];
    outline: { kind: NonNullable<ReturnType<typeof outlineKindOf>>; meshes: readonly Mesh[] } | null;
    /** 剪影現在用的陣營色（CSS 色碼）與據以算出它的陣營、外觀（換了才重算，免得每幀查皮膚） */
    xrayCss: string;
    xrayTeam: Agent['team'];
    xrayLook: Agent['look'];
    activeAction: AnimationAction | null;
    /** 換動作那一刻每個動作佔幾成；過渡完是空的 */
    readonly blend: Map<AnimationAction, number>;
    /** 過渡從哪個戰鬥時間開始、要幾秒；animTime 是上一次畫的時刻 */
    blendStart: number;
    blendSeconds: number;
    animTime: number;
    seen: number;
}

/** 放出去之後要接手的動作 */
const SWUNG = ['attack', 'cast'] as const satisfies readonly UnitAnimName[];
const tiltAxis = new Vector3();
const tiltTurn = new Quaternion();

export class UnitLayer implements UnitBatchSource {
    /** 掛進場景的群組；底下每隻單位一個根（rootOf 回傳的那個） */
    public readonly group = new Group();
    /** 被擋住的剪影網格（UnitXray）掛在這裡，不在單位的根底下；也要掛進場景 */
    public readonly xrayGroup = new Group();
    /** 主角的遮罩、實線與光暈掛在這裡，由 Render3D 加進場景。 */
    public readonly outlineGroup = new Group();

    private readonly source: UnitModelSource;
    private readonly instances = new Map<Agent, UnitInstance>();
    private readonly poseScratch = createUnitPose();
    private readonly choiceScratch: UnitModelChoice = createUnitModelChoice();
    private readonly stats: UnitLayerInfo = {
        ops: 0,
        drawn: 0,
        pending: 0,
        hidden: 0,
        bodyFallback: 0,
        recolored: 0,
        meshesPerUnit: 0,
        keptParts: 0,
    };
    private syncGen = 0;
    private readonly outlines = new UnitOutline();
    /** 剪影材質：每個陣營色一個（鍵是 CSS 色碼），同色的單位共用 */
    private readonly xrayMaterials = new Map<string, MeshBasicMaterial>();
    private xrayEnabled = true;

    constructor(source: UnitModelSource) {
        this.source = source;
    }

    /** 全場的剪影開關（只給工具用：量測時拍開與關的同一幀；預設開） */
    public setXrayEnabled(enabled: boolean): void {
        this.xrayEnabled = enabled;
    }

    public setOutlineCanvasSize(width: number, height: number): void {
        this.outlines.setCanvasSize(width, height);
    }

    /** 這一幀畫了幾隻（＝info().drawn） */
    public get drawn(): number {
        return this.stats.drawn;
    }

    /**
     * 照這一幀的 op 更新場景：逐一讀 UNIT／CORPSE op（op.unitFrame、op.time），其餘型別跳過。
     * reveal 不是 null 時，順便把每隻有剪影的單位的頭肩範圍收進 reveal.zones（障礙物局部淡出用）。
     * viewPx、shadowPx：場景的 1 單位在畫面緩衝、影子圖上各是幾個像素，用來挑細節層級（UnitLod；沒給＝最細）。
     */
    public sync(frame: RenderOpsView, reveal: RevealInput | null = null, viewPx = Infinity, shadowPx = Infinity): void {
        const gen = ++this.syncGen;
        let ops = 0;
        let drawn = 0;
        let pending = 0;
        let hidden = 0;
        let bodyFallback = 0;
        let recolored = 0;
        let totalMeshes = 0;
        let keptParts = 0;

        for (let i = 0; i < frame.count; i++) {
            const op = frame.ops[i];
            if (op.type !== RenderOpType.UNIT && op.type !== RenderOpType.CORPSE) continue;
            const unitFrame = op.unitFrame;
            if (!unitFrame) continue;
            const agent = unitFrame.agent;
            ops++;

            const pose = computeUnitPose(unitFrame, op.time, this.poseScratch);
            if (!pose.visible) {
                hidden++;
                continue;
            }

            const choice = resolveUnitModel(agent, this.choiceScratch);
            const proto = this.source.get(choice.file);
            if (!proto) {
                pending++;
                continue;
            }

            let inst = this.instances.get(agent);
            if (inst && (inst.file !== choice.file || inst.prototype !== proto)) {
                this.removeInstance(agent, inst);
                inst = undefined;
            }
            if (!inst) {
                inst = this.createInstance(choice.file, proto, agent);
                this.instances.set(agent, inst);
                this.group.add(inst.root);
            }
            inst.seen = gen;

            WorldSpace.fromUnitFrame(unitFrame, pose.airPx, inst.root.position);
            inst.root.rotation.set(0, pose.yawRad, 0);
            const headHeight = projectionHeadHeight(resolveBodyType(agent));
            const scale = choice.spec.scale ?? WorldSpace.heightLength(headHeight) / R3D_UNIT.MODEL_HEAD_TOP;
            inst.root.scale.setScalar(scale);
            proto.detail?.select(viewPx * scale, shadowPx * scale);

            // 純繪製身體動態只套在模型本體（inst.body）；腳底錨點（inst.root）、棋座、血條、點選框不動
            const invScale = 1 / scale;
            const { reaction } = pose;
            inst.body.position.set(0, WorldSpace.heightLength(pose.bodyLiftPx) * invScale, 0);
            inst.body.rotation.set(pose.leanRad * R3D_UNIT.LEAN_GAIN + Math.abs(pose.tumbleRad), 0, 0);
            const tilt = Math.hypot(reaction.tiltX, reaction.tiltY);
            if (tilt > 0) {
                // 世界的地面方向換到單位自己的方向（繞 Y 轉回 yaw）；朝 d 倒＝繞（上 × d）轉
                const cosY = Math.cos(pose.yawRad), sinY = Math.sin(pose.yawRad);
                const dx = (reaction.tiltX * cosY - reaction.tiltY * sinY) / tilt, dz = (reaction.tiltX * sinY + reaction.tiltY * cosY) / tilt;
                inst.body.quaternion.premultiply(tiltTurn.setFromAxisAngle(tiltAxis.set(dz, 0, -dx), tilt));
            }
            // 壓扁時往旁邊鼓，體積不變
            const wide = pose.scale / Math.sqrt(reaction.scaleY);
            inst.body.scale.set(wide, pose.scale * reaction.scaleY, wide);

            const arc = pose.swinging ? inst.arcs[pose.anim] : null;
            inst.swinging = !!arc;
            if (inst.swing && arc) {
                inst.swing.arc = arc;
                inst.root.updateMatrix();
                inst.body.updateMatrix();
                inst.swing.matrix.multiplyMatrices(inst.root.matrix, inst.body.matrix);
                Object.assign(inst.swing.clock, pose.clock);
            }

            this.applyAnimation(inst, pose.anim, pose.released, pose.progress, pose.loopTime, op.time);

            inst.material.opacity = pose.alpha;
            // three 把「不透明」編進著色器（OPAQUE 會把 alpha 釘成 1）：切換時要 needsUpdate 才會換，否則淡出不會顯示
            const transparent = pose.alpha < 1;
            if (inst.material.transparent !== transparent) {
                inst.material.transparent = transparent;
                inst.material.needsUpdate = true;
            }
            inst.material.emissiveIntensity = R3D_UNIT.MIN_LIGHT + pose.flash * R3D_UNIT.HIT_FLASH_GAIN;

            const hue = choice.spec.recolor ? agent.look?.hue ?? UNIT_NO_HUE : UNIT_NO_HUE;
            setUnitHue(inst.material, hue);
            if (inst.batch) {
                inst.batch.hue = hue;
                inst.batch.opaque = !transparent;
                inst.batch.light = inst.material.emissiveIntensity;
            }

            // 活著、沒出界才有剪影；局部淡出用同一個條件
            const occludable = isOcclusionVisible(agent);
            const xrayOn = this.xrayEnabled && occludable;
            if (inst.xrayTeam !== agent.team || inst.xrayLook !== agent.look) this.retintXray(inst, agent);
            if (inst.batch) inst.batch.xrayOn = xrayOn;
            for (const mesh of inst.xray) {
                if (mesh.visible !== xrayOn) mesh.visible = xrayOn;
            }
            if (reveal && occludable) {
                // 淡出範圍：以頭肩為中心的橢圓（2D 世界座標；腳底畫在 (footX, drawY − 離地高度)，頭頂再往上一個頭頂高度）
                const headY = unitFrame.drawY - pose.airPx - headHeight * (1 - R3D_UNIT.REVEAL_CENTER_DROP);
                reveal.zones.add(
                    unitFrame.footX, headY,
                    headHeight * R3D_UNIT.REVEAL_RX_RATIO, headHeight * R3D_UNIT.REVEAL_RY_RATIO,
                    inst.root.position.z, reveal.centerX, reveal.centerY,
                );
            }

            const outlineKind = outlineKindOf(agent, op.time);
            if (outlineKind !== (inst.outline?.kind ?? null)) {
                this.removeOutline(inst);
                if (outlineKind !== null) {
                    const meshes = this.outlines.addMeshes(inst.body, inst.material, inst.prototype.material, outlineKind, this.outlineGroup);
                    inst.outline = { kind: outlineKind, meshes };
                }
            }

            drawn++;
            if (choice.bodyFallback) bodyFallback++;
            if (hue !== UNIT_NO_HUE) recolored++;
            totalMeshes += inst.meshCount;
            keptParts += proto.kept;
        }

        for (const [agent, inst] of this.instances) {
            if (inst.seen !== gen) {
                this.removeInstance(agent, inst);
            }
        }

        this.stats.ops = ops;
        this.stats.drawn = drawn;
        this.stats.pending = pending;
        this.stats.hidden = hidden;
        this.stats.bodyFallback = bodyFallback;
        this.stats.recolored = recolored;
        this.stats.meshesPerUnit = drawn > 0 ? totalMeshes / drawn : 0;
        this.stats.keptParts = keptParts;
    }

    public info(): UnitLayerInfo {
        return { ...this.stats };
    }

    /** 這隻單位在場景裡的根（position＝腳底、rotation.y＝面向、scale＝等比縮放）；這一幀沒畫就是 null */
    public rootOf(agent: Agent): Object3D | null {
        return this.instances.get(agent)?.root ?? null;
    }

    /** 這一幀頭頂在場景的哪裡（跟著動作走，HeadMarks 用）；沒畫、沒有頭骨回 false */
    public headTop(agent: Agent, out: Vector3): boolean {
        const head = this.instances.get(agent)?.head;
        if (!head) return false;
        head.bone.updateWorldMatrix(true, false);
        out.set(0, head.top, 0).applyMatrix4(head.bone.matrixWorld);
        return true;
    }

    /** 逐一走過這一幀畫了的單位（探針把每隻的腳底投到畫布上用） */
    public forEach(visit: (agent: Agent, root: Object3D) => void): void {
        for (const [agent, inst] of this.instances) {
            visit(agent, inst.root);
        }
    }

    /** 逐一走過這一幀在揮刀的單位（刀光用） */
    public forEachSwing(visit: (swing: UnitSwing) => void): void {
        for (const inst of this.instances.values()) {
            if (inst.swing && inst.swinging) visit(inst.swing);
        }
    }

    /** 逐一走過這一幀併成一個網格的單位（UnitBatches 合批用） */
    public forEachBatchable(visit: (item: UnitBatchItem) => void): void {
        for (const inst of this.instances.values()) {
            if (inst.batch) visit(inst.batch);
        }
    }

    /** 拿掉所有單位，釋放單位層持有的材質與輪廓幾何。原型的幾何與貼圖屬於來源。 */
    public dispose(): void {
        for (const [agent, inst] of this.instances) {
            this.removeInstance(agent, inst);
        }
        for (const material of this.xrayMaterials.values()) material.dispose();
        this.xrayMaterials.clear();
        this.outlines.disposeGeometries();
        this.outlines.disposeMaterials();
        this.stats.ops = 0;
        this.stats.drawn = 0;
        this.stats.pending = 0;
        this.stats.hidden = 0;
        this.stats.bodyFallback = 0;
        this.stats.recolored = 0;
        this.stats.meshesPerUnit = 0;
        this.stats.keptParts = 0;
    }

    /** 這個陣營色的剪影材質（第一次用到才建） */
    private xrayMaterialFor(css: string): MeshBasicMaterial {
        let material = this.xrayMaterials.get(css);
        if (!material) {
            material = createXrayMaterial(css);
            this.xrayMaterials.set(css, material);
        }
        return material;
    }

    /** 陣營或外觀換了（換局、換色）：剪影改用新的陣營色 */
    private retintXray(inst: UnitInstance, agent: Agent): void {
        inst.xrayTeam = agent.team;
        inst.xrayLook = agent.look;
        const css = xrayCssColor(agent);
        if (css === inst.xrayCss) return;
        inst.xrayCss = css;
        const material = this.xrayMaterialFor(css);
        for (const mesh of inst.xray) mesh.material = material;
        if (inst.batch) inst.batch.xrayColor = material.color;
    }

    private createInstance(file: string, prototype: UnitPrototype, agent: Agent): UnitInstance {
        const root = new Group();
        const body = cloneSkinned(prototype.root);
        root.add(body);
        const material = cloneUnitMaterial(prototype.material);
        let meshCount = 0;
        let skinned: SkinnedMesh | null = null;
        body.traverse((o) => {
            const mesh = o as Mesh;
            if (!mesh.isMesh) return;
            // 只換原型材質的那些網格；合併時留下沒併的零件（材質不同）保留它自己的
            if (mesh.material === prototype.material) mesh.material = material;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.frustumCulled = false;
            if ((mesh as SkinnedMesh).isSkinnedMesh && mesh.material === material) skinned = mesh as SkinnedMesh;
            meshCount++;
        });
        const xrayCss = xrayCssColor(agent);
        const xrayMaterial = this.xrayMaterialFor(xrayCss);
        const xray = addXrayMeshes(body, material, xrayMaterial, this.xrayGroup);
        const batch: UnitBatchItem | null = skinned && meshCount === 1 && xray.length === 1
            ? { prototype, mesh: skinned, xray: xray[0], opaque: true, light: material.emissiveIntensity, hue: UNIT_NO_HUE, xrayOn: false, xrayColor: xrayMaterial.color }
            : null;
        const mixer = new AnimationMixer(body);
        const actions: Partial<Record<UnitAnimName, AnimationAction>> = {};
        for (const [name, clip] of Object.entries(prototype.clips) as [UnitAnimName, AnimationClip | undefined][]) {
            if (clip) actions[name] = mixer.clipAction(clip);
        }
        const releases: Partial<Record<UnitAnimName, AnimationAction>> = {};
        for (const name of SWUNG) {
            const clip = prototype.clips[name];
            if (clip) releases[name] = mixer.clipAction(new AnimationClip(`${clip.name}:release`, clip.duration, clip.tracks));
        }
        const from = BLADE_FROM[agent.role], arcs: UnitInstance['arcs'] = {};
        if (from !== undefined) for (const name of SWUNG) arcs[name] = bladePathOf(prototype, name, from);
        const arc = arcs.attack;
        const swing: UnitSwing | null = arc ? { agent, arc, matrix: new Matrix4(), clock: { tau: 0, windup: 0, release: null } } : null;
        const bone = body.getObjectByName(HEAD_BONE), top = headTopOf(prototype), head = bone && top !== null ? { bone, top } : null;
        return { swing, head, arcs, swinging: false, file, prototype, root, body, material, mixer, actions, releases, meshCount, batch, xray, outline: null, xrayCss, xrayTeam: agent.team, xrayLook: agent.look, activeAction: null, blend: new Map(), blendStart: 0, blendSeconds: 0, animTime: 0, seen: this.syncGen };
    }

    private applyAnimation(inst: UnitInstance, anim: UnitAnimName, released: boolean, progress: number | null, loopTime: number, time: number): void {
        const requested = (released ? inst.releases : inst.actions)[anim];
        const action = requested ?? inst.actions.idle ?? null;
        if (!action) return;
        if (inst.activeAction !== action) {
            const windup = released && inst.activeAction === inst.actions[anim] ? inst.activeAction : null;
            if (windup) {
                // 打到的那一刻：同一個 clip 往下播，前搖還沒過渡完的也在這裡到位
                for (const from of inst.blend.keys()) from.stop();
                inst.blend.clear();
                windup.stop();
            }
            const old = windup ? null : inst.activeAction;
            // 還在過渡就又換：從現在的混合比例接下去
            if (old && inst.blend.size === 0) inst.blend.set(old, 1);
            for (const from of inst.blend.keys()) inst.blend.set(from, from.getEffectiveWeight());
            if (old && !inst.blend.has(action)) inst.blend.set(action, 0);
            inst.blendStart = inst.animTime;             // 從上一次畫的時刻算：跳很遠之後才換就沒有過渡
            inst.blendSeconds = R3D_UNIT.BLEND_S[anim];
            if (!action.isRunning()) action.reset().play();
            if (windup) action.setEffectiveWeight(1);    // 上一次讓給別的動作時留在 0
            inst.activeAction = action;
        }
        if (inst.blend.size > 0) {
            // 時間倒回（seek）：過渡沒有意義，直接換
            const u = time < inst.animTime ? 1 : Math.min(1, (time - inst.blendStart) / inst.blendSeconds);
            const eased = u * u * (3 - 2 * u);
            for (const [from, share] of inst.blend) {
                if (from === action) from.setEffectiveWeight(share + (1 - share) * eased);
                else if (u >= 1) from.stop();
                else from.setEffectiveWeight(share * (1 - eased));
            }
            if (u >= 1) inst.blend.clear();
        }
        inst.animTime = time;
        const duration = action.getClip().duration;
        if (duration > 0) {
            action.time = requested && progress !== null
                ? Math.min(Math.max(0, progress), R3D_UNIT.CLIP_END) * duration
                : ((loopTime % duration) + duration) % duration;
        } else {
            action.time = 0;
        }
        inst.mixer.update(0);
    }

    private removeOutline(inst: UnitInstance): void {
        if (!inst.outline) return;
        for (const mesh of inst.outline.meshes) mesh.removeFromParent();
        inst.outline = null;
    }

    private removeInstance(agent: Agent, inst: UnitInstance): void {
        this.removeOutline(inst);
        inst.mixer.stopAllAction();
        inst.mixer.uncacheRoot(inst.body);
        inst.root.removeFromParent();
        for (const mesh of inst.xray) mesh.removeFromParent();
        inst.material.dispose();
        // 骨架是每隻複製出來的，它的骨頭貼圖只有 Skeleton.dispose 會釋放
        inst.body.traverse((o) => {
            const skinned = o as SkinnedMesh;
            if (skinned.isSkinnedMesh) skinned.skeleton.dispose();
        });
        this.instances.delete(agent);
    }
}
