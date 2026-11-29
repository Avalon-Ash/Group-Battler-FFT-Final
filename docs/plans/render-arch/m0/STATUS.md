# M0 試作頁：第一版現況（2026-11-29）

> 開案書 `docs/plans/render-arch.md` §5 的 M0。這一版在桌機實跑過，**iPhone 還沒量**，所以 M0 還沒過關也還沒不過關。
> 分支 `feat/proto3d`（從 `docs/render-arch` 開）。不碰 `engine/`。

## 1. 有什麼

- 頁面：`proto3d.html`（Vite 的第二個進入點，部署後在 Pages 的 `proto3d.html`）；程式在 `proto3d/`。
- 場景：169 格有高低差的六角柱（一個 instanced 批次，接觸遮蔽烘在頂點色）、20 棵障礙物（兩個批次）、20／40 隻 KayKit 單位（五個職業，零件與動作照 `tools/assets/blender/render_unit.py` 的職業表）、陣營色棋座、疊在上面的 2D 畫布畫血條與飄字。
- 單位合併：每隻的 6 個骨架網格加掛在骨頭上的武器、頭盔、披風，執行時併成一個 `SkinnedMesh`（`proto3d/unitMerge.ts`）。結果每隻 1 個網格、4,972 個三角形、沒併成功的零件 0 個。
- 光：冷色半球光、一盞投影主光（1024²，`PCFShadowMap`，每幀或隔幀更新）、一盞補光、0／4／6／8 盞不投影的點光（繞場加閃爍，模擬技能的光）。
- 三種渲染器組合：`WebGLRenderer`＋`pmndrs/postprocessing`（泛光、AgX）、`WebGPURenderer` 的 WebGL2 後端、`WebGPURenderer` 的 WebGPU 後端（後兩者用 TSL 的泛光）。只用兩個渲染器都支援的內建材質。
- 單位素材：`tools/assets/gltf/build-proto-units.mjs` 把 KayKit 的 glb 從 76 組動作留到 14 組，輸出到 `public/proto3d/units/`（每個約 2.4 MB，沒做幾何壓縮）。

## 2. 網址旗標

改面板上任何一項都會重新載入，所以每一組設定都是冷啟動。

| 旗標 | 值 | 預設 |
| :-- | :-- | :-- |
| `r` | `webgl`、`webgpu-gl`（WebGPURenderer 強制 WebGL2）、`webgpu` | `webgl` |
| `units` | 20、40 | 20 |
| `lights` | 0、4、6、8 | 4 |
| `dpr` | 解析度上限 1、1.5、2、3 | 1.5 |
| `look` | `bright`、`dusk`、`dark`（明亮、黃昏、偏暗） | `dusk` |
| `mat` | `toon`（卡通色帶）、`pbr` | `toon` |
| `outline`、`shadows`、`bloom`、`fog`、`hud`、`merge` | 0／1 | 描邊 0，其餘 1 |
| `shadowEvery` | 1（每幀）、2（隔幀） | 1 |

按鈕：換場 ×10、模擬 context 遺失、重設統計、複製回報（把畫面上的統計複製成文字）、右上角「面板」收起控制項。

## 3. 桌機量到的（RTX 4070、無頭 Edge、1280×720）

幀率被 238 Hz 垂直同步釘住，**量不出 GPU 時間**；下面只有 draw call、CPU 端的時間與行為。

| 項目 | WebGLRenderer | WebGPURenderer（WebGL2 後端） | WebGPURenderer（WebGPU 後端） |
| :-- | :-- | :-- | :-- |
| 20 隻、4 盞光、陰影、泛光：draw call | 68 | 64 | 64 |
| 繪製提交的 CPU 時間（中位） | 0.6 ms | 0.9 ms | 1.0 ms |
| 載入後最長的單幀 | 8～13 ms | 137 ms | 629 ms |
| 模擬 context／裝置遺失 | 自己復原 | **不會自己復原**，要用新畫布重建後端（已做，重建後正常） | 同左 |

- 40 隻：108 個 draw call、40.7 萬個三角形；再加描邊與 8 盞光：152 個 draw call、60.6 萬個三角形。
- 骨架動畫的 CPU 時間（中位）：20 隻 0.3 ms、40 隻 0.5～0.6 ms。
- 貼圖上傳：載入時 4 次（四張角色貼圖，來源是檔案解出的 `ImageBitmap`），穩態 0 次。
- 換場 ×10（40 隻）：每次 64～72 ms。
- 建置產物（gzip）：`WebGLRenderer` 這條路 233 kB（three、後製、載入器、頁面）；選到 `WebGPURenderer` 再多載 219 kB。遊戲本體的進入點沒變（255.4 kB）。

`WebGPURenderer` 的最長單幀是泛光那條後製第一次建立時的編譯，要在 iPhone 上確認（開案書 §4.3 第 3 條的門檻是換場首幀 300 ms）。

## 4. 還沒做（M0 還缺的）

1. **iPhone 實機量測**：要先合併進 `main` 並 push 才會上 Pages。
2. **皮膚匯出管線**：現在的單位是原始 KayKit 模型，不是現役的獅心／灰燼造型。過關數字要用套了皮膚的單位量（開案書 §5 過關表「單位」一列）。
3. 螢幕空間遮蔽的開關（開案書要量開與關；這一版只有烘在頂點的接觸遮蔽）。
4. 單位材質對照板的盲評（卡通對 PBR、描邊開關）。
5. 分段時間只有骨架動畫、繪製提交、HUD 三段的 CPU 時間；陰影與描邊的成本靠開關前後相減。

## 5. iPhone 上怎麼量（上 Pages 之後）

1. Safari 開 `…/proto3d.html`，等統計出現（約 10 秒後數字穩定）。
2. 先量預設（20 隻），再把「單位」改 40 隻，各放著跑；每一組按「複製回報」貼回來。
3. 換「渲染器」三種各量一次（同樣 20、40 隻）。
4. 想看的話切「明暗」三檔與「單位材質」，說哪一個順眼。
5. 按「換場 ×10」與「模擬 context 遺失」各一次，看畫面有沒有回來，再複製回報。
