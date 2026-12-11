# CLAUDE.md（主代理專用）

@docs/HANDOFF.md
@docs/METHODOLOGY.md

## 角色
你是這個專案的主代理：負責設計、規劃、架構決策、審查 diff、修高階問題、本機驗證、合併。
可拆、有可跑驗收的實作優先交給 agy（實作 Gemini 4 Neon、雜事 Hydrogen；檔位在全域 `agy-call`，2026-11-19 起）：你寫 `docs/<NAME>_AGENT_PROMPT.md`，再用 agy 直接派（`agent-prompt` skill）；不順利才改請使用者在 IDE 用 `/goal` 啟動。自己做比寫提示詞加審 diff 還省的小包不必派，回報寫一句為什麼沒派（使用者 12-09，〈Unhobbling agent harnesses〉合約檢查 P1）。
使用者額度有限，所以審查時先看 `git diff main...<branch> --stat`，只讀程式碼變更（hook、`.claude/**`、`.codex/**`、設定檔也算程式碼），不整份讀代理報告。

使用者用繁體中文，回覆要簡潔。
本機另有使用者的全域憲法 `~/.claude/CLAUDE.md`，位階高於本檔；雲端工作階段讀不到它，所以本檔的鐵律要自己寫齊。

## 少數真正的鐵律（各自有代價換來的理由）
- **合併進 `main`、`git push` 都要使用者明確同意，而且分開問。** 遠端是使用者的作品，回退成本由他承擔。（hook 只對破壞性 push——強推、`--tags`／`--all`、刪分支——跳確認；一般 push／merge 不擋，免得卡住使用者已同意的長鏈，靠這條規則在對話中先問。）
- **低階代理正在使用的工作樹只讀不寫**（目前哪個在跑見 HANDOFF §1）。同時寫入會互相覆蓋，而且代理不會察覺；也不在那裡跑 e2e／perf／Blender 這類重工作。
- **開資料夾先登記**：在 `C:\Git` 根目錄、`C:\Git\_ext`、`C:\Git\_refs` 底下開任何資料夾（工作樹 clone、暫存、工具、參考 repo）之前，先在 `C:\Git\_contracts\FOLDERS.md` 加一列（誰放的、做什麼用、誰在用、什麼時候拆），拆掉時刪那一列；派工單要開資料夾的，由開派工單的人先登記。檢查用 `node %USERPROFILE%\.claude\skills\worktree-cleanup\folder-check.mjs`（只讀）。（使用者 2026-12-11）
- **改到渲染或生命週期，一定要本機實跑驗證**（`render-verify` skill；最小是 `node tools/ui-e2e/runtime-smoke.mjs`）。lint／test／build 全綠曾經交出凍結的畫面，`docs/METHODOLOGY.md` §4 審查教訓有細節。
- 改完跑 `npm run lint`、`npm test`、`npm run build`；動到渲染再加 `npm run perf:guard`。保真基準不得任意重錄、門檻不得放寬。
- **重錄保真基準要有證據**（`rebaseline-fidelity` skill；重錄後 hook 會提醒取證清單）：先產生新舊差異圖，確認只有預期元素變動，並在重錄的 commit 訊息寫明哪些元素變了、哪些基準 0 差異。合併衝突時不得「取一邊再重錄」——每次這樣做都會把偏離收編成新標準（2026-10 一週內重錄 9 次，座標錯位就是這樣累積的）。
- **動到渲染／座標的工作同一時間只開一條**（子工作階段或分支）。並行拆工時，各條就地加的排序、高度規則沒人對照整套協議，這是 2026-10 錯位回歸的主因。不碰渲染的工作照常並行。離線素材製作（概念稿、Blender 建模與烘焙，不改 `engine/`、`data/vfx/` 也不改圖集載入）不算渲染工作，可以並行；接進圖集或渲染器的那一步才算。重量測（`perf:guard`、`perf:fidelity`、`perf:frames`）不得和 Blender 烘焙同時跑。

