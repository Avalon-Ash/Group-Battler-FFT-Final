# 獨立檢查：iPhone 閃退（12-03，Codex `gpt-6.1-sol`／medium，只讀）

> 檢查單與資料在程式 clone 的 `tools/ui-e2e/out/review/`（不進版控）。下面是原文；主席抽查結果在 `soak-iphone.md`。

已證實兩種頁面死亡；尚未證實 OOM、GPU 故障或音效致因（`iphone-raw.txt:10,312`）。  
桌機常駐量大致穩定，但每幀約上傳 2.30 MB buffer；吞吐量不等於洩漏（`churn.log:9–10`）。  
先補手機診斷，再減少無效上傳；這場只載必要模型，節省幅度很小。

以下回報檔皆位於 `tools/ui-e2e/out/review/`；B＝`engine/render3d/bridge/BridgeGeometry.ts`，T＝`engine/render3d/scene/terrain/TerrainMesh.ts`，U＝同目錄 `units/UnitBatches.ts`，A＝`engine/audio/AudioEngine.ts`。

**0．原因與證據界線。** 看量測前的候選：reload 是載入／暖機尖峰、GPU／WebKit 故障、音訊解碼重疊；soak 是資源滯留、持續上傳／熱壓力、音訊節點生命週期。reload **證實**第 3 組暖機約 4 秒死亡，其餘 17 組完成；**推論**尖峰值得優先查，因模型解析、合併、上傳集中在載入流程（`UnitModelStore.ts:297–348`）。反證是沒有死亡當下記憶體；成功組穩態約 42 MB bridge 不能代表尖峰。以手機分階段記帳及降低預載量的交錯試驗推翻。soak **證實**約 429 秒死亡；**猜測**累積資源或熱／驅動壓力，但桌機 572 秒 heap 51–55 MiB、buffer 23.4 MiB、貼圖約 81.6 MiB，反對「已量到的資源無界成長」（`soakmem.log:7–25`）。用手機存活量趨勢、限幀及音訊關閉對照推翻。context lost＝0 只涵蓋完成的組，不能排除死亡時 GPU 問題。前版 reload 18 次無死亡不足以證明退步；未交錯、未控溫，且手機 soak 從未有版本過關。首次桌機 Page crashed 受外層 timeout 混淆，不能單獨算重現。

**1．計數器審核。** 兩腳本共用的 `bufs/vao/prog/shaders/tex/fb` 是 create−delete，`bufCreated` 是累計；重複 delete、失敗 create、context loss 都可能失真，亦不代表驅動已釋放（兩腳本:15–20）。`bufBytes` 算配置容量，不算吞吐；`bufferData` 忽略 srcOffset/length，可能多算「整個來源−實際區段」。ARRAY/ELEMENT 綁定透過 getParameter 查詢，EBO 隨 VAO 正確；`bound` Map 實際沒用。其他 target 一律查 UBO binding，COPY／PIXEL target 會錯記或漏記（:18）。`subBuf` 的顯式 length×BYTES_PER_ELEMENT 正確，非「再乘四」錯誤；但省略或零 length 且 srcOffset>0 時多算 offset×元素大小；目前 three 無 ranges 路徑是三參數整陣列，算法正確（`WebGLAttributes.js:80–143`）。

`up/upN` 只看最後參數是否有 width，漏 TypedArray、PBO、附 offset 的呼叫；固定 RGBA4 對其他格式按比例高／低估，HTML 圖 width 亦未必是 naturalWidth（`churn.mjs:25`）。shim 的 texImage2D 六／九參數分支合理，但不驗 GL 成功；未追 activeTexture，跨槽綁定可能錯帳（`ios-constraints-shim.js:148–237`）。texStorage2D 漏 cube 六面倍率；texStorage3D 對 array 正確，對真正 3D 未縮 depth，mip 高估；壓縮格式當 4 B／pixel，可能大幅高估，compressedTexImage* 則完全漏。generateMipmap 的約 1/3 只適合一般 2D，且不隨重配更新（:228–250）。`rb` 是格式×尺寸×samples 估算；`cv` 是兩類 canvas 各4 B／pixel、靠 finalizer 扣除，非實體配置（:53–96,254–281）。peak 漏 buffer、音訊、解碼、驅動。

`canvasNew` 只數 createElement canvas；漏 OffscreenCanvas、createElementNS；Resize 只數 width setter，包含同值與釋放歸零，漏 height。bitmap 是 createImageBitmap−close，漏其他產生／轉移，重複 close 會少算；audioNodes 是四種工廠累計，非存活數（`churn.mjs:26–32`）。read 只數 readPixels 次數，漏 copyTexImage/SubImage、blitFramebuffer、drawImage、ImageBitmap 複製。frames 是獨立 rAF，非確定渲染幀；heapGC 強迫回收改變壓力，DOM counters 非存活資源全貌；PID 無 RSS。mem/prog 為 undefined，該欄沒有量到。pageerror 不涵蓋所有 crash（:29–50）。

