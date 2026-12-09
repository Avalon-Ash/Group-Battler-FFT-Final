**[推測] 裁決選（b）：暫停 `recovery.md` 長鏈，保留 three.js 世界與 2D HUD。** 下一筆投入只驗一件事：40 人奧義場保留完整特效、遮擋與事件光後，還有沒有足夠的幀時間和記憶體。現有證據支持移除舊管線的畫布讀回，也支持縮小畫家橋的職責；它尚不足以支持整條 B 路線開工。

### 事故能證明什麼

**[已查證] 事故當天真正的開關對照是 0.6 對 16.5 FPS。** iPhone 14 Pro 開燈後最長單幀 9.3 秒，換兩場後分頁被殺；關燈約 16.5 FPS，沒有崩潰。41.7 FPS 是較早一次 10v10 自動畫質加導播的結果。舊打光每幀把世界畫布和背景畫布各送一次 `texImage2D`，遮罩快取另有 `ALPHA` 上傳。WebKit 源碼支持整張讀回及格式轉換的機制，但事故手機上各項耗時與被殺時的記憶體水位未量到。[ADR 0035，第 9 行](/C:/Git/Group-Battler-FFT-Final/docs/adr/0035-webgl-world-renderer-direction.md:9) · [HANDOFF，第 107 行](/C:/Git/Group-Battler-FFT-Final/docs/HANDOFF.md:107) · [LightingPass，第 846 行](/C:/Git/Group-Battler-FFT-Final/engine/renderers/lighting/LightingPass.ts:846) · [WebKit 調查，第 7–13 行](/C:/Git/Group-Battler-FFT-Final/docs/plans/ios-webgl-research.md:7)

**[推測] 全 3D 並非排除讀回的必要條件。** 較小的解是讓 Canvas 繼續畫世界，GL 只根據遊戲狀態畫獨立光層，交給瀏覽器合成。這能切掉兩張全畫面上傳，但若要讓樹冠遮光、角色受光、火光染霧，光層仍需取得遮擋與材質資訊。這才是保留 3D 深度與受光表面的理由。退回舊管線也欠缺重場效能依據：同批內顯 `u40ult` 舊版開燈 8.1、關燈 11.6、新版 16.7 FPS。[CPU 報告 §4](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/measure-cpu-breakdown.md:96) · [原案光影評分表](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch.md:66)

### 哪些成本能修，哪些會留下

**[已查證] 三層的成本差很多。** 重回放內顯計時版每幀 2,415 次繪製，其中橋有 2,298 段。three 提交占幀時間 40%，記錄 painter 占 22%，2D 疊層與 HUD 合計約 5%。同批控制組只隱藏橋、繼續記錄，得到 32.0 FPS；連記錄一起停才到 49.4 FPS，此時橋負責的內容也消失了。另一批固定回放，內顯與 RTX 4070 分別只有 23.2、22.3 FPS，GPU 資源記帳峰值達 240～256 MB。[CPU 報告 §2–3](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/measure-cpu-breakdown.md:42) · [固定回放 §3–4](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/measure-fixed-replays.md:33)

**[推測] 可修的是重複裁切、逐段設定材質、零件重烘與高頻 painter 的攔截成本。** 保留透明先後時，穿插的 `screen` 與深度寫入仍會切段；單位本體、投影、剪影也各占提交。把零件排進圖集無法消掉這些成本。美術也有同樣的界線：現有橋片沒有光照輸入且關閉霧，調亮火焰能改自身亮度，照亮鄰格則需要事件光。第四輪特效融合與混戰可讀性仍是 2/5。優先搬走 HUD，對這兩個問題幫助都小。[合批設計 §2.4](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/bridge-batching.md:173) · [第四輪視覺診斷](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/codex-astra-visual.md:9)

**[已查證] iPhone 上只證明了 3D 核心能跑。** M0 的 40 人原型中位 58.8 FPS，取樣窗只有 10 秒，已用 152 次繪製，超過 140 次門檻；未包含正式畫家橋的奧義重場。舊版另有發熱後由 40～55 降至 30～35 FPS 的紀錄。短測支持保留 3D，無法簽核交付畫質下的熱穩態。[M0 實機 §6](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/m0/STATUS.md:84) · [HANDOFF，第 107 行](/C:/Git/Group-Battler-FFT-Final/docs/HANDOFF.md:107)

### B 的包序與關鍵實驗

**[推測] B 最大的錯位，是把能推翻整案的問題排在實作之後。** 包 1 改合批，包 2 才驗全場圖集容量，包 5 才處理單位提交，包 6 才看事件光與合成。原合批設計自己就指出 `screen` 穿插次數未量。即使包 1 像素完全相同、包 2 零缺件，仍可能沒有提交預算可畫出定標要求的光影。去模板對 20 人場有明確收益，但在 `u40ult` 的改善與重跑雜訊同量級，也不能替這條路作證。[recovery §6](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/recovery.md:46) · [合批設計的未量項](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/bridge-batching.md:283) · [固定回放 §4.2](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/measure-fixed-replays.md:145)

**[推測] 限時實驗：以一個工作日為投入上限，只做固定回放的一個代表場。** 這是建議的停損額度。先取 `u40ult` 的完整繪製序列，依真實圖集頁、透明順序、`screen` 與深度寫入計算最低段數，加回同幀單位、陰影與後製；把全場實際用到的動畫格與色版裝箱。預算裝得下，才在同一場把高頻危害與一個奧義改為直接提交，接上事件光。保留其餘內容、鏡位、解析度與特效密度，避免重演「隱藏橋就變快」的對照錯誤。

| 判定 | 續投條件 |
|---|---|
| **[推測] 成本** | 全幀 ≤140 次，GPU 記帳常駐 ≤128 MiB、峰值 ≤192 MiB，缺件與戰鬥中零件畫布上傳均為 0。同日內顯重跑達 45 FPS，且不慢於同趟舊版 `lit=0`。低於 30 判敗；30 至未滿 45 維持暫停。[既有門檻](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/MEASUREMENT.md:199) |
| **[推測] 畫面** | 手機原尺寸同鏡位，火光可照到鄰格、前景能遮擋、預警仍可辨。沿用原案兩位盲評取低分：光影總分 ≥8、各項無 0，可讀性不低於舊版。任一失敗，或到期仍無完整樣本，就停止 B 長鏈。[原案 §2.3](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch.md:52) |

**[推測] 現在停下** ADR 0041 定案、全量圖集接線、逐類 painter 遷移及下一輪全場調色。**保留** three.js 地形與單位、座標映射、2D HUD、固定回放、既有 painter 與盲評對照板。實驗過關才逐類擴大；若最低段數已超標，先依分帳改單位提交或縮小橋的職責。最終實機仍沿用原約定一次驗收，40 人熱場 20 分鐘須中位 ≥45 FPS、p95 ≤25 ms、熱後 1% low ≥30 FPS。[實機時點](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch.md:260) · [熱場門檻](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch.md:300)

### 阻礙

**[已查證]** repo 缺少含橋交付畫質的 iPhone 熱場、全場圖集裝箱結果及事故手機的記憶體軌跡。現有資料足以暫停長鏈，還不能判定三層設計必然失敗。本次只讀；PowerShell 的編碼設定受限，ADR 萬用字元直讀失敗，已用 `rg -g` 讀回原文。[recovery §7](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/recovery.md:57) · [iOS 調查的證據缺口](/C:/Git/Group-Battler-FFT-Final/docs/plans/ios-webgl-research.md:26)
