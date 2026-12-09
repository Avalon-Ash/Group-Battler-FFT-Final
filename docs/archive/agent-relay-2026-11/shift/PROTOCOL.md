# 輪班規則（2026-11-28 19:10 建立，原工作階段 Fable 安排）

> 22:45 更新：使用者要再加一條線（「可以在加一條線？目前還是用的少少的」）。**C 線**（工作樹 `C:\Git\_wt_lit_plan`，分支 `perf/vfx-mask-plan`）：只做量測與開案（QUEUE 第 11 包），可改的只有 `tools/ui-e2e/lit-cost.mjs`、`package.json` 的 script、`docs/plans/`；不改 `engine/`、`data/`、`constants/`、`components/`。鎖是 `.agent/shift/LOCK-C`，紀錄寫 `.agent/shift/LOG-C.md`；主資料夾裡 C 線只准寫這兩個檔與 `HEAVY`（寫 `C <在跑什麼> <時間>`）。下面 21:35 那段的其餘規則（每條線只看自己的鎖、`HEAVY` 互斥、做完點名的那一包就回報）三條線都適用；三條線搶 `HEAVY`，一次占用更要守 10 分鐘上限。
>
> 21:35 更新：使用者要多開一條線（「你可以多開一條線」）。現在有兩條線：
> - **A 線**（主資料夾 `C:\Git\Group-Battler-FFT-Final`）：唯一的渲染線，照 QUEUE 由上往下做。鎖是 `.agent/shift/LOCK`，紀錄寫 `LOG.md`，可以寫 QUEUE、`docs/HANDOFF.md`、`docs/WORKLOG.md`。
> - **B 線**（工作樹 `C:\Git\_wt_unit_normals`，分支 `feat/unit-normals`）：只做離線素材（QUEUE 5a），不改 `engine/`、`data/vfx/`、圖集載入。鎖是 `.agent/shift/LOCK-B`，紀錄寫 `.agent/shift/LOG-B.md`。主資料夾裡 B 線只准寫這兩個檔與 `HEAVY`；不寫 QUEUE、LOG、HANDOFF、WORKLOG（結果寫進自己分支的 `docs/plans/unit-normals.md`，WORKLOG 節號 DY 由指揮在合併時寫）。A 線的 WORKLOG：e2e-play-flake 用 DX，之後從 DZ 起。
> - 每條線只看自己的鎖；下面「看鎖」「同一時間只有一條線」都改讀成「同一條線」。做完派工單點名的那一包就回報，不自己拿下一包。
> - **重工作互斥 `.agent/shift/HEAVY`**（一行：`<A 或 B> <在跑什麼> <ISO 時間>`）：任何 `perf:*`、`e2e:*`、`runtime-smoke`、Blender 開跑前先看它。存在而且時間在 30 分鐘內：等（每 60 秒看一次，等的時候不跑任何吃顯示卡或吃滿 CPU 的東西）；超過 30 分鐘視為殘留，覆寫。不存在：寫入自己那一行，2 秒後重讀，還是自己的才開跑；跑完立刻刪。一次占用不超過 10 分鐘（長的工作切批，批與批之間放掉，至少隔 2 分鐘再占），讓另一條線插得進來。高負載會讓 e2e 假紅、讓量測失準，所以這條不能省。
>
> 20:35 更新：子代理**不合併、不 push**（它們無法驗證使用者的授權，這是對的）。做到「分支驗收完成」就更新 QUEUE、LOG、刪鎖、回報；合併與 push 由指揮（拿到使用者本人同意的那個工作階段）抽查後做。「做完一包」第 3 步的合併與 push 條件照樣要全部驗過並寫進回報。
>
> 19:35 更新：使用者關掉了每小時的排程任務（「我之前都是一個主席連續跑長線就好」）。現在由原工作階段（Fable，指揮）一包接一包派 Opus 背景子代理：每個子代理只做 QUEUE 的一包，做完照「做完一包」合併、push、更新 QUEUE 與 LOG、刪鎖，然後結束回報；下一包由指揮派。下面提到「下一班會自己來」的地方都改讀成「回報給指揮，由指揮派下一棒」。交接檔編號用 `.agent/handoffs/` 裡現有最大編號加一。

