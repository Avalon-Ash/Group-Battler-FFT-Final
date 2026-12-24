// 單位場景層（engine/render3d/scene/units/UnitLayer、UnitMerge；開案書 render-arch §5.1 第 3 步、RenderSpec §15「單位」）。
// 不經 GL、不載檔：模型來源是假的原型（一根骨頭一個方塊），骨架複製、AnimationMixer、材質在 node 裡都跑得起來。
//   UnitLayer：每個看得到的 UNIT／CORPSE op 一隻模型；位置、動作、面向、不透明度全部照 computeUnitPose 與
//              WorldSpace.fromUnitFrame，不自己讀 Agent 的計時器、不自己換算座標。
//   UnitMerge：一隻角色的子網格併成一個 SkinnedMesh（一隻一個 draw call）。
import { describe, it, expect } from 'vitest';
import {
    AnimationClip, Bone, BoxGeometry, BufferAttribute, Color, DataTexture, EqualStencilFunc, GreaterDepth, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, MeshToonMaterial,
    Object3D, OrthographicCamera, Skeleton, SkinnedMesh, VectorKeyframeTrack, Vector3,
} from 'three';
import { RevealZones } from '../engine/render3d/scene/units/RevealZones';
import { UnitLayer } from '../engine/render3d/scene/units/UnitLayer';
import { createXrayMaterial, xrayCssColor } from '../engine/render3d/scene/units/UnitXray';
import { mergeUnit } from '../engine/render3d/scene/units/UnitMerge';
import type { UnitModelSource, UnitPrototype } from '../engine/render3d/scene/units/UnitModelSource';
import { SWING } from '../data/units/appearance/swing';
import { createGameEvent } from '../engine/events/GameEventPool';
import { unitBeats } from '../engine/presentation/vfx/UnitBeats';
import { DEFAULT_SKILL_DB } from '../skillDatabase';
import { computeUnitPose, createUnitPose } from '../engine/render3d/scene/units/UnitPose';
import { WorldSpace } from '../engine/render3d/WorldSpace';
import { RenderList, RenderOpType } from '../engine/renderers/RenderList';
import { UnitFrameStore } from '../engine/renderers/frame/UnitFrame';
import { UnitRenderSystem } from '../engine/presentation/unit/UnitSystem';
import { PointerProjector } from '../engine/math/PointerProjector';
import { Agent } from '../engine/core/Agent';
import type { MapConfig } from '../engine/utils';
import { projectionHeadHeight } from '../data/units/appearance/projection';
import { resolveBodyType } from '../data/units/appearance/bodyTypes';
import type { UnitAnimName } from '../data/units/appearance/unitAnim';
import { resolveUnitModel } from '../data/units/appearance/unitModels';
import { FACTION_TINT } from '../data/units/factionTint';
import { UNIT_BODY } from '../constants';
import { R3D_SPACE, R3D_STENCIL, R3D_UNIT } from '../constants/render3d';
import { AnimState, Role, Team } from '../types';

const CFG: MapConfig = { w: 10, h: 10, offsetX: 40, offsetY: -25, layout: 'FLAT' };
const VIEW = { x: 60, y: -10, zoom: 1.3 };
const LW = 1280;
const LH = 720;
const HEIGHTS: Record<string, number> = { '0,0': 24, '1,0': 72, '2,1': 48 };
const heightAt = (q: number, r: number) => HEIGHTS[`${q},${r}`] ?? 0;
const T = 7.25;

/** 假原型的每個動作：骨頭 tip 的 y 從 base 走到 base＋1，長度各不相同。讀 tip.position.y 就知道在播哪個動作、播到哪 */
const ANIMS: Record<UnitAnimName, { base: number; duration: number }> = {
    idle: { base: 10, duration: 1.0 },
    walk: { base: 20, duration: 0.8 },
    attack: { base: 30, duration: 1.5 },
    cast: { base: 40, duration: 2.0 },
    hit: { base: 50, duration: 0.5 },
    death: { base: 60, duration: 2.5 },
    stun: { base: 70, duration: 1.5 },
    pushed: { base: 80, duration: 0.5 },
    pulled: { base: 90, duration: 0.5 },
    root: { base: 100, duration: 1.4 },
    flee: { base: 110, duration: 0.7 },
};

function fakePrototype(file: string, kept = 0): UnitPrototype {
    const rootBone = new Bone();
    rootBone.name = 'root';
    const tip = new Bone();
    tip.name = 'tip';
    rootBone.add(tip);
    const geometry = new BoxGeometry(1, 2, 1);
    const count = geometry.getAttribute('position').count;
    const skinIndex = new Uint16Array(count * 4);
    const skinWeight = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) skinWeight[i * 4] = 1;
    geometry.setAttribute('skinIndex', new BufferAttribute(skinIndex, 4));
    geometry.setAttribute('skinWeight', new BufferAttribute(skinWeight, 4));
    const map = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    const material = new MeshToonMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: R3D_UNIT.MIN_LIGHT });
    const mesh = new SkinnedMesh(geometry, material);
    const root = new Group();
    root.userData.file = file;
    root.add(rootBone, mesh);
    mesh.bind(new Skeleton([rootBone, tip]));
    const clips: Partial<Record<UnitAnimName, AnimationClip>> = {};
    for (const [name, a] of Object.entries(ANIMS) as [UnitAnimName, { base: number; duration: number }][]) {
        clips[name] = new AnimationClip(name, a.duration, [new VectorKeyframeTrack('tip.position', [0, a.duration], [0, a.base, 0, 0, a.base + 1, 0])]);
    }
    // 合併時沒併成功的零件：掛在骨頭上的一般網格，材質和圖集的不同
    for (let i = 0; i < kept; i++) {
        const part = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial());
        part.name = `Kept${i}`;
        tip.add(part);
    }
    return { root, clips, material, kept, triangles: 12 };
}

