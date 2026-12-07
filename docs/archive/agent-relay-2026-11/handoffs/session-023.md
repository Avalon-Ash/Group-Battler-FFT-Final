# 交接 session-023（2026-12-03，主席 Opus 5.5；接 session-022）

## 目標
同 session-022「目標」：一路做完，最後一次問使用者部署與 `CLAUDE.md`。合併、push、部署、改 `CLAUDE.md` 都要先問。法陣漏塊沒有重現過，不要寫成修好。Codex 同時最多一個任務，派前重查額度。回覆繁體中文、簡潔。
本棒只做「沙漠影子、戰鬥中單位可讀性」。這一包**還沒做完**。最多兩輪盲評，現在是第一輪。過了才 commit；不過就照實寫、不留較差的版本，並寫出擋路的原因。
- 額度（12-03 盲評派出前）：Claude 週剩 15%、5 小時剩 63%，Codex 週剩 93%。

## 已完成項目與 Commit Hash
本棒沒有 commit。`C:/Git/_wt_r3d_seams` 的 HEAD 仍是 `621c417e`。

- 定標與錨點：主資料夾 `docs/plans/render-arch/look/r7/BENCHMARK.md`，看到改後圖之前寫的，不再改。舊錨點在 `look.md` §3，兩條分支都有。
- 找到的原因：
  - 沙漠岩柱走畫家橋，不投影也不受光。看圖判斷它是畫面上最亮的東西，亮度沒量。地形自己的影子 12-02 已加深，這輪沒動。
  - 特效畫在單位之後，半透明疊起來就蓋掉單位。
- 未提交的程式已寫好，`tsc` 過。其他檢查都還沒跑。

## 精確中斷點
1. **第一輪盲評兩位都完成，沒過。** 沒有任務在跑，不用重派。
   - 分數用「新版對舊版」寫。完整報告在 `look/r7/judge_codex.txt`、`look/r7/judge_sonnet.md`。答案檔 `_wt_r3d_seams/tools/ui-e2e/out/insp/key_r7.json`，不進版控。
   - Codex：沙漠兩列影子 3 對 2、主從 4 對 3，單位與可讀性同分。冰原可讀性 3 對 2；森林、熔岩、虛空同分。手機兩列單位 3 對 2、可讀性 3 對 2，**特效完整都是 1 對 3**：金盾被挖出人物形狀，白閃被切出硬邊。`BENCHMARK.md` 寫明特效完整有人給 1 就退回。
   - Sonnet：沙漠兩列影子都是 1 對 3，主從 3 對 2；森林可讀性 3 對 2；手機混戰單位 3 對 2；其餘同分，特效完整全部同分 3。
   - 兩位對沙漠影子的看法相反。Codex 的說法和程式、答案檔一致。Sonnet 為什麼看成相反還沒查，這一票不作廢；取低分沙漠影子也沒過。
   - Codex 另指出新版沙漠影子跨台階時，和地形暗部黏成近黑斑。
   - **第二輪（最後一輪）的方向**：補畫不可切出硬輪廓，要保住盾面和閃光核心的連續，只壓低蓋住臉和上身的白霧峰值；影子跨台階要看得出頂面與側面。再不過就拿掉較差的部分、寫出擋路原因。
   - 先查 Sonnet 的矛盾：放大 `board_desert_r7.jpg` 的 (570,455) 附近，並確認 `read.mjs` 的切換生效。
2. **未提交的變更**（`C:/Git/_wt_r3d_seams`）：
   - 新檔 `engine/render3d/scene/ObstacleShadows.ts`：障礙物的投影替身，只進陰影圖，高度讀 manifest。
   - 改：`constants/render3d.ts`、`Render3D.ts`、`BridgeLayer.ts`、`bridgeShader.ts`、`BiomeLook.ts`、`ShaderWarmup.ts`、`UnitBatches.ts`、`tests/Render3DBiome.test.ts`。
   - 群系表加 `obstacleCast`、`obstacleTint`，只有沙漠有值（1、`0xa89a90`），其他四個是 0 與白色。沒有和 HEAD 逐像素比對過。
   - 單位補畫：`UNVEIL_ALPHA` 0.5，畫在橋和拖曳光之後、剪影之前。會影響五個地形。淡出中的單位（不合批）沒有補畫。
   - 量測開關：`__R3D__.setUnveilVisible`。
3. **未追蹤**：兩個資料夾的 `.agent/`；主資料夾的 `docs/plans/render-arch/look/r7/`（定標、評審說明、三張對照板、Codex 輸出）。
4. 第二輪過了之後要做：
   - 同步 `RenderSpec` §15 與檔頭（障礙物投影替身、障礙物受光色、單位補畫與模板）。補畫會把 UNIT 的模板值加一，要一起寫。`BridgeLayer`、`UnitBatches`、`Render3D`、`BiomeLook` 的檔頭都要看。
   - 補測試：`ObstacleShadows`（cast 0 不畫、位置、容量）和補畫的材質狀態。
   - 看移動中的連續畫面，桌機和手機設定都要。這一棒只看過停住的畫面。
   - 跑 lint、vitest、`r3d:load-check`、`r3d:xray-check`、`r3d:shots`、`perf:guard`（12 個數字不變，門檻不放寬、基準不重錄）；build 和 smoke（hook 要求 `runtime-smoke --query=r3d=1` 與 `ios:sim`）。重量測不要同時跑。
   - 補畫多一次實例化繪製，手機成本沒量。
5. 這一輪沒處理：主角輪廓的金色被色調映射洗淡；披風背面沒有剪影（`createXrayMaterial` 沒設 `side`，預設只畫正面，讀碼看到的，沒實驗）；命中爆光在單位身上會變暗（補畫的代價，Codex 已因此扣分）。
6. 這一包結束後：文件與合約同步（session-021 中斷點 5、6 與補充），再做最後一次整套閘門，最後一次問部署與 `CLAUDE.md`。

## 已驗證的死路清單
- session-017～022 的仍有效。
- 長 heredoc 寫 Python 會解析失敗（再踩一次）：用 Write 工具存檔再跑。
- `SET_BIOME` 這個指令不存在，切地形用 `RANDOMIZE_MAP` 加 `sceneId`、`randomizeScene: false`。`layout` 只認 `FLAT`、`POINTY`。
- `grep -c` 查不到 CRLF，既有檔案多半是 CRLF；腳本改檔要先轉 LF 再比對。
- 補畫單位時深度偏移若帶斜度係數（factor −1），爆光裡會有黑斑點。改成 factor 0、每個像素只補一次後，同一區放大看不到斑點。
- 我的拍圖腳本同一亂數種子重跑，戰況不會一樣（四邊形數不同）。所以只能在同一個停住的畫面上切換新舊，不能分兩次跑來比。
- 盲評的沙漠、其他地形、手機三張板都是修好斑點之後的圖，舊圖已覆蓋。

## 給下一棒的唯一啟動指令
讀本檔與兩份評審報告，照精確中斷點 1 做第二輪（最後一輪），過了再照精確中斷點 4 往下做。

看圖工具：`_wt_r3d_seams/tools/ui-e2e/out/insp/` 的 `read.mjs`（桌機五地形）、`readphone.mjs`（手機設定重放）、`boards.py <標籤> <參考圖>`（做板與答案檔）。
