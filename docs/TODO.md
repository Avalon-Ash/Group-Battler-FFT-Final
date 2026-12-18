# 待辦

這裡放做法已定、還在排隊的事。做完就刪。需要使用者回答的事見 [交接](HANDOFF.md)。

## 公開試玩線（12-18 開，分支 `feat/playtest-ready`）

依據 [體檢報告](plans/playtest-audit-2026-12-18.md)，F 編號在報告 §4。派工照全域 `dispatch`（12-18 查：Claude 週剩 22%、Gemini 6.8%、Codex 41%，派前重查）；派給 Codex 或 agy 的，要把專科 skill 的相關段落抄進交辦。共用同一組 UI 檔，所以一包接一包，不並行。

| 包 | 做什麼 | 誰做 | 專科 skill | 驗收 | 開始條件 |
| :-- | :-- | :-- | :-- | :-- | :-- |
| P1 | F2 主角倒下就結束瞄準、解除慢動作 | 主席（幾行，寫交辦比做還久） | `recovery` | 先紅後綠的測試；手機尺寸實跑，倒下後提示消失、倍率 1 | 可開始 |
| P2 | F4 PLAY 中能回主畫面、能開音量與畫面設定 | 主席或 Sonnet 子代理 | `recovery` | 兩下以內；離開要再確認一次；桌機與手機 e2e；初始包不超預算 | P1 後 |
| P3 | F7 遊戲內署名、網頁標題與描述、favicon | Sonnet 子代理 | `audio`、`shipping` | 六首 CC-BY 的曲名、作者、授權、連結都看得到；主控台 0 個 404 | P2 後（同一個選單） |
| P4 | F1 PLAY 戰鬥節奏 | 主席 | `encounters` | 時長中位 ≥ 22 秒；主動打比不動多 ≥ 15 個百分點；`balance:fingerprint` 180 局不變 | 使用者選血量 |
| P5 | F5 主畫面入口、開發者字樣 | 主席 | `vertical-slice` | 照裁決；入口改了，工具腳本與 e2e 一起改 | 使用者裁決 |
| P6 | F3 第一場的操作提示（桌機、手機各一套說法） | Codex 6.3 Astra 定調整包，不及格改 Fable 走 API 審、主席做 | `onboarding` | 第一次 5 秒內看得到移動、攻擊、放招；做過就收；第二場不出現；不擋點擊 | P4 後 |
| P7 | F6 結算：被誰的哪一招打倒、傷害、存活時間 | Sonnet 子代理 | `feedback` | 數字和戰鬥記錄一致；勝、敗、主角沒死三種都對；指紋不變 | P6 後 |
| P8 | 照報告 §2 同一條路重跑，逐項標修好沒 | 主席跑，Codex 6.3 Astra 看圖（它做過 P6 的圖改由 Fable API 看） | `audit`、`playtesting` | 報告補一節；lint、test、build、兩種 `runtime-smoke` 過 | P7 後 |

F8（重打同一場）先不做，等試玩的人真的要。

## 下一條線：美術輪（12-10 使用者排序）