/** 假的模型來源：ready 裡有的檔回原型，其餘回 null（還沒載好）；記下每個檔被問過 */
function fakeSource(readyFiles: string[], keptParts = 0) {
    const prototypes = new Map<string, UnitPrototype>();
    const asked = new Set<string>();
    const ready = new Set(readyFiles);
    const source: UnitModelSource = {
        failed: 0,
        get(file) {
            asked.add(file);
            if (!ready.has(file)) return null;
            let p = prototypes.get(file);
            if (!p) { p = fakePrototype(file, keptParts); prototypes.set(file, p); }
            return p;
        },
    };
    return { source, asked, ready, prototypes };
}

function agent(id: string, team: Team, q: number, r: number, role: Role = Role.WARRIOR): Agent {
    const a = new Agent(id, team, q, r, CFG);
    a.role = role;
    return a;
}

const fileOf = (a: Agent) => resolveUnitModel(a).file;
const ALL_FILES = [Team.BLUE, Team.RED].flatMap((team) => (Object.values(Role) as Role[]).flatMap((role) => (['MALE', 'FEMALE'] as const).map((bodyType) => resolveUnitModel({ team, role, bodyType }).file)));

/** 和遊戲同一條路：UnitFrameStore.build → UnitRenderSystem.submitRenderables；外加一個不相干的 op */
function opsFor(agents: Agent[], time = T) {
    const frames = new UnitFrameStore();
    frames.build(agents, heightAt, CFG, 0, 'IDLE');
    const list = new RenderList();
    const terrain = list.next();
    terrain.type = RenderOpType.TERRAIN;
    terrain.tx = 9999; terrain.ty = 9999;
    new UnitRenderSystem().submitRenderables(list, frames, time);
    return { list, frames };
}

function tipY(layer: UnitLayer, a: Agent): number {
    const root = layer.rootOf(a);
    expect(root, `${a.id} 在場景裡`).not.toBeNull();
    const tip = root!.getObjectByName('tip');
    expect(tip, `${a.id} 的骨架`).toBeTruthy();
    return tip!.position.y;
}

function meshOf(layer: UnitLayer, a: Agent): SkinnedMesh {
    const found: SkinnedMesh[] = [];
    layer.rootOf(a)!.traverse((o) => { if ((o as SkinnedMesh).isSkinnedMesh) found.push(o as SkinnedMesh); });
    expect(found.length, `${a.id} 是一個網格`).toBe(1);
    return found[0];
}

function fileIn(root: Object3D): string | undefined {
    let file: string | undefined;
    root.traverse((o) => { if (typeof o.userData.file === 'string') file = o.userData.file; });
    return file;
}

