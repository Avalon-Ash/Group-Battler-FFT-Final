# 畫布工作集量測（canvas-workset，2026-11-29）

> B 線（輪班，工作樹 `C:\Git\_wt_soak_hang`、分支 `perf/canvas-workset`，從 main `90fdec3f` 開）。只加量測工具與本文件，**沒有改產品程式**。
> 來由：`docs/plans/soak-hang.md` §4：長跑時 renderer 行程記憶體開頭幾分鐘長到 0.9～1.1 GB，上一棒懷疑是 2D 畫布點陣（存活畫布約 1,050 → 2,100 張、120 → 150 MPx）。手機預設開打光，使用者擔心分頁被回收。
> 機器：RTX 4070（每次都由頁面讀 `UNMASKED_RENDERER_WEBGL`，全部是 `ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 …)`）、Edge 158 無頭、開發伺服器、展示模式 1×（`--scale=1`）、1600×900、DPR 1。

（草稿，數字陸續補上；完成時這行會刪掉。）
