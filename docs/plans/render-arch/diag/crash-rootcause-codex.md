# Codex（gpt-6.1-sol／medium，只讀）對新渲染器 iPhone 閃退的根因分析（2026-12-02）

> 派工單在 feat/r3d-seams 的 render-arch/diag（BRIEF_crash_rootcause）。原文照錄。

**最可能根因是載入／開局的記憶體尖峰超出 WebKit 可承受範圍；新增的首幀編譯與出生淡入可能再把尖峰推高。沒有證據支持「MSAA 改成 0 本身造成倒退」，也不能把所有閃退歸給同一個新增 commit。**

全程只讀，未改檔、開瀏覽器或執行測試。此工作樹缺少題述的 `*-iphone.md`、`memory-desktop.md`；實機數字採用你提供的紀錄，程式與提交差異已交叉核對。

**1. 根因候選，依可能性排序**

① **來源畫布、GPU 貼圖與解碼暫存重疊，造成瞬間超額。〔配置已查證；致死原因推測，最高可能〕**

- [VFXPartStore.ts:101](/C:/Git/_wt_r3d_seams/engine/renderers/vfxparts/VFXPartStore.ts:101) 同步烘完整組影格，**烘完才淘汰舊快取**（138 行），因此快取上限不是配置尖峰上限。
- [BridgeTextures.ts:102](/C:/Git/_wt_r3d_seams/engine/render3d/bridge/BridgeTextures.ts:102) 首次使用立即縮圖、上傳，並以來源畫布為快取鍵強引用。VFX 快取刪掉條目，橋仍可能留著來源；移除 JS 引用也不保證原生 backing store 立即回收。
- [UnitModelStore.ts:92](/C:/Git/_wt_r3d_seams/engine/render3d/scene/units/UnitModelStore.ts:92) 每個新模型直接啟動非同步載入，沒有併發限制；下載、圖片解碼、骨架複製、幾何合併及圖集上傳可以交錯。不同模型按檔名去重，**不是下載 40 份模型**。
- [Render3D.ts:255](/C:/Git/_wt_r3d_seams/engine/render3d/Render3D.ts:255) 同一輪繪製依序同步單位、捕捉橋、首次上傳，再提交世界及後製，沒有資源預算閘門。

這種配置可能讓 WebContent／GPU 程序被系統終止，符合整頁重載；單純 FPS 低不會自然推出這種結果。桌機約 410 MB、早期達峰後持平，支持「容量／尖峰問題」而非必須長時間累積的洩漏；**不能把 410 MB 當成 iPhone 實際用量或殺頁門檻**。前景 soak 死在載入期，是最強支持。`c4558e1c` 五段成功則反對「必然每次超額」，不排除安全餘裕不足。

② **HDR＋MSAA 額外附件，放大記憶體與驅動壓力。〔配置已查證；致死推測，第二〕**

[Backend.ts:81](/C:/Git/_wt_r3d_seams/engine/render3d/backend/Backend.ts:81) 使用半浮點、深度與模板；composer 建立 input／output 兩個 target（`node_modules/postprocessing/build/index.js:952`），但不代表兩者一定同時配置全部 GPU 儲存。

裝置清單沒有 `WEBGL_multisampled_render_to_texture`，因此 three 的 MSAA 2 路徑另配多重取樣 framebuffer、顏色 renderbuffer、深度／模板 renderbuffer，再 resolve 到貼圖（`WebGLTextures.js:2156`）。**MSAA 0 跳過這組多重取樣附件與 resolve，並非仍暗藏 MSAA 2 緩衝。**

約 354×626 的世界 target，每張 RGBA16F 顏色貼圖約 1.7 MiB；2 倍取樣另增顏色及深度／模板儲存。這不是數百 MB 主來源，但可能壓垮已接近上限的頁面。支持：post 第三段曾死；反對：同段重跑成功、較重的 MSAA 4 曾成功，而且解釋不了 MSAA 0 的 soak 單獨致死。

③ **首幀集中編譯與出生透明變體增加尖峰。〔行為已查證；致死推測，第三〕**

`c918b5c8` 把拖曳光編譯搬到第一幀；`142f0705` **仍保留第一幀預編譯**（[UnitTrail.ts:308](/C:/Git/_wt_r3d_seams/engine/render3d/scene/units/UnitTrail.ts:308)）。可能增加編譯器暫存或觸發驅動問題，但「多編一個 shader」通常只證明卡頓風險，不能直接證明殺頁。

