# R3D 每幀 CPU 拆解與舊管線基準（2026-11-30）

只量測，沒有改產品。`git status` 除本報告與 `tools/ui-e2e/out/`（不進版控）以外是乾淨的（暫時的計時與開關用 `git checkout` 還原、暫時檔 暫時的計時檔 `__tp.ts`（放在 engine 資料夾，量完已刪） 已刪）。`_wt_r3d_meas` ＝ `2be20479`。
原始輸出：`tools/ui-e2e/out/cpu/raw/`（97 個 JSON、2 個 `.cpuprofile`）；腳本：`tools/ui-e2e/out/cpu/`（`tp-src.ts`＋`tp-patch.mjs` 插計時與開關、`cpu-meas.mjs` 量測、`agg.mjs`／`matrix.mjs`／`prof.mjs` 彙整、`runall.sh`／`runsup.sh` 批次）；彙整輸出 `agg.out.md`。

## 0. 先讀：這份數字的絕對值比上一份報告慢約 30%

- 同一台機器、同樣條件，今天 `dist`（原始 build，沒改任何東西）u40ult／內顯是 **13.6 FPS**（`smokedist_low_u40ult_1`），上一份報告同一格是 23.2。今天無插計時的 build（P）是 16.3／16.9／17.0（三次）、u40 內顯 32.7（上一份 44.0）。原因沒查到（量測時 `Win32_Processor` 讀到 CPU 負載 41％、CPU 時間最高的行程是別的行程；`find` 行程累積了大量 CPU 時間）。**所以本報告的 FPS 只和本報告內的數字比；不要和上一份報告的絕對值比。**
- 比例（各段占幀間隔的百分比、控制組之間的倍率）是同一時段同一批量的，可以信。

## 1. 量法

- 條件同上一份報告：msedge 無頭、視窗 393×695、DPR 3、觸控、CPU 降速 2 倍、`ios-constraints-shim.js`＋`ios-profile.json`、`--disable-frame-rate-limit --disable-gpu-vsync`、`?r3d=1&mute&bench=auto&benchWarm=8&benchSec=45&quality=0`（舊管線不帶 `r3d`、舊管線基準 `benchSec=30`；回放播完會從頭再播）、sessionStorage 種子只跑單一組（u20＝`bench-20`、u40＝`bench-40`、u40ult＝`bench-40-ult`）。顯示卡字串寫在每個 JSON 的 `gpu` 欄：內顯（low）`ANGLE (AMD, AMD Radeon(TM) Graphics (0x0000164E) Direct3D11 vs_5_0 ps_5_0, D3D11)`（`--force_low_power_gpu`）；4070（high）`ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 (0x00002786) Direct3D11 vs_5_0 ps_5_0, D3D11)`（`--force_high_performance_gpu`）。**沒有裝上一份的 `meas-inject.js`（貼圖記帳）**，只有 `ios-constraints-shim.js`。
- Build（都用 `npx vite build --minify false --outDir tools/ui-e2e/out/cpu/dist-<名> --emptyOutDir`，各約 9 秒）：
  - `dist-T`：插計時（`node tools/ui-e2e/out/cpu/tp-patch.mjs . timers` 後 build、再 `... revert`）。各段用 `performance.now()` 差累加，一幀一筆存進預先配置的 `Float32Array`（不配置）；只在 AutoBench 的 `measuring` 階段收。插計時的位置：`useGameLoop`（match／sim／update／draw）、`renderer.update` 各子段、`Render3D.draw` 各段、`BridgeCapture`（`flush` 包一層、drape 三個呼叫）、`BridgeLayer.sync`（`build`、`endFrame`）、`BridgeTextures.get` 的 miss 路徑、`Backend`（`shadowMap.render` 與 `RenderPass.render` 各包一層，用 `renderer.info.render.calls` 差算陰影的 draw call）、舊管線 `RenderPipeline.draw`（背景／世界／打光貼回／後製／疊層）。
  - `dist-P`：只在 AutoBench 設 `window.__TPON__`（給 CPU profile 判斷量測階段），沒有計時；也當「無計時基準」。
  - `dist-NB`：P＋`Render3D.draw` 不呼叫 `bridge.sync(capture(...))`（整個橋不跑）。
  - 控制 (i)「橋隱藏」：P build、頁面載入後用探針 `window.__R3D__.setBridgeVisible(false)`（`--bridgeoff`；`sync` 與 geometry 照跑、`backend.render` 看不到橋）。
