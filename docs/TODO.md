# 待辦

這裡放做法已定、還在排隊的事。做完就刪。需要使用者回答的事見 [交接](HANDOFF.md)。

## PLAY 驗證線

體檢與處理結果在 [體檢報告 §7](plans/playtest-audit-2026-12-18.md)。這個 repo 是引擎，PLAY 只驗證玩家可控的視角，不排教學、結算包裝、入口改版（使用者 12-19）。

目前沒有排隊的項目。

## 下一條線：美術輪（12-10 使用者排序）

| 做什麼 | 做法 | 開始條件 |
| :-- | :-- | :-- |
| 美術輪：熔岩、沙漠、森林疊白（12-11～12 三班） | 剩熔池分支在 `C:\Git\_wt_lava-top`（沙漠舊分支 12-15 已刪）。12-12 第四班：森林第四版已合併（`197eb1fc`）；合併後小單 12-15 查完（結論在 [封存交接 12-16](archive/HANDOFF-2026-12-16.md) §2；飄落花瓣與疊光同畫序、8-bit 與隱式 resolve 路徑仍是舊疊白，都不動）。熔池 v9（`feat/melt-v2` `dcb202e9`）：四件程式項與測試已補、開熔池的影／光比 0.651→0.519（選址改動順帶，不穩），但 Gemini 單張評審沒比 v6 好（主從退、池上格線被吃），沒跑第二位評審與 Fable 終審；使用者 12-13 定先放著不合併（預設關、分支留著）。沙漠 v7 已合併（12-14，`6bbc5367`）；2.5D 對齊版的沙漠岩柱色不跟（使用者 12-15：換色後偏白、明暗變平，先維持現況）。最新方向看 clone `tools/ui-e2e/out/melt-v7/FABLE_REVIEW.txt`（熔池外觀退回 v6、主從從池外下手）。盲評量尺：每位評審三次取中位已採用（板內雜訊壓下來了），同圖跨板仍差很多，之後一律每張圖單獨評。熔池再動時的方向：**熔池** `feat/melt-v2`：選址已做（`MeltPoolLayout`，池跟地圖走）；外觀要岸殼比地面暗、拿掉每格暗框 `GRID_SHADE`、池內浮殼＋亮縫、色相避開紅色警告格；障礙變動不能重抽池位。竹林古道參考（`C:\Git\_art_study\bamboo-lane-unity.md` §3）還沒做。走 `art-round`，盲評過才進。 | 熔池：使用者說要再動時。 |
| 用 `game-feel`、`realtime-rendering` skill | _art_study 分析線 12-13 交來（使用者核可的計畫），12-13 起已是全域 skill（用 Skill 工具載入；草稿 12-15 已刪）。`game-feel`：打擊停頓、創傷值震動、與幀率無關的鏡頭平滑、緩動、擠壓伸展、指令排隊，數字標出處等級；查證報告 `C:\Git\_art_study\skills\_research\game-feel.md` §14 是本專案現況（`CameraSystem` trauma² 雙正弦、沒有 hitstop 只有 `timeScale` 混合、`partAnimEase` 三曲線、`CommandQueue`），沒有建議改法。`realtime-rendering`：看 `references/post-color-aa.md`（兩套後製庫色調映射規則相反、composer MSAA、描邊四種做法，`UnitOutline.ts` 是第四種）與 `references/perf-geometry.md`。版本事實：postprocessing 6.39.6 只支援 three < 0.188，升 three 前先查；它沒有 GTAO、SSR、N8AO。 | PLAY 手感線開工前讀 `game-feel`；動後製或升 three 前讀 `realtime-rendering`。第二期（12-15 已落地成全域；沒實跑過畫面）：動單位動畫混合、骨架烘貼圖、音效定位前讀 `game-feel` 的 references/animation.md、audio.md；動森林草樹霧、後製前讀 `realtime-rendering` 的 references/world-fx.md、surface-detail.md、post-color-aa.md。 |
| 守衛 hook 去重（_art_study 分析線 12-12 提案） | `tools/hooks/agent-guardrails.mjs` 的破壞性 push、`worktree remove --force`、npm 在 junction 三條，改 import 全域 `~/.claude/hooks/one-way-guard.mjs` 的匯出函式；Codex／雲端讀不到全域檔，找不到時退回 repo 副本或加兩份一致測試。證明：`HarnessContract` 的 push／worktree／npm 例子全過。順帶補缺口：不加 `--force` 的 `git worktree remove` 碰到 junction 也會刪主資料夾套件。參考 `C:\Git\_art_study\ai-work-rules-gap.md` §4、§6。 12-15 Fable 主席看過：全域檔的 `worktreeForceReason` 也沒擋不加 `--force` 的情況，缺口要先在全域檔（合約總管）補；repo 副本是給 Codex／雲端用的，不能直接刪，做法傾向「兩份一致測試」。 | 不急，排隊。 |
| 介面音改用 SFX Kit（使用者 2026-12-18：戰鬥音留舊包） | 只考慮 UI_CLICK、UI_START（UI_HOVER 程式沒在播）。一次一個 cue，試聽頁用遊戲裡的實際 gain 播（`tools/ui-e2e/out/sfx-audition/build.mjs` 要改），使用者聽過說要換才用 `sfx-use` 放進 repo、記素材帳。 | 使用者有空試聽時。 |