有效期間：到 **2026-11-29 20:30（+08:00）** 為止。過了這個時間不要開始新的包，只收尾、寫交接、放掉鎖。

## 使用者的授權（原話，2026-11-28）
- 「總之妳處理效能部分到你滿意。視覺也是！我只有一個需求，現代化！」
- 「（打光）不論如何都不可以被關掉。」
- 「妳安排。到明天之前所有額度都妳調用。我要結果。」
- 「現在新製程需求和舊 adr 衝突妳直接決定就好，舊的不應該成阻礙項。」
- 「到明天重置額度前的流量都留給這專案用，你安排換班。目前要卡每個 5 小時都用 OPUS 應該才能確實用完周額度。」
- 「舊的管線真的沒用了可以拔掉不需要併行。」
- 問「輪班期間每一包驗收過之後，輪班的 Opus 可以自己合併進 main 嗎？」答：**全部自動合併**（含會改變外觀的包：驗收與盲評過了就合併）。
- 問「自動合併進 main 的包可以自己 push 部署到 Pages 嗎？」答：**可以 push**。

這些授權只在有效期間內、只對這個專案、只對本檔與 `QUEUE.md` 列出的工作有效。

## 你是誰
這條線的主席（Opus 5.5）。工作資料夾 `C:\Git\Group-Battler-FFT-Final`（主資料夾，不開工作樹）。同一時間只有一條線在動。全程繁體中文。

## 開工流程（每一班都照做）
1. `cd` 到工作資料夾，讀本檔與 `.agent/shift/QUEUE.md`。
2. **看鎖** `.agent/shift/LOCK`（一行：`<包的代號> <ISO 時間>`）：
   - 存在而且時間在 40 分鐘內：有人在做。在 `.agent/shift/LOG.md` 加一行「<時間> 有人在做 <代號>，退出」，**立刻結束，什麼都不要做**。
   - 存在但超過 40 分鐘：上一班斷了（額度用完或當掉）。接手：看 `git status`、`git branch --show-current`、最新的 `.agent/handoffs/session-*.md`、`QUEUE.md` 裡那一包的進度。工作區有沒提交的改動時先看 `git diff`：看得懂、和那一包一致就接著做；看不懂就 `git stash push -u -m "shift-orphan <時間>"` 留著並記進 LOG，從上一個 commit 接。
   - 不存在：沒人在做。從 `QUEUE.md` 由上往下拿第一個狀態不是「完成」「擱置」的包。
3. 寫鎖（覆寫 `LOCK`）。之後**每完成一步（每個 commit、每次量測、每次閘門）覆寫一次時間**。
4. 讀合約：`AGENTS.md`、`engine/renderers/RenderSpec.ts`（改渲染時）、那一包列出的文件。動任何檔案前先讀它的方框檔頭；改到繪製規則時同一個 commit 同步更新 `RenderSpec.ts` 與檔頭。
5. 從 `main` 開分支做（分支名在 QUEUE 那一包裡）；接手的話用既有分支。

## 做完一包
1. 那一包的驗收全部實際跑過，結果寫進 `docs/WORKLOG.md` 新的一節（節號看 `docs/HANDOFF.md` §1「下一個節號」，用完把它加一；格式照 §2 DS、DT、DU）。
2. 更新 `docs/HANDOFF.md`（§2 O 對應項目；做完的刪掉、沒做完的寫清楚）與相關開案書。
3. **合併與 push（已授權）**，條件全部成立才做：
   - `npm run lint && npm test && npm run build`、`npm run knip`、`node tools/ui-e2e/runtime-smoke.mjs`、`npm run perf:guard` 都過，保真六張的數字和**同一天在 main 上跑出來的**相同（數字會隨環境漂移，不看固定值：先在 main 跑一次 `npm run perf:fidelity` 記下來，再和分支比）。有打光基準之後（QUEUE 的 lit-baseline 做完）也要過它。
   - `npm run e2e:ui` 跑過；紅的逐項判斷，只有 QUEUE「已知事實」列的 PLAY 觸控瞄準類偶發可以放行（重跑一次仍是同一類才算），其他紅的不合併。
   - 會改變外觀的包：改前改後對照板在 `tools/ui-e2e/out/<包>/`，兩位 Sonnet `reviewer` 子代理各自盲評（匿名檔名、左右隨機，做法照 `docs/plans/lighting-pass.md` §7 F 的盲評），兩位都不認為變差才合併；有一位認為變差就留在分支、在 QUEUE 寫明、換下一包。
   - 合併：`git checkout main && git merge --no-ff <分支> -m "merge: <分支> 進 main（WORKLOG §2 <節號>：<一句話>）"`，再 `git push origin main`。push 後用 `gh run list --workflow deploy.yml -L 1` 找到 run，`gh run watch <id> --exit-status`；deploy 步驟失敗就 `gh workflow run deploy.yml --ref main` 重開一次。合併後 `git branch -d <分支>`。
   - 合併後線上或本機發現壞了：`git revert -m 1 <合併 commit>`、push，記進 LOG 與 QUEUE。