- 指令（一次一個，包在 `npm run perf:heavy -- --what=cpu --wait-min=40 -- bash -c "<指令>"` 裡，每個占用 ≤2 個 `cpu-meas` 呼叫）：
  `node tools/ui-e2e/out/cpu/cpu-meas.mjs --root C:/Git/_wt_r3d_meas --dist tools/ui-e2e/out/cpu/dist-<T|P|NB> --gpu low|high --group u20|u40|u40ult --reps 3 --label <名> [--r3d 0] [--lit0] [--bridgeoff] [--hash] [--profile] [--sec 30]`。批次腳本 `runall.sh`、補跑 `runsup.sh`。
- 每次記：平均 FPS＝`bench.stats.frames／seconds`、p50＝`medianFps`、p95 幀間隔（ms）、draw call 中位數；T build 另有每幀每段的原始序列。「幀間隔」＝1000／FPS；「LOOP」＝rAF 回呼內從 `workStart` 到結束的時間（含模擬與畫）；幀間隔減 LOOP＝回呼以外的時間（瀏覽器合成、GC 等，量不到更細）。
- 雜訊：同設定三次的 FPS 最大差：T／P／BO／NB 內顯 u40ult 0.6～2.0、u40 0.5～0.9、u20 1.2～2.7；4070 u40ult 0.3～0.6、u40 3.5、u20 5.3（舊管線 4070 u20 5.8）。表中「各次平均的 max-min」在 `agg.out.md`。

### 1.1 插計時的成本
T 對 P（同一輪交錯的 u40ult／內顯）：P 14.9／13.6、T 12.8／12.1（慢約 13％）；批次內 P 三次 16.7、T 三次 14.0（慢約 16％）；最早的單次 smoke P 14.4、T 13.5、原始 dist 13.6。**所以 T 的絕對毫秒偏高約 13～16％（u40ult 內顯）；占比可信。** 兩個 T 的 FPS 在 §3、§4 裡標明。

## 2. 最重回放的每幀拆解（新渲染器，T build，三次平均，`?quality=0`）

括號＝占幀間隔的百分比；`p95`＝每幀該段的第 95 百分位（ms，三次平均）。

