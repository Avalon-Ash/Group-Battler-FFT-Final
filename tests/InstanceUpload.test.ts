import { describe, expect, it } from 'vitest';
import { InstancedBufferAttribute } from 'three';
import { uploadIfChanged } from '../engine/render3d/scene/instanceUpload';

describe('uploadIfChanged：內容沒變就不重送', () => {
    it('第一次一定送；同樣內容不送；改了才送；沒用到的尾端改了不算', () => {
        const a = new InstancedBufferAttribute(new Float32Array([1, 2, 3, 4, 5, 6]), 2);
        expect(uploadIfChanged(a, 3)).toBe(true);
        expect(uploadIfChanged(a, 3)).toBe(false);
        expect(a.version).toBe(1);
        a.setX(2, 9);
        expect(uploadIfChanged(a, 2)).toBe(false);
        expect(uploadIfChanged(a, 3)).toBe(true);
        expect(a.version).toBe(2);
    });

    it('筆數減少再增加：顯示卡上那一筆已經過時，要送', () => {
        const a = new InstancedBufferAttribute(new Float32Array([1, 2, 3]), 1);
        uploadIfChanged(a, 3);
        a.setX(2, 7);
        expect(uploadIfChanged(a, 2)).toBe(false);
        expect(uploadIfChanged(a, 3)).toBe(true);
    });
});
