# 交接 session-017（2026-12-02 深夜，主席 Opus 5.5）

## 目標
使用者 12-02：「讀交接，從換班那條接著一路做完」。中間不請他測手機、不逐步問，做完才一次問部署、一次上手機。四項：法陣漏塊、單位合批、缺的畫面（主角輪廓光、變羊模型、奧義爆光、三個以上陣營的顏色、女性造型）、沙漠影子與戰鬥中單位看不清楚（照 `art-benchmark` 定標與盲評）。換成預設畫面、清舊程式等手機過了再做。部署、合併、push 都要問，分開問。
使用者本輪新指示：**agy 額度緊張，外派先都用 Codex**（同時最多一個 Codex 任務；渲染程式不要兩邊同時改）。

## 已完成項目與 Commit Hash
都在 clone `C:/Git/_wt_r3d_seams`（`feat/r3d-seams`），沒合併、沒 push、沒部署。
- **drape-check 變綠** `0ec08574`：改前三次紅三次，改後四次全過。真正原因是光束淡出到寬度 0，裁切變成一條線（`PartPainter.drawBeam` 加 `BEAM.MIN_HEIGHT_PX`）。另修 `pruneClipPlanes` 把「不必裁」和「這格沒東西」混成同一個 0。
  - 注意：`bench-40-ult` 到 tick 480 為止，prune 走到 0 次。它只有單元測試保護，畫面上的法陣漏塊沒有重現，不能寫成「漏塊修好」。
  - `r3d:drape-clip` 是 GREEN（low_zoom 的 strict 一項印 RED，沒查）。
- **單位合批** `f0432b8e`（**這個 commit 編譯不過，見中斷點**）：四個單元測試、ADR 0043（順便修訂 0037 的著色器位置）、DECISIONS 索引、比對紀錄 `docs/plans/render-arch/diag/unit-batch-compare.md`。
  - 和逐隻畫比：地面、影子、剪影沒有差，單位表面多為 1～2／255 的細點；少數像素較大，記在比對紀錄。
  - 容量長大（容量設 1 實跑）過；顯示卡 context 遺失再還原，前後逐像素相同。

## 精確中斷點
1. **先修**：`engine/renderers/RenderSpec.ts` 第 338 行，我加的「繪製合批」那行字串裡的換行變成了真的換行（寫檔時反斜線 n 被吃掉），所以 tsc 報 TS1002、vitest 兩個檔紅（CoordinateProtocol、WhitepaperDrift）。把第 338、339 行併回一行，結尾用反斜線 n。用 Edit 工具改，不要用 heredoc。
2. **全部閘門沒跑完**：在上面那個壞掉的 commit 上跑了 vitest（紅）、lint（紅），之後主席自己停掉。`dist` 也可能沒建成。修完重跑 `npm run build`，再背景跑 `bash tools/ui-e2e/out/gates.sh`（約 25 分鐘，跑的時候不要改原始碼）。`e2e:ui`、`e2e:ui:r3d` 只該紅既有的 touchmove 一項；perf:guard 的 12 個數字不該變（`PartPainter` 舊管線也會走）。
3. **女性模型做到一半**：
   - 未提交：`tools/assets/blender/export_unit_glb.py`（零件超過 1,300 面就減到 700）；未追蹤：`tools/assets/gltf/build-units.mjs`（打包：只留那個職業播的動作、圖集只留用到的區塊，不縮放，1024² 排成 512²）。`.agent/` 是 agy 探針，不進版控。主資料夾也只有 `.agent/` 未追蹤。
   - 素材在 `C:/Git/_asset_staging/proto3d_skin_export/`：`female/` 十隻匯出成功，`packed/` 是打包結果。男性用 `public/proto3d/units`（有遮蔽頂點色）當輸入，不用 staging 裡的舊 raw（沒有 COLOR_0）。
   - 打包後男性 2.1 MB → 0.7 MB，圖集 512²。圖集記憶體估算：20 隻 × 512² 約 27 MB，現在 10 隻 × 1024² 約 53 MB（只是算的，還沒用帳本實量）。
   - **沒解決**：女性打包後仍約 2.0～2.2 MB（動作資料 bin 約 1 MB、JSON 0.6 MB，男性是 0.4 與 0.2）。懷疑 raw 檔只過一次 resample／dedup，或有沒清掉的 accessor；男性輸入已經過一次 `build-proto-units`。可先把 `female/` 過一次 `build-proto-units --skins` 再打包，比對大小。
   - 紅方女法師辮子減面後 9,123 面（原本 24,351），還沒看過圖。
   - **接進遊戲前要做**：新檔放 `public/assets/units3d/`（不要動試作頁的 `public/proto3d/units`），改 `UNIT_MODEL_DIR`、`UNIT_MODEL_FILES`，改 `tests/UnitModelCatalog.test.ts` 與 `R3D_LOAD.UNIT_MODEL_TRANSIENT_BYTES` 的說明；用 load-check F 與 `ios:sim` 量；看圖。