| 段（ms） | 內顯 u20 | 內顯 u40 | **內顯 u40ult** | 4070 u20 | 4070 u40 | **4070 u40ult** |
| :-- | --: | --: | --: | --: | --: | --: |
| 幀間隔（1000／FPS） | 22.9 | 33.2 | **71.8** | 9.4 | 21.2 | **48.0** |
| 平均 FPS（T build） | 43.6 | 30.1 | 14.0 | 105.9 | 47.3 | 20.8 |
| LOOP（回呼內總時間） | 19.48 (85%) | 27.71 (83%) | 61.10 (85%) p95 83.1 | 7.33 (78%) | 17.36 (82%) | 40.32 (84%) p95 54.6 |
| 模擬 tick（SIM） | 0.54 (2%) | 2.07 (6%) | 6.78 (9%) p95 14.1 | 0.20 (2%) | 1.09 (5%) | 3.52 (7%) |
| 表現層 update（UPD：vfx、sequences、hud 等） | 0.29 (1%) | 0.40 (1%) | 1.00 (1%) | 0.20 (2%) | 0.32 (1%) | 0.75 (2%) |
| 畫（drawCallback）合計 | 18.63 (81%) | 25.22 (76%) | 53.29 (74%) p95 70.5 | 6.93 (73%) | 15.94 (75%) | 36.04 (75%) |
| ├ prepareWorld（含 camera.sync） | 0.49 (2%) | 0.98 (3%) | 1.86 (3%) | 0.35 (4%) | 0.74 (4%) | 1.34 (3%) |
| ├ 單位 sync（UnitLayer，含骨架動畫） | 0.48 (2%) | 1.40 (4%) | 2.03 (3%) | 0.29 (3%) | 0.93 (4%) | 1.45 (3%) |
| ├ 地塊 sync（TerrainMesh） | 0.03 | 0.04 | 0.06 | 0.02 | 0.03 | 0.04 |
| ├ **記錄 capture 整段** | 3.13 (14%) | 7.00 (21%) | **15.86 (22%)** p95 21.9 | 2.30 (24%) | 5.26 (25%) | **11.85 (25%)** p95 15.7 |
| │ ├ 其中 flush（紀錄換成四邊形） | 0.30 (1%) | 0.70 (2%) | 1.46 (2%) | 0.21 (2%) | 0.51 (2%) | 1.07 (2%) |
| │ └ 其中貼地鋪設 DRAPE（含它的 painter 與寫紀錄） | 0.33 (1%) | 0.63 (2%) | 1.85 (3%) | 0.24 (2%) | 0.46 (2%) | 1.35 (3%) |
| ├ **橋 3D 側 sync** | 0.25 (1%) | 0.60 (2%) | **1.33 (2%)** | 0.18 (2%) | 0.41 (2%) | **0.97 (2%)** |
| │ ├ geometry.build | 0.10 | 0.26 | 0.64 (1%) | 0.07 | 0.17 | 0.46 (1%) |
| │ ├ textures.endFrame（閒置掃描） | 0.02 | 0.04 | 0.03 | 0.01 | 0.02 | 0.03 |
| │ └ 貼圖首次上傳（miss 路徑，量測窗內） | 0.02 | 0.03 | 0.03 | 0.01 | 0.03 | 0.01 |
| ├ **three 提交 backend.render** | 13.23 (58%) | 13.31 (40%) | **28.35 (40%)** p95 45.3 | 3.13 (33%) | 7.27 (34%) | **17.94 (37%)** p95 23.7 |
| │ ├ 其中陰影 shadowMap.render | 0.57 | 0.86 | 0.99 (1%) | 0.31 | 0.60 | 0.75 (2%) |
| │ └ RenderPass（含陰影；主場景＋橋） | 12.74 | 12.95 | 28.01 | 2.96 | 7.07 | 17.71 |
| └ 疊層 drawOverlays（2D 疊層與 HUD） | 0.98 (4%) | 1.82 (5%) | 3.70 (5%) p95 10.8 | 0.62 (7%) | 1.25 (6%) | 2.39 (5%) |
| 幀間隔減 LOOP（回呼以外：合成、GC 等） | 3.4 (15%) | 5.5 (17%) | 10.7 (15%) | 2.1 (22%) | 3.8 (18%) | 7.7 (16%) |
| 每幀 draw calls（`renderer.info`，含陰影 36 個） | 430 | 897 | 2415 | 393 | 866 | 2439 |
| 每幀記錄筆數／四邊形／段數 | 359／487／371 | 904／1113／786 | 2189／3180／2298 | 322／441／338 | 872／1072／757 | 2191／3195／2323 |
| 每幀 painter 呼叫（flush 次數）／ops | 293／355 | 524／578 | 1016／946 | 261／320 | 508／567 | 1022／953 |