| 做什麼 | 做法 | 開始條件 |
| :-- | :-- | :-- |
| 美術輪：熔岩、沙漠、森林疊白（12-11～12 三班） | 剩熔池分支在 `C:\Git\_wt_lava-top`（沙漠舊分支 12-15 已刪）。12-12 第四班：森林第四版已合併（`197eb1fc`）；合併後小單 12-15 查完（結論在 [封存交接 12-16](archive/HANDOFF-2026-12-16.md) §2；飄落花瓣與疊光同畫序、8-bit 與隱式 resolve 路徑仍是舊疊白，都不動）。熔池 v9（`feat/melt-v2` `dcb202e9`）：四件程式項與測試已補、開熔池的影／光比 0.651→0.519（選址改動順帶，不穩），但 Gemini 單張評審沒比 v6 好（主從退、池上格線被吃），沒跑第二位評審與 Fable 終審；使用者 12-13 定先放著不合併（預設關、分支留著）。沙漠 v7 已合併（12-14，`6bbc5367`）；2.5D 對齊版的沙漠岩柱色不跟（使用者 12-15：換色後偏白、明暗變平，先維持現況）。最新方向看 clone `tools/ui-e2e/out/melt-v7/FABLE_REVIEW.txt`（熔池外觀退回 v6、主從從池外下手）。盲評量尺：每位評審三次取中位已採用（板內雜訊壓下來了），同圖跨板仍差很多，之後一律每張圖單獨評。熔池再動時的方向：**熔池** `feat/melt-v2`：選址已做（`MeltPoolLayout`，池跟地圖走）；外觀要岸殼比地面暗、拿掉每格暗框 `GRID_SHADE`、池內浮殼＋亮縫、色相避開紅色警告格；障礙變動不能重抽池位。竹林古道參考（`C:\Git\_art_study\bamboo-lane-unity.md` §3）還沒做。走 `art-round`，盲評過才進。 | 熔池：使用者說要再動時。 |
| 用 `game-feel`、`realtime-rendering` skill | _art_study 分析線 12-13 交來（使用者核可的計畫），12-13 起已是全域 skill（用 Skill 工具載入；草稿 12-15 已刪）。`game-feel`：打擊停頓、創傷值震動、與幀率無關的鏡頭平滑、緩動、擠壓伸展、指令排隊，數字標出處等級；查證報告 `C:\Git\_art_study\skills\_research\game-feel.md` §14 是本專案現況（`CameraSystem` trauma² 雙正弦、沒有 hitstop 只有 `timeScale` 混合、`partAnimEase` 三曲線、`CommandQueue`），沒有建議改法。`realtime-rendering`：看 `references/post-color-aa.md`（兩套後製庫色調映射規則相反、composer MSAA、描邊四種做法，`UnitOutline.ts` 是第四種）與 `references/perf-geometry.md`。版本事實：postprocessing 6.39.6 只支援 three < 0.188，升 three 前先查；它沒有 GTAO、SSR、N8AO。 | PLAY 手感線開工前讀 `game-feel`；動後製或升 three 前讀 `realtime-rendering`。第二期（12-15 已落地成全域；沒實跑過畫面）：動單位動畫混合、骨架烘貼圖、音效定位前讀 `game-feel` 的 references/animation.md、audio.md；動森林草樹霧、後製前讀 `realtime-rendering` 的 references/world-fx.md、surface-detail.md、post-color-aa.md。 |
| 守衛 hook 去重（_art_study 分析線 12-12 提案） | `tools/hooks/agent-guardrails.mjs` 的破壞性 push、`worktree remove --force`、npm 在 junction 三條，改 import 全域 `~/.claude/hooks/one-way-guard.mjs` 的匯出函式；Codex／雲端讀不到全域檔，找不到時退回 repo 副本或加兩份一致測試。證明：`HarnessContract` 的 push／worktree／npm 例子全過。順帶補缺口：不加 `--force` 的 `git worktree remove` 碰到 junction 也會刪主資料夾套件。參考 `C:\Git\_art_study\ai-work-rules-gap.md` §4、§6。 12-15 Fable 主席看過：全域檔的 `worktreeForceReason` 也沒擋不加 `--force` 的情況，缺口要先在全域檔（合約總管）補；repo 副本是給 Codex／雲端用的，不能直接刪，做法傾向「兩份一致測試」。 | 不急，排隊。 |
| 介面音改用 SFX Kit（使用者 2026-12-18：戰鬥音留舊包） | 只考慮 UI_CLICK、UI_START（UI_HOVER 程式沒在播）。一次一個 cue，試聽頁用遊戲裡的實際 gain 播（`tools/ui-e2e/out/sfx-audition/build.mjs` 要改），使用者聽過說要換才用 `sfx-use` 放進 repo、記素材帳。 | 使用者有空試聽時。 |
| 技能特效改用 Eteru 特效庫 | `https://github.com/SunneV/Eteru-ThreeJS-VFX`（Apache 2.0，three r180；線上展示 `https://sunnev.github.io/Eteru-ThreeJS-VFX/`）：4,800 多個程序產生的特效，可匯出 Three.js 模組（`createEffect()`、`effect.update(秒)`、`dispose()`，用本專案的 `three`），也能匯出貼圖集或 PNG 序列。發布時要附它的 LICENSE 與 NOTICE。合約總管 2026-12-18 轉，使用者核可寫進待辦。先挑一兩個技能匯出試接：three 0.187 能不能跑、第一次播放的頓挫（和「特效零件首次上傳的頓挫」同一類，要預熱）、和 postprocessing 後製的色調映射與泛光配不配、繪製次數閘門（140）、2.5D 版要不要改用匯出的 PNG 序列。前後對照板給使用者看過才採用；可搭 `gamedev-craft-feedback`、`gamedev-craft-visual-readability` | 主席排 |

