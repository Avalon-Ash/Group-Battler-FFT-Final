// 主角輪廓（新渲染器；RenderSpec §15）：誰描邊只問 outlineKindOf，模板另用一個位元，畫在最上面、不進深度。
import { describe, it, expect } from 'vitest';
import {
    AlwaysStencilFunc, AnimationClip, Bone, BoxGeometry, BufferAttribute, Color, DataTexture, Group, type Material, Mesh, type MeshBasicMaterial, MeshToonMaterial,
    NotEqualStencilFunc, ReplaceStencilOp, Skeleton, SkinnedMesh,
} from 'three';
import { UnitBatches } from '../engine/render3d/scene/units/UnitBatches';
import { UnitLayer } from '../engine/render3d/scene/units/UnitLayer';
import { outlineOffsetNdc } from '../engine/render3d/scene/units/UnitOutline';
import type { UnitModelSource, UnitPrototype } from '../engine/render3d/scene/units/UnitModelSource';
import { RenderList } from '../engine/renderers/RenderList';
import { UnitFrameStore } from '../engine/renderers/frame/UnitFrame';
import { UnitRenderSystem } from '../engine/presentation/unit/UnitSystem';
import { Agent } from '../engine/core/Agent';
import type { MapConfig } from '../engine/utils';
import { UNIT_OUTLINE } from '../constants';
import { R3D_STENCIL, R3D_UNIT } from '../constants/render3d';
import { Role, Team } from '../types';

const CFG: MapConfig = { w: 10, h: 10, offsetX: 40, offsetY: -25, layout: 'FLAT' };

function proto(): UnitPrototype {
    const bone = new Bone();
    const geometry = new BoxGeometry(1, 2, 1);
    const n = geometry.getAttribute('position').count;
    const weight = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) weight[i * 4] = 1;
    geometry.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(n * 4), 4));
    geometry.setAttribute('skinWeight', new BufferAttribute(weight, 4));
    const map = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    const material = new MeshToonMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: R3D_UNIT.MIN_LIGHT });
    const mesh = new SkinnedMesh(geometry, material);
    const root = new Group();
    root.add(bone, mesh);
    mesh.bind(new Skeleton([bone]));
    return { root, clips: { idle: new AnimationClip('idle', 1, []) }, material, kept: 0, triangles: 12 };
}

function makeLayer(): UnitLayer {
    const protos = new Map<string, UnitPrototype>();
    const source: UnitModelSource = {
        failed: 0,
        get(file) {
            let p = protos.get(file);
            if (!p) { p = proto(); protos.set(file, p); }
            return p;
        },
    };
    return new UnitLayer(source);
}

function unit(id: string, q: number, hero = false): Agent {
    const a = new Agent(id, Team.BLUE, q, 0, CFG);
    a.role = Role.WARRIOR;
    if (hero) a.controller = 'PLAYER';
    return a;
}

function sync(layer: UnitLayer, agents: Agent[]): void {
    const frames = new UnitFrameStore();
    frames.build(agents, () => 0, CFG, 0, 'IDLE');
    const list = new RenderList();
    new UnitRenderSystem().submitRenderables(list, frames, 1, null);
    layer.sync(list);
}

const shown = (layer: UnitLayer): Mesh[] => (layer.outlineGroup.children as Mesh[]).filter((m) => m.visible);
const mats = (layer: UnitLayer): Material[] => [...new Set(shown(layer).map((m) => m.material as Material))];
/** 有寫顏色的（實線與光暈）／只寫模板的（本體遮罩） */
const colored = (layer: UnitLayer): Material[] => mats(layer).filter((m) => m.colorWrite);
const masks = (layer: UnitLayer): Material[] => mats(layer).filter((m) => !m.colorWrite);

describe('主角輪廓 UnitOutline：誰有', () => {
    it('只有主角有；輪廓網格共用主網格的骨架，掛在 outlineGroup', () => {
        const layer = makeLayer();
        const hero = unit('hero', 0, true);
        sync(layer, [hero, unit('other', 1)]);
        const meshes = shown(layer);
        expect(meshes.length).toBeGreaterThanOrEqual(3);
        const bodies: SkinnedMesh[] = [];
        layer.rootOf(hero)!.traverse((o) => { if ((o as SkinnedMesh).isSkinnedMesh) bodies.push(o as SkinnedMesh); });
        expect(bodies.length).toBe(1);
        for (const m of meshes) {
            expect(m.parent).toBe(layer.outlineGroup);
            expect((m as SkinnedMesh).skeleton).toBe(bodies[0].skeleton);
            expect(m.castShadow).toBe(false);
            expect(m.frustumCulled).toBe(false);
        }
    });

    it('沒有主角就沒有；換人當主角、倒下、離場都跟著變', () => {
        const layer = makeLayer();
        const a = unit('a', 0);
        const b = unit('b', 1);
        const ai = a.controller;
        sync(layer, [a, b]);
        expect(shown(layer).length).toBe(0);
        a.controller = 'PLAYER';
        sync(layer, [a, b]);
        const n = shown(layer).length;
        expect(n).toBeGreaterThanOrEqual(3);
        a.controller = ai;
        sync(layer, [a, b]);
        expect(shown(layer).length).toBe(0);
        b.controller = 'PLAYER';
        sync(layer, [a, b]);
        expect(shown(layer).length).toBe(n);
        const hp = b.hp;
        b.hp = 0; b.deathTimer = 0.2;
        sync(layer, [a, b]);
        expect(shown(layer).length, '倒下就沒有').toBe(0);
        b.hp = hp; b.deathTimer = 0;
        sync(layer, [a, b]);
        expect(shown(layer).length).toBe(n);
        sync(layer, [a]);
        expect(shown(layer).length, '離場').toBe(0);
        sync(layer, []);
        expect(layer.outlineGroup.children.length, '離場的網格要拿掉').toBe(0);
    });

    it('合批把本體網格移出相機的 layer 之後才當上主角，輪廓仍在 layer 0', () => {
        const layer = makeLayer();
        const a = unit('a', 0);
        const batches = new UnitBatches();
        sync(layer, [a]);
        layer.group.updateMatrixWorld(true);
        batches.sync(layer);
        a.controller = 'PLAYER';
        sync(layer, [a]);
        batches.sync(layer);
        expect(shown(layer).length).toBeGreaterThanOrEqual(3);
        for (const m of shown(layer)) expect(m.layers.mask).toBe(1);
    });
});

