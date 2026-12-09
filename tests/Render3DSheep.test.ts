// 變羊（新渲染器；RenderSpec §15「單位」）：本體換成型錄裡的羊模型，縮放、動作、換色都由型錄給；變回來、死亡時換回原本的模型。
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import * as path from 'node:path';
import {
    AnimationClip, Bone, BoxGeometry, BufferAttribute, DataTexture, Group, MeshToonMaterial, Skeleton, SkinnedMesh, VectorKeyframeTrack,
} from 'three';
import { UnitLayer } from '../engine/render3d/scene/units/UnitLayer';
import type { UnitBatchItem } from '../engine/render3d/scene/units/UnitBatches';
import type { UnitModelSource, UnitPrototype } from '../engine/render3d/scene/units/UnitModelSource';
import { computeUnitPose, createUnitPose } from '../engine/render3d/scene/units/UnitPose';
import { WorldSpace } from '../engine/render3d/WorldSpace';
import { RenderList } from '../engine/renderers/RenderList';
import { UnitFrameStore } from '../engine/renderers/frame/UnitFrame';
import { UnitRenderSystem } from '../engine/presentation/unit/UnitSystem';
import { UnitBodyPainter } from '../engine/renderers/units/painters/UnitBodyPainter';
import { PolymorphPainter } from '../engine/renderers/units/painters/PolymorphPainter';
import { FrozenPainter } from '../engine/renderers/units/painters/FrozenPainter';
import { SpriteUnitRenderer } from '../engine/renderers/units/factions/SpriteUnitRenderer';
import { StatusArtPainter } from '../engine/renderers/status/painters/StatusArtPainter';
import { Agent } from '../engine/core/Agent';
import type { MapConfig } from '../engine/utils';
import { projectionHeadHeight } from '../data/units/appearance/projection';
import { resolveBodyType } from '../data/units/appearance/bodyTypes';
import type { UnitAnimName } from '../data/units/appearance/selectSpriteFrame';
import { UNIT_BODY_SWAPS, UNIT_MODEL_CLIPS, UNIT_MODEL_DIR, resolveUnitModel, unitModelManifest, unitModelSpec } from '../data/units/appearance/unitModels';
import { FACTION_TINT } from '../data/units/factionTint';
import { UNIT_SPRITE } from '../constants';
import { R3D_UNIT } from '../constants/render3d';
import { AnimState, Role, Team } from '../types';

const CFG: MapConfig = { w: 10, h: 10, offsetX: 40, offsetY: -25, layout: 'FLAT' };
const T = 7.25;
const SHEEP = UNIT_BODY_SWAPS.POLYMORPH!;

/** 骨頭 tip 的 y 從 base 走到 base＋1：讀它就知道播哪個動作、播到哪 */
const CLIPS: Partial<Record<UnitAnimName, { base: number; duration: number }>> = {
    idle: { base: 10, duration: 1.5 },
    walk: { base: 20, duration: 0.7 },
    hit: { base: 50, duration: 0.5 },
    death: { base: 60, duration: 2.5 },
};

function proto(file: string): UnitPrototype {
    const bone = new Bone();
    bone.name = 'root';
    const tip = new Bone();
    tip.name = 'tip';
    bone.add(tip);
    const geometry = new BoxGeometry(1, 1, 1);
    const n = geometry.getAttribute('position').count;
    const weight = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) weight[i * 4] = 1;
    geometry.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(n * 4), 4));
    geometry.setAttribute('skinWeight', new BufferAttribute(weight, 4));
    const map = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    const material = new MeshToonMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: R3D_UNIT.MIN_LIGHT });
    const mesh = new SkinnedMesh(geometry, material);
    const root = new Group();
    root.userData.file = file;
    root.add(bone, mesh);
    mesh.bind(new Skeleton([bone, tip]));
    const clips: Partial<Record<UnitAnimName, AnimationClip>> = {};
    // 和 UnitModelStore 一樣：只有型錄替這個檔列的動作才有 clip
    for (const name of Object.keys(unitModelSpec(file)!.clips) as UnitAnimName[]) {
        const c = CLIPS[name];
        if (c) clips[name] = new AnimationClip(name, c.duration, [new VectorKeyframeTrack('tip.position', [0, c.duration], [0, c.base, 0, 0, c.base + 1, 0])]);
    }
    return { root, clips, material, kept: 0, triangles: 12 };
}

