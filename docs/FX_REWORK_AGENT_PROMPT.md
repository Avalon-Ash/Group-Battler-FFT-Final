# 特效重做第 1 包：貼地特效不再每幀整套重做

先讀 `AGENTS.md`，再讀 `docs/plans/effects-rework.md`、`docs/plans/phone-perf.md` §13、`engine/renderers/RenderSpec.ts` §2／§9／§15、ADR 0038、0039、0078、0079、0083、0084。

## 為什麼
使用者 2026-12-26：「我認為該重構就重構 過時的技術不應該死抓不放」「確定就開始重做」。目標是桌機 240 FPS、手機變快，畫面不能變差。
一幀最多 3645 片特效，80% 是貼地的，主程式每幀整套記錄、排序、上傳：
- 危害區 1240、格子標示 535、投射物 14：模擬每秒只走 60 步，沒走步的幀（200 FPS 以上時約七成）內容完全一樣，照樣重做。
- 鋪設 1123（法陣、震波、施法預警）：`BridgeDrape` 把每個成員的每一片，對每個蓋到的格各複製一份、再裁成六角。

## 要達成的
**G1　沒變的不重做。** 模擬沒走步、而且影響它們的東西都沒變時，危害區、格子標示（`OVERLAY`、`TILE_OVERLAY`）、投射物不重新記錄、不重新排序、不重新上傳，直接沿用。
**G2　鋪設的主程式成本只跟成員自己的片數有關，不乘上格數。** 「哪一片 × 哪一格」的展開交給顯示卡。
**G3　畫面不變。** 每一格上誰蓋誰照 `RenderSpec` §2 現在的層序。位置、裁切、顏色、混合、和單位與地形的遮擋都要和現在一樣；六角邊緣的反鋸齒可以差一點點。

## 已經問過顧問、研究過的線索（可以換做法，換了要寫理由）
- G1 可以把橋拆成兩份各自的紀錄、幾何與材質：一份只在需要時重建，一份每幀重建。資料格式與著色器都沿用。
- G2 可以一個實例只帶「第幾片、第幾格」，畫那一格的六角頂面，UV 從那一片的平行四邊形反算；成員的片每幀寫（幾十片），覆蓋清單在成員或格子變了才重算。
- 懸空平面（詠唱環，`planeZ` 有值）不逐格，要另外走，別混進 G2。
- 不要把 painter 的數學搬進著色器：兩份公式會走樣。painter 照舊跑。
- 不要換成 WebGPU，不要引入新套件。
- 特效粒子（VFX）、奧義命中光爆、狀態、棋座留在每幀那一份，這一包不動它們的畫法。
- 本機有一個試作分支 `origin/exp/fx-split`（`git show origin/exp/fx-split -- <檔>`），裡面有兩段可以參考：來源圖延後釋放怎麼跨幀（`vfxPartStore.flushReleased(count)`、`pendingReleases`），以及單位位移由顯示卡補。

## 一定要處理的坑
1. **沿用的失效條件**要列全，寧可多重做也不能留舊畫面：戰鬥時間或 tick、不在跑（暫停、編輯、佈陣）、游標格、選取與高亮、PLAY 瞄準與指令、拖曳預覽、轉場、地圖換代或編輯、品質階層、單位所在格、鏡頭縮放（裁切外擴量跟著它）、context 還原。先查清楚每一種資料來源再決定鍵，不要憑印象。
2. 沿用的那份會跨幀引用來源圖。零件圖被淘汰時畫面還在用，就不能釋放；別的幀的 `flushReleased` 也不能放掉它。
3. 事件光的候選由記錄過程順便收集：沿用的幀，那些光不能消失，也不能重複加。
4. 特效著色器除了顏色還輸出 `lightRemaining`（加法疊光）與 FX_WEIGHT 變體，後製在讀；新的繪製路徑要一樣輸出，附件的接上與拆下（`AdditiveOverlap`）要涵蓋全部特效繪製。
5. 一片縮到零面積時反算 UV 會除以零；UV 超出那一片的範圍不能畫出來。
6. `z < 0`（崩塌中）的格現在跳過，照舊。格高含漂浮起伏，每幀會變。
7. 著色器暖機（`engine/render3d/loading`、`BridgeLayer.createWarmup`）要涵蓋新的程式，否則 `r3d:load-check` 會紅。
8. 每幀不配置新物件；three 的實例資料經 `uploadIfChanged`。
9. `BridgeCapture` 的 `hazardMode` CHECK、`window.__R3D__.info().bridge` 的統計、`tools/ui-e2e/runtime-smoke.mjs` 讀的欄位要維持意義正確。