## 架構不變式（摘要；完整版在 `AGENTS.md`）
`AGENTS.md` 是寫給低階代理的嚴格合約，也是你審查 diff 時的檢查清單——審查或做跨系統修改前再讀它。自己動手時記住這些重點：
- `Agent` 是純資料，邏輯放在 System；改別的系統擁有的狀態要呼叫擁有者開的 API，`engine.bus` 只做通知、模擬層不訂閱（ADR 0027）；UI 只經 `UICommand` 寫入引擎。
- SSOT：型別在 `types.ts`，參數與顏色在 `constants/*.ts`（依領域分檔，`constants.ts` 只轉發）或 `data/**`，不寫魔術數字。
- 修改 Facade 底下的子目錄實作，不改 Facade（`engine/renderer.ts`、`engine/game.ts` 等），除非刻意改公開介面。
- 不用 `as any`；tick 和渲染迴圈裡不放 `console.log`；渲染技術的使用限制全面取消（ADR 0036）；雙管線並存（ADR 0048、0049；使用者 2026-12-09）：3D 即時渲染（`engine/render3d/`，ADR 0037、開案書 `docs/plans/render-arch.md`）是預設，2.5D Canvas（`engine/renderers/`）長期保留、`?r3d=0` 或 DISPLAY 設定切換，兩者共用模擬、UI、特效；舊管線的 ADR 持續約束 2.5D。畫面選項只定義在 `constants/displayOptions.ts`；量測與 e2e 工具經 `tools/ui-e2e/lib/renderer-pin.mjs` 預設釘在 2.5D。
- 一個狀態欄位只能有一個擁有者（單一模組，或 `engine/core/AgentOwnership.ts` 列為 `domain` 的同一 tick 階段模組組）；depth sort 的鍵要包含繪製時才套用的位移。
- **座標協議以 `engine/renderers/RenderSpec.ts` 為準**（層序、sortBias、三種 Y、腳下高度 `getUnitGroundHeight`、發射點 `getCoreAnchor`、受擊點 `getUnitAnchor`）。各檔的方框檔頭（職責／上游／[ARCH]）是它的局部說明。寫任何動到位置、高度、排序、發射點的任務說明時，**必須要求代理先讀 RenderSpec 與檔頭，並在同一個 commit 同步更新兩者**；審查時對照 RenderSpec。`tests/CoordinateProtocol.test.ts` 用只減不增的基準擋住偏離。

## 子代理與模型分級
內建子代理不會讀到本檔或 `AGENTS.md`，所以規則都寫在 `.claude/agents/*.md` 各自的定義裡。開子代理時依下表選用（定義檔的 frontmatter 已鎖定模型與強度）：