- 單位 sync、地塊 sync、`R_SETUP`、`R_LIGHT`、`R_BLACK` 都 ≤4％。「橋的 3D 側」剩下的（sync 總時間減 build、endFrame、miss）＝逐段設材質與 uniform、`textures.get` 命中路徑：u40ult 內顯約 0.65 ms。
- 內顯 u20 的 `backend.render` 58％（13.2 ms，p95 31）比 u40 還高（13.3）：u20 這格的 render 呼叫時間含等 GPU（同樣 draw call 少一半、時間沒少），4070 的同格只有 3.1 ms。內顯上 `backend.render` 的 CPU 時間混了 GPU／驅動背壓，不是純 CPU。
- **記錄 capture 的內訴（CPU profile，P build，內顯 u40ult，量測窗取樣 26.2 秒，200 µs 取樣；`node tools/ui-e2e/out/cpu/prof.mjs tools/ui-e2e/out/cpu/raw/PROF_low_u40ult_1.cpuprofile`）**：`capture` 包含時間 5,471 ms（取樣總量的 20.9％；和 T 的 22％一致）。其中 `MaskRecorder` 攔截與原生 canvas 方法（`drawState` 自身 1,237 ms＝每次繪製讀 `globalAlpha`、`globalCompositeOperation`、`filter`、`shadow*` 等原生屬性；`begin` 596、`drawImage` 708、`save` 476、`record`、`push` 等）2,992 ms＝capture 的 **54.7％**；舊 painter 本身（`dispatch`／`drawPart`／`drawBridgePart`／`drawUnit`／`paintEntry` 等，不含上面那些）2,094 ms＝**38.3％**；`flush` 寫紀錄 384 ms＝**7.0％**。分類規則：capture 之下的取樣，從葉往根先遇到 recorder 的方法名（`record`、`push`、`drawState`、`fillPath`、`begin`、`drawImage`、`save`…）算 recorder、遇到 `flush` 算 flush，其餘算 painter（名稱比對，函式名來自 `--minify false` 的 build）。u20 同樣：capture 3,955 ms（15.3％）＝recorder 2,248（56.8％）、painter 1,432（36.2％）、flush 275（7.0％）。
- **three 提交的內訴（同一份 profile，`renderObjects`／`renderBufferDirect` 底下的自身時間，u40ult）**：合計 8,457 ms（取樣的 32.3％）；其中 uniform 相關 `uniform1fv` 1,143、`upload` 1,058、`flatten` 962、`uniform3fv` 430、`toArray` 423、`uniform4fv` 333、`setValue` 190 ＝ **約 4,540 ms（占 `render` 包含時間 9,692 ms 的 47％）**；`setProgram` 757、`renderBufferDirect` 757、`bindTexture` 257、`drawElements` 202。u20：uniform3fv 1,665＋uniform4fv 1,588＋uniform1fv 1,253（原生 GL 呼叫自身時間）＋flatten／upload／toArray 約 1,300 ＝ 約 5,800 ms／`render` 11,968 ms（49％）。每個「段」是一個材質，每次繪製 three 都把該材質的 uniform（含 `clipPlanes` 的 Vector3 陣列、`revealZones` 陣列、`map`、`gain`…）上傳一遍。
- profile 的整體：`(program)` 15.6％（u20 19.3％）、`(garbage collector)` 1.0％（0.7％）、`(idle)` 0.1％；`loop`（rAF 回呼）82.9％（79.5％）。主執行緒幾乎沒有閒置。
- 另一個事實：記錄的 painter 呼叫每幀約 1,016 次（flush 次數）、記錄筆數 2,189、四邊形 3,180（四邊形比記錄多，是被裁切分段／凸多邊形填色展開的）、段數 2,298 ≈ draw call 2,415 − 陰影 36 − 其他 ~80。

## 3. 兩個「拿掉一段看整體」的對照（P＝無計時；平均 FPS，三次，括號＝max−min；幀間隔＝1000／FPS）

