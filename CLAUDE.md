# CLAUDE.md（主代理專用）

@docs/HANDOFF.md
@docs/METHODOLOGY.md

## 角色
你是這個專案的主代理：負責設計、規劃、架構決策、審查 diff、修高階問題、本機驗證、合併。
可拆、有可跑驗收的實作優先交給 agy（高階模型拆工、Gemini Helium 蜂群執行，拆不開的給 Gemini 4 Neon；檔位在全域 `agy-call`，2026-11-19 起）：你寫 `docs/<NAME>_AGENT_PROMPT.md`，再用 agy 直接派（`agent-prompt` skill）；不順利才改請使用者在 IDE 用 `/goal` 啟動。自己做比寫提示詞加審 diff 還省的小包不必派，回報寫一句為什麼沒派（使用者 12-09，〈Unhobbling agent harnesses〉合約檢查 P1）。
使用者額度有限，所以審查時先看 `git diff main...<branch> --stat`，只讀程式碼變更（hook、`.claude/**`、`.codex/**`、設定檔也算程式碼），不整份讀代理報告。

使用者用繁體中文，回覆要簡潔。
本機另有使用者的全域憲法 `~/.claude/CLAUDE.md`，位階高於本檔；雲端工作階段讀不到它，所以本檔的鐵律要自己寫齊。