describe('單位場景層 UnitLayer', () => {
    it('每個看得到、模型已載好的 UNIT／CORPSE op 一隻；沒載好的算 pending、不畫的算 hidden', () => {
        const alive = agent('alive', Team.BLUE, 0, 0, Role.TANK);
        const alive2 = agent('alive2', Team.BLUE, 1, 0, Role.MAGE);
        const corpse = agent('corpse', Team.BLUE, 2, 1, Role.RANGER);
        corpse.hp = 0; corpse.deathTimer = 0.3;
        const banished = agent('banished', Team.BLUE, 3, 0, Role.SUPPORT);
        banished.banished = true;
        const waiting = agent('waiting', Team.RED, 4, 0, Role.WARRIOR);
        const recycled = agent('recycled', Team.RED, 5, 0, Role.TANK);
        recycled.hp = 0; recycled.fullyDead = true;
        const all = [alive, alive2, corpse, banished, waiting, recycled];
        const { source, asked } = fakeSource([fileOf(alive), fileOf(alive2), fileOf(corpse), fileOf(banished)]);
        const layer = new UnitLayer(source);
        const { list } = opsFor(all);
        layer.sync(list);

        expect(layer.rootOf(alive)).not.toBeNull();
        expect(layer.rootOf(alive2)).not.toBeNull();
        expect(layer.rootOf(corpse)).not.toBeNull();
        expect(layer.rootOf(banished)).toBeNull();
        expect(layer.rootOf(waiting)).toBeNull();
        expect(layer.rootOf(recycled)).toBeNull();
        expect(asked.has(fileOf(waiting)), '沒載好的檔有去問來源（才會開始載）').toBe(true);
        const info = layer.info();
        // recycled 沒有 op（UnitFrame.visible 是 false，UnitRenderSystem 不提交）
        expect(info).toMatchObject({ ops: 5, drawn: 3, pending: 1, hidden: 1, keptParts: 0, meshesPerUnit: 1 });
        expect(layer.drawn).toBe(3);
        // 場景裡真的只有這三隻（group 底下每隻一個根）
        expect(layer.group.children.length).toBe(3);
        const visited: string[] = [];
        layer.forEach((a, root) => {
            visited.push(a.id);
            expect(root).toBe(layer.rootOf(a));
            expect(root.parent).toBe(layer.group);
        });
        expect(visited.sort()).toEqual(['alive', 'alive2', 'corpse']);
    });

    it('位置＝WorldSpace.fromUnitFrame(frame, pose.airPx)，投回螢幕＝Canvas 2D 畫腳底的點', () => {
        const a = agent('jump', Team.BLUE, 1, 0);
        a.physics.x = 6; a.physics.y = -2; a.physics.z = 37;
        const { source } = fakeSource(ALL_FILES);
        const layer = new UnitLayer(source);
        const { list, frames } = opsFor([a]);
        layer.sync(list);
        const f = frames.list[0];
        const root = layer.rootOf(a)!;
        const pose = computeUnitPose(f, T, createUnitPose());
        expect(root.position.distanceTo(WorldSpace.fromUnitFrame(f, pose.airPx, new Vector3()))).toBeLessThan(1e-9);
        const camera = new OrthographicCamera();
        WorldSpace.placeCamera(camera, VIEW.x, VIEW.y, VIEW.zoom, LW, LH);
        const got = WorldSpace.toCanvas(root.position, camera, LW, LH, { x: 0, y: 0, depth: 0 });
        const want = PointerProjector.worldToCanvas(f.footX, f.drawY - a.physics.z, LW, LH, VIEW);
        expect(Math.hypot(got.x - want.x, got.y - want.y)).toBeLessThan(R3D_SPACE.K2_TOLERANCE_PX);
    });

    it('縮放由精靈的頭頂高度導出（血條與點選框對得上模型），面向照 pose.yawRad', () => {
        const a = agent('s', Team.RED, 0, 0);
        a.facing = -1;
        const { source } = fakeSource(ALL_FILES);
        const layer = new UnitLayer(source);
        const { list, frames } = opsFor([a]);
        layer.sync(list);
        const root = layer.rootOf(a)!;
        const scale = WorldSpace.heightLength(projectionHeadHeight(resolveBodyType(a))) / R3D_UNIT.MODEL_HEAD_TOP;
        expect(root.scale.x).toBeCloseTo(scale, 9);
        expect(root.scale.y).toBeCloseTo(scale, 9);
        expect(root.scale.z).toBeCloseTo(scale, 9);
        expect(root.rotation.y).toBeCloseTo(computeUnitPose(frames.list[0], T, createUnitPose()).yawRad, 9);
        expect(root.rotation.x).toBe(0);
        expect(root.rotation.z).toBe(0);
    });

    it('動作由狀態導出：一次性動作播到 progress × clip 長度，循環動作播 loopTime 對 clip 長度取餘數', () => {
        const idle = agent('idle', Team.BLUE, 0, 0);
        const walk = agent('walk', Team.BLUE, 1, 0);
        walk.animState = AnimState.MOVE;
        const hit = agent('hit', Team.BLUE, 2, 1);
        hit.view.hitFlashTimer = UNIT_BODY.hitFlashDuration * 0.75;
        const { source } = fakeSource(ALL_FILES);
        const layer = new UnitLayer(source);
        const { list, frames } = opsFor([idle, walk, hit]);
        layer.sync(list);
        const poseOf = (i: number) => computeUnitPose(frames.list[i], T, createUnitPose());
        const loopFrac = (loopTime: number, duration: number) => (loopTime % duration) / duration;
        expect(tipY(layer, idle)).toBeCloseTo(ANIMS.idle.base + loopFrac(poseOf(0).loopTime, ANIMS.idle.duration), 5);
        expect(tipY(layer, walk)).toBeCloseTo(ANIMS.walk.base + loopFrac(poseOf(1).loopTime, ANIMS.walk.duration), 5);
        expect(poseOf(2).progress).toBeCloseTo(0.25, 6);
        expect(tipY(layer, hit)).toBeCloseTo(ANIMS.hit.base + 0.25, 5);
    });

    it('一次性動作播完停在最後（progress 1 不繞回第一格）', () => {
        const dead = agent('dead', Team.RED, 0, 0);
        dead.hp = 0; dead.deathTimer = 1.0;
        const { source } = fakeSource(ALL_FILES);
        const layer = new UnitLayer(source);
        layer.sync(opsFor([dead]).list);
        expect(tipY(layer, dead)).toBeCloseTo(ANIMS.death.base + R3D_UNIT.CLIP_END, 5);
    });

    it('換動作時舊姿勢在 BLEND_S 內讓完：不跳、暫停停住、還在過渡又換也接得上；倒回去直接換', () => {
        const a = agent('blend', Team.BLUE, 0, 0);
        const { source } = fakeSource(ALL_FILES);
        const layer = new UnitLayer(source);
        const at = (t: number) => { layer.sync(opsFor([a], t).list); return tipY(layer, a); };
        const idle = at(3);
        a.animState = AnimState.MOVE;
        expect(at(3), '換的那一刻還是舊姿勢').toBeCloseTo(idle, 5);
        const half = at(3 + R3D_UNIT.BLEND_S.walk / 2);
        expect(half).toBeGreaterThan(idle + 2);
        expect(half).toBeLessThan(ANIMS.walk.base);
        expect(at(3 + R3D_UNIT.BLEND_S.walk / 2), '暫停').toBeCloseTo(half, 5);
        a.view.hitFlashTimer = UNIT_BODY.hitFlashDuration;
        expect(at(3 + R3D_UNIT.BLEND_S.walk / 2), '過渡到一半又換').toBeCloseTo(half, 5);
        expect(at(3 + R3D_UNIT.BLEND_S.walk / 2 + R3D_UNIT.BLEND_S.hit)).toBeCloseTo(ANIMS.hit.base, 5);
        a.view.hitFlashTimer = 0;
        expect(at(2.5), '倒回去').toBeGreaterThanOrEqual(ANIMS.walk.base);
        expect(at(2.5)).toBeLessThan(ANIMS.walk.base + 1);
    });

    it('打到那一刻接著同一個動作往下播，不過渡；第二次揮也一樣（權重不能留在上次讓完的 0）', () => {
        const a = agent('swing', Team.BLUE, 0, 0);
        const slash = DEFAULT_SKILL_DB.find((s) => s.id === 'wb_b1')!;
        a.skills = [slash];
        const { source } = fakeSource(ALL_FILES);
        const layer = new UnitLayer(source);
        const at = (t: number) => { layer.sync(opsFor([a], t).list); return tipY(layer, a); };
        for (const start of [3, 6]) {
            at(start);
            a.castingSkillIdx = 0;
            for (let t = 0; t < slash.cast; t += 0.02) { a.castTimer = slash.cast - t; at(start + t); }
            const hit = start + slash.cast;
            a.castingSkillIdx = -1; a.castTimer = 0;
            unitBeats.swings.released(createGameEvent('VISUAL_BEAM', { x: 0, y: 0 }, { sourceId: a.id, skill: slash }), hit, [a]);
            expect(at(hit), `第 ${start === 3 ? 1 : 2} 次`).toBeCloseTo(ANIMS.attack.base + SWING.CONTACT, 4);
            const later = at(hit + 0.1);
            expect(later).toBeGreaterThan(ANIMS.attack.base + SWING.CONTACT);
            expect(later).toBeLessThan(ANIMS.attack.base + 1);
            for (let t = 0.1; t < 1.5; t += 0.05) at(hit + t);
            expect(at(hit + 1.5), '收完站好').toBeLessThan(ANIMS.idle.base + 1);
        }
        unitBeats.reset();
    });

    it('隔得夠久才換動作就是新動作；時間倒回去得到原來的姿勢', () => {
        const a = agent('seek', Team.BLUE, 0, 0);
        a.animState = AnimState.MOVE;
        const { source } = fakeSource(ALL_FILES);
        const layer = new UnitLayer(source);
        layer.sync(opsFor([a], 3.1).list);
        const first = tipY(layer, a);
        // 往後播很久、中間換成受擊再換回來
        layer.sync(opsFor([a], 9.9).list);
        a.view.hitFlashTimer = UNIT_BODY.hitFlashDuration;
        layer.sync(opsFor([a], 10).list);
        expect(Math.floor(tipY(layer, a) / 10) * 10).toBe(ANIMS.hit.base);
        a.view.hitFlashTimer = 0;
        layer.sync(opsFor([a], 3.1).list);
        expect(tipY(layer, a)).toBeCloseTo(first, 6);
    });

    it('材質每隻各一份（貼圖共用）：屍體淡出只動自己；受擊閃白加在自發光上', () => {
        const fading = agent('fading', Team.RED, 0, 0);
        fading.hp = 0;
        fading.deathTimer = fading.DEATH_ANIM_DURATION - UNIT_BODY.deathFadeDuration / 2;
        const healthy = agent('healthy', Team.RED, 1, 0);
        const flashing = agent('flashing', Team.RED, 2, 1);
        flashing.view.hitFlashTimer = UNIT_BODY.hitFlashDuration * 0.5;
        const { source, prototypes } = fakeSource(ALL_FILES);
        const layer = new UnitLayer(source);
        const { list, frames } = opsFor([fading, healthy, flashing]);
        layer.sync(list);
        const mat = (a: Agent) => meshOf(layer, a).material as MeshToonMaterial;
        const proto = prototypes.get(fileOf(healthy))!;
        expect(mat(fading)).not.toBe(mat(healthy));
        expect(mat(healthy)).not.toBe(proto.material);
        expect(mat(healthy).map).toBe(proto.material.map);
        const fadePose = computeUnitPose(frames.list[0], T, createUnitPose());
        expect(fadePose.alpha).toBeLessThan(1);
        expect(mat(fading).opacity).toBeCloseTo(fadePose.alpha, 9);
        expect(mat(fading).transparent).toBe(true);
        expect(mat(healthy).opacity).toBe(1);
        expect(mat(healthy).transparent).toBe(false);
        expect(mat(healthy).emissiveIntensity).toBeCloseTo(R3D_UNIT.MIN_LIGHT, 9);
        expect(mat(flashing).emissiveIntensity).toBeCloseTo(R3D_UNIT.MIN_LIGHT + 0.5 * R3D_UNIT.HIT_FLASH_GAIN, 6);
        expect(proto.material.opacity, '原型的材質不被動到').toBe(1);
        // 投影與視錐：骨架動畫會把網格帶出綁定姿勢的包圍盒，所以不做視錐剔除；單位要投影也要受影
        expect(meshOf(layer, healthy).castShadow).toBe(true);
        expect(meshOf(layer, healthy).receiveShadow).toBe(true);
        expect(meshOf(layer, healthy).frustumCulled).toBe(false);
    });

    it('單位不在這一幀的 op 裡就從場景拿掉；模型後來載好就出現；復活的同一個單位照畫', () => {
        const a = agent('a', Team.BLUE, 0, 0, Role.TANK);
        const b = agent('b', Team.RED, 1, 0, Role.MAGE);
        const { source, ready } = fakeSource([fileOf(a)]);
        const layer = new UnitLayer(source);
        layer.sync(opsFor([a, b]).list);
        expect(layer.info()).toMatchObject({ drawn: 1, pending: 1 });
        ready.add(fileOf(b));
        layer.sync(opsFor([a, b]).list);
        expect(layer.info()).toMatchObject({ drawn: 2, pending: 0 });
        const rootA = layer.rootOf(a)!;
        layer.sync(opsFor([b]).list);
        expect(layer.rootOf(a)).toBeNull();
        expect(rootA.parent, '拿掉的單位不留在場景圖裡').toBeNull();
        expect(layer.group.children.length).toBe(1);
        layer.sync(opsFor([a, b]).list);
        expect(layer.rootOf(a)).not.toBeNull();
        expect(layer.group.children.length).toBe(2);
        // 沒有任何單位 op 的一幀：全部拿掉
        layer.sync(new RenderList());
        expect(layer.drawn).toBe(0);
        expect(layer.group.children.length).toBe(0);
    });

    it('單位換了職業或陣營外觀（模型檔變了）就換成新的模型', () => {
        const a = agent('swap', Team.BLUE, 0, 0, Role.TANK);
        const { source } = fakeSource(ALL_FILES);
        const layer = new UnitLayer(source);
        layer.sync(opsFor([a]).list);
        expect(fileIn(layer.rootOf(a)!)).toBe(fileOf(a));
        a.role = Role.MAGE;
        layer.sync(opsFor([a]).list);
        expect(fileIn(layer.rootOf(a)!)).toBe(resolveUnitModel({ team: Team.BLUE, role: Role.MAGE }).file);
        expect(layer.group.children.length).toBe(1);
    });

    it('info 回報退回別的體型、換了色相的隻數與每隻的網格數', () => {
        const female = agent('female', Team.BLUE, 0, 0);
        female.bodyType = 'FEMALE';
        const recolored = agent('recolored', Team.BLUE, 1, 0);
        recolored.look = { skinTeam: Team.RED, hue: 200 };
        const plain = agent('plain', Team.RED, 2, 1);
        const { source } = fakeSource(ALL_FILES);
        const layer = new UnitLayer(source);
        layer.sync(opsFor([female, recolored, plain]).list);
        expect(layer.info()).toMatchObject({
            ops: 3, drawn: 3, pending: 0, hidden: 0,
            bodyFallback: resolveUnitModel(female).bodyFallback ? 1 : 0,
            recolored: 1, meshesPerUnit: 1, keptParts: 0,
        });
        expect(resolveUnitModel(female).bodyFallback, '女性有自己的匯出檔').toBe(false);
    });

    it('淡出時切換不透明要通知 three 換著色器（material.version 變）；沒切換的幀不通知', () => {
        // three 把「不透明」編進著色器，只改 transparent 旗標不會生效：淡出會看不到
        const a = agent('fade', Team.RED, 0, 0);
        const { source } = fakeSource(ALL_FILES);
        const layer = new UnitLayer(source);
        layer.sync(opsFor([a]).list);
        const material = meshOf(layer, a).material as MeshToonMaterial;
        const opaqueVersion = material.version;
        layer.sync(opsFor([a]).list);
        expect(material.version, '活著的每一幀不重編').toBe(opaqueVersion);
        a.hp = 0;
        a.deathTimer = a.DEATH_ANIM_DURATION - UNIT_BODY.deathFadeDuration / 2;
        layer.sync(opsFor([a]).list);
        expect(meshOf(layer, a).material, '同一隻、同一份材質').toBe(material);
        expect(material.transparent).toBe(true);
        expect(material.version).toBeGreaterThan(opaqueVersion);
        const fadingVersion = material.version;
        a.deathTimer += 0.1;
        layer.sync(opsFor([a]).list);
        expect(material.version, '淡出中的每一幀不重編').toBe(fadingVersion);
    });

    it('拿掉單位時釋放它自己的材質與骨架（骨頭貼圖），不動原型的', () => {
        const a = agent('gone', Team.BLUE, 0, 0);
        const { source, prototypes } = fakeSource(ALL_FILES);
        const layer = new UnitLayer(source);
        layer.sync(opsFor([a]).list);
        const mesh = meshOf(layer, a);
        const disposed = { skeleton: 0, material: 0, prototypeMaterial: 0 };
        const skeleton = mesh.skeleton;
        const disposeSkeleton = skeleton.dispose.bind(skeleton);
        skeleton.dispose = () => { disposed.skeleton++; disposeSkeleton(); };
        (mesh.material as MeshToonMaterial).addEventListener('dispose', () => { disposed.material++; });
        prototypes.get(fileOf(a))!.material.addEventListener('dispose', () => { disposed.prototypeMaterial++; });
        layer.sync(new RenderList());
        expect(disposed).toEqual({ skeleton: 1, material: 1, prototypeMaterial: 0 });
    });

    it('合併時沒併的零件保留自己的材質，並算進每隻的網格數', () => {
        const a = agent('kept', Team.BLUE, 0, 0);
        const { source, prototypes } = fakeSource(ALL_FILES, 1);
        const layer = new UnitLayer(source);
        layer.sync(opsFor([a]).list);
        const part = layer.rootOf(a)!.getObjectByName('Kept0') as Mesh;
        const original = prototypes.get(fileOf(a))!.root.getObjectByName('Kept0') as Mesh;
        expect(part.material).toBe(original.material);
        expect(part.material).not.toBe(meshOf(layer, a).material);
        expect(layer.info()).toMatchObject({ drawn: 1, meshesPerUnit: 2, keptParts: 1 });
    });

    it('dispose 之後場景裡沒有單位', () => {
        const a = agent('a', Team.BLUE, 0, 0);
        const { source } = fakeSource(ALL_FILES);
        const layer = new UnitLayer(source);
        layer.sync(opsFor([a]).list);
        layer.dispose();
        expect(layer.group.children.length).toBe(0);
        expect(layer.rootOf(a)).toBeNull();
    });
});

