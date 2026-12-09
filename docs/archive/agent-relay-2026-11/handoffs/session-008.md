# 交接 session-008（2026-11-28 13:07，主席 Fable 5.2）

> 使用者說「換班」。這一輪的工作已經全部做完並上線，沒有做到一半的東西。session-007 已作廢（檔頭有註記），以本檔為準。

## 目標

使用者 2026-11-27～28 的要求：戰場畫面「亂而平」，要變好看；拿 Cinderwatch 當標準；「0001 改！抓眼睛最重要」「你全權處理弄好你滿意就回主線部署／我睡醒看」。

交付的東西：WebGL2 打光與後製通道（ADR 0029 取代 0001），合併進 `main` 並部署到 GitHub Pages。**已交付。**

下一棒的目標：等使用者實機看過的回饋，再決定 `docs/HANDOFF.md` §2 O 段哪一項先做。

## 已完成項目與 Commit Hash

`main` ＝ `origin/main` ＝ `9c66bca5`。Pages 部署 run 46062101624 的 build、deploy 都成功。線上：https://avalon-ash.github.io/Group-Battler-FFT-Final/

| Commit | 內容 |
| :-- | :-- |
| `3f1ab0d8` | 階段 A：ADR 0029 採用、0001 標已取代，合約同步 |
| `e5f994f3` | 階段 B：Canvas 2D 壓暗試作全部還原 |
| `96b18612`、`be220bcd`、`87e3cf54` | 階段 C、D：世界畫進離屏畫布、打光與後製、遮罩與投影 |
| `bdce4bf7`、`115f0153`、`396479ce` | 階段 E：量測與第一次盲評 |
| `1e6406ce` | 烘焙打光預設 `--lighting` revert（64 px 下看不出差別） |
| `fcc6866a` | 階段 F：外觀調整、桌機預設開、觸控預設關、跑不動自動關 |
| `91743ac7` | 量測工具對應打光預設開；刪離線原型 |
| `9f5b222a` | 收尾文件（WORKLOG §2 DQ、HANDOFF、ADR 0029、開案書階段 F） |
| `9c66bca5` | 合併 `exp/visual-lighting` 進 `main`（已 push） |

- 合併前後的閘門：lint、`npm test` 1704 項、build（進入點 257,423／257,500 位元組）、knip、`perf:guard`（關閉打光時保真六張和原本逐位數相同）、`runtime-smoke`（預設與 `lit=0`）、`e2e:ui` 352 項、`e2e:play`、`perf:lit`。
- 盲評（兩位 Sonnet `reviewer`，匿名對照板，取低分）：打光關 3.5、開 5.2。
- 本機分支 `exp/visual-lighting` 已刪；預覽伺服器已關。
- 記憶新增 `visuals-over-rules`（畫面優先於規則，擋住就提案改 ADR）。
- 完整紀錄：`docs/WORKLOG.md` §2 DQ、`docs/plans/lighting-pass.md` §7（含階段 F 與盲評表）。

## 精確中斷點

沒有中斷的工作。工作樹在 `main`，乾淨，只有 `.agent/` 未追蹤（交接檔，本來就不進版控）。

13:20 使用者：「launch.json 和 _wt_visual_f0 都刪」。

- `.claude/launch.json` 已刪。
- `C:\Git\_wt_visual_f0` 內容已全部刪掉（刪之前確認過：兩個本機分支的提交都在主資料夾的物件庫裡，`node_modules` 是實體資料夾不是 junction）。**剩一個空資料夾刪不掉**：這一輪派 Codex 時留下的 broker 還把它當工作目錄（`node.exe` PID 8988，`app-server-broker.mjs … --cwd C:/Git/_wt_visual_f0`，子行程 `bash.exe` PID 31484 跑 `codex app-server`，11-27 22:51 啟動）。結束行程的指令被自動模式擋下，沒有繞過。使用者自己結束那個行程或重開機後，空資料夾就能刪。

等使用者的事：

1. **實機回饋**（`docs/HANDOFF.md` §3 第一項）：桌機直接開就是打光版，`?lit=0` 對照；iPhone 預設關，`?lit=1&perf` 看幀數、發熱、分頁會不會被回收。
2. **手機要不要預設開**（HANDOFF §2 O-1）：等上面的 iPhone 數字。
3. `C:\Git\_wt_visual_f0` 的空資料夾（見上）。

