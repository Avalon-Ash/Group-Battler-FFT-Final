import type { Group } from 'three';
export interface EteruEffect {
    group: Group;
    /** 絕對時間（秒） */
    update(seconds: number): void;
    /** 幾何與貼圖的位元組數 */
    estimateBytes(): number;
    dispose(): void;
}
/** lod 0～3：0 最細 */
export function createVFX(config: object & { lod?: number }): EteruEffect;