describe('被擋住的剪影 UnitXray', () => {
    const xrayMeshes = (layer: UnitLayer) => layer.xrayGroup.children as Mesh[];

    it('每隻單位一個剪影網格，掛在剪影群組（不在單位的根底下）、共用主網格的幾何與骨架；同陣營色的單位共用一個材質（每個陣營色一個，不是每隻一個）', () => {
        const a = agent('xa', Team.BLUE, 0, 0);
        const b = agent('xb', Team.BLUE, 1, 0);
        const { source } = fakeSource(ALL_FILES);
        const layer = new UnitLayer(source);
        layer.sync(opsFor([a, b]).list);
        const meshes = xrayMeshes(layer);
        expect(meshes.length).toBe(2);
        expect(meshes[0].material).toBe(meshes[1].material);
        const body = meshOf(layer, a);
        const mine = meshes.find((m) => (m as SkinnedMesh).skeleton === body.skeleton)!;
        expect(mine, '共用骨架').toBeTruthy();
        expect(mine.geometry).toBe(body.geometry);
        expect(mine.parent).toBe(layer.xrayGroup);
        expect(mine.material).not.toBe(body.material);
    });

    it('剪影的規則：活著、沒出界才顯示；全場開關關掉就都不顯示；顏色與透明度是陣營色往白色混 XRAY_TINT_WHITE_MIX、XRAY_ALPHA', () => {
        const a = agent('xv', Team.BLUE, 0, 0);
        const { source } = fakeSource(ALL_FILES);
        const layer = new UnitLayer(source);
        layer.sync(opsFor([a]).list);
        const [mesh] = xrayMeshes(layer);
        const material = mesh.material as MeshBasicMaterial;
        expect(material.opacity).toBe(R3D_UNIT.XRAY_ALPHA);
        expect(material.color.getHexString()).toBe(createXrayMaterial(xrayCssColor(a)).color.getHexString());
        expect(mesh.visible).toBe(true);
        layer.setXrayEnabled(false);
        layer.sync(opsFor([a]).list);
        expect(mesh.visible).toBe(false);
        layer.setXrayEnabled(true);
        layer.sync(opsFor([a]).list);
        expect(mesh.visible).toBe(true);
        a.hp = 0; a.deathTimer = 0.2;
        layer.sync(opsFor([a]).list);
        expect(mesh.visible, '屍體沒有剪影').toBe(false);
    });

    it('剪影材質：不寫深度、深度反向（比已有深度遠才畫）、只畫模板是 NONE 的像素；單位本體寫 UNIT', () => {
        const a = agent('xs', Team.BLUE, 0, 0);
        const { source } = fakeSource(ALL_FILES);
        const layer = new UnitLayer(source);
        layer.sync(opsFor([a]).list);
        const xray = xrayMeshes(layer)[0].material as MeshBasicMaterial;
        expect(xray.depthWrite).toBe(false);
        expect(xray.depthFunc).toBe(GreaterDepth);
        expect(xray.stencilFunc).toBe(EqualStencilFunc);
        expect(xray.stencilRef).toBe(R3D_STENCIL.NONE);
        const body = meshOf(layer, a).material as MeshToonMaterial;
        expect(body.stencilWrite).toBe(true);
        expect(body.stencilRef).toBe(R3D_STENCIL.UNIT);
    });

    it('拿掉單位時剪影網格一起拿掉', () => {
        const a = agent('xr', Team.BLUE, 0, 0);
        const { source } = fakeSource(ALL_FILES);
        const layer = new UnitLayer(source);
        layer.sync(opsFor([a]).list);
        expect(xrayMeshes(layer).length).toBe(1);
        layer.sync(opsFor([]).list);
        expect(xrayMeshes(layer).length).toBe(0);
    });
});