| 設定 | P（基準） | (i) 橋隱藏（`setBridgeVisible(false)`） | (ii) 整個橋不跑（NB） |
| :-- | --: | --: | --: |
| 內顯 u40ult | 16.7 (0.7)，59.9 ms | **32.0 (0.6)**，31.3 ms；draw call 119 | **49.4 (2.0)**，20.2 ms；draw call 122.5 |
| 內顯 u40 | 32.7 (0.5)，30.6 ms | 48.1 (0.9)，20.8 ms | 51.2 (0.8)，19.5 ms |
| 內顯 u20 | 44.7 (1.2) | **沒量到**（同一步失敗兩次，見 §7） | **沒量到**（同上） |
| 4070 u40ult | 20.8 (0.6)，48.1 ms | **35.3 (0.3)**，28.3 ms；draw call 119 | **89.9 (0.9)**，11.1 ms；draw call 130 |

- 讀法（內顯 u40ult）：three 提交那 2,300 多次繪製的成本上限＝59.9 − 31.3 ＝ **28.6 ms**（隱藏橋之後 FPS 回到 32.0）；記錄加橋 3D 側的成本＝31.3 − 20.2 ＝ **11.1 ms**（整個橋拿掉、FPS 49.4）；整個橋的總成本＝**39.7 ms**（59.9 → 20.2）。4070：提交成本上限 48.1 − 28.3 ＝ 19.8 ms、記錄加 3D 側 28.3 − 11.1 ＝ 17.2 ms、合計 37.0 ms。
- 和 §2 的 T 數字比：內顯 u40ult 的 T 量到 backend.render 28.4 ms（和對照 (i) 的 28.6 ms 一致）；記錄＋橋 3D 側 15.9＋1.3＝17.2 ms（T 含 13～16％計時成本，約 14.8 ms）對照 (ii) 的 11.1 ms（差 3～4 ms 是 (ii) 同時省掉的 GC、`textures.get` 命中路徑逐段設材質〔§2 估約 0.65 ms〕與其他沒拆到的零碎；沒有再拆）。4070：T 的 capture 11.9＋sync 1.0＝12.9 ms 對照 (ii) 的 17.2 ms（反過來，差 4 ms；原因沒查）。兩個對照互相的差距在 ±4 ms 內，沒有超過 FPS 雜訊換算的毫秒（0.6～2.0 FPS＝約 1～5 ms）的程度太多。
- 控制 (ii) 後（沒有橋）內顯 49.4 FPS、4070 89.9 FPS，兩張卡差 1.8 倍；有橋時兩張卡 16.7 對 20.8（差 1.25 倍）。

## 4. 每幀記錄裡和上一幀相同的比例（內顯，`?tprobe=hash` 的 T build，每次 n 幀＝量測窗；用 `node tools/ui-e2e/out/cpu/agg.mjs`）

做法：每幀 capture 完，對每筆四邊形算兩把鑰匙，和**上一幀**的多重集合比對（相同的鑰匙算「可以不重錄」，一對一消耗）：
- 完全相同（strict）＝來源圖、來源矩形、`ox,oy,ux,uy,vx,vy`、alpha、顏色、混合、平面與 planeY、段、裁切半平面（四捨五入到 0.001）全部一樣；
- 同形狀（shape）＝同一張來源圖、同來源矩形、同 `ux,uy,vx,vy`、同 alpha／顏色／混合／平面／段，**位置（`ox,oy,planeY`）與裁切可以不同**（＝同樣的局部形狀、可以重用只換位置）；
- 同一張圖（img）＝只比來源圖。
計算 hash 本身會拖慢（u40ult 11.4 FPS 對 14.0），所以幀間隔比平常長，相鄰幀的差異比 60 FPS 時大；**FPS 越高，相同的比例越高**（u20 的值是 44 FPS）。

| 回放（內顯，hash 次數） | 記錄筆數（累計） | 完全相同 | 同形狀 | 同一張圖 |
| :-- | --: | --: | --: | --: |
| u40ult（2 次，11.4 FPS） | 3,218,696 | **6.6％** | **15.0％** | 84.5％ |
| u40（1 次，27.2 FPS） | 1,312,280 | 12.3％ | 25.2％ | 91.6％ |
| u20（1 次，43.7 FPS） | 954,370 | 12.3％ | 22.8％ | 96.0％ |

