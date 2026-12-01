# 旋鈕分辨與開燈舊管線對照（2026-12-01 深夜，iPhone 14 Pro，iOS 18.7，使用者跑）

> 新渲染器：Cloud Run 根路徑 `feat/r3d-seams` `c4558e1c`，`?r3d=1&bench=knobs`。最重回放 `bench-40-ult.json`（40 隻加奧義），畫質釘 tier 0，橋開，每段 120 秒，五段依序跑。
> 對照：Cloud Run `/main/` `measure/main-bench` `c72a0274`（本機 main，已含遮罩串流回退 `ea5ebbfe`），`?bench=split-lit`。

## 新渲染器各段

一幀＝1000／平均 FPS；JS＝模擬＋繪製回呼；JS 以外＝一幀減 JS（GPU 與瀏覽器）。

| 段 | 平均 FPS | 1% low | 一幀 | JS | JS 以外 | 緩衝 |
| :-- | --: | --: | --: | --: | --: | :-- |
| 基準 1（世界解析度上限 0.9、MSAA 4、半浮點） | 31.5 | 18.4 | 31.7 ms | 9.2 ms | 22.6 ms | 354×626 |
| **MSAA 關** | **39.6** | 19.3 | 25.3 ms | 10.0 ms | **15.3 ms** | 354×626 |
| 場景緩衝 RGBA8（沒有半浮點，泛光等於關） | 31.8 | 19.7 | 31.4 ms | 9.2 ms | 22.2 ms | 354×626 |
| 解析度上限 1.2 | 26.0 | 16.3 | 38.5 ms | 10.5 ms | 28.0 ms | 472×834 |
| 基準 2（看漂移） | 29.7 | 14.7 | 33.7 ms | 10.7 ms | 23.0 ms | 354×626 |

五段都是：重啟 0、context 遺失 0、穩態上傳 0，繪製次數中位約 2,520～2,580。

## 開燈舊管線（`split-lit`）

**跑不完**：Safari 顯示「重複發生問題」，分頁一直當掉（使用者截圖，23:58）。同一份最重回放，新渲染器五段 10 分鐘都沒有重啟。只能說「開燈舊管線在最重回放下會當掉」；它的 FPS 量不到，所以沒辦法在同一個畫質階層比。之前量過的對照是同階層關燈舊管線 24.3 FPS（`.agent/handoffs/session-016.md` 記的那一趟）。

## 讀法（主席）

- 兩段基準差 6%（31.5／29.7），漂移在這個範圍內。
- **MSAA 關是唯一明顯的旋鈕**：+26%（31.5 → 39.6），JS 以外從約 23 ms 降到 15 ms，遠大於漂移。1% low 幾乎不動（18～19），低幀不是 MSAA 造成的。
- RGBA8 沒有差：半浮點緩衝格式在手機上不貴，留著。**泛光的成本沒量到**：RGBA8 只是讓沒有超過 1.0 的值可以發亮，泛光的降採樣、升採樣那幾趟照跑（顧問 12-02 指出）；後製每一趟的成本未量。
- 解析度上限 1.2 比 0.9 慢 18%（像素約 1.78 倍，多約 5 ms），符合「JS 以外有一部分跟著像素走」。0.9 維持。
- 現在 JS 約 9～10 ms，JS 以外 15～23 ms：瓶頸仍在 GPU 那一側，關掉 MSAA 後兩邊接近。
- 1% low 約 15～19 FPS（p95 36～48 ms）在每一段都一樣，下一個要查的是尖峰，不是平均。
- 畫面取捨：MSAA 關會讓 3D 地塊與單位的邊緣出現鋸齒，要使用者看過才能定。使用者這次沒有回答「哪一段看不下去」。

## 原始回報（摘要）
```
Build c4558e1c | DPR 3 | Canvas 393x695 | tier 0 | Apple GPU | three r187
[knobs-base-1]  3778 fr / 120.0 s | mean 31.5 | med 31.3 | 1%low 18.4 | p95 40 | max 103 | draw 2520 | tri 468233 | quads 3315 | capture 1.43 sync 0.84 render 4.14 | sim 0.88 draw-cb 8.29 | 354x626 MSAA4 HalfFloat cap0.9
[knobs-msaa-off] 4753 fr / 120.0 s | mean 39.6 | med 41.7 | 1%low 19.3 | p95 36 | max 104 | draw 2555 | quads 3324 | capture 1.50 sync 1.04 render 4.55 | sim 0.82 draw-cb 9.19 | MSAA0
[knobs-rgba8]   3815 fr / 120.0 s | mean 31.8 | med 32.3 | 1%low 19.7 | p95 38 | max 98  | draw 2584 | quads 3367 | capture 1.50 sync 0.81 render 4.22 | sim 0.89 draw-cb 8.31 | RGBA8
[knobs-res-0.8] 3117 fr / 120.0 s | mean 26.0 | med 25.6 | 1%low 16.3 | p95 48 | max 108 | draw 2519 | quads 3296 | capture 1.64 sync 0.93 render 4.64 | sim 1.20 draw-cb 9.28 | 472x834 cap1.2
[knobs-base-2]  3571 fr / 120.0 s | mean 29.7 | med 30.3 | 1%low 14.7 | p95 43 | max 109 | draw 2553 | quads 3293 | capture 1.61 sync 1.00 render 4.75 | sim 1.26 draw-cb 9.47 | baseline
全部 restarts 0 | context lost 0 | uploads steady 0
[split-lit] 分頁重複當掉，沒有回報
```