function makeLayer(): UnitLayer {
    const protos = new Map<string, UnitPrototype>();
    const source: UnitModelSource = {
        failed: 0,
        get(file) {
            let p = protos.get(file);
            if (!p) { p = proto(file); protos.set(file, p); }
            return p;
        },
    };
    return new UnitLayer(source);
}

function unit(id: string, q: number): Agent {
    const a = new Agent(id, Team.BLUE, q, 0, CFG);
    a.role = Role.WARRIOR;
    return a;
}

function sync(layer: UnitLayer, agents: Agent[], time = T): UnitFrameStore {
    const frames = new UnitFrameStore();
    frames.build(agents, () => 0, CFG, 0, 'IDLE');
    const list = new RenderList();
    new UnitRenderSystem().submitRenderables(list, frames, time, null);
    layer.sync(list);
    return frames;
}

function fileIn(layer: UnitLayer, a: Agent): string | undefined {
    let file: string | undefined;
    layer.rootOf(a)!.traverse((o) => { if (typeof o.userData.file === 'string') file = o.userData.file; });
    return file;
}

const tipY = (layer: UnitLayer, a: Agent): number => layer.rootOf(a)!.getObjectByName('tip')!.position.y;
const batchOf = (layer: UnitLayer): UnitBatchItem[] => { const out: UnitBatchItem[] = []; layer.forEachBatchable((b) => out.push(b)); return out; };

function glbClips(file: string): string[] {
    const buf = readFileSync(path.join(path.resolve(__dirname, '..'), 'public', UNIT_MODEL_DIR, file));
    const json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8')) as { animations?: { name: string }[] };
    return (json.animations ?? []).map((a) => a.name);
}

describe('變羊：型錄', () => {
    it('羊在必備清單裡（第一次變羊不算開門後上傳），檔案裡有型錄列的 clip', () => {
        expect(SHEEP.file).toBe('sheep.glb');
        expect(unitModelManifest()).toContain(SHEEP.file);
        expect(SHEEP.spec.clips).toEqual({ idle: 'Idle', walk: 'Walk' });
        for (const clip of Object.values(SHEEP.spec.clips)) expect(glbClips(SHEEP.file)).toContain(clip);
    });

    it('unitModelSpec 給每個檔自己的動作表、縮放與換不換色；查不到的檔回 null', () => {
        const sheep = unitModelSpec(SHEEP.file)!;
        expect(sheep).toBe(SHEEP.spec);
        expect(sheep.scale, '羊的模型單位＝場景單位').toBe(1);
        expect(sheep.recolor).toBe(false);
        const body = unitModelSpec(resolveUnitModel({ team: Team.RED, role: Role.MAGE }).file)!;
        expect(body.clips).toBe(UNIT_MODEL_CLIPS[Role.MAGE]);
        expect(body.scale, 'null＝照頭頂高度導出').toBeNull();
        expect(body.recolor).toBe(true);
        expect(unitModelSpec('nope.glb')).toBeNull();
    });

    it('只有 POLYMORPH 換成羊；凍結等其他外觀照舊；死了是原本的模型', () => {
        const a = unit('a', 0);
        const own = resolveUnitModel(a).file;
        a.view.visualStatus = 'FROZEN';
        expect(resolveUnitModel(a).file).toBe(own);
        a.view.visualStatus = 'POLYMORPH';
        const choice = resolveUnitModel(a);
        expect(choice.file).toBe(SHEEP.file);
        expect(choice.spec).toBe(SHEEP.spec);
        expect(choice.bodyFallback).toBe(false);
        a.hp = 0;
        expect(resolveUnitModel(a).file).toBe(own);
    });

    it('同一個 out 重用：羊之後再問一般單位，不會留下羊的資料', () => {
        const a = unit('a', 0);
        const out = resolveUnitModel(a);
        const spec = out.spec;
        a.view.visualStatus = 'POLYMORPH';
        resolveUnitModel(a, out);
        expect(out.spec).toBe(SHEEP.spec);
        a.view.visualStatus = 'NONE';
        resolveUnitModel(a, out);
        expect(out.spec).toBe(spec);
    });
});