u40ult 各段（記錄數｜完全相同｜同形狀｜同圖）：TILE_OVERLAY 85,956｜18.2％｜29.5％｜83.3％；OVERLAY 127,972｜34.9％｜53.2％｜93.1％；**HAZARD 1,176,581｜11.0％｜18.4％｜80.5％**；OBSTACLE 25,236｜33.4％｜50.4％｜99.7％；PEDESTAL 29,163｜16.1％｜99.1％｜99.4％；CORE_BEHIND 57,018｜4.5％｜44.9％｜99.3％；UNIT_ATTACH 11,617｜0.0％｜11.4％｜96.0％；CORE_FRONT 1,040｜0｜0｜73.1％；AURA 46,023｜0｜0.3％｜91.0％；VFX 368,707｜0.5％｜14.8％｜85.4％；PROJECTILE 13,461｜0｜9.7％｜58.8％；STATUS 152,804｜2.9％｜28.2％｜89.2％；**DRAPE 1,123,118｜0.2％｜0.4％｜85.5％**。HAZARD 與 DRAPE 合計占記錄數 71％（u40ult），而這兩段幾乎每幀都變（液面與貼地鋪設是時間動畫）。u20、u40 的各段在 `agg.out.md` 的 `### Th|low|u20`、`### Th|low|u40`。

## 5. 舊管線的基準（同樣手機條件與 CPU 降速 2 倍；`?mute&bench=auto&benchSec=30&quality=0`，不帶 `r3d`；`bench=auto` 在預設路徑可以跑，輸出的 stats 一樣，`drawCalls`／`quads` 為空，因為探針是 `__R3D__` 才有）

OLD＝打光開（預設）、OLD0＝`lit=0`。舊管線的計時用 `dist-T`（`--r3d 0`；T 的計時在舊路徑只有約 10 個 `performance.now` 對，影響可忽略）。新渲染器欄用 P（無計時）；標「T」的是沒有 P 數據、用 T（偏低 13～16％）。

| 回放／顯示卡 | OLD FPS（n，max−min）／p50／p95 ms | OLD0（lit=0） FPS（n）／p50／p95 ms | 新渲染器 FPS | 新÷OLD | 新÷OLD0 |
| :-- | :-- | :-- | :-- | --: | --: |
| 內顯 u40ult | 8.1（3，0.2）／8.1／156.7 | 11.6（3，1.5）／11.5／123.8 | 16.7（P） | 2.06× | 1.44× |
| 內顯 u40 | 12.8（3，0.2）／13.9／131.1 | **沒量到**（失敗兩次） | 32.7（P） | 2.55× | - |
| 內顯 u20 | 26.7（3，1.9）／31.3／66.9 | **沒量到**（失敗兩次） | 44.7（P） | 1.67× | - |
| 4070 u40ult | 15.5（2，0.1）／15.5／86.7 | 25.0（2，0.2）／25.6／64.6 | 20.8（P） | 1.34× | 0.83× |
| 4070 u40 | 30.8（2，0.1）／32.7／62.8 | 47.9（2，0.7）／53.6／44.8 | 47.3（T） | 1.54× | 0.99× |
| 4070 u20 | 81.6（2，5.8）／103.1／29.2 | 116.9（2，5.4）／147.6／19.9 | 105.9（T） | 1.30× | 0.91× |

新渲染器的 p50／p95：內顯 u40ult P 17.0／82.4、T 14.2／98.4；內顯 u40 P 35.1／53.6；內顯 u20 P 49.2／45.9；4070 u40ult P 21.2／68.3。

舊管線一幀的大致拆解（T，`幀間隔`＝1000／FPS；P_WORLD＝`drawWorld`＋打光貼回＋`prepareWorld`；LOOP 同上）：