## 範圍
可改：`engine/render3d/**`（不含 `fx/eteru-ults`）、`engine/renderers/bridge/**`、`engine/renderers/GroundDrape.ts`、`engine/renderers/RenderPipeline.ts`、`engine/renderers/vfxparts/VFXPartStore.ts`、`constants/render3d.ts`、相關測試。
`RenderSpec.ts` 只准補「誰負責畫」的說明，不准改座標與層序規則。
不可改：模擬（`engine/systems`、`engine/core`）、`UICommand`、回放、各 painter 畫出來的樣子、畫面基準（`tools/ui-e2e/baseline/**`）、`docs/HANDOFF.md`、`docs/TODO.md`、ADR、`CLAUDE.md`、`AGENTS.md`、`.claude/**`、`.codex/**`。
不放寬任何測試門檻；測試因為行為真的改變才改，改了寫理由。取代掉的舊程式碼當包刪掉，不留兩條路。

## 驗收（你跑）
- `npx tsc --noEmit` 退出碼 0。
- 新測試，至少涵蓋：
  - G1：同一 tick 連兩幀，第二幀不重建、不送資料；上面每一個失效條件各一項，變了就重建；沿用的幀事件光候選和重建的一樣。
  - G2：用亂數的成員（旋轉、縮放、不同混合、零面積）乘上不同高度的格，新路徑畫的範圍、UV、顏色、混合，和「平行四邊形裁成那一格六角」的正確答案一致；主程式每幀寫的筆數不隨格數成長。
  - 來源圖被淘汰時，還在畫面上的不釋放，換掉之後才釋放，各一次。
- 跑相關的測試檔（`Bridge*`、`Render3D*`、`Drape*`、`LoadRelease*`、`VFXParts`、`CoordinateProtocol`、`MagicNumberBudget`、`HarnessContract` 等）全過。

**現在這台機器輪到別的專案量測：不要跑整套 `npm test`、不要 `npm run build`、不要開瀏覽器或 dev server。** 整套測試、實跑、逐像素比對、看畫面由派你的人做。

## 守則
- 中途不要詢問。做不了就寫「未驗」並繼續；缺檔、指令不能跑、和現有約定衝突，寫進報告的「阻礙」。
- 你可以指出這份的做法不合理並改用更好的；目標 G1～G3 與「一定要處理的坑」不能少。
- git 一律 `git -c safe.directory=C:/Git/_wt_fxrework …`，沙盒不能 commit，留 diff 就好。不合併、不 push、不刪資料夾、不跑 npm 安裝。只結束自己啟動的行程。
- 檔案保持原行尾（多數是 CRLF），新檔用 LF。改到的檔同步更新方框檔頭。

## 回報
寫到標準輸出，繁體中文、簡短：
1. 完成與未完成（G1、G2、G3 與九個坑逐條）。
2. 改了哪些檔、各為什麼改。
3. 交件前站在想駁回這份 diff 的資深工程師角度自審一次：找到什麼、改了什麼。
4. 每個檢查的指令與退出碼，標「實跑／靜態／備妥未跑／未驗證」。
5. 阻礙，和主代理看畫面時該特別看哪裡。
