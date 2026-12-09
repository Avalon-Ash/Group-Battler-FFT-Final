## 一句話

**[推測] 採有退路的 B。** 先做 Neon 與 Sol 共用的 A1 合批。建置期圖集通過容量與外觀驗收才接入；高頻直寫先做危害區，再依耗時決定是否擴到 VFX。保留既有總門檻，最後用完整場景驗收。

## 根因與草稿勘誤

- **[已查證] 提交與記錄要分開治。** 最重回放 `u40ult` 的內顯計時版每幀有 2,415 次繪製，其中橋占 2,298 段。來源圖、混合、裁切序號或深度寫入任一不同就斷批。three 提交占幀時間 40%，記錄占 22%；uniform 的 47% 是占 `render` 時間。`BridgeGeometry.ts:158`、`BridgeLayer.ts:191–234`、`measure-cpu-breakdown.md:54–63`
- **[已查證] 草稿把不同控制組併成了「隱藏橋後 119～130 次」。** 隱藏橋時兩張 GPU 都是 119 次；整個橋不跑才是 122.5／130 次。內顯的 32.0／49.4 FPS 是這兩組的結果。Astra 評的是視覺管線，沒有三方共同預測 B 可達 42～48 FPS。`measure-cpu-breakdown.md:65–74`、`diag/codex-astra-visual.md` §建議每幀順序
- **[已查證] 104.5 MB 是峰值當刻的非橋分類加總；123.9 MB 是當刻的零件貼圖。** 前者不能證明常駐 128 MiB 放不下任何圖集。快取用畫布物件當鍵，確有重烘後留兩份的可能，重複位元組數仍未量到。`measure-fixed-replays.md:46–72`、`bridge-batching.md` §1.3、§2.2

## 開案書錯在哪

**[已查證]** §4.6 規劃離線圖集，§5.1 第八步才排圖集最佳化；「先還原全部內容」有使用者授權。缺口是中途以約十人的展示局守關，未用原訂固定回放揭露重場面的提交、記錄與容量成本。第六步原訂的事件光也尚未接入。`render-arch.md:176–182,253–260`、ADR 0038「背景」、`MEASUREMENT.md` §2、§9、`SceneLighting.ts:25–42`

## 路線與分歧裁決

| 分歧 | 裁決與依據 |
|---|---|
| A 或 B | **[推測]** 採 Neon 的離線圖集方向，加上 Sol 的局部升級條件。先盤整場唯一零件鍵、動畫格、頁面位元組與色階；裝不下或比圖失敗，該類回到 0040 的固定頁圖集，仍驗溢出。**[已查證]** 0039、0040 允許宣告首次載入窗；B 也只取回 §4.6 的資產做法，仍須保留透明順序及獨立 `screen`。ADR 0039「決定」、0040:23–33；`PartSpec.ts:112–183` |
| B1 逐格複製 | **[已查證]** 危害液面逐格讀 variant、相位與格權重；一般層可在同時間、淡出及品質下複用，中心層另判。0040 本已寫此前提。DRAPE 已逐成員複製，整段僅 1.85 ms；紀錄占比不能當耗時占比。**[推測]** 先改危害，DRAPE 先修裁切。`HazardPainter.ts:55–75`、ADR 0040:31–34 |
| 過關表 | **[推測]** 採 Sol 的總上限，加入主席的分類預算。本體、陰影、剪影、橋、地表與後製分帳，相加仍須過 20／40 人 90／140 calls。分列常駐 128、峰值 192 MiB、五次換場穩態增量 ≤16 MiB。**[已查證]** 替身平均 FPS 的 30 紅／45 警及同趟新舊比，與實機熱場中位 FPS、p95、1% low 各有判準。`render-arch.md:296–306`、`MEASUREMENT.md` §9 |
| 視覺插點 | **[推測]** 採 Astra 的固定鏡位先行；地表可早做，人物與剪影同包，事件光與合成最後做。**[已查證]** 樹冠淡出按離畫面中心的距離取捨；橋片未取光，RGBA8 與 HDR 共用 1.2 泛光門檻。`RevealZones.ts:50–61`、`bridgeShader.ts:91–94`、`Backend.ts:70–90`、`constants/render3d.ts:67` |
| 怎麼省量測 | **[推測]** 每包先跑固定 tick 的 `u40ult` 快篩；效能包收尾才同日交錯比較，整合時跑三回放。單趟不能簽峰值或 FPS。**[已查證]** 同設定峰值已有 0.8～27 MB 波動；現有工具只列印首次上傳，並未據此判紅。`measure-fixed-replays.md:19–29,44`、`r3d-bench-gate.mjs:368–391` |

## 要使用者決定的

**[推測]** 決策限於是否採 B，並以新 ADR 明列部分取代 0038／0039／0040 的條款及新著色器歸屬。只有實測證明容量或總預算不足，才另案裁定降畫質或改門檻。本案沿用功能齊後一次實機驗收的時點。`render-arch.md:260,296`、`unit-batching.md` §3