4. 在 `QUEUE.md` 把那一包標成完成（附合併 commit 與一句結果），LOG 加一行。
5. context 還夠就拿下一包；不夠就照「換班」。

## 換班（context 用到約七成，或這一班做了很久）
寫 `.agent/handoffs/session-<下一個編號>.md`（格式照 `session-009.md`：目標、已完成與 commit、精確中斷點、死路、給下一棒的指令），在 QUEUE 那一包寫上進度與交接檔名，**刪掉 LOCK**，LOG 加一行，結束。下一班一小時內會自己來。

## 硬規則
- 打光不得關閉或設成預設關；不得用「關掉打光」當效能手段（ADR 0030）。
- 不重錄既有的保真基準（`tools/ui-e2e/baseline/**` 的 Canvas 2D 那組）、不放寬任何門檻或預算（進入點 gzip 257,500 位元組）。新增一組打光基準是 QUEUE 裡的包，照它做。
- 新做法和舊 ADR 衝突：直接決定，照 `docs/adr/README.md` 新開一份（狀態採用；只改一條時用「部分修訂」的寫法），`docs/DECISIONS.md` 加索引。不要為了守舊 ADR 繞路。
- 被新路徑取代、確定沒人用的舊程式直接刪，不留並行的旗標；刪之前 `git grep` 證明零引用。打光關閉時（`?lit=0`、WebGL2 拿不到、context 遺失期間）走 Canvas 2D 直接路徑這件事保留，它不是舊管線。
- 不新增耦合（同一個判斷不在多處重複）；數值有名字、進 `constants/`；不用 `as any`；tick 與渲染迴圈不放 `console.log`；不引入渲染函式庫；WebGL 程式碼只放 `engine/renderers/lighting/`。
- 只結束自己啟動的行程（記 PID）。使用者的 Chrome 可能在用顯示卡，不要動。`C:\Git` 以外不碰（`~/.claude` 也不碰）。
- 重量測（`perf:lit-cost`、`perf:guard`、`perf:lit`、`e2e`、Blender 烘焙）一次只跑一個；長的用背景執行並等完成，不輪詢。用 vite 的閘門在跑時不要改原始碼。
- 量測只比同一次執行裡的差（`node tools/ui-e2e/lit-cost.mjs --repeat 2`，含 `direct` 與 `full_again`）；自己寫的探針把 `UNMASKED_RENDERER_WEBGL` 寫進輸出（副螢幕接內顯）。
- 含反斜線的檔案內容用 Write／Edit 工具寫；既有檔案保持原行尾；測試與 commit 用 `&&` 串。commit 訊息結尾加 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`。
- 子代理：`explorer`（Haiku，找檔）、`worker`（Sonnet，跑指令與小改）、`reviewer`（Sonnet，審 diff、盲評）、`general-purpose` 一律指定 `model: sonnet`。不要開 Opus 或 Fable 子代理。幫手不 commit、不合併。
- 同一包的同一個驗收失敗兩次：先查是不是規則或架構造成的，寫下新假設再試；還是不行就把這包標「擱置」（寫明卡在哪、證據、分支名），換下一包。不要為了過檢查改驗收或改造形。
- 額度用完被擋：什麼都不用做，下一班會接。

## 紀錄
`.agent/shift/LOG.md`：每班開工、每包完成或擱置、每次合併與 push、每次換班各一行（時間、代號、commit、一句話）。這是使用者醒來先看的檔，寫事實與數字，不寫形容詞。
