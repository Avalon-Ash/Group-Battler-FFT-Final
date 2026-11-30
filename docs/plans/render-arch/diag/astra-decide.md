**[推測] Astra high 裁決：NO-GO。停在 R1／R2，`recovery.md` 的長鏈不開包 1。** 手機交付沿用已回退遮罩串流的舊管線；three.js 地形、單位與深度系統保留為替代方案的基礎。上一輪明訂內顯低於 30 FPS 即判敗，R2 全開兩輪都觸發停損；R1 也顯示，即使圖集與單位合批都做到理想值，沿用現行透明順序仍超過繪製預算。[上輪裁決，第 25–28 行](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/astra-arch-review.md:25) · [協調計畫，第 69 行](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/coordination-2026-12-01.md:69)

### 過關線對帳

| 項目 | 實驗結果與判定 |
|---|---|
| 全幀 ≤140 次繪製 | **[已查證]** `u40ult` 理想圖集仍需 308 次。再假設 10 種模型的本體、陰影、剪影各只畫一次，才降到中位 **230**、p95 **321**。中位仍超出 90 次。情境 d 的 **76／82** 是把 `screen` 併入另一混合類別的對照值，實驗沒有量到貼花方案能做到這個數字。[R1 §0](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/r1-floor.md:8) |
| 內顯 ≥45 FPS，且不慢於同趟舊版 `lit=0` | **[已查證]** R2 兩輪分別從 **2,532 → 2,029**、**2,634 → 1,889** 次繪製，FPS 從 **16.7 → 19.7**、**20.0 → 26.2**。危害區直接提交有效，但兩輪都低於 30。報告所列舊版 11.5／12.7 FPS 取自另一趟，無法簽核同趟比較。[R2 效能表，第 23–42 行](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/r2-direct.md:23) |
| GPU 常駐 ≤128、峰值 ≤192 MiB | **[已查證]** R2 全開峰值 **275.6／270.3 MB**，已超峰值線。R1 的 **160 MiB／10 頁**是三場聯集；單獨 `u40ult` 也要 **144 MiB／9 頁**，光是 RGBA8 圖集就超過整機 GPU 資源的常駐預算。每幀 **48.4／69.9 MiB** 是用到的來源圖像素量，尚未計入整頁配置與其他資源。[R1 裝箱與工作集](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/r1-floor-analysis.md:90) · [R2 峰值](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/r2-direct.md:27) |
| 缺件與戰鬥中畫布上傳均為 0，遮擋、預警與光影過關 | **[已查證]** R2 記得穩態上傳 0，253,064 筆幾何與不透明度等欄位全對上。但直出層固定在整座橋之前，後格障礙物可能蓋住前格火柱。三張圖未凍結同一 tick，也缺全場缺件數及兩人盲評。逐筆等價無法證明最後一個像素由誰蓋住。[R2 逐筆檢查](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/r2-direct.md:15) · [R2 畫面與限制](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/r2-direct.md:41) |

**[已查證]** 回退後的 iPhone 14 Pro 開燈展示 9v9 平均 **29.2 FPS**、1% low **23.8 FPS**，該次實測未再崩潰；20 人多奧義的最低約 **18 FPS** 是使用者觀察。這是交付版的比較基準。R2 跑的是內顯 40 人回放，兩者無法直接排快慢。[手機實測，第 47–51 行](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/coordination-2026-12-01.md:47)

### 換什麼、保留什麼

1. **[推測] 縮小橋的職責，第一個候選是地形貼花。** 保留原生 `screen`，只把貼地鋪設投影到地塊。這能針對每幀 757～2,094 筆逐格穿插，但提前畫會改變它與同格液面、預警、障礙物柔邊的混色。用同 tick、同鏡位拍跨高低差與前後格，先驗無重疊區像素相同，再檢查重疊區的遮擋與預警。若須接受可見差異，應在替代提案明列修訂 ADR 0038／0040 的透明先後契約。[開案書 §4.6](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch.md:176) · [ADR 0040，第 19–23 行](/C:/Git/Group-Battler-FFT-Final/docs/adr/0040-painter-bridge-batching-atlas-and-recording.md:19)
2. **[推測] 保留 R2 共用的危害排版與逐筆檢查；直立特效接回同一條透明序列。** 直出與橋沿用同一個 RenderList 位置及筆內順序，專測「前火後障礙」與「前障礙後火」兩個方向。事件光留在第一個代表場，用同一批確有發光事件的輸入切燈比較；全場調色排在成本與遮擋過關之後。現有 `light only` 沒有候選，不能據此認定點光免費。[R2 實作](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/r2-direct.md:7) · [R2 限制](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/r2-direct.md:39)
3. **[推測] 圖集先按戰鬥預載，驗證可染色零件共用遮罩，多色來源保留彩色頁。** 即使把三場聯集全算成 R8 的 40 MiB，加上橋外約 104.5 MB，仍超過 128 MiB 常駐線。重開前須交整場總帳，含換場時新舊資源重疊。單位側保留模型與動作資料，實作逐實例骨骼後再量本體、陰影、剪影；情境 c 的 30 次不能先列為已省下的成本。[R1 §0](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/r1-floor.md:17) · [R1 方法限制，第 242–247 行](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/r1-floor.md:242)

### 停損與重開條件

**[推測] 停損點就是現在。** 保留既有 painter、座標映射、2D HUD、固定回放及協調文件已獨立排定的量測工具包 0；停止全量圖集接線、逐類遷移與 ADR 0041 定案。替代方案須以完整 `u40ult` 同時達到 **≤140 次、常駐／峰值 ≤128／192 MiB、缺件與戰鬥中畫布上傳均為 0、內顯 ≥45 FPS 且不慢於同趟舊版**，才重開長鏈。30 至未滿 45 維持暫停，低於 30 或畫面驗收失敗即停。畫面沿用兩位盲評取低分，光影 ≥8、各項無 0、可讀性不退。最終 iPhone 40 人熱場 20 分鐘仍須中位 ≥45 FPS、p95 ≤25 ms、熱後 1% low ≥30 FPS。[上輪過關線](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/astra-arch-review.md:23) · [包 0](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/coordination-2026-12-01.md:59) · [開案書 §5](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch.md:300)

### 阻礙

**[已查證]** 指定文件與三張截圖均已讀取。本次僅讀既有證據。替代案仍缺貼花重排後的實際段數與同 tick 差圖、111 張無鍵畫布的更新性質、足量奧義樣本，以及含橋交付畫質的 iPhone 熱場。這些缺口影響替代案能否開工；現有兩輪低於 30 FPS 的結果已足以判停 B。[R1 §6](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/r1-floor.md:250) · [R2 未完成項](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/r2-direct.md:53) · [前次實機證據缺口](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/astra-arch-review.md:30)