## 雙管線排程（12-09 使用者決定）

> 使用者 12-09：「預設開3D，3D完成後新的那些植被氛圍群島要在2.5D版重新烘焙也對齊，最後應該要有開關可切」「丙 不作OK」。3D 線已併進 `main`（12-09）。雙管線並存（共用模擬、UI、特效；3D 用畫家橋重用 2D 的繪製指令），不封存 2.5D。每階段做完回報上層主席，合併與 push 由他問使用者。

| 做什麼 | 做法 | 開始條件 |
| :-- | :-- | :-- |
| 階段 4 2.5D 對齊 3D | 五地形完成（12-09）：DISPLAY 面板 `3D LOOK`（`align25`，只對 2.5D、12-09 起預設開、`?align25=0` 看舊外觀、要重載）；色表底色、夜空與小浮島、紅格、側面與頂緣、障礙物與地被經圖集濾鏡換色（形狀、密度、位置照舊），參數 `data/terrain/align25.ts`。板 `plans/render-arch/look/r14/board_stage4_<地形>.jpg`、連拍 `board_stage4_seq_{forest,void}.jpg`。熔岩頂面已補（12-11 合併，`0d2ac3b9`）；沙漠邊緣裝飾、側面砌石與島底鐘形不做（使用者 12-11）。 | 已合併並部署（12-09，`3015fd3c`）；預設開（`4d7f4ae6`，保真基準已重錄）；使用者 12-15 實機五地形看過。 |
| 熔池（熔岩液面） | 預設關、`?melt=1` 開。v9（分支 `feat/melt-v2` `dcb202e9`）使用者 12-13 定先放著不合併；見最上表。 | 美術輪（見最上表）。 |
| 2.5D 對齊版的後續 | 舊外觀開關（`?align25=0`）永久保留（使用者 12-10）；保真基準只涵蓋新外觀，動 2.5D 地形或色表的包要另跑 `runtime-smoke --query=align25=0` 看舊外觀沒壞；森林地面橘褐已修（12-10，頂面色改取地被開著的一趟）；取色跳動已查清（12-16：地圖亂數沒固定，12-11 固定後重拍三次最多差 1），所以現在全表重取的差異是換了地圖加上 12-10 之後的外觀改動，窄範圍用 `--only`；戰鬥中技能光打在對齊版地面上整片過曝（打光組 `battle_frozen` 右上）。 | 過曝：使用者 12-15 實機看過，可接受，低優先。 |
| 已知待修（3D） | 畫家橋的 `BridgeSegment.UNIT_ATTACH` 已是空段，`BridgeFrame` 與 `render3d/bridge/BridgeGeometry` 一起刪。特效零件首次上傳的頓挫（預載提案：量化種子、零件目錄）。繪製次數閘門（門檻 140，`r3d:bench-gate`）。`r3d:shots` 熔岩、冰原影子邊緣。`r3d:shots` 沙漠頂面亮度 90.9 > 90（12-16 查：固定的那張地圖三次都 90.9，換隨機地圖三次都在門檻內，紅跟抽到的圖有關；門檻沒動）。`r3d:capture-check`。`r3d:fxtone-check` 凍結幀不穩與彩度。液面提案（新繪製與半透明著色器）。 | 主席排：`r3d:shots` 影子邊緣併進美術輪（熔岩紅＝裂紋自發光混進剖面，冰原＝淨影緣寬不足的畫面缺陷）；預載、液面等手機實機證據；繪製次數只當警示（ADR 0052）。 |

仍有效的舊列：

| 做什麼 | 做法 | 開始條件 |
| :-- | :-- | :-- |
| B 畫家橋太吃效能 | A 期間只讀。先判手機成本跟像素面積還是繪製次數走，兩種做法不同：縮透明空白覆畫（Codex）、障礙物集中先畫（Neon，動排序規則，沒手機證據不做）。 | 使用者 12-15 手機長跑沒閃退、順；不必為效能動，再掉幀時才開。 |

## 3D 重捏單位（下一包）

- **使用者原話（12-22）**：「整個視覺管線你都能優化 場景 單位 打光都能改 未來還要重新捏單位 地形」「想改都能改 畫面對標的是三十年前的fft 最近有重置版能對標更好」。重製版只當品質標尺，不照抄角色與畫風。
- **現況**：`public/assets/units3d/` 二十個人物（兩隊 × 五職業 × 男女，KayKit 改的）加變羊；載入與受光在 `engine/render3d/scene/units/`。地形與植物已換成高細節，單位是現在畫面裡最粗的一層。
- **先做一個代表職業**，放進真實戰場看，再量產其餘。要在手機尺寸也認得出職業、隊伍。狀態表現在模型本身，不堆圖示。2.5D 精靈不動。
- **探針**（不進版控，從 repo 根目錄跑，換 clone 要連 `tools/ui-e2e/out/eteru/revlib.mjs` 一起複製）：`tools/ui-e2e/out/ult-impact/` 的 `beauty.mjs <名稱> [地形…]`（`FIGHT=3` 開戰、`ZOOM`、`W`、`H`、`R3D=0`）、`five.py` 拼五地形、`fps.mjs` 量內顯每幀（現在約 54 ms）。
- **驗收**：lint（記憶體不足時加 `NODE_OPTIONS=--max-old-space-size=12288`）、test、build、兩種 `runtime-smoke`、`r3d:xray-check`、`r3d:floor-readability -- --scene <地形>` 五個、`r3d:nan-check`、`r3d:load-check`、`perf:guard`。合併前另跑 `GITHUB_REF=refs/heads/main CI=true npx vitest run`；push 後等部署成功、打開網頁看過才算上線。

