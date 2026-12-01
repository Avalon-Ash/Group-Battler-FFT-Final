# 檢查點 α：iPhone 14 Pro 實測（2026-12-01，使用者跑，Cloud Run 部署 `feat/r3d-seams` `ea9e4902`）

> iOS 18.7（Safari 27.2），DPR 3，畫布 393×695；網址沒帶 `quality=0`（桌機量測有釘）。新舊各跑一趟，r3d 先跑。平均 FPS＝frames÷秒數（中位數被 60 Hz 封頂，看平均與尾端）。

| 回放 | r3d（危害區直出）平均／中位／1% low／p95 | `lit=0` 舊管線 平均／中位／1% low／p95 | r3d÷lit=0（平均） |
| :-- | :-- | :-- | :-- |
| u20 | 49.2／58.8／13.4／36.0 ms | 55.6／58.8／22.6／25.0 ms | 0.88 |
| u40 | 36.4／43.5／9.7／54.0 ms | 39.0／43.5／15.1／44.0 ms（**不採計**：重啟 1 次、單位 24 隻，r3d 那組 38 隻） | — |
| u40ult | 16.8／18.9／7.1／108 ms | 21.5／23.3／8.0／74 ms | **0.78** |

- r3d：context 遺失 0、還原 0、重啟 0、穩態畫布上傳 0；繪製次數中位 376／962／2,046。這次沒重現黑單位，只能說沒重現，不算修好。`lit=0` 是 Canvas 2D、沒有 GL context 可丟，也重啟了一次，所以重啟不等於 context 遺失。
- r3d 表頭的 `Buffer: 225x113` 是回報頁讀到的假象（關橋檢查那一趟同樣印 225x113，量測中實際是 590×1043，見 `bridge-off-iphone.md`）。但 α 沒釘畫質，量測中自適應可能降過解析度，沒記錄。
- **替身把排名弄反了**：同一個建置、同一份回放，替身（內顯、CPU 降速 2 倍）說 r3d 是 `lit=0` 的 1.3～1.6 倍，手機上是 0.78～0.88 倍。之前所有「新比舊快」的說法都出自替身（Astra 保留 3D 的理由、「舊管線在重場面一樣不夠」、包 1 的 1.3～1.6 倍），都要更正。
- `lit=0` 不是能上線的設定（打光不准關）；線上開燈舊管線在這份回放沒有數字。能說的只有「輸給關燈舊管線約兩成」。
- 使用者補充（12-01）：r3d 那趟沒有看到單位變黑；`lit=0` 的 u40 重啟是手機自動鎖定進休眠造成的（量測頁沒有要求螢幕保持喚醒，之後加 Wake Lock）。
- 照開案書，α 落在第三個分支：輸了，回來談。

## 原始回報

```
[r3d] ?r3d=1&bench=auto | active WebGLRenderer r187 | Apple GPU | Buffer: 225x113 | Build ea9e4902
u20   frames 5899 (120.0 s) restarts 0 | median 58.8 | 1% low 13.4 | p95 36.0 | max 117 | draw 376/1111 | quads 400/1154 | uploads steady 0 | lost 0
u40   frames 4370 (120.0 s) restarts 0 | median 43.5 | 1% low 9.7  | p95 54.0 | max 170 | draw 962/2111 | quads 1086/2924 | uploads steady 0 | lost 0
u40ult frames 2017 (120.1 s) restarts 0 | median 18.9 | 1% low 7.1 | p95 108  | max 154 | draw 2046/3291 | quads 2412/3459 | uploads steady 0 | lost 0
[old] ?lit=0&bench=auto | canvas2d | Build ea9e4902
u20   frames 6666 (120.0 s) restarts 0 | median 58.8 | 1% low 22.6 | p95 25.0 | max 83
u40   frames 4683 (120.0 s) restarts 1 | median 43.5 | 1% low 15.1 | p95 44.0 | max 90  (24 units)
u40ult frames 2579 (120.0 s) restarts 0 | median 23.3 | 1% low 8.0 | p95 74.0 | max 184
```