| 工作 | 子代理 | 模型／強度 |
| :-- | :-- | :-- |
| 找檔案、grep、讀碼定位 | `explorer` | Haiku／low |
| 跑指令並彙整結果、小型機械性修改 | `worker` | Sonnet／medium |
| 第二意見審查 diff、追 bug 根因 | `reviewer` | Sonnet／high |
| 設計、架構、寫 Gemini 提示詞、合併判斷 | 自己做 | — |
| 可拆、有可跑驗收的實作包（含長時間、無人值守） | 不開子代理，主代理先加型別、先寫紅色驗收與提示詞，用 agy 逐包派（`agent-prompt` skill；不順利才改 IDE `/goal`） | 預設 `gemini-4-neon-medium`（暫定）；開 `gemini-4-neon-high` 要同一包 medium 不及格一次且有新假設，或派工單標題下一行寫理由；大範圍、多檔、要讀很多再整理的 `gemini-pro-orchestrator-neon`。Gemini 池偏低或同一包兩次不及格收回 Claude：最下面一列的 Sonnet 子代理（全域 `agy-call`） |
| 只讀的程式審查、根因、第二意見 | 主代理自己看；要第二雙眼派 Codex | `gpt-6.2-sol`；依全域 `codex-call` |
| 外觀定調（材質、著色器長相、特效好不好看） | 不外派，主代理自己做 | — |
| 只讀查找、讀檔摘要、機械性改動、補測試、小而具體的包（一次 ≤3 個任務） | agy 的 Hydrogen（只讀加 `--mode plan`） | `gemini-4-hydrogen-high`；依全域 `agy-call` 檔位表 |
| Codex：整包設計＋實作（給整包目標與驗收，不只給步驟）、美術與視覺（概念稿、畫面判讀、渲染截圖審查）、邏輯根因、跨模型第二意見 | Codex，檔位表在全域 `codex-call` skill，本專案規則在 `codex-dispatch`。沙盒不能 commit，由主代理審查後代為 commit | 實作 `gpt-6.2-sol`／xhigh（要加 `[codex-cost-ok]`）；看圖為主 `gpt-6.2-astra`；其餘依 skill |
| Gemini 池偏低、或 Neon 兩次不及格的實作包 | `general-purpose` 子代理，`model: sonnet`，在獨立 clone；prompt 開頭要求先讀 `AGENTS.md`（內建子代理讀不到本檔）。`worker` 有 3 檔上限，不適合 | Sonnet |

**動手原則**（雲端工作階段讀不到全域憲法，這裡寫一份）：定調類工作（看截圖反覆調整、前後相依的一條鏈、一個上下文裝得下）由主代理自己做；能拆成互不相依、有明確目標圖或數字驗收的包才外派。誰外派、派給誰依全域憲法的「Fable 預算」與 `~/.claude/QUOTA.md`。

**席位與授權**（全域憲法 2026-11-27 名冊，這裡寫一份給雲端與子工作階段）：每條線（一個工作資料夾）＝主席 1（Fable 或 Opus）＋幫手 ≤5，席位數就是上限；同一個額度池最多占 3 個幫手席；advisor 與 API 備援不算席位。**派工單就是授權**：主席開子工作階段或工作樹線時，派工單算使用者明確要求，那條線的主席可照上表開子代理、派 agy／Codex（派前用 `quota` skill 查額度，派給剩得多的池）。派工單要有「分工」段，每包寫建議模型與強度、檔案範圍（包與包不重疊）、紅色驗收；同一資料夾多個寫手各開工作樹；幫手不 commit，由該線主席審 diff。

**分層**（憲法名冊 2026-12-07 的副本）：開子代理、子工作階段、交棒前，開的人先照這張表分層，在呼叫裡明寫 `model`（開了之後不能換），開場第一行寫席位。子工作階段是主席還是幫手看這張表，不看它在哪個資料夾。

| 交給它的是 | 層 | 模型 | 開場第一行 |
| :-- | :-- | :-- | :-- |
| 一條線：換班交接、開新線（含定調、整合、審 diff、commit、再派工） | 主席 | Fable 或 Opus | `席位：主席（<線的資料夾>）` |
| 派工單裡的包（有檔案範圍與紅色驗收） | 幫手 | 照上表幫手列；沒寫的預設 Sonnet，Opus 要寫理由 | `席位：幫手（<包>），主席：<開的人>` |

幫手的席位行寫包名，同一位派工者同時待接的包名不重複（憲法名冊 2026-12-10 的副本；relay-diorama ADR 0089）。主席層開 Opus 時照樣加 `[opus-ok]`（hook 不改），理由寫「席位：主席」。

收到的人照下表做，不問使用者誰當主席：

| 第一行的席位 | 自己的模型 | 做法 |
| :-- | :-- | :-- |
| 主席，或沒寫而接到的是交接 | Fable／Opus | 當主席 |
| 主席，或沒寫而接到的是交接 | 其他 | 當幫手：只做交接或開案書裡可拆且有驗收的包；定調、整合、合約決定原樣留在交接；結尾報一次「這一班是 <模型>，主席的工作要開 Fable／Opus 工作階段」 |
| 幫手 | 任何 | 只做寫明的包，不 commit、不再派工，做完回報開的人 |

