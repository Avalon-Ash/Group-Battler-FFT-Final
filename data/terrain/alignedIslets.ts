// 2.5D 對齊 3D 的島外小浮島參數（階段 4）。只有 engine/renderers/grid/AlignedIslets 讀，跟著它動態載入，不進 2.5D 入口。
/**
 * 島外小浮島（engine/renderers/grid/AlignedIslets.ts）：位置照 3D 的島緣佈景（setDressPlan），外觀是 2.5D 的。
 * SCALE＝小島地塊相對一格的大小範圍；LANDMARK_SCALE、LANDMARK_TREES＝主地標那一座；TREE_CHANCE＝小島長一棵樹的機率；
 * 小島上的東西取該地形的 obstacleStyle（森林是樹）；TREE_SHADE＝小島上那些精靈預先乘的亮度（小島畫在打光的幾何遮罩外，不受環境光壓暗，不乘會比島上的亮一階）；TREE_SCALE＝樹的縮放（不跟小島大小走，和島上的樹同一把尺）；TREE_SPREAD＝多棵時左右間距（× 小島半徑）；
 * BAKE_SCALE＝烘焙解析度（× 裝置像素比；小島畫出來比一格小，不必更高）；SEED＝座標雜湊的種子。
 */
export const ALIGNED_ISLETS = { SCALE: [0.45, 0.8] as readonly [number, number], LANDMARK_SCALE: 1.4, LANDMARK_TREES: 2, TREE_CHANCE: 0.7, TREE_SCALE: 0.9, TREE_SHADE: 0.6, TREE_SPREAD: 0.6, BAKE_SCALE: 1, SEED: 0x2d5,
    /** 底下岩錐：深度（× HEX_SIZE，依地塊的 tipScales 在範圍內取）、頂寬半徑（× HEX_SIZE）、尖端左右偏（× HEX_SIZE）、暗側不透明度 */
    SPIKE_DEPTH: [1.2, 2.4] as readonly [number, number], SPIKE_WIDTH: 0.85, SPIKE_LEAN: 0.18, SPIKE_SHADE: 0.6 } as const;