4. **缺的畫面，其餘沒動手，做法想好了**：
   - 三個以上陣營：在 `UnitMaterial` 著色器換色相（取樣值轉回 sRGB，套 `FACTION_TINT` 的門檻，不另寫數字），合批加一個實例屬性，淡出中逐隻畫的那條路也要有；`unitModels` 的 hueIgnored 跟著改。
   - 奧義爆光：現在畫在 2D 疊層，沒有加法也沒有泛光。改經 `BridgeCapture` 記成加法直立面，`planeY` 取 `imp.y + 半徑`（免得下半截被地面擋掉；先確認 `imp.y` 是不含高度的地面 Y）；新渲染器的 `drawOverlays` 就不再畫它。
   - 主角輪廓：誰要描邊只問 `outlineKindOf`。只有一隻，用一次額外繪製：沿法線在畫面上往外擴的單色網格，模板只畫不是 UNIT 的像素，不要擴充合批。
   - 變羊：現在新渲染器照畫原本的模型。羊是程式生成的簡單幾何（`tools/assets/blender/render_status_art.py` 的 `sheep`，正式版要帶 `--short-legs`），可以直接匯出成 glb；變羊時把 3D 本體藏起來。動手前先截圖確認現況。
5. **沙漠影子、戰鬥中單位可讀性**：沒開始。盲評派 Codex 只讀。
6. 主資料夾 `docs/HANDOFF.md` 的「12-02 換班」那條還沒更新成本檔的現況。

7. **文件分工整理（合約總管工作階段 12-02 傳來，轉述使用者的決定；沒開始）**：第 1～2 點修好之後，挑一個斷點做，主資料夾 `feat/r3d-bridge` 上做，不碰程式。不授權合併或 push。
   - 使用者原話（經轉述）：「待辦是已決定作法排隊中，交接檔案是REPO即時的進度狀態和需要我回答沒答案的。過往紀錄要分兩種，有效的=ADR。無效的就收到另一區不要混再一起」。做法讀 `~/.claude/skills/repo-docs/SKILL.md`。
   - 先查哪些腳本、測試讀 `HANDOFF.md`、`WORKLOG.md` 的檔名或段落；原文整份先放 `docs/archive/` 再改。HANDOFF（約 74 KB）只留現況與未答問題，排隊中的搬 `docs/TODO.md`，有效架構決策進 `docs/adr/`，小決定進 `docs/DECISIONS.md`；舊待辦要查是否已做完，不照抄。`WORKLOG.md` 約 447 KB 一併處理。
   - 確認 `AGENTS.md` 有「幫手不刪工作資料夾；報告與產出寫到派工單指定的 repo 路徑」，且沒寫成「收進線的分支就可拆」（要回 `main` 才拆）。
   - 補 `art-benchmark` 的指引行與 `art-round` 的「定標」關卡（第 5 點開始前先看）。
   - `CLAUDE.md` 的「文件分工」一節和新分工不同；傳話的工作階段不能代替使用者同意改 `CLAUDE.md`，要改先問使用者。
   - 兩個 clone 的 docs 不同步（程式在 `_wt_r3d_seams`，交接在主資料夾），改檔名或搬檔前先想好之後怎麼併。
   - 合約總管第二則（12-02）：全域憲法「Fable 預算」加了三條（已在 `~/.claude/CLAUDE.md`）：每個包的交接點重算額度；其他模型用量落後時間進度約 15 個百分點以上，可拆的包要開成 Sonnet／Opus 線；週重設前約 24 小時檢查，有剩就排有價值的工作。`AGENTS.md` 若有派工副本就同步，沒有就不用。

## 已驗證的死路清單
- 把 drape-check 的 badClip 當成「裁切邊超過 12 條」：紅的來源全部是寬度 0 的光束。
- 「20 隻模型共用同幾張貼圖、合成每陣營一張」：調色盤與臉各職業不同（披風才相同），合不起來；改成每隻只留用到的區塊。
- 合批容量長大時呼叫 `geometry.dispose`：會釋放和原型共用的頂點緩衝，已拿掉。
- 用 heredoc 裡的 python 寫含反斜線 n 的字串：反斜線被吃，這次弄壞 `RenderSpec.ts`。
- 用正規式找第一個 `TIP_RATIO` 插常數：會插進 DROPLET 而不是 BEAM。
- drape-check 跑的時候會即時讀原始碼，期間不要改 `engine/`。

## 給下一棒的唯一啟動指令
讀本檔，到 `C:/Git/_wt_r3d_seams` 先照中斷點 1 修 `RenderSpec.ts` 第 338 行，確認 `npm run lint` 與 `npx vitest run tests` 綠、commit，再照中斷點 2 跑全部閘門，然後依 3～7 一路做完。
