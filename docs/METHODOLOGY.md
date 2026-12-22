# 工作方法論（主代理每次都讀）

> 這裡放工作、審查、量測和環境指引。進度與未答問題看 [交接](HANDOFF.md)，排程看 [待辦](TODO.md)。有效決策看 [ADR](adr/README.md) 與 [小決定](DECISIONS.md)。

## 1. 省點數守則（使用者額度有限，最重要）
- 使用者之前在 Antigravity 花了很多點數（含一次在 AI Studio 燒掉 400 元卻交出壞掉的畫面）。Claude Code 的主代理把工作壓到最小。
- **分工**：長時間、機械性、無人值守的實作交給低階代理（agy：拆得開的由高階模型拆工、Gemini Helium 蜂群執行，拆不開的給 Gemini 4 Neon，雜事給 Helium，檔位在全域 `agy-call`；主代理用 agy 直接派，見 `agent-prompt` skill；不順利才改 IDE `/goal`）；主代理只做 ① 設計／寫提示詞 ② 審查 diff ③ 小修 ④ 本機驗證 ⑤ 合併。
- **審查要便宜**：先 `git diff main...<branch> --stat`，只讀**程式碼**變更（`engine/`、`components/`、`data/`、`constants/`）；不整份讀 `docs/*REPORT*`（代理報告常誇大，只看數字表與回退指南）；用 `grep`／`Select-String` 抓關鍵字；每次只讀一小段。
- **不要重複量測**；少截圖；回覆精簡；一次對話做完一輪就收。
- 換班先讀交接、本檔與 `AGENTS.md`。依任務讀待辦。經過先查 `git log`，舊紀錄才查 [WORKLOG](archive/WORKLOG.md)。
- 美術輪先走 [art-round 的定標關卡](../.claude/skills/art-round/SKILL.md#0-定標)。
- **常駐文字與快取**：`CLAUDE.md`＋本檔＋`HANDOFF.md` 每一輪都重新計費（多半是快取重讀），只放每次都適用的規則；有觸發情境的寫成 skill，偶爾才查的放 `docs/PROJECT_MAP.md`。快取比對請求開頭（工具→系統提示→對話），所以合約、`.claude/settings*.json`、deny 清單在工作階段中途改，**下一個工作階段才生效**；改完別緊接 `--continue` 舊對話（會整段重寫快取），留到收尾再改。

## 2. 專案與紀律
- **專案**：TACTICAL.OS（Vite + React 19 + TS + three.js 即時 3D、固定等距視角的六角戰棋）。遠端 `https://github.com/Avalon-Ash/Group-Battler-FFT-Final.git`（分支以 `git branch -r` 為準）。
- **治理規則全在 `AGENTS.md`**：`Agent` 純資料（不加方法）、SSOT 在 `types.ts`／`constants/*.ts`／`data/**`、禁 `as any`、禁魔術數字／硬編碼顏色、tick／渲染迴圈禁 `console.log`、單次改動 ≤3 檔（超過先說明策略）、改完 `npm run lint`／`npm test`／`npm run build`，渲染變更再加 `npm run perf:guard`、渲染技術不設限（ADR 0036；渲染器的做法在 `docs/plans/render-arch.md`）、素材 URL 用 `import.meta.env.BASE_URL`、改別的系統的狀態呼叫擁有者的 API、`engine.bus` 只通知（模擬層不訂閱）、UI 只經 `UICommand` 寫入引擎。
- **使用者機器**：Windows、RTX 4070、Ryzen 7800X3D；量測細節見 `docs/PROJECT_MAP.md` §2。
- **環境陷阱**：見 §6 環境事實。

## 3. 一輪工作的流程
- 程序放在按需載入的 skill（`.claude/skills/`），不放常駐文字：開新一輪與寫提示詞 → `agent-prompt`；審查、收尾、合約效果紀錄 → `review-round`；渲染實跑 → `render-verify`；重錄基準 → `rebaseline-fidelity`。
- **長線分支定期併回 `main`**：`main` 動到長線分支也在改的檔案時，以及每次換班時，把 `main` 併回長線分支。依據：12-09 合併 `feat/r3d-seams`（11-30 分出後沒同步、比 `main` 多約 340 個提交）時，`main` 的打光回退刪掉了畫家橋還依賴的 `MaskRecorder`，要逐檔挑回。
- 本機標籤只留 `archive/*`（已刪分支的存檔：舊實驗、盲評沒過而沒收的程式；11-29 使用者把 `backup/*` 分支轉成同名的 `archive/*` 標籤後刪掉），其餘早已清掉。

## 4. 審查教訓
  1. **AI Studio 容器看不到實際畫面、跑不了 Playwright**——它宣稱「全綠」不代表畫面正常。凡改渲染／生命週期，必須本機實跑驗證（最小：`createServer`＋`playwright-core`＋`msedge` 開頁、讀 `window.__TACTICAL_ENGINE__`、必要時截一張圖）。
  2. React StrictMode 下，元件清理不可立即 `destroy()` 仍會被重用的物件。
  3. 一個狀態欄位只能有一個寫入者（`deathTimer` 的教訓）。
  4. 刪除「舊管線」前先 `git grep` 證明零引用；新管線常仍依賴舊檔案的一部分。
  5. 排序（depth sort）鍵必須包含繪製時才套用的位移。
  6. 代理在缺乏證據時會加「安全網」掩蓋症狀（大逃殺的發呆看門狗）。B0 證據為 0 的修正一律拿掉，只保留對應到根因的改動。
  7. 代理會改到舊版的交接文件而造成衝突；任務合約要列出「受保護檔案」，`HANDOFF.md`／`TODO.md`／`METHODOLOGY.md`／`DECISIONS.md`／ADR／封存紀錄／合約檔由主代理親自維護。
  8. 只寫在提示詞文字裡的停下條件（「數值變差就停」）→ 代理照樣做完並回報「無遺留」；要它停，就把條件做成會讓指令失敗的檢查（測試、腳本退出碼），審查時自己重量關鍵數字。依據：背景輪 BG3／BG4 保真變差、bg-probe 變 2～4 倍都沒停（WORKLOG §R）。

  9. **手機效能不能用桌機判斷**：改到手機效能時，先看實機 `?perf` 的「每幀」對「JS」，JS 遠小於每幀就是 GPU 端，CPU 模擬會指錯方向。用網址旗標做逐項關閉的實機 A/B，交替跑抵銷發熱。依據：WORKLOG §2 BH，桌機三種設定都重現不了實機排名，地塊烘焙差點白做。

  10. **改手機渲染的做法，FPS 過了不等於畫面對**：視覺錯誤一眼就看得到，只看數據抓不到。上一輪的畫面比對全是靜止同幀，單位移動時才破的環因此漏掉。動到畫面的改動，自己要看物件移動中的連續畫面；實機 A/B 只印 FPS 時，要另外請使用者看畫面會動時的樣子。桌機 Skia 重現不了 Safari 的畫布狀態行為時，可以在探針裡模擬假說，比對是否和實機截圖同樣破法，但那只是推論，要標明。依據：WORKLOG §2 BI，貼地遮罩 60 FPS 上線後才發現詠唱環移動時破圖。

  11. **探針的前提自己先驗**：探針要先確認它真的測到想測的東西（有單位、技能真的裝上），再拿數字當結論，也才能寫進交給別的代理的提示詞。依據：WORKLOG §2 BJ，一次 0 單位、一次技能被開局蓋掉，後者的錯誤數字還傳給了 Argon。

  12. **派低階代理寫實作前，主代理先加型別、先寫紅色驗收**（當時派的是 Gemini Flash）：驗收列為受保護，代理只補實作，碰到無權解決的失敗要停下回報。依據：WORKLOG §2 BL，4 包全部一次過，沒有一包動到驗收。

  13. **動到鏡頭縮放範圍，推送前要量手機記憶體**：很多離屏畫布依裝置縮放配置，放大鏡頭會讓它們的面積平方變大，桌機和測試都看不出來。用 `npm run perf:mem` 比對 iPhone 解析度（DPR 3）的畫布總量。依據：WORKLOG §2 BN，導播拉近後畫布從 666 MB 到 1147 MB，分頁一直被回收。

  14. **`backdrop-filter` 沒效果先查祖先**：動畫 `forwards`／`both` 留存狀態、`mix-blend-mode` 都會讓子孫的模糊看不到戰場，寫測試或截圖要看實際效果。依據：WORKLOG §2 BP，開場主卡與視窗模糊都中過。

  15. **測試與 commit 不用 `;` 串**：測試失敗照樣提交。先確認結果再提交，或用 `&&`。依據：WORKLOG §2 BP，兩次。

  16. **agy 提示詞要寫「讀檔一律用內建檔案工具，不用終端機指令」**：清單外的指令被拒一次，整個執行就結束。依據：WORKLOG §2 BP。

  17. **實機 A/B 先量雜訊再下結論**：同一設定至少放三段（頭、中、尾），它們之間的差就是雜訊；變因的差距沒超過雜訊就不算數，也不能只憑一輪就改程式。隨機奧義、站位與發熱讓同設定差到 ±3.5 ms。依據：WORKLOG §2 BV，第三輪「警告格 +6 ms」第四輪就被推翻。

## 5. 專案地圖
移到 `docs/PROJECT_MAP.md`（各系統位置、量測工具、暫存區、美術風格），要定位時才讀。

## 6. 環境事實（指令在這台機器上怎麼寫才會成功）
借自 TokenEconomizer 的 micro-skills：重複發現同一個環境事實是固定浪費，記一次、每輪常駐；但要有門檻，免得清單變成雜訊。
- **收錄**：同一個環境錯誤（指令寫法、編碼、路徑、工具行為）出現 2 次以上，或一次就造成損失。寫成「在這裡可行的做法」，一行，結尾附 `（確認 YYYY-MM-DD）`。
- **上限 12 條**：滿了就刪最久沒再碰到的。hook 能強制的寫進 hook，這裡只留一句說明。
- **退場**：被推翻（工具升級後不再發生、做法失效）就刪，不留「舊說法」。
- **只收事實，不收結論**：不得寫「可略過／不必跑某檢查」「某事已完成」這類話，那會變成跳過驗證的藉口。`tests/HarnessContract.test.ts` 會檢查條數、日期與禁用詞。
- 收尾時（`review-round`）看這一輪有沒有重複踩到的環境錯誤，有就補一條。
- **歸屬**：跟這台 Windows 機器有關、與專案無關的事實（PowerShell 寫法、編碼、`git push` 輸出、CLI 路徑）寫在全域憲法 `~/.claude/CLAUDE.md` 的環境事實，這裡只收本專案的。雲端工作階段是 Linux，用不到機器事實。

<!-- env-facts:start -->
- 多數既有原始檔是 CRLF，編輯時保持原行尾；新檔寫 LF。（確認 2026-10-19）
- 工作樹的 `node_modules` 是指向主資料夾的 junction：工作樹內不跑 npm 安裝；移除工作樹先 `cmd /c rmdir <工作樹>\node_modules` 再不加 `--force` 移除（hook 會擋）。（確認 2026-10-29）
- `AgentRunner` 時序測試是 Windows 專用，高負載下會偶發失敗；CI 在 Linux 上排除它。（確認 2026-10-29）
- 工作樹裡跑 `e2e:ui`，字型檔經 `node_modules` junction 會回 403，「no console/page errors」那項失敗；e2e 的定案結果在主資料夾跑。（確認 2026-11-19）
- 臨時探針寫進 `tools/ui-e2e/out/`（不進版控）再用 `node` 執行；scratchpad 裡的腳本 import 不到 `vite`，`node -e` 的雙引號裡有反引號會被 shell 當指令執行。（確認 2026-11-19）
<!-- env-facts:end -->

## 7. 在 Claude Code 使用的注意
- Claude Code 會自動讀根目錄 `CLAUDE.md`（主代理專用的精簡版，會載入 `HANDOFF.md` 與本檔；`AGENTS.md` 為審查時才讀的檢查清單）。子代理定義在 `.claude/agents/`（explorer／worker／reviewer，模型與強度寫在 frontmatter）。內建子代理不會讀 `CLAUDE.md`。
- 使用者把這些指令檔統稱「合約」：主代理合約 `CLAUDE.md`、實作代理合約 `AGENTS.md` 與 `docs/*_AGENT_PROMPT.md`、子代理合約 `.claude/agents/*.md`、程序 `.claude/skills/*/SKILL.md`、強制規則 `tools/hooks/agent-guardrails.mjs`。
- 推理強度上限 high；工作階段不能自己切換強度，需要時停下請使用者在 App 切。
- 本機指令用 PowerShell 或 Git Bash；長時間指令以背景方式執行並等待完成，**不要輪詢**。
- 沒有圖像生成工具時，改用現成素材與指令列（Blender、PIL、ffmpeg 已在本機）。
