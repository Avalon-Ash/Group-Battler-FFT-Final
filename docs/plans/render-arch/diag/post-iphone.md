# 後製與反鋸齒分辨（2026-12-02 凌晨，iPhone 14 Pro，iOS 18.7，使用者跑兩趟）

> 新渲染器：Cloud Run 根路徑，`?r3d=1&bench=post`。最重回放 `bench-40-ult.json`（40 隻加奧義），畫質釘 tier 0，橋開，每段 120 秒。手機預設已是世界 DPR 上限 0.9、MSAA 關（`5cdd13f7`）。
> 第一趟（revision 00010，`efe52460`）：第 3 段「MSAA 2」量到 13% 時分頁當掉，Safari 自動重載兩次後放棄（使用者截圖 01:00、01:01；畫面上 `WAKE LOCK: DENIED`）。
> 第二趟（revision 00011，程式是 `e29527d6`，回報的 Build 寫 `efe52460` 是因為建置早於 commit）：量測頁會把死在中途的組記成 CRASHED 跳過。這趟死在第 4 段「世界 DPR 1.0」。

## 第二趟

一幀＝1000／平均 FPS；JS＝模擬＋繪製回呼。

| 段 | 平均 FPS | 1% low | 一幀 | JS | JS 以外 |
| :-- | --: | --: | --: | --: | --: |
| 基準 1（DPR 上限 0.9、MSAA 0、泛光開） | 44.1 | 24.2 | 22.7 ms | 9.0 ms | 13.6 ms |
| 泛光關（色調映射照做） | 42.2 | 22.4 | 23.7 ms | 11.3 ms | 12.4 ms |
| MSAA 2 | 32.9 | 19.2 | 30.4 ms | 10.6 ms | 19.8 ms |
| 世界 DPR 上限 1.0 | **CRASHED** | — | — | — | — |
| 基準 2 | 42.3 | 24.0 | 23.6 ms | 9.8 ms | 13.8 ms |

除了當掉那段，重啟 0、context 遺失 0、穩態上傳 0；繪製次數中位約 2,500～2,570。

## 讀法（主席）

- 兩段基準差 4%（44.1／42.3）。這次的基準比 `knobs-iphone.md` 的 MSAA 關那段（39.6）還快，可能是手機比較涼（`knobs` 那趟是接著跑的），不同趟的絕對值不直接比。
- **泛光不貴**：關掉泛光沒有變快（42.2，落在兩段基準之間）。顧問與 Neon 都懷疑泛光那幾趟空轉吃頻寬，在這支手機上量不出成本。泛光留著，B2（泛光調整）不用為了效能而砍。
- **MSAA 2 和 MSAA 4 一樣貴**：32.9 對 `knobs` 的 MSAA 4 31.5；比 MSAA 0 慢約 25%。多重取樣一開就付整筆，倍數不是關鍵。MSAA 關維持，B7 的「MSAA 2」候選刪掉。
- **當掉：只有第一趟確認是當掉**（Safari 顯示「重複發生問題」，死在 MSAA 2 的 13%）。第二趟的 CRASHED 只代表「這一段中途被重載」：偵測器分不出當掉、分頁在背景被系統回收、手動重整；那趟 `WAKE LOCK: DENIED`，使用者中途也切出去傳過截圖，被回收的可能排除不了（顧問 12-02 指出）。所以「當掉不固定在某一個設定」還不能下結論，「新渲染器不會當」也不能。下一趟手機要能自己帶證據：頁面轉入隱藏時留標記、每幾秒存進度、記帳，以及「同一分頁連跑 10 分鐘」對「同設定重載 6 次」兩個劇本，才分得出「重載累積」（量測工具的問題）還是「玩久了會當」（玩家會遇到）。「iPhone 不崩潰」是判斷路線的三條之一。
- 1% low 22～24（p95 28～30 ms），比 `knobs` 那趟好，但仍是平均的一半左右；偶發長幀還在（max 98～128 ms）。

## 原始回報（第二趟摘要）
```
Build efe52460（程式 e29527d6） | DPR 3 | Canvas 393x695 | tier 0 | Apple GPU | three r187
CRASHED: post-res-1.0
[post-base-1]    5294 fr / 120.0 s | mean 44.1 | med 45.5 | 1%low 24.2 | p95 28 | max 115 | draw 2574 | quads 3359 | capture 1.44 sync 0.85 render 4.25 | sim 0.72 draw-cb 8.32 | MSAA0 bloom on
[post-bloom-off] 5060 fr / 120.0 s | mean 42.2 | med 43.5 | 1%low 22.4 | p95 30 | max 128 | draw 2529 | quads 3322 | capture 1.76 sync 1.25 render 5.11 | sim 0.88 draw-cb 10.46 | bloom off
[post-msaa-2]    3944 fr / 120.0 s | mean 32.9 | med 33.3 | 1%low 19.2 | p95 39 | max 90  | draw 2506 | quads 3272 | capture 1.56 sync 1.02 render 4.61 | sim 1.04 draw-cb 9.58 | MSAA2
[post-base-2]    5075 fr / 120.0 s | mean 42.3 | med 41.7 | 1%low 24.0 | p95 29 | max 98  | draw 2551 | quads 3309 | capture 1.53 sync 0.98 render 4.52 | sim 0.76 draw-cb 9.07
全部（當掉那段除外）restarts 0 | context lost 0 | uploads steady 0
```