**2．subBuf 對帳。** 實測後30秒 `(11063632256−7147604608)/(4920−3221)`＝2,304,901 B／rAF。B:334–339 每幀8次：position/uv/color/world/tag 加3組clip，共 `容量×4頂點×(3+2+4+2+2+12)×4`＝400 B／quad；索引只配置時上傳（B:412–458）。若容量5632，為2,252,800 B。T:286–290 每幀5次，271格向64取整為320，`320×(16+3+2+3+3)×4`＝34,560 B。U:157–164,211–212 每個模型本體／剪影各2次，容量16時每模型768 B；19模型最多14,592 B。Trail:396–399 每幀最多4次，容量64時10,240 B，空場／不可見時可能不傳。合計約2.302–2.312 MB，吻合2.305 MB；**5632容量是反推，log 未記錄，不能宣稱逐來源精確閉合**。three 每幀去重（`WebGLObjects.js:12–54`），骨矩陣走貼圖，非 subBuf。動態位置與動畫必要；容量尾端、未變tile種子、色彩／UV／clip仍全送，存在可減量空間，但不能一律停送。

**3．canvasNew。** 集中入口 `engine/graphics/CanvasUtils.ts:25,31`。持續來源候選是 `hud/GlowTextCache.ts:63–79,97–105`：文字、顏色、blur、scale 或矩形尺寸換鍵就新建，滿額淘汰（:31–36）；傷害數字變化可持續 miss。另有 BarPainter:26–36 的色／高度／scale miss、VFXPartStore:236–253 的零件 miss／淘汰重建；初始化還有 terrain、障礙圖集與材質烘焙。3068是累計配置，不是3068張存活；未記 call stack，無法把每張精確歸因。60–90秒 canvasNew +718、Resize +1436，符合每張設定width加淘汰歸零的型態，仍屬推論。

**4．音效。** 初始化即預載解碼，不需解鎖（A:711–742）；音訊快取去重、有限重試（:552–585），SFX節流及24 voice上限，onended斷開source/gain/panner（:260–352,973–984）。BGM換曲停止後延遲斷線；destroy移除監聽、清timer、停source、關context（:480–654）。搶佔只斷source，未完整釋放gain/panner（:946–955），值得修正，但尚未證實造成累積。桌機每秒約120個新節點遠超初始化，強烈支持SFX已running／解鎖；**不能套到手機**。bench自動啟動沒有要求手勢；手機原始報告沒音訊state，是否解鎖未驗。即使未解鎖，預載PCM仍占記憶體；節點累計不能證實洩漏。

**5．按場載入。** 型錄21檔（`unitModels.ts:47–84`）。本次只讀解析 replay 與 GLB PNG IHDR：19個人物型號已用，僅缺blue warrior male；羊須保留供變羊。因此只省一張512² RGBA＝1 MiB，含mip約1.33 MiB，另省其clip／幾何CPU量；全部圖集底層合計20.0625 MiB。上傳後bitmap已close，不能再算一份長期CPU圖（`UnitModelStore.ts:95–101,338–348`）。主要改善reload載入工作量及常駐底線，不能解決soak持續壓力；一般10人場可能省更多。換場、召喚、編隊須提前補齊並暖機，否則臨場缺模型／卡頓；若快取只增不退，長跑收益逐漸消失。

**6．只做三件事。** ①手機分階段持久診斷：記載入階段、context事件、音訊state、資源存活與最近幀；桌機驗證中斷後紀錄可恢復，手機控溫交錯reload並跑完整soak，另取系統終止紀錄。②buffer只送有效範圍，先保留既有資料生成；桌機核對逐來源bytes、畫面與長跑，手機限相同幀率交錯測死亡率。③補音訊搶佔完整disconnect及存活計數；桌機強制搶佔確認回到底線，手機原版／修版／`mute`對照。三項的可量化效果比直接重做模型載入更確定，均不保證治癒閃退。

**阻礙。** Git兩次回報「Not a git repository」（含明確 `git -C C:/Git/_wt_r3d_seams diff 1fffc6ed..e6adedb7 --stat`），故版本diff與HEAD未驗；報告寫的 `hud/HUDRenderer.ts`（多了一層 hud，實際在 `engine/renderers/HUDRenderer.ts`）不存在，該呼叫鏈未驗。未跑瀏覽器、重量測或手機測試；所有驗收為建議，非完成紀錄。
