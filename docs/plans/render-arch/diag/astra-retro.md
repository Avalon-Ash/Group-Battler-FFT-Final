**[已查證] 四條限制都出自開案與後續設計。** 使用者要求的是「視覺合理性提升」、不輸 Cinderwatch，並指定內容搬齊後再量。責任分界甚至寫在架構文件的相鄰兩列：怎麼搬 150 招，是「主席讀 `MaskRecorder` 後定」；何時拿手機量，才是使用者決定。[ADR 0036:9](/C:/Git/Group-Battler-FFT-Final/docs/adr/0036-rendering-technique-limits-lifted.md:9) · [ARCHITECTURE.md:19](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/ARCHITECTURE.md:19)

**[推測] 主席有權選畫家橋，失誤在於把選它的理由寫成了後續方案也必須遵守的驗收。** 「先沿用 painter 省工」本來可以在它變貴時撤回。一旦替代方案也得重現舊橋的每個像素、順序與繪製預算，評審即使提出換路，仍會拿舊路的考卷判新路。

## 四條限制怎麼形成

| 限制 | 來源、理由與收緊過程 |
|---|---|
| **① 每幀重跑 painter** | **[已查證]** 11-29 主席 Fable 5.2 的 §4.6 原案保留招式序列、時間和零件 ID，採離線圖集、GPU 三批繪製。當晚 Fable 看見既有記錄器，為省逐招重寫、避免改壞定案外觀，§5.1 改寫成「現有的 painter 不動」，離線圖集延後。11-30 凌晨 Fable 將它與使用者的量測時程一起寫進「採用」的 ADR 0038。兩項決定因此一起傳給下游。`5051f1c3`、`f4a128ca`。[§4.6](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch.md:176) · [§5.1](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch.md:241) · [ADR 0038:24](/C:/Git/Group-Battler-FFT-Final/docs/adr/0038-painter-bridge-and-layer-split.md:24) |
| **② 透明照舊序，`screen` 獨立** | **[已查證]** 原案把透明層序留到 M4、M5 定，明寫「`screen` 用加法近似」。11-29 晚 Fable 為沿用既有排序，在 §5.1 指定 RenderList，11-30 以 0038 定案。當早五場盤點確認舊素材有用 `screen`，Fable 在 0039 選擇忠實重現其混合係數；在這個選擇下，`screen` 才需要和加法切段。當晚 Opus 設計、Fable 收進 0040，明訂「紀錄的順序不變」「合批不得改變畫面」。`ddb1ed44`、`e0fe6a60`。[原 K3](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch.md:145) · [原混合](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch.md:180) · [0039:19](/C:/Git/Group-Battler-FFT-Final/docs/adr/0039-painter-bridge-records-planes-and-sources.md:19) · [0040:23](/C:/Git/Group-Battler-FFT-Final/docs/adr/0040-painter-bridge-batching-atlas-and-recording.md:23) |
| **③ 每通道 ≤1/255** | **[已查證]** 11-30 指揮先給「合批不得改變畫面」，Opus 設計線才把它量化成「只容許捨入」。原文比的是**新橋合批前後、同一 tick**；舊 Canvas 預設路徑另跑 `perf:guard`。0040 採納畫面不變，數字寫在拆包驗收；Sol、Neon、Astra 與 Opus 的復原計畫沿用。12-01 診斷才概稱「和舊管線逐像素」。比較對象的差別直接決定這把尺可用在哪裡。`90fa8d93`。[設計約束](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/bridge-batching.md:5) · [比圖原文](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/bridge-batching.md:199) · [復原包 1](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/recovery.md:48) |
| **④ 全幀 ≤140 次** | **[已查證]** 11-29 Codex Sol 為控制 40 人熱場提交成本，提議全幀 **p95** ≤140；Fable 原提 200，Gemini Neon 認為太寬，並在簽署時要求首次實測後只能收緊。Fable 採嚴值，開案書自註「沒有實機依據」。11-30 `MEASUREMENT.md` §4 列為每步檢查，§9 由 Sonnet／Fable 做成**中位數**超標判紅；12-01 又成為是否開長鏈的條件。M0 同機 152 次仍有 58.8 FPS，雖是十秒原型，已足以質疑 140 能否單獨否決方案。`05146f7a`。[Sol:84](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/research-codex.md:84) · [Neon:18](/C:/Git/Group-Battler-FFT-Final/docs/archive/render-arch/signoff-agy.md:18) · [開案書:296](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch.md:296) · [量測:200](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/MEASUREMENT.md:200) · [M0:84](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/m0/STATUS.md:84) |