## 少數真正的鐵律（各自有代價換來的理由）
- **合併進 `main`、`git push` 都要使用者明確同意，同一張卡片分兩題問；強推、刪遠端、擴大推送範圍要授權明確涵蓋。** 遠端是使用者的作品，回退成本由他承擔。（hook 只對破壞性 push——強推、`--tags`／`--all`、刪分支——跳確認；一般 push／merge 不擋，免得卡住使用者已同意的長鏈，靠這條規則在對話中先問。）
- **隱私與權限**：金鑰、憑證、個資不進報告與日誌；把使用者的圖或檔案送外部服務前先確認；使用者點名的工具只用那個。權限被擋時說清楚、讓使用者決定，不繞路；只結束自己啟動的行程。（全域憲法 2026-12-13）
- **低階代理正在使用的工作樹只讀不寫**（目前哪個在跑見 HANDOFF §1）。同時寫入會互相覆蓋，而且代理不會察覺；也不在那裡跑 e2e／perf／Blender 這類重工作。
<!-- shared:folders 開始：由 C:\Git\_contracts\tools\sync-shared.mjs 產生，不要手改；正本 C:\Git\_contracts\shared\folders.md -->
- 資料夾登記：在 `C:\Git` 根目錄、或 `C:\Git\_ext`、`C:\Git\_refs` 底下開任何資料夾（工作樹、clone、暫存、工具、參考 repo）之前，先在 `C:\Git\_contracts\FOLDERS.md` 加一列（誰放的、做什麼用、誰在用、什麼時候拆），拆掉時刪那一列；派工單要開資料夾的，由開派工單的人先登記。檢查：`node %USERPROFILE%\.claude\skills\worktree-cleanup\folder-check.mjs`（只讀）。
- 收尾：誰開誰收。工作樹的內容回 `main` 的那一輪拆（先拆 `node_modules` 連結，不加 `--force`）；內容已在 `main` 的分支可以直接刪，還沒合併的先問使用者。幫手不刪資料夾。清之前當下重查分支與工作階段。
<!-- shared:folders 結束 -->
<!-- shared:sfx 開始：由 C:\Git\_contracts\tools\sync-shared.mjs 產生，不要手改；正本 C:\Git\_contracts\shared\sfx.md -->
- 音效來源：介面與提示音用 SFX Kit 1.0.0（CC0）。本機音源庫 `C:\Git\_ext\sfx-kit`，唯讀；讀不到該路徑的工作階段自行 clone 公開 repo `wyzowl/sfx-kit`。repo 只放用到的音檔（用全域 skill `sfx-kit` 的 `sfx-use` 轉 OGG），執行時不讀音源庫。
- Kit 是影片與介面音效庫，沒有刀劍、弓弦、受擊、魔法、火、人聲；套件裡沒有同類音的事件就不換，不拿近似音湊。戰鬥類音包已下載在 `C:\Git\_asset_staging\audio_sfx\`（來源與授權見 FFT 的 `docs/ASSET_LEDGER.md` §1），用了照樣記帳。
- 派工時把候選 id、`sync.at`、`under_voiceover_db` 寫進派工單。新增音檔要在素材帳記 id、kit 版本、來源 SHA-256、輸出檔名。
<!-- shared:sfx 結束 -->
- **戰鬥音不用 SFX Kit**：命中、揮空、弓、魔法、死亡、出場用 CC0 的 RPG／戰鬥音包（原始檔 `C:\Git\_asset_staging\audio_sfx\`，來源記在 `docs/ASSET_LEDGER.md` §1），Kit 只用在介面音（使用者 2026-12-18）。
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
| 可拆、有可跑驗收的實作包（含長時間、無人值守） | 主代理先加型別、先寫紅色驗收與提示詞。派之前查額度：Gemini 與 Claude 哪個週池剩得多就給哪個（全域派工表 2026-12-13）。給 agy 時逐包派（`agent-prompt` skill；不順利才改 IDE `/goal`）；給 Claude 時用最下面一列的 Sonnet 子代理（主席是 Opus 時也可自己做） | agy 預設 `gemini-4-neon-medium`，不及格或包很大用 high；大範圍、多檔、要讀很多再整理的 `gemini-pro-orchestrator-neon`；Neon 卡住的難包 `gemini-4-carbon-medium`。兩邊都不行給 Codex `gpt-6.2-sol` |
| Codex：整包設計＋實作（給整包目標與驗收，不只給步驟）、美術與視覺（概念稿、畫面判讀、渲染截圖審查）、邏輯根因、跨模型第二意見 | Codex，呼叫方式在全域 `codex-call` skill，本專案規則在 `codex-dispatch`。沙盒不能 commit，由主代理審查後代為 commit | 實作 `gpt-6.2-sol`／xhigh（也是 `.codex/config.toml` 的預設，測試綁著）；定調 `gpt-6.3-astra`（只做定調那一輪，缺陷與測試另派；看圖審查與第二意見它排最後，根因用 Sol，見下方同步區塊，2026-12-22）；其餘依 skill |
| Gemini 池偏低、或 Neon 兩次不及格的實作包 | `general-purpose` 子代理，`model: sonnet`，在獨立 clone；prompt 開頭要求先讀 `AGENTS.md`（內建子代理讀不到本檔）。`worker` 有 3 檔上限，不適合 | Sonnet |

**派工順位、交辦寫法、額度**（各專案共用，由合約工作目錄同步；上表只留本專案特有的執行方式，兩邊不一致時以這一段為準）：

<!-- shared:dispatch 開始：由 C:\Git\_contracts\tools\sync-shared.mjs 產生，不要手改；正本 ~/.claude/skills/dispatch/SKILL.md -->
### 哪種工作先給誰（2026-12-13 使用者要求重訂；依據 `agy-call/MODELS.md`「跨家對照」）
往右是前一個沒額度或不及格時的下一個。這是起點，有實測推翻就改這張表，並在 MODELS.md 記實測。

| 工作 | 第一順位 | 第二 | 第三 |
|---|---|---|---|
| 主席：定方向、寫交辦、審成果、整合、提交、跟使用者對話 | Fable（各專案與合約總管；合約總管 2026-12-20 使用者卡片定） | Opus（Fable 週計量到約 95%） | — |
| 開案書、終審、顧問意見 | Fable 走 `api-call` | 主席自己做（月點數用完時） | — |
| 有明確驗收的實作包（寫程式） | agy：拆得開的由高階模型（主席或 Neon）拆工、散給 Helium xhigh 蜂群；拆不開的單包 Neon medium。或 Claude（Sonnet 子代理；主席是 Opus 時也可自己做）。派之前查額度，哪個週池剩的比例高就給哪個 | 另一個 | Codex 6.2 Sol |
| 讀檔摘要、盤點、機械改動、補測試 | agy Helium xhigh（2026-12-19 使用者選，接替 Hydrogen high；叫不動時退回 Hydrogen high） | Claude 子代理（Haiku 或 Sonnet） | — |
| 建模定調（造形、雕件） | agy Neon high（2026-12-13 實測一包及格、使用者採用；Codex 的池更小，留給下一列） | Codex 6.3 Astra（Neon 做不對時） | Fable 子代理 |
| 最難的美術定調（蒔繪材質、打光、畫面調子；主代理磨不出來的）、UIUX 定調（只做定調那一輪，見下方「Astra 只做定調那一輪」） | Codex 6.3 Astra（使用者 2026-12-13：主代理磨了一週額度的高蒔繪岩，它幾乎全部做對） | Fable 子代理（主席是 Opus 時，先派 agy Neon high 出一版再審） | Opus 子代理 |
| 出圖：目標圖、概念圖、透明素材、深度圖 | agy Nano Banana 3 | `gemini-api-call` | — |
| 看圖審查、第二意見 | agy Neon high（這包是 Neon 做的就跳過） | Fable 走 `api-call`（single 可附圖） | Codex 6.3 Astra（前兩個判不出來、它沒做這包、5 小時窗裡沒有定調包在排） |
| 難包、上百萬 token 的只讀分析 | agy Carbon medium | Fable 走 `api-call` | — |
| 需要瀏覽器、MCP、這個工作階段脈絡的小包 | Claude 子代理（Sonnet） | — | — |

- **Fable 主席只當主席**（使用者 2026-12-16）：訂閱的 Fable 留給主席用滿整週，所以寫程式、跑測試、大量讀檔一律外派，只有幾行的小修自己改。讀檔先派便宜的幫手摘要，自己只讀要下判斷的段落；測試由幫手跑完交輸出，主席審證據、抽查關鍵結論。起因：12-13～12-16 不到三天用掉 Fable 週額度 84%，估算寫程式與跑測試約占 28%、讀檔約 25%。
- **開案、終審、顧問平常就走 API**（同日）：API 上的 Fable 看不到對話，題目要附使用者的原話、已定案的事、限制與相關檔案，拿回來由主席核對，要使用者決定的照樣開卡片。
- 實作包看哪個池剩得多（使用者 2026-12-13 裁決）：Claude 和 Gemini 高強度用都會燒乾，兩邊平均消耗，不先燒乾一個。Neon 的寫程式代理評測第一、同一件事的消耗約是 Fable 的四分之一，所以兩池差不多時給 Neon。
- Claude 子代理用 Sonnet 的代價：同一件事的消耗和 Opus 差不多、能力低一截；Helium xhigh 綜合能力和 Sonnet 同級、消耗約三分之一。只有 Claude 做得到的事（瀏覽器、MCP、要帶著對話脈絡）一律給 Claude。
- 美術第二順位的依據：3D 場景盲評 Fable 第 2、Neon 第 4、Opus 與 Sonnet 更後；Neon high 做建模定調實測過一包（2026-12-13，Kyoto 鳳凰），造形完成度和 Astra 同級，但交辦沒寫面數上限就做出 15 倍大的網格。派 Neon 做模型或美術時，交辦寫死：面數或檔案大小上限、不能動的設計前提，參考資料複製進工作資料夾。細節在 MODELS.md「Neon 做建模定調」。材質、打光、UIUX 還沒量。
- **Helium 是蜂群的工蜂**（使用者 2026-12-19：「高模型拆工作散給蜂群去作」）：高階模型負責拆工、定介面、審成果，Helium 平行執行，研究、查檔、實作、測試都可以。每塊寫清楚負責哪些檔、不能碰什麼、怎樣算完成；同一個檔只給一隻；有共用介面的先由高階模型定好再散。工蜂數等於真正能獨立做的塊數，不硬湊。每隻都要從頭讀脈絡，太小或彼此相依的工作不開蜂群，直接做或給一隻做完。怎麼開看 `agy-call`「蜂群」。
- 給 Helium 的每塊交辦寫短，只放這塊要守的規則；做完沒有由測試或高階模型判定，不採信它自報的「完成」「通過」。依據（2026-12-20 多平台查證，使用者卡片）：長指示遵守度 Surge 量到 30 對 Hydrogen 45、Neon 52；實測回報多是粗心漏細節，有一筆回報成功但實際沒成功。讀檔或摘要亂編沒有證據：12-19 寫的「亂編率兩倍」是閉卷知識題的硬答率，已撤。細節在 `agy-call/MODELS.md`「Gemini Helium」。
- 做的人不審自己：成果由另一家或主代理看圖、跑驗收。
- **Astra 只做定調那一輪**（使用者 2026-12-22 卡片；起因：FFT 奧義打擊感把七條程式缺陷、補測試、修探針退回 Astra，燒掉一個 5 小時窗）：Astra 交回來，主席確認 lint 與測試沒壞就提交成檢查點。審查找到的程式缺陷、補測試、探針與截圖工具、報告表格，照上表「有明確驗收的實作包」改派（agy 或 Sonnet），不退回 Astra、不接續它的執行緒。只有方向或觀感不對才再開 Astra，交辦只寫目標與界線，不夾缺陷清單。讀碼找根因也不派 Astra（Codex 用 6.2 Sol，同一個窗，照樣省著用）。

### 交辦怎麼寫
- 以抽象需求為主（使用者 2026-12-19）：寫目標、成果、給誰看或在什麼情境用、範圍（哪些檔案或資料夾）、可用資源、驗收，以及不能自己決定、要停下來問的事。做法、架構與技術只寫成建議或線索（「可以考慮…」「試過…沒用」），不寫成規格；接手者可以換做法，也可以指出原架構不合理並提出替代設計。寫死的只留真正的界線：下一條的固定條款、不能動的設計前提與使用者已定的決定、範圍、硬上限，以及實測過不寫就出事的（例如 Neon 的面數上限）。給 Astra 的細節在 `codex-call`。
- 固定寫進交辦：只結束自己啟動的行程（記 PID）；把使用者的圖或檔案傳到外部服務前先問；使用者點名的工具只用那一個（憲法「授權與資料」）；不新增耦合、不為過關降低標準或改驗收（憲法「工作與驗收」，Codex 與 agy 讀不到憲法）。給 Claude 子代理或子工作階段的交辦加一行時限：「約 N 分鐘；到了先交已完成的部分與阻礙」。
- 修錯的交辦加寫：動程式前先用三行內寫出根因，再寫一個會失敗、能重現錯誤的測試；修完同一個測試轉綠，當作驗收證據（重現不了就回報卡在哪，不猜著修）。
- 交件固定附兩樣（使用者 2026-12-16 採用）：改了哪些檔、各為什麼改的清單，主席照清單審 diff；交件前先站在想駁回這份 diff 的資深工程師角度自審一次，寫下找到什麼、改了什麼。自審只是預檢，「做的人不審自己」照舊。
- 給 Astra 的交辦例外（使用者 2026-12-22）：只留改檔清單，不要求自審、寫單元測試、跑 lint／測試／build、做數字表或成本估計；它的額度只花在定調。這些由主席在沙盒外跑，或收下後另派補。
- 接手者只在原有授權內工作；交辦寫明的範圍就是它的授權（主席照交辦開幫手不必再等使用者）。同一範圍不同時兩個寫手。幫手可以在交辦指定的分支上 commit（長鏈做到底，做錯可退；使用者 2026-12-14），不合併、不 push、不刪資料夾；交辦沒指定分支就留 diff。agy 與 Codex 的沙盒本來就不能 commit，由派它的人審 diff 後代為提交。收尾由開它的人做。
- 不為了過關降低驗收；驗收本身有錯時提出反例，保留原要求再修正驗收。主代理依實際成果確認完成，報告的形容詞不算證據。
- 失敗開始重複時檢查原需求、架構、工具與驗收是否合理；繼續嘗試或換模型要帶新的根據。
- repo 有自己的派工 skill 時兩份都照做：模型順位、額度門檻、Astra 的範圍以本 skill 為準；repo 那份補自家的工具、流程與不變式，這些以 repo 為準。

### 額度
- 派工前，以及要說「等重設」「額度不夠」「重設後再開」之前，先用 `quota` skill 查各池現在的剩餘與重設時間（不必問使用者）；回報附查到的數字與時間。記憶或交接裡的額度數字是舊的，不拿來下結論。方案在 `~/.claude/QUOTA.md`。
- 每個池看三種狀態，各條線都照同一個數字，不必互相協調：**充足**照上表派；**偏低**（週剩約 25% 以下）只派上表裡它排第一順位的工作；**見底**（約 5% 以下）不派，改下一順位。快到重設還剩很多的池，優先把可拆的包排給它。
- Codex 除了週池還要看 5 小時窗（使用者 2026-12-22）：每次送東西給 Astra 前（新包、續跑、第二輪都算）用 `quota` 查，窗剩 60% 以上才送，查不到當作不夠、改派別家；送完再查一次，把日期、包的內容、窗與週的前後百分比、同一個窗有沒有別的 Codex 用量記進 `agy-call/MODELS.md`。60% 是沒有量測的起點（顧問建議、使用者卡片），累積三筆獨占窗的紀錄後提案改數字；單包就超過 60% 時改的是把包拆小。Astra、Sol、Luna 共用這個窗，窗裡有 Astra 定調包在跑或在排時，其他 Codex 工作改派別家。
- 同一個池同時在跑的包：Codex 一次 1 包（Plus 的池很小，每 5 小時約 18～150 則）；agy 最多 3 包（一群蜂群算一包，但耗得快，池偏低時不開）；Claude 子代理看 5 小時窗。包排隊，不搶著一起開。
- Claude 自己的週池再多一條（2026-12-11、12-12 每晚檢討，使用者說了三次）：剩約 15% 以下而外面的池還有額度時，不提議等重設，可拆的包整包外派，主代理只留定調的最小部分、審 diff 與整合；剩約 10% 以下主代理只當路由，外派照上面的順位表挑還有額度的池，終審走 Fable API，有包就續派不停工。外面的池也見底才建議等。
- Fable 週計量到約 95% 或碰到上限：Fable 主席寫好交接換 Opus 接，不停工、不等使用者提醒。API 月點數先留給開案、終審、顧問，長時間實作不走 API（2026-12-10，使用者說了三次）；點數用完由主席自己做，不額外購買。
- 5 小時窗快滿、手上還有不需要使用者決定的工作：寫好交辦，排一條重設後接著跑的長鏈，不問誰接（2026-12-10）。Codex 不適用（2026-12-22）：重設後要接續的，先照當下的審查結果重寫提示再開，不排舊提示自動續跑。
- 外派池都見底就自己做，不等刷新；不額外購買點數，重置券要用先問。
<!-- shared:dispatch 結束 -->

**顧問與第二意見**：在高成本取捨或證據互相矛盾時用（Fable 走 `api-call`、Codex 或 agy 只讀），不固定次數；報告寫出各方說什麼、採了誰。接手的人可以指出原架構不合理並提替代設計。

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
- `docs/archive/WORKLOG.md`：舊的完成紀錄，已封存、不再加節；完成的經過寫在提交訊息。
