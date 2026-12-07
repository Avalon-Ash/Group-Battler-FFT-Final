# session-015：A 線 drape-hexclip（S1），被指揮叫停（2026-11-29 19:30）

指揮通知：iPhone 14 Pro 實測 FPS 常態 < 24、會崩潰重載，手機效能排到 A 線最前；S1 停在乾淨的點。

## 狀態
- 分支 `perf/drape-hexclip`（從 main `58ba4fdd`），**未合併 main `44468ce3`、未推**。
  - `d7760f35`：S1 程式（`GroundDrape.blitTile` 唯一判斷；`begin` 每幀讀一次 `isMemoryConstrainedDevice` 存 `touch`；`DrapeHexMask.clipDrapeHex`）、RenderSpec §9、兩個測試、ADR 0035（**提議**）、DECISIONS 索引。
  - `5fc56433`：lit-cost `drape_hexclip_all` 修 S2 之後的 null ctx、S1 之後丟錯；新 `drape_hexlayers`（S1 之後強制觸控分支，同次對照）。這個 commit 在 main 上也能用。
- `git status tools/ui-e2e/baseline` 乾淨，**沒有重錄**；所以這個分支上打光那組 `battle_frozen` 是紅的（0.020 > 0.01），`perf:guard` 會在那一步失敗。
- 沒寫 WORKLOG EI、沒改 HANDOFF、沒補開案書 §7。HANDOFF 的「下一個節號」照指揮：收尾時寫 EK（EI 留給這包）。

## 結論：S1 不收（省量未達 §5.4）
`node tools/ui-e2e/lit-cost.mjs --paired --repeat 2 --only direct,direct_no_drape,full_no_drape,terrain_no_drape,<對照兩列> --tag <tag>`，外包 `with-heavy.mjs --who=A`；RTX 4070、2560×1440；逐視窗算法 `tools/ui-e2e/out/s1/perwin.mjs`（夾頁差）。改前 main a、b；改後 after a、b（58ba4fdd＋S1，合 main 之前）。

| 數 | main a | main b | after a | after b |
| :-- | --: | --: | --: | --: |
| `full` 頁三視窗平均（視窗 3） | 7.63（9.87） | 7.58（9.82） | 6.69（8.67） | 6.68（8.62） |
| `direct` 頁三視窗平均（視窗 3） | 5.56（6.99） | 5.81（7.50） | 4.89（5.90） | 4.82（5.73） |
| 鋪設成本 打光（−paired `full_no_drape`） | 2.72 | 2.90 | 1.87 | 1.85 |
| 鋪設成本 不打光（paired `direct` − `direct_no_drape`） | 1.46 | 1.87 | 0.83 | 0.83 |
| 同次對照：舊做法多花（打光／不打光） | hexclip 0.78／0.48 | 0.91／0.88 | hexlayers 0.85／1.11 | 0.90／1.09 |

改前改後差：`full` 平均 −0.89～−0.95、視窗 3 −1.15～−1.25；`direct` 平均 −0.67～−0.99、視窗 3 −1.09～−1.77。門檻平均 1 ms、視窗 3 2 ms：**視窗 3 每種算法都不到，平均差一點**。原因：S2 之後遮罩那一趟已不讀三色層，省下的只剩世界那一趟（開案書估的 0.88～1.38 含兩趟）。`full − direct` 不變（1.80／1.86 對 2.07／1.76）。

## 畫面（通過，只有六角邊）
- 保真 curr 對 curr（main 與分支同一小時）：Canvas 2D 與打光兩組都只有 `battle_frozen` 變（差 > 8：1684／1384 px，最大 62／67，thick 0），五張地形 0 差。差異圖 `tools/ui-e2e/out/s1/diff-fid/`、`diff-fidlit/battle_frozen_curr_diff.png`。Canvas 2D 那組仍在門檻內（battle_frozen 0.019 ≤ 0.8），打光那組紅。
- `lit-shots --walk 60`：每張差 > 8 的 0～0.24%，最大 109，thick 0（`pxdiff.py`：5×5 侵蝕後留下的像素數），差異圖 `tools/ui-e2e/out/s1/diff-shots/`，看過是六角邊。

## 驗過的
- `npm run lint`、`npm test`（191 檔 1754 項）在 `d7760f35` 的程式上過（commit 前）；AdrIndex／DocDrift／HarnessContract 加 ADR 後過。
- 沒跑：build（進入點位元組）、knip、runtime-smoke、`perf:guard`（已知紅）、`windows.e2e.mjs --only=play`、`replay_magma20`（指揮順手項，沒空跑）。

## 要接回時
1. 先決定收不收：照 §5.4 不收；若改成「只看一幀總時間，約 0.9 ms 也收」，要指揮或使用者改驗收，不是這邊改。
2. 收的話：`git merge main`、照 `rebaseline-fidelity` 刪兩組的 `battle_frozen.png` 重錄（record 只補缺的，battle_frozen 每次都重寫），重錄獨立 commit，訊息附 `out/s1/diff-*` 路徑；ADR 0035 改「採用」；寫 WORKLOG EI、HANDOFF O 第 1 點、開案書 §7；跑完整閘門。
3. 不收的話：ADR 0035 留在分支即可（它是提議，main 上沒有）。編號可能被別的 ADR 先用掉，要改號。