## 為什麼六輪沒解開

- **[已查證] 合約已有出口，派工沿著另一套規則走。** 憲法第 13、74 行要求遇阻先查規則；第 27、65 行又要求開案契約入 ADR、執行者遇不合理要回報。repo `CLAUDE.md:18–27` 和 `AGENTS.md:33–36,105` 同時保護既有基準、解除新架構技術限制。把 1/255 引進新橋的直接出處是設計單。`METHODOLOGY.md:7–8,31` 鼓勵主席只看數字、把停損做成失敗檢查，放大了選錯驗收的代價。[憲法](/C:/Users/xino_/.claude/CLAUDE.md:13) · [專案合約](/C:/Git/Group-Battler-FFT-Final/CLAUDE.md:18) · [代理合約](/C:/Git/Group-Battler-FFT-Final/AGENTS.md:33) · [方法論](/C:/Git/Group-Battler-FFT-Final/docs/METHODOLOGY.md:31)
- **[已查證] 第一輪問過能否推翻 ADR。** 效能單要求比較原生 GL，架構單允許換路。收窄發生在整合時：Opus 已選 B，要求 Astra 交可開工的包表，主席每包只看幾個數字。含手機事故對照的 EL 又漏附。最後決策單要求 Astra「對照你上一輪定的過關線」，評審自己提出的數字於是成為下輪裁判。[效能單:28](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/BRIEF_perf.md:28) · [整合單:11](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/BRIEF_integrate.md:11) · [漏附 EL](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/coordination-2026-12-01.md:70) · [決策單:15](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/BRIEF_decide.md:15)
- **[已查證] 量測有新發現，結論有適用範圍。** R1 的 230 次是只合併相鄰紀錄的中位數；挪走貼地層仍有 191 次；合併 `screen` 的 76 次只是假設值。R2 直出兩輪仍僅 19.7／26.2 FPS，足以暫停當時的長鏈。這些結果沒有測到取消舊序、改用 GPU 播放器後的上限。[R1:242](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/diag/r1-floor.md:242) · [主席更正與 R2 結果](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch/coordination-2026-12-01.md:89)

## 換路後會在哪裡重演

**[推測]** §4.6 已有下一輪的種子。「目標一到兩張 2048²」若變成圖集頁數硬限，代理會先砍動畫格；「分層混合」若規定所有加法只能一層，前景火焰遮擋出錯也只能調素材；「GPU 播放器」若要求所有 150 招一次遷完才可看代表場，整合風險又會留到最後。三種情況都可能交出通過工具、玩家卻看見缺格或錯層的版本。[原提案](/C:/Git/Group-Battler-FFT-Final/docs/plans/render-arch.md:179)

## 第一輪就能攔住的四項修改

1. **[推測]** 改 `docs/adr/README.md`「決定」。每條填「使用者原話或設計者、適用範圍、什麼證據會改判」。`check-adr` 遇到自訂限制缺改判條件即失敗。
2. **[推測]** 改 `render-arch.md` §5 過關表。每列填「玩家結果、觀測指標、校準場景」。未校準的代理指標只警告。固定反例題用「152 次但同場幀時間與畫面達標，憑什麼否決？」答不出就不得把 140 接到退出碼。
3. **[推測]** 改 `AGENTS.md` §5 與 `MEASUREMENT.md` §9。每個保真檢查必填比較雙方與用途。合批優化可驗同橋同 tick；視覺改版驗同鏡位的預警、遮擋及定標盲評。設計單把前者列為後者的淘汰條件，審查退回。
4. **[推測]** 改 `METHODOLOGY.md` §4 與 `BRIEF_integrate.md`「要回答的」。首次紅燈由評審回答「拿掉哪一條自訂限制，判決可能反轉？」主席須把最強反例、來源分支與仍未知的一點連同數字交給顧問。缺一項，或重測無法區分兩種解釋，就退回拆包單。

## 阻礙

**[已查證]** 指定文件均可讀。Git 初次因目錄擁有者不同拒讀，已用單次 `safe.directory` 取得歷史；PowerShell 萬用字元與中文輸出問題以明確路徑、`rg` 重查。作者歸屬依文件署名及 commit 共同作者，私人對話僅能核對已收錄的引文。Astra high 已參與本次只讀檢討。