| 設定 | 幀間隔 | LOOP | 世界（P_WORLD，含 prepareWorld 與打光貼回） | 其中打光貼回 `lit.present` | 疊層 drawOverlays | 模擬 SIM | prepareWorld |
| :-- | --: | --: | --: | --: | --: | --: | --: |
| OLD 內顯 u40ult | 124.2 | 107.4 | 93.8（76％） | 3.4 | 3.9 | 8.6 | 1.6 |
| OLD 內顯 u40 | 78.1 | 65.1 | 58.1（74％） | 2.4 | 2.2 | 4.1 | 1.1 |
| OLD 內顯 u20 | 37.6 | 33.8 | 31.9（85％） | 14.9（40％） | 0.8 | 0.6 | 0.4 |
| OLD 4070 u40ult | 64.6 | 55.9 | 47.1（73％） | 3.5 | 3.0 | 4.7 | 1.5 |
| OLD 4070 u40 | 32.4 | 28.0 | 24.3（75％） | 2.0 | 1.5 | 1.7 | 0.8 |
| OLD 4070 u20 | 12.3 | 10.4 | 9.3（76％） | 1.3 | 0.6 | 0.2 | 0.3 |
| OLD0 內顯 u40ult | 86.6 | 75.0 | 64.6（75％） | 0 | 3.0 | 6.1 | 1.5 |
| OLD0 4070 u40ult | 39.9 | 33.1 | 26.7（67％） | 0 | 2.2 | 3.0 | 1.4 |
| OLD0 4070 u40 | 20.9 | 17.4 | 14.3（69％） | 0 | 1.2 | 1.2 | 0.8 |
| OLD0 4070 u20 | 8.6 | 7.0 | 5.7（67％） | 0 | 0.5 | 0.2 | 0.3 |

（`P_WORLD` 欄是 `RenderStats 'world'` 那一段，裡面包含 `drawWorld` 與 `lit.present`；其餘舊管線的細項沒拆。）

## 6. 回答

1. **最重回放（u40ult）一幀**：內顯 T 71.8 ms（14.0 FPS；P 無計時 59.9 ms、16.7 FPS；T 的 ms 偏高 13～16％），4070 T 48.0 ms（20.8 FPS；P 同 20.8）。LOOP（回呼內）占幀間隔 85％（內顯）／84％（4070），回呼以外約 15～16％。內顯 u40ult 各段（T 的 ms／占幀間隔）：**記錄 capture 15.9 ms（22％）**、**橋 3D 側 sync 1.3 ms（2％）**（geometry.build 0.64）、**three 提交 28.4 ms（40％）**（陰影 1.0）、單位 sync 2.0（3％）、prepareWorld 1.9（3％）、疊層 3.7（5％）、模擬 6.8（9％）、表現層 update 1.0（1％）。4070：capture 11.9 ms（25％）、橋 3D 側 1.0（2％）、three 提交 17.9（37％）。capture 內（profile）：recorder 攔截與原生 canvas 呼叫 55％、舊 painter 38％、flush 7％。three 提交內（profile）：uniform 相關約 47％。雜訊（FPS 同設定三次 max−min）：內顯 u40ult T 1.2、P 0.7；4070 0.5／0.6。
2. **three 提交降到接近 0（對照 i，橋隱藏、draw call 119）**：內顯 u40ult **32.0 FPS**（雜訊 0.6；P 16.7）、4070 **35.3 FPS**（雜訊 0.3；P 20.8）。**整個橋不存在（對照 ii，draw call 122～130）**：內顯 **49.4 FPS**（雜訊 2.0）、4070 **89.9 FPS**（雜訊 0.9）。（內顯 u40 的 (i)／(ii) 是 48.1／51.2；u40 內顯基準 32.7。）
3. **每幀記錄裡和上一幀相同、可以不重錄的比例**：完全相同（連位置都一樣）**6.6％（u40ult，11.4 FPS 下量）／12.3％（u40，27 FPS）／12.3％（u20，44 FPS）**；同形狀（同圖同矩形同向量同 alpha／色／混合，位置不同）**15.0％／25.2％／22.8％**；只比來源圖 84.5％／91.6％／96.0％。u40ult 記錄數的 71％來自 HAZARD 與 DRAPE（兩段完全相同比例 11.0％、0.2％）。
4. **舊管線同條件**：內顯 u40ult 8.1 FPS（打光關 11.6）、u40 12.8、u20 26.7；4070 u40ult 15.5（打光關 25.0）、u40 30.8（47.9）、u20 81.6（116.9）。新渲染器（P，必要時 T）是打光開的舊管線的 **1.30～2.55 倍**（內顯 1.67～2.55、4070 1.30～1.54）；是 `lit=0` 舊管線的 **1.44 倍（內顯 u40ult）、0.83 倍（4070 u40ult）、0.99 倍（4070 u40）、0.91 倍（4070 u20）**（4070 u40、u20 的新渲染器值是 T，偏低 13～16％，修正後約 1.1、1.0 倍）。舊管線在最重回放的 4070 上也只有 15.5（打光開）、25.0（關）FPS。