## 3D 地形與植物（ADR 0063）
- 效能：障礙物與島外的樹在內顯約 9 ms（影子 3 ms）。可試：島外的樹用減面版、不投影；葉卡改索引頂點與半精度（檔案約減半）。手機實機先量。
- 2.5D 要不要跟上新樹與地被，等單位重捏完一起定。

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
- 物理子步長、天降欄位的渲染端收斂、戰鬥測試缺口、開局亂數、介面效能與聲場位置。等相關架構包開工或影響可量化。物理若需改結果，等下一次原本就要重錄指紋的包。[稽核回應](plans/walls-audit-response.md)
- agy 允許清單、npm 安裝攔截、渲染提醒誤判、`touchmove` 和高 DPR 拖曳預覽。等相關派工受阻或能重現，再定修法。[封存交接 0b](archive/HANDOFF-2026-12-02.md#2-下一步)
- 音檔在壞網路下缺聲。有限次重試已上線，等再次缺聲，先分辨下載失敗還是解碼失敗。[音訊紀錄](plans/input-audio.md)

## 實機確認

只剩 [交接 §2](HANDOFF.md#2-等使用者回答) 的「順手看」一條（其餘 12-15 已回覆，見交接「實機紀錄」）（12-11 使用者同意精簡；PLAY 細項搬到 [PLAY 開案書](plans/play-mode.md#實機檢查細項12-11-從待辦搬來)，舊版打光與其他回饋兩節刪除）。
- 即時奧義：手機開 `?perf` 與 `?perf&ults=0` 各打一場，比每幀時間與開場等待；奧義看起來要和畫面一樣順。

## PLAY 手感線（12-15 開工，開案書 [play-feel](plans/play-feel.md)）

- [ ] 長鏈各包 12-16 已上線；等使用者試玩回饋再開下一包（右鍵下令、左鍵拖鏡頭順不順，3D 手機點不點得到）。

## 低優先技術債（不擋主線）

- [ ] **虛空格線偏弱**（地板材質 12-10）：上線版亮度差只有 8.6（森林 32.5），格線和頂面靠色相分、亮度相近；`r3d:floor-readability` 只量亮度。要嘛提格線亮度（試過格線色與自發光，亮度差只動到 10.9，要改的可能是頂面或倒角），要嘛量尺加色相差。開案書 [floor-material §11.2](plans/floor-material.md)。

- [ ] **行為樹編輯器 G5 手動模式加復原按鈕、突進落點算瞬移**（使用者 12-08 答「要」「算瞬移」；[G5](plans/optimization-2026-11.md#g5-行為編輯器)，開始條件：G5 開工）。
- 桌機 20 人、14 種狀態全上的混戰會頂到 192 MB 載入上限，零件庫反覆丟掉重烘（每場約 2,700 次，即時奧義後約多 5～18%；手機沒有）。先查哪些零件同時在用卻被擠掉（法陣 `magicCircle` 最多，約 34 MB），再決定縮圖或讓播放中的零件不被擠；不直接調高上限。
- 小招換新的後續（[ADR 0060](adr/0060-live-skills-and-60fps-films.md)）：手機尺寸記憶體帳峰值 91～93 MB、離 96 MB 上限剩 3～5 MB，再加即時特效前先省（同種特效共用幾何、不顯示時釋放）；即時小招讓混戰繪製次數多約 55 次，可試同一招合併繪製。2.5D 四招偏淡（戰爭踐踏、暗影之怒、旋風斬、聖光震爆；使用者 12-21 選「先上線，之後修」，不重問），可試 2.5D 另給不透明度或保留舊爆閃。危險格生成的特效還沒進戰場比。
- 打擊感的後續（[ADR 0061](adr/0061-ultimate-contact-feedback.md)）：小招與普攻還沒做；2.5D 受擊者的白色剪影可能太重，等使用者實際看過再調；奧義重擊聲 `ULT_IMPACT` 是用量測挑的，還沒有人聽過；天降奧義共用光爆仍讀改時間前的命中時刻（`data/vfx/SkillSequences.ts` 的 `hitBase`）。
- 3D 視覺升級的後續（[ADR 0062](adr/0062-atmosphere-lighting-and-impact-reaction.md)）：手機實機量幀率（觸控裝置的遮蔽取樣 6、雲 3 層、粒子 1024）。
