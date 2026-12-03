# 當掉分辨：soak（2026-12-02 上午，iPhone 14 Pro，iOS 18.7，使用者跑）

> Cloud Run revision `tactical-os-00012-fxd`＝`feat/r3d-seams` `c918b5c8`（不含 M1）。`?r3d=1&bench=soak`：手機預設、同一分頁不重載，量 10 分鐘。

## 原始回報
```
TACTICAL.OS bench soak
UA: ... iPhone OS 18_7 ... | DPR 3 | Canvas 393x695 | Build c918b5c8 | MSAA 0 | tier 0
CRASHED (page died mid-group and the tab reloaded while it stayed in front; group skipped, no numbers): soak (died before the first progress save)
RE-RUN (tab went to the background, then reloaded; counted as evicted, not crashed): soak
```

## 讀法（主席）
- 第一次：分頁轉到背景後被重載（RE-RUN）。**使用者確認當時有離開 Safari**：算被系統回收，不算新渲染器當掉。
- 第二次（重跑）：在前景死掉，而且**死在第一次存進度之前**。量測頁進入量測迴圈的第一幀就會存進度（`BENCH_PARAM.PROGRESS_SAVE_MS` 的計時從頁面載入算起，第一幀就超過），所以分頁死在**載入階段**：抓回放檔、載模型、圖集與貼圖的載入期上傳、著色器編譯，還沒開始跑戰鬥。
- 所以不是「玩久了才當」。和桌機量測一致的方向：記帳峰值出現在開頭（`memory-desktop.md`：開打 30 秒內到 410 MB 後持平）。M1（2D 畫布少約 100 MB）這次沒有上線，要用含 M1 的建置重跑才知道有沒有幫助。
- `?bench=reload` 還沒跑。

## 下一趟
含 M1 的建置已部署：revision `tactical-os-00013-79n`＝`b1d1ef92`（12-02 上午，使用者同意）。重跑 `?r3d=1&bench=soak` 看載入階段還會不會當。

## `e6adedb7`（revision 00017，12-03）

`CRASHED: soak (died in measuring, about 429s into the group)`。前景、同一分頁沒重載。每 5 秒存一次進度，所以大約死在第 429～434 秒。同版 `?bench=reload` 18 輪當 1 次，大約死在該輪第 4～9 秒。長跑這種死法是新的；原因沒有證實。