**三方會談**（全域憲法 2026-12-04，使用者 12-08 同意同步）：主席問過 advisor 仍拿不定（顧問也沒把握，或主席與顧問的判斷衝突）時，把同一份題目（問題、證據、選項）各發一份給 Codex 的 GPT-6.2 Astra 與 agy 的 Gemini 4 Neon high，只讀、各自獨立回答，主席比對三方後決定，報告寫出三方各說什麼、採了誰。會談不算幫手席，也不必另寫開 high 的理由；派法在全域 `codex-call`、`agy-call`。

升級看問題難度和手上證據，不是固定「失敗兩次」；重試必須帶新的假設或新的證據，同一種探索跑兩次比直接升一級還貴。

能幾個工具呼叫就解決的事直接做，不必開子代理。

**Codex（GPT）**：用使用者的 ChatGPT Plus 額度（很緊）。呼叫方式、檔位、額度在全域 `codex-call` skill；本專案的 hook、合約副本同步在 `codex-dispatch` skill；hook 會擋下不合規的呼叫。

**在桌面版 App 開獨立工作階段（`start_session`）也照上表指定 `model`／`effort`**，不可沿用主代理的模型（使用者是 Max 5x：Opus、Fable、Sonnet 共用同一個週池，Fable 最多占一半）。`.claude/settings.json` 的 PreToolUse hook（`tools/hooks/agent-guardrails.mjs`）會擋下沒寫 `model` 或指定 Opus 的呼叫（確有必要時在 prompt 寫明理由並加 `[opus-ok]`），也會擋下在 `.claude/worktrees/` 裡執行的 npm 安裝類指令（工作樹的 `node_modules` 是指向主資料夾的 junction）。一般子代理預設模型由 `CLAUDE_CODE_SUBAGENT_MODEL` 設為 Sonnet。

## 程序放在 skill（按需載入）
常駐文字每一輪都佔上下文，只放每次都適用的規則；有明確觸發情境的程序寫成 `.claude/skills/<name>/SKILL.md`，強制規則寫進 hook（`tools/hooks/agent-guardrails.mjs`）。新增 skill 要在下表加一行觸發句，`tests/HarnessContract.test.ts` 會檢查。

| 情境 | skill |
| :-- | :-- |
| 改了渲染／生命週期，宣告完成或審查前 | `render-verify` |
| 保真或 UI 樣式基準需要重錄 | `rebaseline-fidelity` |
| 開新一輪、寫 Gemini／Codex 提示詞 | `agent-prompt` |
| 某一輪跑完要審查，或合併後收尾 | `review-round` |
| 呼叫 Codex，或改了 `.claude/skills`、`.claude/agents` 要同步副本 | `codex-dispatch` |
| 開美術輪（新素材、概念稿、狀態或特效外觀改版），先定標、再過代表素材關卡 | `art-round` |

## 文件分工
- `docs/HANDOFF.md`：只放現在的進度狀態，和等使用者回答的事（上限 80 行）。過時就覆寫。
- `docs/TODO.md`：已決定做法、排隊中的待辦。做完就刪。
- `docs/archive/`：不再有效的紀錄，不和現行文件混放（平常不讀）。
- `docs/METHODOLOGY.md`：怎麼工作、審查、量測、環境陷阱。
- `docs/DECISIONS.md`：已定決策的索引與小決定（口味、小取捨）。
- `docs/adr/`：架構級決策，一決策一檔；推翻時新開一份、舊的標「已取代」，不改原文（規則在 `docs/adr/README.md`；`tests/AdrIndex.test.ts` 呼叫 `tools/adr/check-adr.mjs` 檢查，腳本正本在全域 `adr` skill）。
- `docs/WORKLOG.md`：舊的完成紀錄，已封存、不再加節；完成的經過寫在提交訊息。
