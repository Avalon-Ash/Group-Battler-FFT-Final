// 地圖配方的型別（docs/plans/render-arch/scene-design.md §5.2）。
// 配方先定路、再長高低差、最後依結構擺障礙物；planMap 是純函式，MapGenerator 把結果寫進 MapSystem。
import type { HexLayout, SceneTheme } from '../types';
import type { RandomSource } from '../engine/math/rng';

/** 這一包實作的配方。BOWL＝舊的碗狀高度場原樣保留（回退與新舊對照用）；其餘配方之後各開一包。 */
export type MapRecipeId = 'BOWL' | 'TERRACE';

export interface MapPlanInput {
    recipe: MapRecipeId;
    /** 大六角島的半徑（格）；格集合＝與 (0,0) 距離 ≤ radius 的所有格 */
    radius: number;
    mapConfig: { w: number; h: number; offsetX: number; offsetY: number; layout: HexLayout };
    biome: SceneTheme['textureType'];
    /** 所有抽號都從這裡取（正式＝engine/math/rng.ts 的模擬序列） */
    rand: RandomSource;
}

export interface MapPlan {
    recipe: MapRecipeId;
    /** 每格的層數（0～MAX_TERRAIN_TIER 的整數）；鍵＝HexUtils.key */
    tiers: ReadonlyMap<string, number>;
    /** 路格；BOWL 沒有路（空集合） */
    roads: ReadonlySet<string>;
    /** 路網的幾何錨點（左翼、右翼、後緣高處、中心…），都在路上、都不在最外圈 */
    anchors: readonly { q: number; r: number }[];
    /** 要放障礙物的格（類型由場景的 obstacleStyle 決定，不在這裡） */
    obstacles: ReadonlySet<string>;
}