describe('變羊：UnitLayer', () => {
    it('變羊換模型、變回來換回去；位置與面向照原本的規則，縮放是型錄的值', () => {
        const layer = makeLayer();
        const a = unit('a', 0);
        sync(layer, [a]);
        const own = fileIn(layer, a);
        const bodyScale = layer.rootOf(a)!.scale.x;
        expect(bodyScale).toBeCloseTo(WorldSpace.heightLength(projectionHeadHeight(resolveBodyType(a))) / R3D_UNIT.MODEL_HEAD_TOP, 10);
        const at = layer.rootOf(a)!.position.clone();
        const yaw = layer.rootOf(a)!.rotation.y;
        a.view.visualStatus = 'POLYMORPH';
        sync(layer, [a]);
        expect(fileIn(layer, a)).toBe(SHEEP.file);
        expect(layer.rootOf(a)!.scale.x).toBe(SHEEP.spec.scale);
        expect(layer.rootOf(a)!.position.distanceTo(at)).toBeLessThan(1e-9);
        expect(layer.rootOf(a)!.rotation.y).toBe(yaw);
        a.view.visualStatus = 'NONE';
        sync(layer, [a]);
        expect(fileIn(layer, a)).toBe(own);
        expect(layer.rootOf(a)!.scale.x).toBeCloseTo(bodyScale, 10);
        expect(layer.group.children.length, '舊的要拿掉').toBe(1);
    });

    it('受擊位移照羊的縮放換算：畫面上移動的距離和原本一樣', () => {
        const layer = makeLayer();
        const a = unit('a', 0);
        a.view.visualOffset.y = -12;
        const bodyWorldY = () => { const root = layer.rootOf(a)!; return root.children[0].position.y * root.scale.y; };
        sync(layer, [a]);
        const before = bodyWorldY();
        a.view.visualStatus = 'POLYMORPH';
        sync(layer, [a]);
        expect(bodyWorldY()).toBeCloseTo(before, 10);
    });

    it('羊沒有的動作播待機，而且照循環時間播（一次性動作的進度不會讓待機頓住或倒轉）', () => {
        const layer = makeLayer();
        const a = unit('a', 0);
        a.view.visualStatus = 'POLYMORPH';
        a.animState = AnimState.HIT;
        a.view.hitFlashTimer = UNIT_SPRITE.hitFlashDuration * 0.5;
        const frames = sync(layer, [a]);
        const pose = computeUnitPose(frames.get(a)!, T, createUnitPose());
        expect(pose.anim, '這個測試要有意義：選到的是受擊，而且有進度').toBe('hit');
        expect(pose.progress).not.toBeNull();
        const idle = CLIPS.idle!;
        expect(tipY(layer, a)).toBeCloseTo(idle.base + (pose.loopTime % idle.duration) / idle.duration, 4);
    });

    it('羊不吃陣營換色；同一隻變回來又換色', () => {
        const layer = makeLayer();
        const a = unit('a', 0);
        const hue = FACTION_TINT.HUES[0];
        a.look = { skinTeam: Team.BLUE, hue };
        sync(layer, [a]);
        expect(batchOf(layer)[0].hue).toBe(hue);
        expect(layer.info().recolored).toBe(1);
        const plain = makeLayer();
        sync(plain, [unit('n', 0)]);
        const none = batchOf(plain)[0].hue;
        a.view.visualStatus = 'POLYMORPH';
        sync(layer, [a]);
        expect(batchOf(layer)[0].hue).toBe(none);
        expect(layer.info().recolored).toBe(0);
        a.view.visualStatus = 'NONE';
        sync(layer, [a]);
        expect(batchOf(layer)[0].hue).toBe(hue);
    });

    it('主角變羊：輪廓跟著換到羊的骨架，變回來換回去，不留舊的', () => {
        const layer = makeLayer();
        const a = unit('hero', 0);
        a.controller = 'PLAYER';
        const check = () => {
            const bodies: SkinnedMesh[] = [];
            layer.rootOf(a)!.traverse((o) => { if ((o as SkinnedMesh).isSkinnedMesh) bodies.push(o as SkinnedMesh); });
            expect(bodies.length).toBe(1);
            const outlines = layer.outlineGroup.children as SkinnedMesh[];
            expect(outlines.length).toBeGreaterThanOrEqual(3);
            for (const m of outlines) expect(m.skeleton).toBe(bodies[0].skeleton);
            expect(layer.xrayGroup.children.length, '剪影也只剩一個').toBe(1);
            return outlines.length;
        };
        sync(layer, [a]);
        const n = check();
        a.view.visualStatus = 'POLYMORPH';
        sync(layer, [a]);
        expect(check()).toBe(n);
        a.view.visualStatus = 'NONE';
        sync(layer, [a]);
        expect(check()).toBe(n);
    });
});

