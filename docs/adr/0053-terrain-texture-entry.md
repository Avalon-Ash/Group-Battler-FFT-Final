# 0053 3D 地形手繪貼圖入口

狀態：採用
日期：2026-12-10

## 背景

`tests/Render3DContract.test.ts` 規定新渲染器裡只有畫家橋的貼圖快取 `engine/render3d/bridge/BridgeTextures.ts` 能拿影像建貼圖（[0039](0039-painter-bridge-records-planes-and-sources.md)：來源圖只在宣告的載入窗上傳）。
地板材質美術輪的焦痕要用畫好的痕貼圖（使用者 12-10），土崖紋理、樹根這類手繪素材也只能用程序化或 DataTexture 代替（`docs/plans/floor-material.md` §9 第 4 條）。
使用者 2026-12-10 在卡片上核可：開放地形手繪貼圖的入口，比照 BridgeTextures 的載入與釋放規則。

## 決定

1. 修訂 0039 與 `tests/Render3DContract.test.ts` 的「只有 BridgeTextures 能建影像貼圖」：多放行一個檔：地形素材貼圖入口，放在 `engine/render3d/scene/terrain/`，名稱暫定 TerrainTextures（第一個使用者焦痕包建立）。規則本身不拿掉，其他檔仍不准。
2. 入口比照 BridgeTextures：只在宣告的載入窗（換場）上傳，戰鬥中不重傳，換場時釋放，計入貼圖記帳；大張的先縮到世界解析度。
3. 素材 URL 用 `import.meta.env.BASE_URL`（`AGENTS.md`）。
4. 入口程式與測試放行在第一個用到它的包裡一起做，這份 ADR 先定規則。

## 放棄的做法

- 地形貼圖借用畫家橋的圖集：圖集是 2D 記錄的來源，戰鬥中滿了會計數；地形素材生命週期是整場，分開記帳較清楚。
- 放寬成 `engine/render3d/` 都能建影像貼圖：0039 擋住的戰鬥中上傳會回來。

## 後果

- 貼圖記帳（`r3d:bench-gate` 的記憶體峰值 192 MiB）要算進地形素材。
- 測試的例外清單從一個檔變兩個檔，改測試的提交要寫明理由與本 ADR。

## 證據

- `tests/Render3DContract.test.ts`
- `engine/render3d/bridge/BridgeTextures.ts`
- `docs/adr/0039-painter-bridge-records-planes-and-sources.md`
- `docs/plans/floor-material.md` §9 第 4 條