describe('模型合併 mergeUnit', () => {
    /** 兩個骨架網格（同一組骨頭、同一個材質）加一個掛在骨頭上的剛性零件，像 KayKit 的身體各部加武器 */
    function rig(extraMaterial = false) {
        const material = new MeshStandardMaterial();
        const hips = new Bone();
        hips.name = 'hips';
        const hand = new Bone();
        hand.name = 'hand';
        hand.position.set(0.5, 1, 0);
        hips.add(hand);
        const skinnedGeo = () => {
            const g = new BoxGeometry(1, 1, 1);
            const n = g.getAttribute('position').count;
            const idx = new Uint16Array(n * 4);
            const wgt = new Float32Array(n * 4);
            for (let i = 0; i < n; i++) wgt[i * 4] = 1;
            g.setAttribute('skinIndex', new BufferAttribute(idx, 4));
            g.setAttribute('skinWeight', new BufferAttribute(wgt, 4));
            return g;
        };
        const root = new Group();
        root.add(hips);
        const body = new SkinnedMesh(skinnedGeo(), material);
        body.name = 'Body';
        const head = new SkinnedMesh(skinnedGeo(), material);
        head.name = 'Head';
        root.add(body, head);
        const bones = [hips, hand];
        body.bind(new Skeleton(bones));
        head.bind(new Skeleton(bones));
        const sword = new Mesh(new BoxGeometry(0.2, 1, 0.2), extraMaterial ? new MeshStandardMaterial() : material);
        sword.name = 'Sword';
        hand.add(sword);
        root.updateMatrixWorld(true);
        return { root, material, bones };
    }

    const meshesIn = (root: Object3D) => {
        const out: Mesh[] = [];
        root.traverse((o) => { if ((o as Mesh).isMesh) out.push(o as Mesh); });
        return out;
    };

    it('同骨架、同材質的骨架網格與掛在骨頭上的剛性零件併成一個 SkinnedMesh', () => {
        const { root, material, bones } = rig();
        const merged = mergeUnit(root, null);
        expect(merged).not.toBeNull();
        expect(merged!.merged).toBe(3);
        expect(merged!.kept).toBe(0);
        expect(merged!.triangles).toBe(36);
        const meshes = meshesIn(root);
        expect(meshes.length).toBe(1);
        expect(meshes[0]).toBe(merged!.mesh);
        expect(merged!.mesh.isSkinnedMesh).toBe(true);
        expect(merged!.mesh.material).toBe(material);
        expect(merged!.mesh.skeleton.bones.length).toBe(bones.length);
        merged!.mesh.skeleton.bones.forEach((bone, i) => expect(bone, `骨頭 ${i}`).toBe(bones[i]));
        // 剛性零件的頂點整個綁在它掛的那根骨頭上（權重 1）
        const skinIndex = merged!.mesh.geometry.getAttribute('skinIndex');
        const skinWeight = merged!.mesh.geometry.getAttribute('skinWeight');
        const handIndex = bones.findIndex((b) => b.name === 'hand');
        let onHand = 0;
        for (let i = 0; i < skinIndex.count; i++) {
            expect(skinWeight.getX(i)).toBe(1);
            if (skinIndex.getX(i) === handIndex) onHand++;
        }
        expect(onHand).toBe(24);
    });

    it('材質不同的零件留著不併，並回報', () => {
        const { root } = rig(true);
        const merged = mergeUnit(root, null);
        expect(merged!.merged).toBe(2);
        expect(merged!.kept).toBe(1);
        expect(meshesIn(root).length).toBe(2);
    });

    it('show 有給時只留清單裡的網格', () => {
        const { root } = rig();
        const merged = mergeUnit(root, ['Body', 'Sword']);
        expect(merged!.merged).toBe(2);
        expect(meshesIn(root).length).toBe(1);
        expect(root.getObjectByName('Head')).toBeUndefined();
    });

    it('沒有骨架網格回 null', () => {
        const root = new Group();
        root.add(new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial()));
        expect(mergeUnit(root, null)).toBeNull();
    });
});