describe('變羊：2D 的羊', () => {
    afterEach(() => { vi.restoreAllMocks(); });

    /** 什麼都收、什麼都不做的畫布 */
    function nullCtx(): CanvasRenderingContext2D {
        return new Proxy({}, { get: () => () => undefined, set: () => true }) as unknown as CanvasRenderingContext2D;
    }

    function paint(status: 'POLYMORPH' | 'FROZEN' | 'NONE', attachmentsOnly: boolean, sheepReady = true) {
        const sheep = vi.spyOn(PolymorphPainter, 'draw').mockReturnValue(sheepReady);
        const ice = vi.spyOn(FrozenPainter, 'draw').mockReturnValue(undefined as never);
        const sprite = vi.spyOn(SpriteUnitRenderer, 'draw').mockReturnValue(undefined as never);
        vi.spyOn(SpriteUnitRenderer, 'canRender').mockReturnValue(true);
        for (const key of ['root', 'torso', 'stars'] as const) vi.spyOn(StatusArtPainter, key).mockReturnValue(undefined as never);
        const a = unit('a', 0);
        a.view.visualStatus = status;
        UnitBodyPainter.draw(nullCtx(), a, 0, 0, T, false, false, 1, 0, null, attachmentsOnly);
        const calls = { sheep: sheep.mock.calls.length, ice: ice.mock.calls.length, sprite: sprite.mock.calls.length };
        vi.restoreAllMocks();
        return calls;
    }

    it('新渲染器的附件模式不畫 2D 羊、精靈與冰塊（本體是 3D 羊）；凍結的冰塊照畫', () => {
        expect(paint('POLYMORPH', true)).toEqual({ sheep: 0, ice: 0, sprite: 0 });
        expect(paint('FROZEN', true)).toEqual({ sheep: 0, ice: 1, sprite: 0 });
        expect(paint('NONE', true)).toEqual({ sheep: 0, ice: 0, sprite: 0 });
    });

    it('舊管線不變：畫 2D 羊；圖集沒載好就畫原本的單位', () => {
        expect(paint('POLYMORPH', false)).toEqual({ sheep: 1, ice: 0, sprite: 0 });
        expect(paint('POLYMORPH', false, false)).toEqual({ sheep: 1, ice: 0, sprite: 1 });
        expect(paint('FROZEN', false)).toEqual({ sheep: 0, ice: 1, sprite: 1 });
    });
});
