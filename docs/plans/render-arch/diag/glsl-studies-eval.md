# 外部著色器庫 gokayfem/glsl-studies 的評估（2026-12-01，Astra high 與 Neon high 各自只讀評估）

## Astra high
**[推測] 現在先當美術參考。等手機效能基準穩定後，第一個試刀光：離線烘出亮鋒與漸細尾跡，沿用畫家橋播放。** 它能直接和現有斬擊比，也能保留棋盤格線與命中時點。

**[已查證]** iPhone 14 Pro 最重回放在原解析度裁掉無效像素後，平均約 10.5 → 21.7 FPS。裁切後再用 0.6 倍世界解析度，橋開為 **31.5 FPS、1% low 19.0、p95 39 ms**。這組才適合當試點對照。裁切前後｜0.6 倍實測

### 值得取用的六個著色器

| 原始碼 | [已查證] 每像素運算量，步數為上限 | [推測] 戰場用途 |
|---|---|---|
| [祕法斬弧](https://github.com/gokayfem/glsl-studies/blob/main/vfx_palette/lib/01_arcane_slash_arc.glsl) | 幾何 96 步＋刀光體積 48 步，倒影另 26 步 | 取刀鋒亮暗截面，讓近戰斬向更清楚 |
| [六角護盾](https://github.com/gokayfem/glsl-studies/blob/main/vfx_palette/lib/02_arcane_shield_hex_barrier.glsl) | 裝飾遍歷 14＋3 個符文、26 個光點 | 取透光球殼與亮邊，讓被保護單位仍可辨認 |
| [翠風龍捲](https://github.com/gokayfem/glsl-studies/blob/main/vfx_stylized/lib/09_jade_wind_tornado_ribbons.glsl) | 射線進入包圍圓柱後，追蹤最多 64 步 | 取前後交疊的風帶，畫出風系奧義的體積 |
| [蓄力新星](https://github.com/gokayfem/glsl-studies/blob/main/vfx_animated/lib/01_charge_and_release_energy_nova.glsl) | 球核 22 步、前後波環 12＋10 步，3D 噪聲每次三層 | 用核心收縮、外環擴張提示釋放時點 |
| [體積煙柱](https://github.com/gokayfem/glsl-studies/blob/main/vfx_realistic/lib/05_smoke_grenade_volumetric_plume.glsl) | 煙體 64 步，有密度處每步再取 6 次陰影樣本 | 烘爆擊後的短煙團，保留逆光薄緣 |
| [毛細波包](https://github.com/gokayfem/glsl-studies/blob/main/liquids/lib/02_expanding_capillary_wave_packet.glsl) | 4 個子像素各算兩次 15 項波形，共 120 項 | 取疏密變化做水系落點的擴散環 |

### 用法與驗收

**[已查證]** 現橋支援來源矩形 UV、單次貼圖採樣與乘色。§4.6 已規劃建置期灰階圖集。上游斬弧則連地板、色調映射一起畫，最後輸出 alpha＝1。UV｜乘色｜§4.6｜[斬弧原碼](https://github.com/gokayfem/glsl-studies/blob/main/vfx_palette/lib/01_arcane_slash_arc.glsl)

| 用法 | [推測] 接法、成本與手機風險 |
|---|---|
| a 美術參考 | 現在可用。沿用 painter 重畫輪廓與節奏，無新增執行成本。 |
| b 序列圖集 | 工量中。需建置宿主、抽離背景並輸出透明幀。可接現橋，但幀數吃記憶體，透明留白仍吃像素。 |
| c 即時局部四邊形 | 工量高。需改局部 UV、透明混合與深度。縮小面積有益，多招重疊時，每層仍各付上述步數。 |
| d 共用遮罩 | 首選。先烘一張裁緊的刀光，用既有時序縮放、淡出、染色。盲評看得出缺少流動感才加短序列。 |

**[推測]** 用同一支 iPhone、同一重播、0.6 倍做舊／新／舊各 120 秒。平均 FPS、1% low、p95 均落在舊版重跑波動內或更好才留。若升到 16 幀 × 128²，RGBA8 無留邊及 mip 約 1 MiB，核對 GPU 常駐與換場峰值。原尺寸戰場對照板隨機排新舊、旁列 Cinderwatch，三人盲評至少兩人選新版，且能指出斬向與命中幀。

**[已查證] 授權。** MIT 允許商用、修改及散布。發行原碼或實質部分須保留 Gökay Aydoğan 的版權與授權全文，並逐檔核對 Hoskins 等第三方聲明。上游預覽列入 MIT，外連參考圖另依原授權。[LICENSE](https://github.com/gokayfem/glsl-studies/blob/main/LICENSE)｜[第三方聲明](https://github.com/gokayfem/glsl-studies/blob/main/THIRD_PARTY_NOTICES.md)｜[逐檔歸屬](https://github.com/gokayfem/glsl-studies/blob/main/credit.md)

### 阻礙

**[已查證]** Astra high 已獨立評估。派工工具拒絕 Neon high 型號，本機 agy 也未提供可確認全程零寫檔的模式，因此缺 Neon 意見。本次未執行著色器或新增實機量測。專案指定的 Neon 型號

## Neon high
### 1. 可用著色器與像素成本

以下列出索引中可查證的 6 檔（均為全螢幕 WebGL2 片段著色器）：

1. [volumes/lib/19_shock_cells.glsl](https://github.com/gokayfem/glsl-studies/blob/main/volumes/lib/19_shock_cells.glsl)：實讀 `optics()` 原碼含軸對稱高斯噴流與震波菱形自發光，可烘成光束或奧義衝擊柱 **[已查證]**。
2. [volumes/lib/13_auroral_curtain.glsl](https://github.com/gokayfem/glsl-studies/blob/main/volumes/lib/13_auroral_curtain.glsl)：實讀原碼為摺疊發光幕配 3D `grain()` 光條，貼合半透明發光奧義能量幕 **[已查證]**。
3. [volumes/lib/18_mist_against_backdrop.glsl](https://github.com/gokayfem/glsl-studies/blob/main/volumes/lib/18_mist_against_backdrop.glsl)：低霧受冷背光＋暖側光，可作 Cinderwatch 風格高度霧調色參考（render-arch.md:48）**[已查證]**。
4. [volumes/lib/08_dust_devil.glsl](https://github.com/gokayfem/glsl-studies/blob/main/volumes/lib/08_dust_devil.glsl)：塵捲風體積散射，可烘成旋風或範圍危害能量柱 **[已查證]**。
5. [volumes/lib/09_underwater_shimmer.glsl](https://github.com/gokayfem/glsl-studies/blob/main/volumes/lib/09_underwater_shimmer.glsl)：焦散微光，適用冰水地形液面或法陣紋理 **[已查證]**。
6. [liquids/lib/08_shoreline_swash_and_retreat.glsl](https://github.com/gokayfem/glsl-studies/blob/main/liquids/lib/08_shoreline_swash_and_retreat.glsl)：岸波退水，可補新 3D 地塊未帶入的液面（ARCHITECTURE.md:189）**[已查證]**。

**像素運算量**：實讀 `19_shock_cells` 與 `13_auroral_curtain` 確認每步需算高斯分布、三角函數與 3D 噪聲 **[已查證]**；搭配體積 raymarch（典型 32–96 步）單像素即達數百次運算 **[推測]**。反觀現有 bridgeShader.ts:72-95 僅 1 次貼圖取樣，iPhone 最重場面仍吃掉 GPU ~17–22.6 ms（pixels-iphone.md:48,54-56）**[已查證]**。

### 2. 用法比較

- **(a) 只當美術參考**：成本最低、零手機風險、完全相容；但不解決零件圖質感與記憶體上限 **[推測]**。
- **(b) 建置期烘成灰階序列圖集**：成本中，直接接軌 render-arch.md:179 §4.6 規劃，執行期維持單次取樣不加重像素瓶頸 **[已查證]**；風險在顯存——手機加橋已估達 157.6–187.0 / 192 MB（bridge-measure.md:81-87），須用單通道與低幀數嚴控 **[已查證]**。
- **(c) 改寫畫在特效四邊形即時算**：成本高（剝離宿主、對位深度），手機風險極高——實機瓶頸即半透明像素量（原解析度 21.2 vs 關橋 47.7 FPS，pixels-iphone.md:40-41,56），跑 raymarch 必掉幀且打斷 BridgeLayer.ts:1-28 合批 **[已查證＋推測]**。
- **(d) 混合式（更好）**：多數特效採 **(b) 單通道灰階烘焙圖集**；僅同屏 1–2 個的奧義能量體或液面，改寫**無 raymarch、≤1 層 2D 雜訊**的輕量解析式 GLSL，避開巨幅序列貼圖 **[推測]**。

### 3. 推薦方案、時機與首個試點

- **推薦與時機**：採 **(d)**，但**現階段不做**。目前手機橋開 0.6 倍 31.5 FPS、draw call ~2,500（pixels-iphone.md:54,67）**[已查證]**，應先完成效能收斂與 §4.6 圖集合批（第 8 步最佳化／M4 後魔法體積輪，render-arch.md:182,257）再導入 **[推測]**。
- **首個試點**：挑高頻動態件 `flame`（8 幀，partConfig.ts:32）或單一奧義光柱，建置期以無頭 WebGL2 烘出 1 張 8 幀 × 128² 單通道圖條（~128 KB），由 `BridgeLayer` 著色器上色 **[推測]**。
- **成功判準**：① iPhone 14 Pro 跑 `bench-40-ult` 平均／p95／1% low 不退步（MEASUREMENT.md:32,40）；② `ios:sim` 總記帳 ≤ 192 MB（bridge-measure.md:64）且穩態上傳 0 次；③ 手機原尺寸同鏡位對照板盲評光影勝舊版、可讀性不降（render-arch.md:54-76）**[已查證]**。

### 4. 授權與歸屬

該庫標稱 MIT，但索引提示根目錄可能缺 `LICENSE` 檔，且原始碼內含 `credit.md` 引用（如 Hoskins hash、Hill ACES）**[已查證]**。採 (b)/(c)/(d) 直接用碼或烘焙產物前，須人工核對目標 commit 的 `LICENSE` 與該檔 `credit.md`（排除 Shadertoy CC BY-NC-SA 衍生碼），並於專案保留版權與 MIT 宣告；僅採 (a) 參考重寫則無此限制 **[推測]**。

### 5. 阻礙

僅能透過搜尋索引查閱外部網頁且依規不下載外部程式：`vfx_animated`、`vfx_palette`、`vfx_stylized`、`vfx_realistic`、`combustion` 未見於索引，未能讀到該 40 檔；僅取得 `volumes/lib` 兩檔 `optics()` 原碼，未讀到共用 raymarch 驅動檔（精確步數）、`LICENSE` 與 `credit.md` 全文 **[已查證]**。