describe('剪影的陣營色與障礙物局部淡出（UnitXray、RevealZones）', () => {
    const LOOKS = [
        { skinTeam: Team.BLUE, hue: null },
        { skinTeam: Team.RED, hue: null },
        ...FACTION_TINT.HUES.map((hue) => ({ skinTeam: Team.BLUE, hue })),
    ];

    it('剪影色取自陣營外觀的唯一入口：藍方偏藍、紅方偏紅，三個以上陣營的每個外觀色都不一樣', () => {
        const blue = createXrayMaterial(xrayCssColor(agent('cb', Team.BLUE, 0, 0))).color;
        const red = createXrayMaterial(xrayCssColor(agent('cr', Team.RED, 0, 0))).color;
        expect(blue.b).toBeGreaterThan(blue.r);
        expect(red.r).toBeGreaterThan(red.b);
        const seen = new Set<string>();
        for (const look of LOOKS) {
            const a = agent(`look${seen.size}`, look.skinTeam, 0, 0);
            a.look = look;
            seen.add(xrayCssColor(a));
        }
        expect(seen.size, `${LOOKS.length} 個外觀的剪影色互不相同`).toBe(LOOKS.length);
    });

    it('剪影材質每個陣營色一個：陣營色往白色混 XRAY_TINT_WHITE_MIX、不透明度 XRAY_ALPHA；換外觀就換材質', () => {
        const a = agent('ta', Team.BLUE, 0, 0);
        const b = agent('tb', Team.RED, 1, 0);
        const { source } = fakeSource(ALL_FILES);
        const layer = new UnitLayer(source);
        layer.sync(opsFor([a, b]).list);
        const meshes = layer.xrayGroup.children as Mesh[];
        expect(meshes.length).toBe(2);
        expect(meshes[0].material).not.toBe(meshes[1].material);
        const mine = (meshes.find((m) => (m as SkinnedMesh).skeleton === meshOf(layer, a).skeleton)!).material as MeshBasicMaterial;
        const want = new Color(xrayCssColor(a));
        expect(mine.color.r).toBeCloseTo(want.r + (1 - want.r) * R3D_UNIT.XRAY_TINT_WHITE_MIX, 5);
        expect(mine.color.b).toBeCloseTo(want.b + (1 - want.b) * R3D_UNIT.XRAY_TINT_WHITE_MIX, 5);
        expect(mine.opacity).toBe(R3D_UNIT.XRAY_ALPHA);
        const before = meshes.map((m) => m.material);
        a.look = { skinTeam: Team.BLUE, hue: FACTION_TINT.HUES[0] };
        layer.sync(opsFor([a, b]).list);
        const mesh = meshes.find((m) => (m as SkinnedMesh).skeleton === meshOf(layer, a).skeleton)!;
        expect(mesh.material).not.toBe(before[meshes.indexOf(mesh)]);
    });

    it('RevealZones：沒滿全收；滿了只留離畫面中心近的；begin 清空', () => {
        const zones = new RevealZones();
        const max = R3D_UNIT.REVEAL_MAX_ZONES;
        for (let i = 0; i < max; i++) zones.add(100 + i, 0, 10, 5, i, 0, 0);
        expect(zones.count).toBe(max);
        zones.add(5000, 0, 10, 5, 99, 0, 0);
        expect(zones.count).toBe(max);
        expect(zones.groundZ.includes(99), '最遠的不進來').toBe(false);
        zones.add(1, 0, 10, 5, 77, 0, 0);
        expect(zones.count).toBe(max);
        expect(zones.groundZ.includes(77), '更近的換掉最遠的').toBe(true);
        expect(zones.groundZ.includes(max - 1), '被換掉的是最遠的那個').toBe(false);
        zones.begin();
        expect(zones.count).toBe(0);
    });

    it('UnitLayer.sync 帶 RevealInput：每隻活著的單位一個頭肩橢圓與腳下地面線；屍體與沒帶輸入都沒有', () => {
        const a = agent('ra', Team.BLUE, 1, 0);
        const b = agent('rb', Team.RED, 3, 2);
        const dead = agent('rc', Team.RED, 4, 4);
        dead.hp = 0; dead.deathTimer = 0.2;
        const { source } = fakeSource(ALL_FILES);
        const layer = new UnitLayer(source);
        const zones = new RevealZones();
        const { list, frames } = opsFor([a, b, dead]);
        layer.sync(list);
        expect(zones.count, '沒帶輸入就不收').toBe(0);
        zones.begin();
        layer.sync(list, { zones, centerX: 0, centerY: 0 });
        expect(zones.count).toBe(2);
        const frame = frames.get(a)!;
        const pose = computeUnitPose(frame, T, createUnitPose());
        const headHeight = projectionHeadHeight(resolveBodyType(a));
        const slot = zones.groundZ.indexOf(layer.rootOf(a)!.position.z);
        expect(slot, '地面線＝單位根的場景 Z').toBeGreaterThanOrEqual(0);
        const e = zones.ellipses[slot];
        expect(e.x).toBeCloseTo(frame.footX, 9);
        expect(e.y).toBeCloseTo(frame.drawY - pose.airPx - headHeight * (1 - R3D_UNIT.REVEAL_CENTER_DROP), 9);
        expect(e.z).toBeCloseTo(headHeight * R3D_UNIT.REVEAL_RX_RATIO, 9);
        expect(e.w).toBeCloseTo(headHeight * R3D_UNIT.REVEAL_RY_RATIO, 9);
    });
});