describe('主角輪廓 UnitOutline：怎麼畫', () => {
    const heroLayer = (): UnitLayer => {
        const layer = makeLayer();
        sync(layer, [unit('hero', 0, true)]);
        return layer;
    };

    it('模板用自己的位元，不和 UNIT 與剪影的計數重疊；funcMask 與 writeMask 都只含它', () => {
        expect(R3D_STENCIL.OUTLINE).toBe(0x80);
        expect(R3D_STENCIL.OUTLINE & R3D_STENCIL.UNIT).toBe(0);
        expect(mats(heroLayer()).length).toBe(3);
        for (const m of mats(heroLayer())) {
            expect(m.stencilWrite).toBe(true);
            expect(m.stencilRef).toBe(R3D_STENCIL.OUTLINE);
            expect(m.stencilFuncMask).toBe(R3D_STENCIL.OUTLINE);
            expect(m.stencilWriteMask).toBe(R3D_STENCIL.OUTLINE);
            expect(m.stencilZPass).toBe(ReplaceStencilOp);
        }
    });

    it('遮罩一定設位元；實線與光暈只畫位元還沒設的像素；都不看也不寫深度', () => {
        const layer = heroLayer();
        expect(masks(layer).length).toBe(1);
        expect(colored(layer).length).toBe(2);
        for (const m of masks(layer)) expect(m.stencilFunc).toBe(AlwaysStencilFunc);
        for (const m of colored(layer)) expect(m.stencilFunc).toBe(NotEqualStencilFunc);
        for (const m of mats(layer)) {
            expect(m.depthTest).toBe(false);
            expect(m.depthWrite).toBe(false);
            // 遮罩也要在透明那一輪，先後才由 renderOrder 決定（不透明的會全部先畫）
            expect(m.transparent).toBe(true);
        }
    });

    it('先後：剪影 → 遮罩 → 實線 → 光暈', () => {
        const layer = heroLayer();
        const max = Math.max(...colored(layer).map((m) => m.opacity));
        const order = (pick: (m: Material) => boolean): number[] => shown(layer).filter((m) => pick(m.material as Material)).map((m) => m.renderOrder);
        const mask = order((m) => !m.colorWrite);
        const line = order((m) => m.colorWrite && m.opacity === max);
        const glow = order((m) => m.colorWrite && m.opacity < max);
        expect(Math.min(...mask)).toBeGreaterThan(R3D_UNIT.XRAY_RENDER_ORDER);
        expect(Math.min(...line)).toBeGreaterThan(Math.max(...mask));
        expect(Math.min(...glow)).toBeGreaterThan(Math.max(...line));
    });

    it('顏色與不透明度取自 UNIT_OUTLINE，不另寫', () => {
        const [line, glow] = colored(heroLayer()).sort((a, b) => b.opacity - a.opacity) as MeshBasicMaterial[];
        const want = new Color(UNIT_OUTLINE.HERO.COLOR).getHexString();
        expect(line.color.getHexString()).toBe(want);
        expect(glow.color.getHexString()).toBe(want);
        expect(line.opacity).toBeCloseTo(UNIT_OUTLINE.HERO.ALPHA);
        expect(glow.opacity).toBeCloseTo(UNIT_OUTLINE.HERO.ALPHA * UNIT_OUTLINE.HERO.GLOW_ALPHA);
    });

    it('粗細：CSS px ÷ 畫布的 CSS 寬（高），換成裁切座標（整個寬度是 2）；緩衝解析度怎麼縮都一樣粗', () => {
        expect(outlineOffsetNdc(2, 800)).toBeCloseTo(4 / 800);
        expect(outlineOffsetNdc(4, 400)).toBeCloseTo(8 / 400);
    });

    it('dispose 之後什麼都不留', () => {
        const layer = heroLayer();
        layer.dispose();
        expect(layer.outlineGroup.children.length).toBe(0);
    });
});
