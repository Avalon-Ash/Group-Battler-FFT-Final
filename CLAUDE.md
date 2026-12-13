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
- **合併進 `main`、`git push` 都要使用者明確同意，同一張卡片分兩題問；強推、刪遠端、擴大推送範圍要授權明確涵蓋。** 遠端是使用者的作品，回退成本由他承擔。（hook 只對破壞性 push——強推、`--tags`／`--all`、刪分支——跳確認；一般 push／merge 不擋，免得卡住使用者已同意的長鏈，靠這條規則在對話中先問。）
- **隱私與權限**：金鑰、憑證、個資不進報告與日誌；把使用者的圖或檔案送外部服務前先確認；使用者點名的工具只用那個。權限被擋時說清楚、讓使用者決定，不繞路；只結束自己啟動的行程。（全域憲法 2026-12-13）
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
| 可拆、有可跑驗收的實作包（含長時間、無人值守） | 主代理先加型別、先寫紅色驗收與提示詞。派之前查額度：Gemini 與 Claude 哪個週池剩得多就給哪個（全域派工表 2026-12-13）。給 agy 時逐包派（`agent-prompt` skill；不順利才改 IDE `/goal`）；給 Claude 時用最下面一列的 Sonnet 子代理，或主代理自己做 | agy 預設 `gemini-4-neon-medium`，不及格或包很大用 high；大範圍、多檔、要讀很多再整理的 `gemini-pro-orchestrator-neon`；Neon 卡住的難包 `gemini-4-carbon-medium`。兩邊都不行給 Codex `gpt-6.2-sol` |
| 只讀的程式審查、根因、第二意見 | 主代理自己看；要第二雙眼時，挑沒做這包的那一家 | Codex `gpt-6.3-astra` 或 agy `gemini-4-neon-high`（`--mode plan`） |
| 美術、UIUX 的定調整包（材質、著色器長相、特效好不好看）；建模定調先派 agy `gemini-4-neon-high`（全域派工表 2026-12-13：交辦寫死面數上限與不能動的設計前提），做不對再照本列 | 先派 Codex，主代理寫派工單、量測、審圖、整合；Codex 額度見底才主代理自己做（全域憲法 2026-12-13） | `gpt-6.3-astra`；依全域 `codex-call`。Codex 一次只跑 1 包 |
| 只讀查找、讀檔摘要、機械性改動、補測試、小而具體的包 | agy 的 Hydrogen（只讀加 `--mode plan`） | `gemini-4-hydrogen-high`；依全域 `agy-call` |
| Codex：整包設計＋實作（給整包目標與驗收，不只給步驟）、美術與視覺（概念稿、畫面判讀、渲染截圖審查）、邏輯根因、跨模型第二意見 | Codex，呼叫方式在全域 `codex-call` skill，本專案規則在 `codex-dispatch`。沙盒不能 commit，由主代理審查後代為 commit | 實作 `gpt-6.2-sol`／xhigh（也是 `.codex/config.toml` 的預設，測試綁著）；看圖與定調 `gpt-6.3-astra`；其餘依 skill |
| Gemini 池偏低、或 Neon 兩次不及格的實作包 | `general-purpose` 子代理，`model: sonnet`，在獨立 clone；prompt 開頭要求先讀 `AGENTS.md`（內建子代理讀不到本檔）。`worker` 有 3 檔上限，不適合 | Sonnet |

**動手原則**（雲端工作階段讀不到全域憲法，這裡寫一份；2026-12-13 新憲法取消席位、分層與名冊）：美術與 UIUX 定調照上表先派 Codex，建模定調先派 agy Neon high；其他能拆成互不相依、有明確目標圖或數字驗收的包才外派，看截圖反覆調整、前後相依的一條鏈由主代理自己做。派之前用 `quota` skill 查，派給剩得多的池；一個池週剩約 25% 以下只派它排第一的工作，約 5% 以下不派。Codex 一次 1 包、agy 最多 3 包。派工單寫目標、成品、檔案範圍、驗收與什麼時候停下來問；同一資料夾多個寫手各開工作樹；外派的代理不 commit，由主代理審 diff 後提交。

**顧問與第二意見**：在高成本取捨或證據互相矛盾時用（advisor、Codex 或 agy 只讀），不固定次數；報告寫出各方說什麼、採了誰。接手的人可以指出原架構不合理並提替代設計。

升級看問題難度和手上證據；失敗重複時帶新的假設或證據再試，同一種探索跑兩次比直接升一級還貴。

能幾個工具呼叫就解決的事直接做，不必開子代理。

**Codex（GPT）**：用使用者的 ChatGPT Plus 額度（很緊）。呼叫方式、檔位、額度在全域 `codex-call` skill；本專案的 hook、合約副本同步在 `codex-dispatch` skill；hook 會擋下不合規的呼叫。

**開子代理或獨立工作階段（`start_session`）要明寫 `model`**，不沿用主代理的模型（使用者是 Max 5x：Opus、Fable、Sonnet 共用同一個週池，Fable 最多占一半）。`.claude/settings.json` 的 PreToolUse hook（`tools/hooks/agent-guardrails.mjs`）會擋下沒寫 `model` 的呼叫（`[opus-ok]` 標記 2026-12-14 取消：接整條線的用 Opus 或 Fable，小包用 Sonnet），也會擋下在 `.claude/worktrees/` 裡執行的 npm 安裝類指令（工作樹的 `node_modules` 是指向主資料夾的 junction）。一般子代理預設模型由 `CLAUDE_CODE_SUBAGENT_MODEL` 設為 Sonnet。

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