`6ce9ba08` 新增 spawn alpha，使出生單位進入 [UnitLayer.ts:198](/C:/Git/_wt_r3d_seams/engine/render3d/scene/units/UnitLayer.ts:198) 的透明切換；這個切換及每隻材質複製**原本已存在**。相同 shader 參數共用 program cache（`UnitMaterial.ts:79`、`WebGLPrograms.js:411`），所以不能宣稱 40 隻就重編 40 份程式。模型非同步到達，也不保證 40 隻同幀切換；到達時出生計時可能已結束。它是新增壓力來源，尚非已證實主因。

④ **半浮點功能不相容直接致死。〔低可能推測〕**

[Backend.ts:77](/C:/Git/_wt_r3d_seams/engine/render3d/backend/Backend.ts:77) 已查可渲染附件能力，裝置也有相關擴充。缺 `EXT_float_blend` 不能直接推出 RGBA16F 混合不支援；缺 float 線性擴充，也不能直接把半浮點判為不合法。相同 HDR 配置曾跑完，更反對必然不相容。一般附件／shader 錯誤首先應造成 GL 錯誤或缺畫；要解釋整頁死亡，還需要驅動故障證據。

⑤ **地塊 shader、崖邊屬性。〔更低可能推測〕**

`36809ae7` 改 uniform 早退，可能改變編譯結果，但不存在明顯的大量配置來源。`2f621420` 在已知兩次確定閃退之後，**不可能是它們的起因**；只能是後續額外風險。

**2. 哪個改動是分水嶺？**

**目前沒有可成立的單一 commit 分水嶺。** 第一個確定閃退早於單位動態與拖曳光；當時只有 MSAA 預設降低、量測泛光開關。`c4558e1c` 的 knobs 本來就包含 MSAA 0，而且成功；泛光開時 `6627a4b3` 保留相同後製組合。

最符合證據的是：**既有容量風險先以機率性方式暴露，後續新增首幀工作又減少餘裕。** 上午載入死亡若要挑新增嫌疑，`c918b5c8` 的工作集中最直接，其次才是 `6ce9ba08`。

另須收窄死亡定位：[AutoBench.ts:376](/C:/Git/_wt_r3d_seams/engine/bench/AutoBench.ts:376) 同時抓回放及等待渲染器第一幀，之後才啟動指定回放與進度迴圈。沒有進度支持「初始化區間」，**不能證明最重回放的 40 隻都已載入或正在淡入**。

**3. 具體修法與副作用證明**

- **優先保留 M1。** 在 `VFXPartStore.ts` 依預估影格 bytes **先淘汰再烘焙**；`BridgeTextures.ts` 把 CPU 來源與 GPU 快取納入同一預算，避免兩邊各自達標、總量仍超額。來源仍被橋引用時不可直接清空畫布。用既有縮放、橋捕捉驗收核對來源尺寸、錨點、混合及影格週期，不重錄 baseline。
- **限制載入同時存活量。** `UnitModelStore.ts` 對受限裝置串行下載／解碼／合併／上傳；新模型就緒前沿用 pending 行為。`AutoBench.ts` 在展示場景開始配置前就決定回放及 tier，避免先暖展示局、再換最重局。驗證所有型錄最終 ready、無單位永久 missing，回放模擬結果不變。
- **手機固定 MSAA 0、世界 DPR 0.9，禁止量測旋鈕突破安全設定。** `Backend.ts` 可先對受限裝置關 bloom，減少中間 target。若進一步改 RGBA8，須連同曝光、泛光及拖曳光一起定義手機外觀，不能假稱視覺無差異。
- **拿掉強制首幀拖曳光編譯。** 空網格保持隱藏；有實際光帶才提交。`UnitLayer.ts`／`UnitMaterial.ts` 若要消除出生時 program 切換，採固定 opaque＋shader 覆蓋率淡入；避免全部永久 transparent，否則會改變排序、深度及模板結果。以既有出生、死亡、遮擋剪影畫面驗收。

以上是修正後應做的驗收，**不需要再用手機長跑才能決定先拿掉風險**。

**4. 建議撤回**

- **先撤掉 `c918b5c8` 的首幀強制預編譯行為**；目前須連同 `142f0705` 的 firstSync 邏輯一起處理，單撤後者會恢復常駐可見。
- **不撤 `5cdd13f7`，不撤 M1。** 前者降低附件成本，後者直接移除最大已知冗餘。
- 不建議整包撤 `6ce9ba08` 或 `2f621420` 當作根因修復：它們解釋不了最早閃退；應針對出生透明變體及手機 shader 複雜度處理。
