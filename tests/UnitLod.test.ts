// 單位的細節層級（engine/render3d/scene/units/UnitLod，ADR 0080）：檔裡附的索引接得對、照像素大小挑、共用頂點的幾何一起換、影子另挑一級。
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import * as path from 'node:path';
import { BufferAttribute, BufferGeometry, InstancedBufferGeometry, Mesh } from 'three';
import type { GLTFParser } from 'three/addons/loaders/GLTFLoader.js';
import { loadUnitDetail, pickLevel, shareDetail } from '../engine/render3d/scene/units/UnitLod';
import { UNIT_MODEL_DIR } from '../data/units/appearance/unitModels';
import { R3D_UNIT } from '../constants/render3d';

const LEVELS = [{ start: 0, count: 12, error: 0 }, { start: 12, count: 6, error: 0.02 }, { start: 18, count: 3, error: 0.1 }];
const px = (error: number): number => R3D_UNIT.LOD_ERROR_PX / error;

/** 高 2 個單位的一片（4 個頂點），附兩級索引 */
function unit(): { geometry: BufferGeometry; parser: GLTFParser } {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 2, 0, 0, 2, 0]), 3));
    geometry.setIndex(new BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1));
    const extra = [new Uint16Array([0, 1, 2]), new Uint16Array([0, 2, 3])];
    const parser = {
        json: { meshes: [{ extras: { lods: [{ accessor: 0, error: 0.01 }, { accessor: 1, error: 0.05 }] } }] },
        getDependency: (_type: string, i: number) => Promise.resolve(new BufferAttribute(extra[i], 1)),
    } as unknown as GLTFParser;
    return { geometry, parser };
}

describe('pickLevel', () => {
    it('挑誤差在畫面上不到門檻的最粗一級；放大就回到細的', () => {
        expect(pickLevel(LEVELS, 0)).toBe(LEVELS[2]);
        expect(pickLevel(LEVELS, px(0.1))).toBe(LEVELS[2]);
        expect(pickLevel(LEVELS, px(0.1) * 1.01)).toBe(LEVELS[1]);
        expect(pickLevel(LEVELS, px(0.02) * 1.01)).toBe(LEVELS[0]);
        expect(pickLevel(LEVELS, Infinity)).toBe(LEVELS[0]);
    });
});

describe('loadUnitDetail', () => {
    it('各級索引接在原本的後面，一開始畫最細的；換級時共用頂點的幾何一起換', async () => {
        const { geometry, parser } = unit();
        const detail = await loadUnitDetail(geometry, parser);
        expect(Array.from(geometry.getIndex()!.array)).toEqual([0, 1, 2, 0, 2, 3, 0, 1, 2, 0, 2, 3]);
        const batch = new InstancedBufferGeometry();
        shareDetail(batch, geometry);
        expect(batch.drawRange).toEqual({ start: 0, count: 6 });
        // 誤差是模型大小（2）的比例：0.01 → 0.02 個單位
        detail.select(px(0.02), Infinity);
        expect(geometry.drawRange).toEqual({ start: 6, count: 3 });
        expect(batch.drawRange).toEqual({ start: 6, count: 3 });
    });

    it('投影子時用影子那一級，投完換回來', async () => {
        const { geometry, parser } = unit();
        const detail = await loadUnitDetail(geometry, parser);
        const mesh = new Mesh(geometry);
        detail.castWithShadowLevel(mesh);
        detail.select(Infinity, 0);
        const none = undefined as never;
        mesh.onBeforeShadow(none, none, none, none, none, none, none);
        expect(geometry.drawRange).toEqual({ start: 9, count: 3 });
        mesh.onAfterShadow(none, none, none, none, none, none, none);
        expect(geometry.drawRange).toEqual({ start: 0, count: 6 });
    });

    it('檔裡沒附層級的（羊）照原樣畫整份', async () => {
        const { geometry } = unit();
        const detail = await loadUnitDetail(geometry, { json: { meshes: [{}] } } as unknown as GLTFParser);
        detail.select(0, 0);
        expect(geometry.drawRange).toEqual({ start: 0, count: Infinity });
    });
});

describe('單位檔附的層級（tools/assets/units/lite.mjs）', () => {
    it('二十隻的原檔與手機版都有，由細到粗、誤差遞增', () => {
        const dir = path.resolve(__dirname, '../public', UNIT_MODEL_DIR);
        const files = readdirSync(dir).filter((f) => f.startsWith('skin_'));
        expect(files.length).toBe(20);
        for (const file of files.flatMap((f) => [f, `lite/${f}`])) {
            expect(existsSync(path.join(dir, file)), file).toBe(true);
            const buf = readFileSync(path.join(dir, file));
            const doc = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));
            const { extras, primitives } = doc.meshes[0];
            const counts = [doc.accessors[primitives[0].indices].count, ...extras.lods.map((l: { accessor: number }) => doc.accessors[l.accessor].count)];
            const errors = [0, ...extras.lods.map((l: { error: number }) => l.error)];
            expect(counts.length, file).toBeGreaterThanOrEqual(3);
            for (let i = 1; i < counts.length; i++) {
                expect(counts[i], `${file} 第 ${i} 級`).toBeLessThan(counts[i - 1]);
                expect(errors[i], `${file} 第 ${i} 級`).toBeGreaterThan(errors[i - 1]);
            }
        }
    });
});
