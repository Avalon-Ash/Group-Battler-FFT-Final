**[推測] 定案建議：先批准 HAZARD 的有限試作，包 2～6 保留為候選。** Astra 與顧問對讀後同意，讓渲染器讀取既有表現資料，是值得走的方向。第一個值得讓使用者判斷的成果，是「同一場危害與遮擋畫對了，iPhone 跑起來如何」。不必先替 13 類設計介面，也不必等兩個大類都搬完。

## 可直接改進開案書的文字

1. **[已查證]**「每類要畫的東西有一份純資料」→「優先沿用已有資料或共用排版函式；兩個渲染器缺同一項資訊時，才在其擁有者補欄位。若抽取代價高於可驗證收益，該類可留橋、烘圖或替換。」R2 的 HAZARD 已讓 Canvas 與直出共用 `HazardPainter.layout`。要求證明某類「只能用 Canvas」才准撤回，會逼代理重造已存在的縫。[R2 實作紀錄](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/r2-direct.md:9)

2. **[推測]**「盤點表（只讀）……附 R1 占比」→「程式碼只讀，交付一張表。每類列現有資料與擁有者、缺的欄位、仍須每幀執行的 painter、裁切與遮擋關係、貼圖生命週期、最小改法及反例。占比註明回放與分母，成本未知就留未知。」DRAPE 的一個成員可按覆蓋格展開成多筆；37% 的紀錄無法換算成 37% 的耗時。包 1 先用現成 HAZARD 原型合理，DRAPE 是否排第二應由盤點決定。[DRAPE 展開處](/C:/Git/_wt_r3d_direct/engine/renderers/bridge/BridgeDrape.ts:299) · [R1 分析](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/r1-floor.md:242)

3. **[已查證]**「直出層要回到它在 RenderList 的位置」→「包 1 只收危害區。保留每個危害與橋內物件的交錯位置；同 tick、同鏡位驗前火後障礙及前障礙後火，再故意破壞順序確認檢查會紅。」R2 在遍歷時把危害分流至另一個 frame，整個 mesh 又以 `renderOrder=-1` 先畫。調一個整層序號無法表達「橋→火→橋」；逐筆幾何全等也抓不到。若維持舊序代價過高，可提前交遮擋對照板，由使用者決定可見取捨。[分流處](/C:/Git/_wt_r3d_direct/engine/renderers/bridge/BridgeCapture.ts:114) · [整層順序](/C:/Git/_wt_r3d_direct/engine/render3d/direct/DirectLayer.ts:46)

4. **[推測]**「既有閘門／同上」→「舊 Canvas 重構以 `perf:guard` 驗回歸；聲稱等價的搬移才做逐筆比對。DRAPE 另驗跨格裁切、高低差及懸空平面。指紋與回放照驗；140 次與替身 45 FPS 只記錄。」另在首頁標出試作暫緩適用的 ADR 條款。現文只取代包序，0040 的順序與畫面等價條款仍在，代理照字面會再度卡住。[ADR 0040](/C:/Git/Group-Battler-FFT-Final/docs/adr/0040-painter-bridge-batching-atlas-and-recording.md:19) · [前案檢討](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/astra-retro.md:11)

5. **[已查證]**「α 回報記憶體」→「包 0 列單幀與整場素材聯集；包 1 起記圖集、獨立貼圖與 renderbuffer 的常駐量、換場峰值及釋放情形，α 帶到實機核對。」R2 全開原始紀錄為兩頁共 **32 MiB**，hazard 單開一頁 **16 MiB**。報告把全開的數字配上桌機頁尺寸；實際位元組數吻合受限裝置的 2048²。圖集記帳也只涵蓋部分資源，不能當作 Safari 總用量。[原始紀錄](/C:/Git/_wt_r3d_direct/tools/ui-e2e/out/direct-measure/2026-11-30T17-14-34-283Z.json:123) · [頁尺寸設定](/C:/Git/_wt_r3d_direct/constants/render3d.ts:414)

6. **[推測]**「約七成……有 RESTARTS 的那一組不採計」→「HAZARD 可比即到 α；若延至 DRAPE 後，寫明先測無法回答哪個問題。部署另取同意。同機、同回放與穩定線上設定比較，`lit=0` 另列。報 FPS、低幀、換場、context loss 與崩潰；重啟段只剔除 FPS，保留原因。使用者可判續做、改法或停此試作。」線上 29.2 是打光開的 9v9 展示，約 18 是多奧義時口述低點；兩者都不能當最重回放的精確門檻。切背景或長幀隙皆會增加 RESTARTS。α 可附同鏡位定標盲評；缺盲評就保留美術結論，亦不據此否決整條 3D 路線。[線上紀錄](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/coordination-2026-12-01.md:47) · [重啟條件](/C:/Git/Group-Battler-FFT-Final/engine/bench/BenchSegment.ts:65)

7. **[已查證]**「粒子帶零件鍵……尺寸級要不要一起帶」→「沿用生成時選定的素材身分，驗切畫質、快取淘汰後仍可解析同一動畫與朝向；分列粒子、光束端點及投射物來源。」現有鍵已含正規化規格、品質決定的影格數，以及必要的圖騰反轉角。投射物另由 painter 選本體、尾跡及光暈，只改 `Particle.part` 會漏。[鍵的生成](/C:/Git/Group-Battler-FFT-Final/engine/renderers/vfxparts/VFXPartStore.ts:97) · [投射物來源](/C:/Git/Group-Battler-FFT-Final/engine/presentation/vfx/renderers/painters/ProjectilePartPainter.ts:42)

8. **[推測]**「兩次不及格／週池低於約 20% 停問；一包一個 Sonnet」→「首紅先列哪項假設導致失敗、撤掉是否改判；再次失敗由主席收回或換法。人力與額度放派工備註。合併、push、部署仍各自取得同意。」保留使用者真正承擔的決定，避免排班規則變成技術停工條件。[檢討修法](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/coordination-2026-12-01.md:148)

## 阻礙

**[已查證]** 指定開案書、檢討與 R2 原型均可讀。`diag/seam-inventory.md` 尚未存在，屬包 0 待交付物。兩次搜尋的參數或路徑有誤，已用正確路徑重查。額度腳本會寫檔，本次未執行；Astra 已完成只讀審查。實機成效與盲評仍待 α 取證。