沒驗證的（已寫進 HANDOFF §2 O-6、§3）：iPhone 實機、WebKit 的 WebGL2 與 `EXT_color_buffer_float`、context 遺失與還原、長時間遊玩、PLAY 模式手感、239 Hz 下的每幀毫秒數。最後一次可讀性調整（單位保底受光、環境光調高）沒有再送盲評。4070 上特效很密、幀率持續低於 45 時，打光會在戰鬥中自動關掉，沒有實際長時間跑過。

額度：Codex 11-28 00:46 已重設，HANDOFF §1 的規則恢復適用（本專案不用 Codex）。派工前照 `quota` skill 重查，不要沿用這一輪的數字。

## 已驗證的死路清單

| 做法 | 結果 | 證據 |
| :-- | :-- | :-- |
| 只調 Blender 烘焙打光（輪廓光、遮蔽、暖冷色帶） | 64 px 下兩位評審分不出來 | `bac6c919` → `1e6406ce`；`docs/plans/visual-experiment/` B0、B1 |
| 在 Canvas 2D 裡壓暗環境、降彩、六角暖色光池 | 做不出衰減與投影；使用者：夜景太暗，和 Cinderwatch 差很多 | `4454108b`～`315a17e0`，`e5f994f3` 還原；數值在 `visual-experiment.md` §9～§12 |
| Canvas 2D 壓暗和打光通道一起開 | 疊加後太暗 | 階段 B |
| 點光高度 35（原型的值） | 太斜，地上沒有光池、樹反而被打亮 | 改成 `UNIT_LIGHT.HEIGHT` 95 |
| `EMISSIVE_GAIN` 1.8、泛光門檻低 | 60 幀連續畫面裡大型特效變白塊 | `npm run perf:lit -- --walk 60`；現值 1.2、門檻 1.25、強度 0.4 |
| 沙漠沿用共用的月光與環境光 | 沙變粉紫 | `LIGHTING.BIOME.DESERT` 覆寫 |
| 無頭 Edge 不加 `--force_high_performance_gpu` 量 FPS 或跑 e2e | 選到 AMD 內顯，打光讓 33 FPS 掉到 17，`e2e:ui` 14 項逾時 | `tools/ui-e2e/out/lit-state-noflags.mjs`；`windows.e2e.mjs` 已加旗標 |
| 閘門（vite）跑的時候改原始碼或 `git stash` | HMR 讓那次結果不可信（e2e 出現 Invalid hook call） | 重跑才過 |
| 同時派兩個 Codex 任務 | shell 指令不回來，整包失敗 | F0 第一次派工；單獨重派成功 |
| 用 Bash heredoc 寫含反斜線或 `\n` 的腳本 | 反斜線被吃掉，JSON 與正規式壞掉 | 改用 Write 工具，或 `chr(10)`／`String.fromCharCode` |
| 手改 `tests/constants-snapshot.json` 的 LIGHTING 區塊 | 容易漏；`ConstantsBarrel` 測試失敗 | `tools/ui-e2e/out/sync-lighting-snapshot.mjs`（未進版控） |
| 刪工具檔後文件裡還留路徑 | `DocDrift`、`AdrIndex` 失敗 | 改成寫 commit 編號 |
| 排程任務跑在另一個工作階段 | 使用者以為沒在跑 | 之後排程要先跟使用者說結果會出現在哪裡 |

還沒試、不算死路：烘法線圖給打光用（HANDOFF §2 O-2）、影子用精靈的形狀、手機降成本後預設開。

## 給下一棒的唯一啟動指令

```
讀 .agent/handoffs/session-008.md 與 docs/HANDOFF.md 的 §2 O、§3。打光已經在 main 並上線，沒有未完成的工作。先問使用者桌機與 iPhone（?lit=1&perf）看打光的回饋；C:\Git\_wt_visual_f0 若還在（空資料夾，被 Codex broker 佔住），確認沒有行程指向它之後刪掉。拿到回饋後，照回饋從 HANDOFF §2 O 挑一項開工；沒有回饋之前不動渲染程式。再動首屏程式前先騰進入點空間（只剩 77 位元組）。
```