## 雙管線排程（12-09 使用者決定）

> 使用者 12-09：「預設開3D，3D完成後新的那些植被氛圍群島要在2.5D版重新烘焙也對齊，最後應該要有開關可切」「丙 不作OK」。3D 線已併進 `main`（12-09）。雙管線並存（共用模擬、UI、特效；3D 用畫家橋重用 2D 的繪製指令），不封存 2.5D。每階段做完回報上層主席，合併與 push 由他問使用者。

| 做什麼 | 做法 | 開始條件 |
| :-- | :-- | :-- |
| 階段 4 2.5D 對齊 3D | 五地形完成（12-09）：DISPLAY 面板 `3D LOOK`（`align25`，只對 2.5D、12-09 起預設開、`?align25=0` 看舊外觀、要重載）；色表底色、夜空與小浮島、紅格、側面與頂緣、障礙物與地被經圖集濾鏡換色（形狀、密度、位置照舊），參數 `data/terrain/align25.ts`。板 `plans/render-arch/look/r14/board_stage4_<地形>.jpg`、連拍 `board_stage4_seq_{forest,void}.jpg`。熔岩頂面已補（12-11 合併，`0d2ac3b9`）；沙漠邊緣裝飾、側面砌石與島底鐘形不做（使用者 12-11）。 | 已合併並部署（12-09，`3015fd3c`）；預設開（`4d7f4ae6`，保真基準已重錄）；使用者 12-15 實機五地形看過。 |
| 熔池（熔岩液面） | 預設關、`?melt=1` 開。v9（分支 `feat/melt-v2` `dcb202e9`）使用者 12-13 定先放著不合併；見最上表。 | 美術輪（見最上表）。 |
| 2.5D 對齊版的後續 | 舊外觀開關（`?align25=0`）永久保留（使用者 12-10）；保真基準只涵蓋新外觀，動 2.5D 地形或色表的包要另跑 `runtime-smoke --query=align25=0` 看舊外觀沒壞；`r3d:palette` 障礙物色取樣偏移已修（12-10，相減遮罩，開案書 §15）；森林地面橘褐已修（12-10，頂面色改取地被開著的一趟）；取色跳動已查清（12-16：地圖亂數沒固定，12-11 固定後重拍三次最多差 1），所以現在全表重取的差異是換了地圖加上 12-10 之後的外觀改動，窄範圍用 `--only`；戰鬥中技能光打在對齊版地面上整片過曝（打光組 `battle_frozen` 右上）。 | 過曝：使用者 12-15 實機看過，可接受，低優先。 |
| 已知待修（3D） | 特效零件首次上傳的頓挫（預載提案：量化種子、零件目錄）。繪製次數閘門（門檻 140，`r3d:bench-gate`）。`r3d:shots` 熔岩、冰原影子邊緣。`r3d:shots` 沙漠頂面亮度 90.9 > 90（12-16 查：固定的那張地圖三次都 90.9，換隨機地圖三次都在門檻內，紅跟抽到的圖有關；門檻沒動）。`r3d:capture-check`。`r3d:fxtone-check` 凍結幀不穩與彩度。液面提案（新繪製與半透明著色器）。 | 主席排：`r3d:shots` 影子邊緣併進美術輪（熔岩紅＝裂紋自發光混進剖面，冰原＝淨影緣寬不足的畫面缺陷）；預載、液面等手機實機證據；繪製次數只當警示（ADR 0052）。 |

