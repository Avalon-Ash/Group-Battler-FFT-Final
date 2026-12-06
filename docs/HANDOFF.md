# 交接

> 更新 2026-12-06。上限 80 行，只放現況與等使用者回答的事；排程看 [待辦](TODO.md)。
> 12-05 前的完整交接：文件分支版 [archive/HANDOFF-2026-12-05-bridge.md](archive/HANDOFF-2026-12-05-bridge.md)（最新）、程式分支版 [archive/HANDOFF-2026-12-05.md](archive/HANDOFF-2026-12-05.md)（較舊）。

## 1. 現況

- **分支**：主資料夾在 `feat/r3d-seams`（程式＋文件；12-05 已把文件分支 `feat/r3d-bridge` 併進來，之後只用這一條）。都沒合併進 `main`、沒 push。查版本 `git log -8 --oneline`。
- **3D 線的期限（使用者 12-05）**：整體仍偏好 Pages 上的 2D 舊版，也比較穩；電腦看 00020 也覺得卡。**下週（12-07 起）是最後一輪**，只做肉眼看得出的事：地面色調與對比、技能光照到地面、頓挫；不再做拆解式量測。結束時交同回放的 2D／3D 並排與可玩網址，由使用者判去留。達不到就封存等下一代模型；留下來就和 2D 用切換並存。
- **最新部署**：Cloud Run revision 00020（`6774e92a`＋fx-tone P0、P1，當時保色相預設開）。12-04 的 00019 使用者手機看過：不卡、沒閃退。
- **最後一輪已開案（12-06）**：[開案書 fft-anchor](plans/render-arch/fft-anchor.md)，以 FFT 截圖取樣定色，加場景細節。包 1 五個地形都改了（底色降彩度、背景改冷色；使用者 12-06 同意沙漠方向後套完），[五地形對照板](plans/render-arch/look/r13/board_terrain_p1.jpg)、[沙漠戰鬥對照板](plans/render-arch/look/r13/board_desert_p1.jpg)；`r3d:shots` 色調檢查全綠，剩熔岩與冰原的影子邊緣兩項紅（改前就有，開案書 §5）。使用者 12-06 改了下一步：不直接做包 2，先重定「小物件與地形」的方向（FFT 的地圖是設計過的：遺跡、斷崖、水流；本作是千篇一律的隨機生成）。參考圖在 `C:\Git\_art_study\fft-ref\`，不進 repo。
- **場景設計計畫已交（12-06 深夜），等使用者同意**：[scene-design](plans/render-arch/scene-design.md)。方向：外觀層四包保底（小物件群落與留白、頂面第二材質、障礙物換受光模型並成組選型、後緣主地標加島緣落瀑與底座），不動模擬；改地圖生成（障礙物成組 G1、地貌原型 G2）動到玩法，列成使用者決定。會談是兩方：Neon high 選「A 加輕量 B」，Codex 週剩 7% 見底、Astra 缺席由主席補看圖。它改寫 fft-anchor 的包 2、3、5，包 4 技能光與包 6 交付保留。同意前不改程式；會談題目與回覆：[scene-design-talk-agy](plans/render-arch/scene-design-talk-agy.md)。
- **fx-tone（特效亮部保色相）**：P1 沒過停下條件（光暈彩度只往 2D 靠 0.013，門檻 0.03；最重回放每幀多畫平均 136 次）。12-05 外部整頓把它提交成 `1ac728a8`；使用者 12-05 決定**留程式、預設關**（`?fxtone=1` 開）。`npm run r3d:fxtone-check` 因此照實紅在彩度那一項。[開案書 §11](plans/render-arch/fx-tone.md)
- **光影差距的結論（12-04）**：中央 3D 比 2D 亮約 16、彩度低約 0.1，近白反而比 2D 少；不是哪一類特效的問題。00020 對照板上差距在地面偏黃偏亮偏平、技能光沒染到地面。[對照板](plans/render-arch/look/r12/board_fxtone_center.jpg)
- **12-05 量過**：材質沒有 2K（單位圖集 512，只有桌機陰影圖 2048）。最重回放內顯 45 秒約 86～90 FPS，有 100 ms 以上的單幀頓挫；量測窗內貼圖首次上傳 92～103 次是嫌疑，未證實。
- **`main`**：本機 `main` 比遠端多 49 個沒推的 commit（12-01 後的音訊、UI、戰鬥邏輯修正與打光回退），遠端多 1 個（README，揀過去的 `703d9d77`，內容同本機 `9ec47233`）。下次推前先和遠端合一次並跑完整檢查；推上去會換掉線上 Pages 版。
- **12-05 外部整頓**（[說明](plans/cleanup-rationale-2026-12-05.md)，主席已審）：未提交的實驗存成 `exp/r3d-direct`、`exp/r3d-floor`、`exp/r3d-nostencil`，相關工作樹已拆；`_wt_r3d_upload`、`_wt_r3d_seams` 也已刪。拿掉 hook 的 `requireRenderSpec` 硬擋（它誤擋非渲染派工；座標協議的要求仍在 `CLAUDE.md` 與 `AGENTS.md`），`DocDrift` 排除 `docs/archive/`、拿掉方框檔頭名稱檢查。
- **工具遺失**：12-04 量測用的 `board6.mjs`、`split.py`、`unitstat2.py`、`aces.py` 原本在已拆的工作樹 `tools/ui-e2e/out/`，沒有副本；下週只補最小夠用的並排與頓挫取證（同回放 2D／3D 並排、單幀時間），不重建拆解式量測框架；`board6` 有載入競態，借用前要先修。
- **額度**：12-06 週額度已重設（週 0%、Fable 0%）。

## 2. 等使用者回答

- [場景設計計畫](plans/render-arch/scene-design.md) 同不同意；地圖生成選 G0 不改、G1 障礙物成組（建議）、或 G1 加 G2 地貌原型（[§5](plans/render-arch/scene-design.md#5-要使用者決定的改不改地圖生成動玩法)）；時間不夠時技能光和島緣佈景誰先。
- 00020 手機看完的回饋（保色相當時開著；開關肉眼幾乎看不出差別）。
- PLAY 類 MOBA 手感：實玩後列出最影響手感的 3～5 個痛點（[待辦](TODO.md#play-手感線12-05-外部整頓提出)）。
- 沙漠岩柱影子：12-03 同意先不加，等手機測完再談。
- [行為樹編輯器 G5](plans/optimization-2026-11.md#g5-行為編輯器)：手動模式要不要復原按鈕、突進落點算不算瞬移。
- 「三方會談」要不要同步進本 repo 的 `CLAUDE.md`／`AGENTS.md` 名冊副本（合約總管 12-04 來訊）。

### 尚未回饋的實機確認

- 新渲染器最後一趟：iPhone 冷啟動、換場、長跑、最重回放與戰鬥畫面。[細節](TODO.md#新渲染器)
- 現行版 PLAY：桌機滑鼠、手機觸控、瞄準、技能取消與直橫版面。[細節](TODO.md#play-與介面)
- 現行版打光與特效：手機發熱、切回 App、暗底單位和大型技能。[細節](TODO.md#舊版打光與特效)
- 其他手感：音效、速度線、導播換鏡與棋盤貼圖。[細節](TODO.md#其他回饋)

## 3. 常用指令

```bash
npm run dev                  # http://localhost:3000/?r3d=1 看 3D
npm run lint && npm test && npm run build
node tools/ui-e2e/runtime-smoke.mjs --query=r3d=1
npm run r3d:shots            # 五地形截圖檢查
npm run r3d:fxtone-check     # 保色相開關對照（P1 彩度項會紅，見上）
```