## 開工包表

**[推測]** 依表逐包，後包接前包，渲染線一次一包。檔案由表列包獨占；包 1 一次接好取樣、深度與後製介面，後包各自提供實作。下列 `r3d:*` 均以 `npm run` 執行。標「新增」者先在包 0 做出會紅的案例；主席只看末欄。

| 包／執行者 | 目標與獨占範圍 | 可跑的紅色驗收 | 主席看 |
|---|---|---|---|
| **[推測] 0 基準**／主席定約、Sonnet | ADR、`MEASUREMENT.md`、共用驗收與 `tools/ui-e2e`。固定回放、tick、鏡位、手機尺寸；新增 `--fast`、R3D 差圖及上傳分帳 | `r3d:bench-gate:worst` 重現現況紅項；在獨立樣例多畫一段、上傳一張畫布、移動鏡位，各自只觸發對應紅項。現有 `vfx-strip` 讀 2D canvas，須另取實際 GL 畫面。`vfx-strip.mjs:119–122` | 基準 calls、峰值、漏報數 |
| **[推測] 1 A1**／Sonnet | `BridgeGeometry`、`BridgeLayer`、`bridgeShader`、`BridgeDrape`、`Backend`、`Render3D`、`RenderSpec`。每筆帶裁切，保留順序、深度與 `screen` | `r3d:drape-check` 加複合裁切；`r3d:shots` 新增同幀差圖，每通道 ≤1/255。OVER／ADD 合段須驗後製目的 alpha。ADR 0040:23–25、`BridgeDrape.ts:339–353` | 段數、render ms、最大色差 |
| **[推測] 2 圖集**／主席判可行性、Sonnet | `tools/vfx-atlas/`、生成資產、`BridgeTextures`、`BridgeFrame`、`VFXPartStore` 與取樣模組。沿用 `PartBakers`，以穩定鍵與 UV 取樣 | 全場清單缺鍵／溢出為 0；`--fast` 驗戰鬥中零件首次上傳 0，靜態來源與 context 復原另計；20 招 GL 對照含多色、動畫、混合。`BridgeFrame.ts:99,170`、`VFXPartStore.ts:77–103` | 頁面 MiB、缺鍵／溢出、首次上傳、色差 |
| **[推測] 3 地表**／Sonnet | `TerrainShading`、`TerrainMesh`、地表參數。改冰緣分布，用自然階差校沙漠影 | `r3d:shots -- --constrained` 保留柱陣影內外比 0.35～0.60；固定自然構圖兩位盲評均 ≥3。`look.md:53–54` | 影內外比、最低分 |
| **[推測] 4 高頻直寫**／Sonnet | `BridgeCapture`、`HazardPainter`、`PartPainter` 與提交模組。先危害，capture 仍超預算才擴 VFX | `r3d:capture-check`、`r3d:drape-check`、`perf:guard`；對獨立舊路徑驗格別、中心層、平面、混合與缺多筆數，同趟 capture 改善須超出重跑波動 | 缺／多筆數、capture ms |
| **[推測] 5 單位與人物**／主席審、Sonnet | `scene/units/`、單位深度模組。分提交驗去模板、蒙皮合批、樹後優先序；新增深度趟也計費 | `r3d:xray-check` 驗自己擋自己、單位互擋、地物遮擋；`r3d:bench-gate -- --only=u20` 交錯回升；固定混戰隱 HUD，兩人均辨出陣營與格位。`unit-batching.md` §2.4、§4 | 分趟 calls、u20 FPS、辨錯數 |
| **[推測] 6 事件光與合成**／Sonnet、主席終審 | `SceneLighting`、`BiomeLook`、事件光與後製模組。讀 `partLight`，接染霧、調色及 RGBA8 發光遮罩 | `r3d:shots` 新增同幀施法開關，驗鄰格受光、遠格穩定、前景遮擋、預警與 HUD 保色；強制 HDR／RGBA8 各跑，再跑完整 `r3d:bench-gate` 與 §5 實機表 | 鄰／遠格亮差、最低評分、總表紅項 |

**[推測]** 低階執行者統一跑量測、產對照板，每包交一列數字、指令、版本與取樣窗。Sonnet 只追紅項；摘要無法解釋退化才開 profile。

## 阻礙

**[已查證]** 四份輸入齊全。PowerShell 的萬用路徑、編碼及兩個猜測的程式路徑讀取失敗，已用 `rg -g`、實際路徑與 Git 物件補查。`quota` 技能的腳本會寫檔並結束輔助行程，本次未跑；其備援 `QUOTA.md` 缺檔。現有資料仍缺整場唯一鍵容量、合批後分項成本與含橋 iPhone 實測，故沒有 B 的實測 FPS 承諾。`bridge-batching.md` §2.2、`measure-fixed-replays.md` §5