## 7. 沒量到與不確定

- **沒量到**：控制 (i) 橋隱藏與 (ii) 不跑橋的內顯 u20（`BO low u20`、`NB low u20` 都是 `bench group did not finish`，一次跑完還重試一次、再補跑一次仍失敗；錯誤原文：`bench group did not finish (state {"plan":"auto","index":0,"results":[]}, last evaluate error )`，狀態的 `results` 一直是空的，原因沒查）；`OLD0`（`lit=0`）內顯 u40、u20（同樣的錯誤，`index` 1、0）；4070 的 hash（不重錄比例）；4070 的 CPU profile；4070 u40、u20 的 P；4070 的控制 (i)(ii) 只量 u40ult；沒量 GC／瀏覽器合成的細項（profile 的 `(garbage collector)` 與 `(program)` 有，但 `(program)` 是原生碼的總和，沒再拆）。
- **絕對 FPS 比上一份報告慢約 30％**（§0），原因沒查；所有比較都在本報告內。
- T 的計時有 13～16％成本，且 `performance.now` 在 Chromium 預設解析度是 100 µs 加抖動：單段的數字是很多次短間隔的累加（無偏，但單次不準）；≤0.05 ms 的段（`R_SETUP`、`R_TERR`、`R_BEND`…）只當量級。
- `backend.render` 的時間含驅動／GPU 背壓（內顯 u20 的 13 ms 比 draw call 多一倍的 u40 還高）；它是「提交那一段主執行緒花的時間」，不是純 CPU 成本。
- capture 內訴用名稱比對分類（recorder／painter／flush），`DRAPE`（BridgeDrape）內部的 painter 呼叫算進 painter。profile 只有內顯 u40ult、u20 各一次。
- 兩個對照互相的差（§3，約 3～4 ms）沒有再拆；4070 的 (ii) 比 T 加總多 4 ms，原因沒查。
- 不重錄比例是「同一幀序列的相鄰幀」，在 11～44 FPS 下量；60 FPS 的手機相鄰幀差得更少，比例會高於這裡的值（u40ult 6.6％ 與 u20 12.3％ 的差顯示趨勢，但沒有 60 FPS 的數字）。
- 只量到 hash 的次數：u40ult 2 次、u40 與 u20 各 1 次（沒有雜訊估計）。
- 量測完畢後兩個資料夾（`_wt_r3d_meas`）`git status` 只剩本報告（`docs/archive/plans/render-arch/measure-fixed-replays.md` 是上一位的未追蹤檔）；`tools/ui-e2e/out/cpu/dist-T|P|NB` 各約 70 MB 留著（不進版控）。