仍有效的舊列：

| 做什麼 | 做法 | 開始條件 |
| :-- | :-- | :-- |
| B 畫家橋太吃效能 | A 期間只讀。先判手機成本跟像素面積還是繪製次數走，兩種做法不同：縮透明空白覆畫（Codex）、障礙物集中先畫（Neon，動排序規則，沒手機證據不做）。 | 使用者 12-15 手機長跑沒閃退、順；不必為效能動，再掉幀時才開。 |

## TreeGen 地標（五棵已上 `main`）
- 2.5D 先不加（之後用同一個 GLB 出精靈）。

## 等證據才動

- iPhone 3D 建立失敗（12-10 一次 `init-failed`，退回 2.5D；12-11 重開沒再發生）。再碰到時 DISPLAY 提示下方會有錯誤訊息，截圖後依訊息查。
- 法陣漏塊。固定回放沒重現，不能算修好。再看到時留回放、tick 和截圖，再查裁切。光束與裁切修正見程式 clone 的 `0ec08574`。
- 沙漠與混戰的單位可讀性。第七輪沒有改善。擋路原因是畫家橋的特效不寫深度，單位補畫分不出特效在前或在後。要先讓特效分前後，等於改排序規則，需另開一包。手機上確認看不清楚再開。[第七輪結果](plans/render-arch/look/r7/RESULT.md#補畫為什麼還原)
- 沙漠調暗後，其他四個地形沒有和調暗前逐像素比對，依據是單元測試保證它們的受光色是白色。看到其他地形偏色時再查。
- 主角輪廓的金色比舊版淡（色調映射），披風背面沒有剪影（讀碼看到，沒實驗）。沒看過被樹或石頭擋住、倒下那一刻。等實機畫面。
- 3D 羊沒看過走路和被高地擋住時的剪影。等實機畫面。
- 熔岩場一張早期實戰圖，爆光左邊有直邊。沒做相減，不知道是不是爆光造成，場面沒能重現。等再看到。
- 合批後的偶發。嚴格低縮放、單幀繪製偏高、load-check 停在開場、保真頁當掉與 context 還原後多上傳，等重現再查。[封存交接第 2 節](archive/HANDOFF-2026-12-02.md#2-下一步)
- 資料縫後續與舊圖集方案。手機實量主要是像素成本，舊圖集又推高常駐記憶體。等固定回放量到記錄端是瓶頸再評估。[資料縫開案書](plans/render-arch/seams.md)
- M3 液面圖集退役。FIRE 危害區仍經畫家橋取用。等它有替代路徑再量。[封存交接第 2 節](archive/HANDOFF-2026-12-02.md#2-下一步)
- 剪影移除模板。草稿沒審、暫存改動未驗收。先量合批後的實機成本。[外觀積壓 C1](plans/render-arch/visual-backlog.md)
- 影邊閃動、拖曳光偏細、屍體淡出影子和其他外觀缺口。等新對照板或手機連續畫面證明值得修。[外觀積壓](plans/render-arch/visual-backlog.md)
- 額外的手機對照板、iOS 模擬器雲端自動化和轉場讀取進度。等現有工具漏掉證據或實機讀取需要提示。[量測流程](plans/render-arch/MEASUREMENT.md) · [載入流程](plans/render-arch/loading.md)
- 舊版 P3 畫布降解析度、中毒頁讀回、地形烘焙、轉場尖峰和圖集合批。等實機分頁再被回收或找到新瓶頸。轉場先做 profile。[畫布用量](plans/canvas-workset.md) · [烘焙設計](BAKED_RENDERING_DESIGN.md)
- 20 人岩漿掉幀。四輪 A/B 沒找到單一原因。等可重現的操作或場景，再固定回放量。[封存交接 I](archive/HANDOFF-2026-12-02.md#2-下一步)
- 全坦克過早逃跑、雙陣營戰士繞圈、戰士互彈。等實機錄到或回放能重現。[封存交接 G、H](archive/HANDOFF-2026-12-02.md#2-下一步)
- 狀態零件偏小、`BLOOD`／`PHYSICAL` 持續傷害、聖印衝擊圖示。等下一輪美術定標。其他舊版狀態維持已核准版本。[美術輪](../.claude/skills/art-round/SKILL.md)
- 擊殺播報、彈跳或貫穿連線、多段命中和導播漏拍其他奧義。等實機回饋，再決定要不要改。[封存交接 E、F、J](archive/HANDOFF-2026-12-02.md#2-下一步)
- 回放時間軸拖曳。現有跳轉已可用。等實機顯示目前操作不夠。[回放設計 S3](plans/optimization-2026-11.md)
- 回放規則指紋的自動檢查、暫停取消詠唱。等可重現案例再定修法。[PLAY 收尾](plans/play-leftovers.md) · [封存交接 D](archive/HANDOFF-2026-12-02.md#2-下一步)
- PLAY 介面測試 K4 偶發紅。單獨跑 6 次紅 1 次（新渲染器、iPhone 橫向），畫面上沒有可點的敵人，前提不成立。沒修。Inspector 和 K3 先前的紅是測試問題，已在程式 clone 的 `b928369e` 修。iPhone 橫向技能鈕逾時推測同樣是主角倒下造成，沒有直接證實。
- 物理子步長、天降欄位的渲染端收斂、戰鬥測試缺口、開局亂數、介面效能與聲場位置。等相關架構包開工或影響可量化。物理若需改結果，等下一次原本就要重錄指紋的包。[稽核回應](plans/walls-audit-response.md)
- agy 允許清單、npm 安裝攔截、渲染提醒誤判、`touchmove` 和高 DPR 拖曳預覽。等相關派工受阻或能重現，再定修法。[封存交接 0b](archive/HANDOFF-2026-12-02.md#2-下一步)
- 音檔在壞網路下缺聲。有限次重試已上線，等再次缺聲，先分辨下載失敗還是解碼失敗。[音訊紀錄](plans/input-audio.md)

## 實機確認

只剩 [交接 §2](HANDOFF.md#2-等使用者回答) 的「順手看」一條（其餘 12-15 已回覆，見交接「實機紀錄」）（12-11 使用者同意精簡；PLAY 細項搬到 [PLAY 開案書](plans/play-mode.md#實機檢查細項12-11-從待辦搬來)，舊版打光與其他回饋兩節刪除）。

## PLAY 手感線（12-15 開工，開案書 [play-feel](plans/play-feel.md)）

- [ ] 長鏈各包 12-16 已上線；等使用者試玩回饋再開下一包（右鍵下令、左鍵拖鏡頭順不順，3D 手機點不點得到）。

## 低優先技術債（不擋主線）

- [ ] **虛空格線偏弱**（地板材質 12-10）：上線版亮度差只有 8.6（森林 32.5），格線和頂面靠色相分、亮度相近；`r3d:floor-readability` 只量亮度。要嘛提格線亮度（試過格線色與自發光，亮度差只動到 10.9，要改的可能是頂面或倒角），要嘛量尺加色相差。開案書 [floor-material §11.2](plans/floor-material.md)。

- [ ] **行為樹編輯器 G5 手動模式加復原按鈕、突進落點算瞬移**（使用者 12-08 答「要」「算瞬移」；[G5](plans/optimization-2026-11.md#g5-行為編輯器)，開始條件：G5 開工）。
